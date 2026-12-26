import "#base/code-block.css";
import "#look/code-block.css";
import { CopyButton } from "@orz/ui/components/copy-button";
import { isApplePlatform } from "@orz/ui/lib/platform";
import { slotOf } from "@orz/ui/names";
import {
  DEFAULT_SYNTAX,
  type SyntaxSlots,
  syntaxInks,
  syntaxSlots,
  useTheme,
} from "@orz/ui/theme";
import type { CodeViewItem, ParsedPatch, PostRenderPhase } from "@pierre/diffs";
import type {
  CodeViewHandle,
  CodeViewProps,
  MultiFileDiffProps,
} from "@pierre/diffs/react";
import {
  Component,
  type ComponentProps,
  type ComponentType,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { boundedDiff, DIFF_LIBRARY } from "./bounded-diff.tsx";
import {
  type CodeWorkerFactory,
  useCodeWorkerFactory,
} from "./code-worker.tsx";
import { PIERRE_DIFF_CSS } from "./diff-css.ts";
import { type Comparison, compare } from "./diff-outline.ts";
import { DiffStandIn } from "./diff-stand-in.tsx";
import { MOUNTING } from "./mounting.ts";
import { cls, partClass } from "./names.ts";
import { useNear } from "./near.ts";
import { STAND_IN_LINES, useServed } from "./stand-in.ts";
import {
  ensureHeldTheme,
  ensureSyntaxTheme,
  loadPierre,
  pierreLoaded,
} from "./syntax-registry.ts";
import {
  indentWrappedLines,
  WRAP_INDENT_CSS,
  wrapLineStyle,
} from "./wrap-indent.ts";
import { WrapMarker } from "./wrap-marker.tsx";

type Chunk<P> =
  | { status: "loaded"; Component: ComponentType<P> }
  | { status: "failed"; error: unknown };

/**
 * A component fetched in its own chunk on first render, drawing `fallback`
 * until it arrives.
 *
 * Not `lazy()`, because suspending throws away far more than the code block.
 * On a page's first load the nearest boundary that has never shown its
 * content is often the app shell's, and React does not commit a retry that
 * suspends within 300 ms of that boundary's fallback: when the chunk lands it
 * renders the whole page again from scratch, every component above the block
 * and a long document's markdown parse included.
 *
 * Not `useSyncExternalStore` either: a store that changes while a concurrent
 * render is yielding fails React's consistency check, and the whole render is
 * redone synchronously. The chunk landing mid-render is exactly that change.
 */
function chunkComponent<P extends object>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P & { fallback?: ReactNode }> & { fetch: () => void } {
  let chunk: Chunk<P> | undefined;
  let settled: Promise<Chunk<P>> | undefined;
  const start = () => {
    settled ??= load().then(
      (Component): Chunk<P> => {
        chunk = { status: "loaded", Component };
        return chunk;
      },
      (error: unknown): Chunk<P> => {
        chunk = { status: "failed", error };
        return chunk;
      },
    );
    return settled;
  };
  // Not on a server, which draws the fallback the client's first render draws
  // too: no chunk is there yet as a page hydrates.
  const fetch = () => {
    if (typeof document !== "undefined") void start();
  };
  function ChunkComponent({
    fallback = null,
    ...props
  }: P & { fallback?: ReactNode }) {
    const [current, setCurrent] = useState(chunk);
    const waiting = current === undefined;
    // Started from render, as lazy() does, so the fetch is not held back
    // until the page commits.
    if (waiting) fetch();
    useEffect(() => {
      if (!waiting) return;
      let live = true;
      void start().then((next) => {
        if (live) setCurrent(next);
      });
      return () => {
        live = false;
      };
    }, [waiting]);
    // Rethrown as lazy() would, so CodeViewBoundary still turns a chunk that
    // never arrives (offline) into plain text.
    if (current?.status === "failed") throw current.error;
    if (current?.status !== "loaded") return fallback;
    return <current.Component {...(props as P)} />;
  }
  return Object.assign(ChunkComponent, { fetch });
}

type CodeViewComponentProps = CodeViewProps<undefined, undefined> & {
  ref?: Ref<CodeViewHandle<undefined, undefined>>;
};

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref != null) ref.current = value;
}

// pierre takes Ctrl+F from the browser wherever the focus is in a view, for a
// panel that searches that view alone. A block drawn whole is part of its page,
// and a reader who clicked in it once means the page; a view that scrolls draws
// the lines near its window alone, and the browser finds none of the others. So
// pierre's own shortcut is off, and `settling` opens the panel for the second.
const SEARCH = { disableShortcuts: true };

function isFind(event: KeyboardEvent): boolean {
  return (
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.shiftKey &&
    !event.altKey &&
    (isApplePlatform() ? event.metaKey : event.ctrlKey) &&
    (event.key.toLowerCase() === "f" || event.code === "KeyF")
  );
}

/** Whether the reader scrolls `root` itself to see the rest of it; a cut box only hides it. */
function scrollsDown(root: HTMLElement): boolean {
  return (
    root.scrollHeight > root.clientHeight + 1 &&
    /auto|scroll/.test(getComputedStyle(root).overflowY)
  );
}

/**
 * pierre's CodeView, laid out again whenever its content's height changes,
 * its find panel opened by Ctrl+F (⌘F) only in a box that scrolls.
 *
 * pierre measures each wrapped line at the width it is drawn at and keeps that height for lines
 * it stops drawing. It lays out again when its box or the items it draws change size, but not
 * when measuring those items moves others into its window. So when a box's width collapses and
 * comes back (a pane dragged shut, a headless screenshot that lays the page out at 1×1), the
 * lines it measured meanwhile are a character wide and hundreds of pixels tall. The items it
 * draws again measure back to size, but those their shrinking pulls into view stay undrawn, and
 * the drawn ones sit low in the box (UI-217).
 */
function settling(
  CodeView: ComponentType<CodeViewComponentProps>,
): ComponentType<CodeViewComponentProps> {
  return function SettlingCodeView({
    ref,
    containerRef,
    ...props
  }: CodeViewComponentProps) {
    const view = useRef<CodeViewHandle<undefined, undefined> | null>(null);
    const [root, setRoot] = useState<HTMLDivElement | null>(null);
    const viewRef = useCallback(
      (handle: CodeViewHandle<undefined, undefined> | null) => {
        view.current = handle;
        setRef(ref, handle);
      },
      [ref],
    );
    const rootRef = useCallback(
      (node: HTMLDivElement | null) => {
        setRoot(node);
        setRef(containerRef, node);
      },
      [containerRef],
    );
    useEffect(() => {
      if (root === null || typeof ResizeObserver === "undefined") return;
      // The root's children are what pierre sizes to the content: the root
      // itself is capped by the caller, and pierre already watches it.
      const observer = new ResizeObserver(() =>
        view.current?.getInstance()?.render(),
      );
      for (const child of root.children) observer.observe(child);
      return () => observer.disconnect();
    }, [root]);
    useEffect(() => {
      if (root === null) return;
      const onKeyDown = (event: KeyboardEvent) => {
        const handle = view.current;
        if (handle === null || !isFind(event) || !scrollsDown(root)) return;
        // Pressed again it is the browser's, for a reader who meant the page:
        // kept from the panel's field, which would take it.
        event.stopPropagation();
        if (handle.isSearchOpen()) return;
        event.preventDefault();
        handle.openSearch();
      };
      root.addEventListener("keydown", onKeyDown, true);
      return () => root.removeEventListener("keydown", onKeyDown, true);
    }, [root]);
    return <CodeView {...props} ref={viewRef} containerRef={rootRef} />;
  };
}

// @pierre/diffs is the heaviest dependency in the web bundle (T-24). Every
// value import goes through chunkComponent() here so the library lands in its
// own chunk, fetched the first time a code surface actually renders; the rest
// of the app must only use type imports. Each loader waits for loadPierre()
// too, so a palette's own syntax theme is registered before the first view.
const LazyCodeView = chunkComponent(() =>
  Promise.all([import("@pierre/diffs/react"), loadPierre()]).then(([m]) =>
    settling(m.CodeView as ComponentType<CodeViewComponentProps>),
  ),
);

/**
 * CodeView with its tokenizing moved into pierre's worker pool, started from
 * the factory a `CodeWorkerProvider` lends. pierre tokenizes the whole file
 * even when only a screenful of lines is drawn: 1 MiB of log held the tab for
 * 9.3 s on the main thread, 0.2 s with the worker. The lines show as plain
 * text at once, and their colours follow.
 */
const LazyWorkerCodeView = chunkComponent(() =>
  Promise.all([import("@pierre/diffs/react"), loadPierre()]).then(([m]) => {
    const CodeView = settling(
      m.CodeView as ComponentType<CodeViewComponentProps>,
    );
    // The pool keeps the theme it was created with and overrides each
    // view's own; a theme switch while it lives has to reach it here.
    function ThemeSync({ theme }: { theme: SyntaxTheme }) {
      const pool = m.useWorkerPool();
      useEffect(() => {
        pool?.setRenderOptions({ theme }).catch(() => {});
      }, [pool, theme]);
      return null;
    }
    function WorkerCodeView({
      workerFactory,
      ...props
    }: CodeViewComponentProps & { workerFactory: CodeWorkerFactory }) {
      const theme = useSyntaxTheme();
      const [poolOptions] = useState(() => ({
        workerFactory,
        // One file is open at a time; each worker loads its own highlighter.
        poolSize: 2,
      }));
      const [highlighterOptions] = useState(() => ({
        theme,
        preferredHighlighter: PIERRE_HIGHLIGHTER,
      }));
      return (
        <m.WorkerPoolContextProvider
          poolOptions={poolOptions}
          highlighterOptions={highlighterOptions}
        >
          <ThemeSync theme={theme} />
          <CodeView {...props} />
        </m.WorkerPoolContextProvider>
      );
    }
    return WorkerCodeView;
  }),
);

const LazyBoundedDiff = chunkComponent(() =>
  Promise.all([
    import("@pierre/diffs"),
    import("@pierre/diffs/react"),
    loadPierre(),
  ]).then(([pierre, react]) => boundedDiff(pierre, react)),
);

/** A diff with what stands in for it until pierre has drawn: `standIn`, given how the texts differ. */
function DrawnDiff({
  standIn,
  ...props
}: MultiFileDiffProps<undefined, undefined> & {
  standIn: (comparison: Comparison) => ReactNode;
}) {
  const before = props.oldFile?.contents ?? null;
  const after = props.newFile?.contents ?? null;
  const parsing = props.options?.parseDiffOptions;
  const comparison = useMemo(
    () => compare(before, after, parsing),
    [before, after, parsing],
  );
  const [waiting, setWaiting] = useState(true);
  const onDrawn = useCallback(() => setWaiting(false), []);
  return (
    <>
      {waiting && standIn(comparison)}
      <LazyBoundedDiff
        {...props}
        far={comparison.far}
        alike={comparison.path.every(({ kind }) => kind === "same")}
        waiting={waiting}
        onDrawn={onDrawn}
      />
    </>
  );
}

/**
 * pierre's `MultiFileDiff`, fetched in its own chunk the first time one
 * renders. It draws `fallback` until pierre has drawn rather than suspending,
 * so it needs no `<Suspense>` above it and a page's first render is not thrown
 * away waiting for it. By default that is the diff itself, uncoloured, row for
 * row as tall as pierre will draw it by these `options`.
 *
 * Two versions more than 2,000 lines removed and added apart are not compared:
 * the old text stands whole above the new, between what they open and close
 * with alike, under a line that says so. A comparison costs the square of what
 * changed, and without a bound it holds the tab for seconds.
 */
export function LazyMultiFileDiff({
  fallback,
  ...props
}: MultiFileDiffProps<undefined, undefined> & { fallback?: ReactNode }) {
  return (
    <DrawnDiff
      {...props}
      standIn={(comparison) =>
        fallback === undefined ? (
          <DiffStandIn
            oldFile={props.oldFile}
            newFile={props.newFile}
            options={props.options}
            comparison={comparison}
            {...(props.renderCustomHeader && { header: false })}
          />
        ) : (
          fallback
        )
      }
    />
  );
}

/**
 * A unified diff split into commits and their files, or null when the text is
 * not one. Strict on purpose: pierre's lenient mode skips a hunk whose counts
 * do not add up and carries on, so the reader would be shown a patch with a
 * change silently missing. Text before the first file — a commit message — is
 * no reason to refuse; a patch with no file in it is.
 */
export async function parsePatch(text: string): Promise<ParsedPatch[] | null> {
  const { parsePatchFiles } = await import("@pierre/diffs");
  try {
    const patches = parsePatchFiles(text, { throwOnError: true });
    return patches.some((patch) => patch.files.length > 0) ? patches : null;
  } catch {
    return null;
  }
}

export const PIERRE_THEME = DEFAULT_SYNTAX;

/**
 * "system" makes pierre inject no color-scheme pin of its own; the actual
 * scheme is forced from the outer tree by the `diffs-container` rules in
 * css/code-block.base.css, which follow the app theme (T-36). Options objects that
 * captured this value at module scope stay correct for the same reason.
 */
export const PIERRE_THEME_TYPE = "system" as const;

export type SyntaxTheme = { light: string; dark: string };

// Keyed by the pair, so every surface on the page hands pierre the same
// object identity across renders (props-stability guidance below).
const SYNTAX_THEMES = new Map<string, SyntaxTheme>();

/**
 * Syntax token colors for the theme on screen, a preview included (T-144),
 * as `syntaxSlots` picks them. Under "system" each slot is its own palette's,
 * because the light/dark choice is then made by CSS light-dark() inside the
 * shadow root rather than by a React render. A palette that carries its own
 * theme object has it registered with pierre under its name, and one that names
 * a theme of pierre's collection has that theme with its colours stepped to
 * 4.5:1 on the palette's blocks, a diff's changed lines and words included,
 * under a name made from both.
 */
export function useSyntaxTheme(): SyntaxTheme {
  const shown = useTheme();
  const slots = syntaxSlots(shown);
  const inks = syntaxInks(shown);
  const nameOf = (scheme: keyof SyntaxSlots) => {
    const syntax = slots[scheme];
    return typeof syntax === "object"
      ? ensureSyntaxTheme(syntax)
      : ensureHeldTheme(syntax, inks[scheme]);
  };
  const light = nameOf("light");
  const dark = nameOf("dark");
  const key = `${light}\0${dark}`;
  let cached = SYNTAX_THEMES.get(key);
  if (cached === undefined) {
    cached =
      light === PIERRE_THEME.light && dark === PIERRE_THEME.dark
        ? PIERRE_THEME
        : { light, dark };
    SYNTAX_THEMES.set(key, cached);
  }
  return cached;
}

/**
 * `useSyntaxTheme` for a pierre component an app imports and renders itself,
 * rather than through this package's blocks or `LazyMultiFileDiff`: null until
 * pierre has loaded here and every theme object picked is registered with it.
 * A palette's own theme object reaches pierre only through this package's
 * loader, and pierre handed its name before that draws nothing.
 */
export function usePierreSyntaxTheme(): SyntaxTheme | null {
  const theme = useSyntaxTheme();
  const [loaded, setLoaded] = useState(pierreLoaded);
  useEffect(() => {
    if (loaded) return;
    let live = true;
    loadPierre().then(
      () => {
        if (live) setLoaded(true);
      },
      // The app's own pierre import fails the same way, and says so there.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [loaded]);
  return loaded ? theme : null;
}

const BLOCK = partClass("code-block");
const BODY = partClass("code-block-body");
const COPY = partClass("code-block-copy");
const VIEW = partClass("code-block-view");
const PLAIN = partClass("code-block-plain");
const PLAIN_NUMBERS = partClass("code-block-plain-numbers");
const PLAIN_TEXT = partClass("code-block-plain-text");
const PLAIN_CODE = partClass("code-block-plain-code");

// A block per line carries the line's own hang. The newlines stay in the text
// between the blocks, so it copies and reads as written.
function wrappedLines(contents: string): ReactNode {
  const lines = contents.split("\n");
  return lines.map((line, index) => (
    <span
      // biome-ignore lint/suspicious/noArrayIndexKey: a line is its position
      key={index}
      // The last line has no newline to hold it open when it is empty.
      style={
        line === ""
          ? { ...wrapLineStyle(line), minHeight: "1lh" }
          : wrapLineStyle(line)
      }
    >
      <WrapMarker />
      {index < lines.length - 1 ? `${line}\n` : line}
    </span>
  ));
}

/**
 * The code, unhighlighted, drawn as pierre draws it: what every code surface
 * shows until pierre has drawn, and for good when it cannot. Anything else
 * jumps when the highlighting arrives (UI-227), so it is laid out as pierre
 * lays it out (css/code-block.base.css), hanging a wrapped line's continuation
 * rows as pierre does. A file's line numbers are as wide as its last one.
 */
export function PlainCodeFallback({
  contents,
  lineNumbers = false,
  total,
  className,
}: {
  contents: string;
  lineNumbers?: boolean;
  /** How many lines the file has, where `contents` is only its start. */
  total?: number;
  /** The view's own: it caps the height, around the margin as pierre's root does. */
  className?: string;
}) {
  const count = lineNumbers ? contents.split("\n").length : 0;
  return (
    <div className={className}>
      <div data-slot={slotOf("code-block-plain")} className={PLAIN}>
        {lineNumbers && (
          <pre
            data-slot={slotOf("code-block-plain-numbers")}
            aria-hidden
            className={PLAIN_NUMBERS}
            // pierre's stylesheet reads 3ch, which it then sets to the digits
            // of the file's last number, drawn or not.
            style={{
              minWidth: `var(--diffs-min-number-column-width, ${String(total ?? count).length}ch)`,
            }}
          >
            {Array.from({ length: count }, (_, index) => index + 1).join("\n")}
          </pre>
        )}
        <pre
          data-slot={slotOf("code-block-plain-text")}
          data-numbered={lineNumbers ? "" : undefined}
          className={PLAIN_TEXT}
          // The room under the last line is where a scroll bar goes, as it is
          // pierre's, so a line too long for the box makes it no taller.
          style={
            lineNumbers
              ? { height: `calc(${count} * 1lh + 0.5rem)` }
              : undefined
          }
        >
          <code
            data-slot={slotOf("code-block-plain-code")}
            className={PLAIN_CODE}
          >
            {lineNumbers ? contents : wrappedLines(contents)}
          </code>
        </pre>
      </div>
    </div>
  );
}

/** The code unhighlighted for good, on the block a view of it would stand on. */
function PlainView(props: ComponentProps<typeof PlainCodeFallback>) {
  return (
    <div data-slot={slotOf("code-block-view")} className={VIEW}>
      <PlainCodeFallback {...props} />
    </div>
  );
}

/** Parts whose look caps the height of the view they are on, at every `fit`. */
const CAPS = new Set<string>([
  cls("orz-code-block-box"),
  cls("orz-patch-view"),
]);

/**
 * Whether a view's classes cap its height: a part of this package's that does, or a caller's
 * `max-h-96` or `md:h-full`, which are Tailwind's.
 */
function capsHeight(className: string | undefined): boolean {
  if (className === undefined) return false;
  return (
    /(^|[\s:])(max-)?h-/.test(className) ||
    className.split(/\s+/).some((name) => CAPS.has(name))
  );
}

/**
 * What a code surface shows until pierre has drawn: the code unhighlighted,
 * in the box the view will take. A page may keep it for as long as the reader
 * stays away from the block, so it is as tall as the view and holds the text
 * find in page looks for.
 *
 * In a box that caps the height only the start of a long file is drawn: the
 * view virtualizes against that box, and laid out whole the stand-in costs
 * what that saves (45,000 lines made the page 744,814px tall). The classes
 * say whether a box does. Measuring it would first lay the page out with the
 * block short, and Firefox puts a reader who goes back to a page at their
 * place in that layout. A server writes the whole text, as its page may be all
 * the reader ever has.
 */
export function LoadingCodeFallback({
  contents,
  lineNumbers,
  className,
}: {
  contents: string;
  lineNumbers?: boolean;
  className?: string;
}) {
  const served = useServed();
  const cut = !served && capsHeight(className);
  const drawn = useMemo(() => {
    let end = -1;
    for (let line = 0; cut && line < STAND_IN_LINES; line++) {
      end = contents.indexOf("\n", end + 1);
      if (end === -1) break;
    }
    return end === -1 ? contents : contents.slice(0, end);
  }, [contents, cut]);
  const total = useMemo(
    () => (lineNumbers ? contents.split("\n").length : undefined),
    [contents, lineNumbers],
  );
  return (
    <PlainCodeFallback
      contents={drawn}
      lineNumbers={lineNumbers}
      total={total}
      className={className}
    />
  );
}

// Keyed by the div CodeView renders into, so the module-level onPostRender
// below can find which block a failed <diffs-container> belongs to. A WeakMap
// because the entry is only ever reachable through a live node.
const DEGRADE_HANDLERS = new WeakMap<Element, () => void>();
// Options are cached at module scope; readiness belongs to the mounted block,
// just like degradation, rather than to a closure in an options object.
const READY_HANDLERS = new WeakMap<Element, () => void>();

/**
 * pierre's own posture on a highlighter failure is to paint the exception
 * message and its JS stack into the shadow root and carry on, which puts a
 * stack trace where the reader expects code (T-177). An ErrorBoundary cannot
 * take that over: the failing render happens partly on an async path, where a
 * rethrow would only become an unhandled rejection and leave the block blank.
 * `emitPostRender` does run right after the error is painted, in the same
 * task, so spotting the wrapper here swaps in plain text before the next
 * paint — the stack never reaches the screen.
 */
function handlePostRender(container: HTMLElement): void {
  const shadow = container.shadowRoot;
  if (shadow?.querySelector("[data-error-wrapper]") != null) {
    for (
      let node: Element | null = container;
      node;
      node = node.parentElement
    ) {
      const degrade = DEGRADE_HANDLERS.get(node);
      if (degrade !== undefined) {
        degrade();
        return;
      }
    }
  }
  if (shadow != null) indentWrappedLines(shadow);
  if (shadow?.querySelector("[data-line]") != null) {
    for (
      let node: Element | null = container;
      node;
      node = node.parentElement
    ) {
      const ready = READY_HANDLERS.get(node);
      if (ready !== undefined) {
        ready();
        return;
      }
    }
  }
}

/**
 * `handlePostRender` for a patch, which has drawn as soon as one of its items has: a file that
 * is only renamed, or folded, is a header row with no line in it.
 */
function handlePatchPostRender(container: HTMLElement): void {
  handlePostRender(container);
  for (let node: Element | null = container; node; node = node.parentElement) {
    const ready = READY_HANDLERS.get(node);
    if (ready !== undefined) {
      ready();
      return;
    }
  }
}

const DRAWN_CONTAINERS = new WeakSet<HTMLElement>();

/**
 * An `onPostRender` handler for a pierre `File` or diff an app renders
 * itself, which redraws a container on its second mount. A ref detached and
 * reattached (StrictMode in dev, or a Suspense boundary above re-suspending)
 * cleans pierre's instance up and hands the same `diffs-container` to a new
 * one, which hydrates whatever the old one left there instead of rendering.
 * Left an empty `<pre>` before the highlighter loaded, it never renders at
 * all (UI-110); left plain lines while the shared highlighter was up but the
 * file's grammar was not, it takes them for highlighted output and never
 * starts that load, so the code stays uncoloured. A first mount costs nothing
 * extra. An app with a handler of its own calls this one from it.
 */
export function redrawOnRemount(
  container: HTMLElement,
  instance: { rerender: () => void },
  phase: PostRenderPhase,
): void {
  if (phase !== "mount") return;
  if (DRAWN_CONTAINERS.has(container)) instance.rerender();
  else DRAWN_CONTAINERS.add(container);
}

function handleFenceDiffPostRender(
  container: HTMLElement,
  instance: { rerender: () => void },
  phase: PostRenderPhase,
): void {
  if (phase === "unmount") return;
  redrawOnRemount(container, instance, phase);
  handlePostRender(container);
}

/**
 * pierre defaults to "shiki-js", which transpiles the TextMate grammars'
 * Oniguruma patterns into native RegExp through oniguruma-to-es. That
 * transpiler is a recursive-descent pass over patterns, and the TypeScript
 * grammar's giant lookaheads overflow SpiderMonkey's much shallower stack:
 * Firefox rendered `too much recursion` in place of every `ts` fence
 * (T-177). The wasm build is real Oniguruma and never runs that pass.
 *
 * pierre's highlighter is a module singleton whose engine is fixed by
 * whichever surface creates it first, so every options object in the app has
 * to name the same one — snippets, files, and the revision diff alike.
 */
export const PIERRE_HIGHLIGHTER = "shiki-wasm" as const;

// Module-scope per the library's props-stability guidance — now one object
// per theme rather than one overall, so a surface only re-renders when the
// theme it is rendered under actually changes.
const SNIPPET_OPTIONS = new Map<
  SyntaxTheme,
  CodeViewProps<undefined, undefined>["options"]
>();
const FILE_OPTIONS = new Map<
  SyntaxTheme,
  CodeViewProps<undefined, undefined>["options"]
>();
const FENCE_DIFF_OPTIONS = new Map<
  SyntaxTheme,
  MultiFileDiffProps<undefined, undefined>["options"]
>();

const PATCH_OPTIONS = new Map<
  SyntaxTheme,
  Map<number, CodeViewProps<undefined, undefined>["options"]>
>();

// theme.css's selected text, which stops at the shadow root: the custom
// properties cross it, the rule does not.
const SELECTION_CSS = `
::selection {
  background-color: var(--orz-selection);
  color: var(--orz-selection-foreground);
}
`;

// The only file items in a patch view are commit messages, and a message's
// line numbers count nothing the reader can use. pierre's own
// disableLineNumbers would take them off the diffs as well. A message is
// prose, so its rows wrap flush: the hang and ↳ that part a statement from its
// continuation would only break the left edge a reader's eye returns to.
const COMMIT_MESSAGE_CSS = `
[data-file] [data-gutter-buffer], [data-file] [data-column-number] {
  min-width: 0; padding: 0; border-right: 0;
}
[data-file] [data-column-number]::before { min-width: 0; }
[data-file] [data-line-number-content] { display: none; }
[data-file] [data-line] { min-height: 1lh; }
[data-file][data-overflow] [data-line] { text-indent: 0; }
[data-file][data-overflow] [data-line]::after { content: none; }
`;

/**
 * px; the header rows `PatchFiles` callers draw must be exactly
 * `var(--orz-patch-header-height)` tall, which is this with a pointer. The box they
 * hand it says so (css/patch-view.base.css): pierre reserves the height without
 * measuring, so PatchFiles reads it back off that.
 */
const PATCH_HEADER_HEIGHT = 36;
function patchOptions(
  theme: SyntaxTheme,
  headerHeight: number,
): CodeViewProps<undefined, undefined>["options"] {
  const byHeight = PATCH_OPTIONS.get(theme) ?? new Map();
  PATCH_OPTIONS.set(theme, byHeight);
  const cached = byHeight.get(headerHeight);
  if (cached) return cached;
  // The fence diff's look, with a header row per item: a patch is a list of
  // files, and the header is the only place each one is named.
  const options = {
    theme,
    themeType: PIERRE_THEME_TYPE,
    diffStyle: "unified",
    overflow: "wrap",
    preferredHighlighter: PIERRE_HIGHLIGHTER,
    parseDiffOptions: DIFF_LIBRARY,
    searchOptions: SEARCH,
    onPostRender: handlePatchPostRender,
    unsafeCSS:
      SELECTION_CSS + PIERRE_DIFF_CSS + COMMIT_MESSAGE_CSS + WRAP_INDENT_CSS,
    layout: { paddingTop: 0, paddingBottom: 0, gap: 8 },
    itemMetrics: { diffHeaderHeight: headerHeight },
    // Each item's header row stays pinned to the top of the box while the
    // item scrolls under it: halfway down a long file the reader still sees
    // which file it is, and the controls on its row.
    stickyHeaders: true,
  } as const;
  byHeight.set(headerHeight, options);
  return options;
}

function snippetOptions(
  theme: SyntaxTheme,
): CodeViewProps<undefined, undefined>["options"] {
  const cached = SNIPPET_OPTIONS.get(theme);
  if (cached) return cached;
  const options = {
    theme,
    themeType: PIERRE_THEME_TYPE,
    disableFileHeader: true,
    disableLineNumbers: true,
    overflow: "wrap",
    preferredHighlighter: PIERRE_HIGHLIGHTER,
    searchOptions: SEARCH,
    unsafeCSS: SELECTION_CSS + WRAP_INDENT_CSS,
    onPostRender: handlePostRender,
  } as const;
  SNIPPET_OPTIONS.set(theme, options);
  return options;
}

function fileOptions(
  theme: SyntaxTheme,
): CodeViewProps<undefined, undefined>["options"] {
  const cached = FILE_OPTIONS.get(theme);
  if (cached) return cached;
  const options = {
    theme,
    themeType: PIERRE_THEME_TYPE,
    disableFileHeader: true,
    preferredHighlighter: PIERRE_HIGHLIGHTER,
    searchOptions: SEARCH,
    unsafeCSS: SELECTION_CSS,
    onPostRender: handlePostRender,
  } as const;
  FILE_OPTIONS.set(theme, options);
  return options;
}

function fenceDiffOptions(
  theme: SyntaxTheme,
): MultiFileDiffProps<undefined, undefined>["options"] {
  const cached = FENCE_DIFF_OPTIONS.get(theme);
  if (cached) return cached;
  const options = {
    theme,
    themeType: PIERRE_THEME_TYPE,
    disableFileHeader: true,
    // Red above green, one column. pierre's default is `split`, which puts
    // the two sides in separate columns instead of next to each other.
    diffStyle: "unified",
    overflow: "wrap",
    preferredHighlighter: PIERRE_HIGHLIGHTER,
    unsafeCSS: SELECTION_CSS + WRAP_INDENT_CSS,
    // Off — pierre's default — unchanged context collapses to "N unmodified
    // lines" past a single line of it. That reads well in a whole file's
    // diff and badly in a fence the reader opened the document to read: a
    // 34-line block with one edited line came out as 10 rendered lines.
    expandUnchanged: true,
    onPostRender: handleFenceDiffPostRender,
  } as const;
  FENCE_DIFF_OPTIONS.set(theme, options);
  return options;
}

/**
 * Catches what the shadow-DOM check cannot: a CodeView that throws during
 * React's own render, and a pierre chunk that never arrives (offline). Both
 * land on the same plain text rather than on React's error screen.
 */
class CodeViewBoundary extends Component<
  { plain: () => ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("pierre CodeView failed; showing plain text", error);
  }

  render() {
    return this.state.failed ? this.props.plain() : this.props.children;
  }
}

// Fence tags that are language names rather than the file extensions
// pierre's filename inference knows.
const FENCE_TAG_EXTENSION: Record<string, string> = {
  python: "py",
  rust: "rs",
  typescript: "ts",
  javascript: "js",
  shell: "sh",
  golang: "go",
  ruby: "rb",
  csharp: "cs",
  kotlin: "kt",
  haskell: "hs",
  perl: "pl",
  powershell: "ps1",
  elixir: "ex",
  erlang: "erl",
  clojure: "clj",
  ocaml: "ml",
  plaintext: "txt",
  text: "txt",
};

/**
 * A synthetic filename whose extension carries the fence's language.
 * Passing the tag as `lang` instead would reject on unknown languages;
 * filename inference degrades to plain text.
 */
export function fenceFilename(tag: string | undefined): string {
  if (!tag) return "snippet.txt";
  return `snippet.${FENCE_TAG_EXTENSION[tag.toLowerCase()] ?? tag}`;
}

/**
 * A count that rises each time `value` changes. CodeView keeps the record it
 * holds under an item's id until the item comes with another `version`, so an
 * item whose content changed under the same id has to carry a new one, or the
 * view goes on drawing the old content.
 */
function useGeneration(value: unknown): number {
  const last = useRef({ value, generation: 0 });
  if (!Object.is(last.current.value, value)) {
    last.current = { value, generation: last.current.generation + 1 };
  }
  return last.current.generation;
}

/**
 * Runs `then` once pierre has drawn the whole of a view it has drawn the first
 * lines of. Its first pass draws a dozen lines in a box as tall as it guesses,
 * a long line counted as one row; the pass a frame later draws the rest and
 * measures them. Shown between the two, a block of 1,200 wrapped lines was
 * half its height for a frame.
 */
function settled(then: () => void): void {
  requestAnimationFrame(() => requestAnimationFrame(then));
}

/**
 * `contents` drawn by pierre's CodeView once the block is near the window, and
 * its stand-in until then: mounting a view costs the page's layout a few times
 * over, which a document of a hundred blocks paid for every one of them as it
 * opened, wherever the reader was.
 */
function NearCodeView({
  filename,
  contents,
  lineNumbers,
  plain,
  offThread,
  eager,
  className,
  onFail,
}: {
  filename: string;
  contents: string;
  lineNumbers: boolean;
  plain: boolean;
  offThread: boolean;
  eager: boolean;
  className?: string;
  /** Called when pierre has painted an error in place of the code. */
  onFail: () => void;
}) {
  const generation = useGeneration(contents);
  const items = useMemo(
    () => [
      {
        id: filename,
        type: "file" as const,
        version: generation * 2 + (plain ? 1 : 0),
        file: plain
          ? { name: filename, contents, lang: "text" as const }
          : { name: filename, contents },
      },
    ],
    [filename, contents, plain, generation],
  );
  const syntaxTheme = useSyntaxTheme();
  const options = useMemo(
    () =>
      lineNumbers ? fileOptions(syntaxTheme) : snippetOptions(syntaxTheme),
    [lineNumbers, syntaxTheme],
  );
  const workerFactory = useCodeWorkerFactory();
  // Plain text has nothing to tokenize, so no worker to start for it.
  const inWorker = offThread && !plain && workerFactory !== null;
  const [ready, setReady] = useState(false);
  const { ref: nearRef, near, onceFree } = useNear(eager);
  // Fetched before the reader is near, so only the drawing is left by then.
  if (!near) (inWorker ? LazyWorkerCodeView : LazyCodeView).fetch();
  // CodeView keeps the containerRef it was handed at mount, so the registered
  // handler reads the callback off a ref rather than closing over the prop.
  const fail = useRef(onFail);
  fail.current = onFail;
  const containerRef = useCallback(
    (node: HTMLDivElement | null) => {
      // Unmount hands us null; the WeakMap entry dies with the node anyway.
      if (node === null) return;
      DEGRADE_HANDLERS.set(node, () => fail.current());
      READY_HANDLERS.set(node, () => {
        READY_HANDLERS.delete(node);
        settled(() => onceFree(() => setReady(true)));
      });
    },
    [onceFree],
  );
  return (
    <div ref={nearRef} data-slot={slotOf("code-block-view")} className={VIEW}>
      {!ready && (
        <LoadingCodeFallback
          contents={contents}
          lineNumbers={lineNumbers}
          className={className}
        />
      )}
      {near && (
        <div style={ready ? undefined : MOUNTING}>
          {inWorker ? (
            <LazyWorkerCodeView
              items={items}
              options={options}
              className={className}
              containerRef={containerRef}
              workerFactory={workerFactory}
            />
          ) : (
            <LazyCodeView
              items={items}
              options={options}
              className={className}
              containerRef={containerRef}
            />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Read-only code rendering through pierre CodeView: syntax highlighting
 * from the filename, dark/light theme in step with the revision diffs.
 * Until the block nears the window and pierre has drawn it, the same text
 * shows unhighlighted, laid out as pierre lays it out, so it stays readable
 * through both chunk loading and highlighter startup and nothing moves when
 * the colours arrive.
 *
 * pierre's virtualization scaffold declares `contain: inline-size`, so this
 * block contributes 0px to an ancestor's intrinsic width: in a content-sized
 * column (horizontal flex item, table cell, `max-content`) the code wraps at
 * the width of the prose beside it — 30 lines came out 5416px tall in a 109px
 * column, and a fence with no prose left the column 0px wide (T-287). Any such
 * column has to be made to fill its row.
 */
export function CodeBlock({
  filename,
  contents,
  lineNumbers = false,
  plain = false,
  offThread = false,
  eager = false,
  copy = true,
  className,
}: {
  filename: string;
  contents: string;
  /**
   * Line numbers suit whole files; snippets read better without. With them a
   * long line scrolls sideways; without, it wraps, each row it wraps onto
   * starting past the line's own indentation behind a faint ↳. A newline at
   * the end ends the last line rather than starting an empty one, so a file
   * is numbered as many lines as it has.
   */
  lineNumbers?: boolean;
  /**
   * A Copy button at the block's top right, in a column of its own so it never
   * covers a line. Turn it off where the surface around the block already has one.
   */
  copy?: boolean;
  /**
   * No highlighting. Tokenizing is what costs: virtualized lines spare the
   * DOM, but pierre tokenizes the whole file regardless, 11 s for 1 MiB of
   * log where plain text took 0.16 s.
   */
  plain?: boolean;
  /**
   * Tokenize in pierre's worker pool, when a `CodeWorkerProvider` lends one.
   * Two costs move off the main thread: compiling a language's grammar, which
   * the first block in that language pays however short it is (520 ms for
   * TypeScript at 4x CPU throttling), and tokenizing a long file. For the
   * second, cap the height with `className` too: uncapped, laying out every
   * line of 1 MiB still held the main thread for 2.2 s.
   */
  offThread?: boolean;
  /**
   * Draw it as it mounts. By default a block is its plain text, at its full
   * height, until it is about to scroll into view, since each one drawn costs
   * the page's opening. For a page that is captured or printed whole and needs
   * every block in its colours.
   */
  eager?: boolean;
  /**
   * Caps the height for a long file: CodeView virtualizes against its box.
   * Tailwind's `max-h-*` or `h-*`, which tell the block that it is capped.
   */
  className?: string;
}) {
  // What is drawn: the text without the newline that ends its last line.
  // Copy still takes the text as it is.
  const shown = contents.replace(/\r?\n$/, "");
  const [degraded, setDegraded] = useState(false);
  const warned = useRef(false);
  // Highlighting fails per grammar rather than per input, so a block that has
  // gone plain stays plain: re-arming it would only repeat the same failure.
  // An empty one has nothing for pierre to draw, which never says it has.
  const plainView = () => (
    <PlainView
      contents={shown}
      lineNumbers={lineNumbers}
      className={className}
    />
  );
  const block =
    degraded || shown === "" ? (
      plainView()
    ) : (
      <CodeViewBoundary plain={plainView}>
        <NearCodeView
          filename={filename}
          contents={shown}
          lineNumbers={lineNumbers}
          plain={plain}
          offThread={offThread}
          eager={eager}
          className={className}
          onFail={() => {
            if (!warned.current) {
              warned.current = true;
              console.warn(
                `syntax highlighting failed for ${filename}; showing plain text`,
              );
            }
            setDegraded(true);
          }}
        />
      </CodeViewBoundary>
    );
  if (!copy) return block;
  // On touch Copy keeps the rest of its hit area inside the block, for
  // whatever frame the block is set in, which may clip.
  return (
    <div data-slot={slotOf("code-block")} className={BLOCK}>
      <div data-slot={slotOf("code-block-body")} className={BODY}>
        {block}
      </div>
      <CopyButton text={contents} size="sm" className={COPY} />
    </div>
  );
}

function FenceDiff({
  filename,
  before,
  after,
}: {
  filename: string;
  before: string;
  after: string;
}) {
  const syntaxTheme = useSyntaxTheme();
  const options = useMemo(() => fenceDiffOptions(syntaxTheme), [syntaxTheme]);
  // A fence body carries no trailing newline, and pierre answers a last line
  // that takes part in a change by drawing "No newline at end of file" —
  // true of the string it was handed, meaningless to a reader of the document.
  const oldFile = useMemo(
    () => ({ name: filename, contents: `${before}\n` }),
    [filename, before],
  );
  const newFile = useMemo(
    () => ({ name: filename, contents: `${after}\n` }),
    [filename, after],
  );
  const [degraded, setDegraded] = useState(false);
  const filenameRef = useRef(filename);
  filenameRef.current = filename;
  const warned = useRef(false);
  // MultiFileDiff takes no containerRef, so the handler goes on a wrapper of
  // our own; `handlePostRender` walks up from the failing container to find it.
  const containerRef = useCallback((node: HTMLDivElement | null) => {
    if (node === null) return;
    DEGRADE_HANDLERS.set(node, () => {
      if (!warned.current) {
        warned.current = true;
        console.warn(
          `syntax highlighting failed for ${filenameRef.current}; showing plain text`,
        );
      }
      setDegraded(true);
    });
    // A warm pierre cache can synchronously render and emitPostRender from
    // the child's ref before this parent ref registers its handlers. Replay
    // any state already present in the shadow root so that signal is not lost.
    for (const container of node.querySelectorAll<HTMLElement>(
      "diffs-container",
    )) {
      handlePostRender(container);
    }
  }, []);
  const standIn = (comparison: Comparison) => (
    <DiffStandIn
      oldFile={oldFile}
      newFile={newFile}
      options={options}
      comparison={comparison}
      hang
    />
  );
  // For good, so nothing moves and the reader keeps both versions.
  const plain = () => (
    <div data-slot={slotOf("code-block-view")} className={VIEW}>
      {standIn(compare(oldFile.contents, newFile.contents))}
    </div>
  );
  if (degraded) return plain();
  return (
    <CodeViewBoundary plain={plain}>
      <div
        ref={containerRef}
        data-slot={slotOf("code-block-view")}
        className={VIEW}
      >
        <DrawnDiff
          oldFile={oldFile}
          newFile={newFile}
          options={options}
          standIn={standIn}
        />
      </div>
    </CodeViewBoundary>
  );
}

/**
 * One code block shown as the line-level diff between two versions of it:
 * red for the lines the baseline had, green for the ones that replaced them
 * (T-343). Versions too far apart are shown one after the other, as
 * `LazyMultiFileDiff` shows them.
 *
 * Nothing is injected into the code. pierre is handed both bodies as plain
 * strings and does its own diffing, highlighting and theming, so T-31's
 * constraint — a mark reaching inside a fence deletes the code it wraps — is
 * never engaged.
 */
export function CodeDiffBlock({
  filename,
  before,
  after,
}: {
  filename: string;
  before: string;
  after: string;
}) {
  // Identical sides produce zero hunks, and a hunkless diff with no file
  // header renders nothing at all — the block would vanish from the page.
  // Branching here rather than inside `FenceDiff` also keeps every hook in
  // both shapes unconditional.
  if (before === after) {
    return <CodeBlock filename={filename} contents={after} />;
  }
  return <FenceDiff filename={filename} before={before} after={after} />;
}

/** The CodeView item id of a patch's `index`-th file, counted across commits. */
export function patchFileId(index: number): string {
  return `file-${index}`;
}

/** The CodeView item id of a commit's message, counted across the patch. */
export function patchCommitId(index: number): string {
  return `commit-${index}`;
}

/**
 * A parsed patch in one virtualized CodeView: per commit, its message, then
 * one diff per file.
 *
 * `className` must cap the height. CodeView virtualizes against its own box,
 * so an uncapped one grows to the whole patch and lays every line out: a
 * 1 MB, 116-file patch froze the tab for 15 s in one task that way, against
 * under 0.3 s capped.
 *
 * A highlighter failure takes the whole patch back to its plain text rather
 * than one file: the grammar that failed is likely shared by its neighbours.
 */
export function PatchFiles({
  patches,
  messages,
  text,
  standIn,
  className,
  viewRef,
  collapsedFiles,
  renderHeader,
  eager = false,
}: {
  /** Null until the patch is parsed, while `standIn` shows. */
  patches: ParsedPatch[] | null;
  /**
   * Each patch's commit message, index for index with `patches`, drawn as an
   * item of its own above its files: an empty one is only its header row, and
   * null gets no item at all.
   */
  messages: (string | null)[];
  /** The patch as written, for the plain-text fallback. */
  text: string;
  /**
   * Shows until the diffs are drawn, which is not before the reader is near:
   * as tall as they will be, given `className`.
   */
  standIn?: ReactNode;
  className: string;
  /** For scrolling to an item by `patchFileId`. */
  viewRef?: Ref<CodeViewHandle<undefined, undefined>>;
  /** Files, by position across the patch, drawn as their header row only. */
  collapsedFiles?: ReadonlySet<number>;
  /**
   * Every item's header row, `var(--orz-patch-header-height)` tall: pierre
   * reserves that height for it without measuring.
   */
  renderHeader: (item: CodeViewItem<undefined>) => ReactNode;
  /** Draw them as they mount, wherever the reader is; see `CodeBlock`'s. */
  eager?: boolean;
}) {
  const syntaxTheme = useSyntaxTheme();
  const [headerHeight, setHeaderHeight] = useState(PATCH_HEADER_HEIGHT);
  const options = useMemo(
    () => patchOptions(syntaxTheme, headerHeight),
    [syntaxTheme, headerHeight],
  );
  // One count per input rather than one for the whole list, so folding a
  // file changes that file's version alone and the rest keep their layout.
  const patchGeneration = useGeneration(patches);
  const messageGeneration = useGeneration(messages);
  const items = useMemo(() => {
    let position = 0;
    return (patches ?? []).flatMap(
      (patch, index): CodeViewItem<undefined>[] => {
        const files = patch.files.map((fileDiff): CodeViewItem<undefined> => {
          const collapsed = collapsedFiles?.has(position) ?? false;
          return {
            id: patchFileId(position++),
            type: "diff",
            fileDiff,
            collapsed,
            version: patchGeneration * 2 + (collapsed ? 0 : 1),
          };
        });
        const message = messages[index];
        if (message == null) return files;
        return [
          {
            id: patchCommitId(index),
            type: "file",
            collapsed: message === "",
            version: messageGeneration,
            file: {
              name: patchCommitId(index),
              contents: message,
              lang: "text",
            },
          },
          ...files,
        ];
      },
    );
  }, [patches, messages, collapsedFiles, patchGeneration, messageGeneration]);
  const [degraded, setDegraded] = useState(false);
  const warned = useRef(false);
  const [ready, setReady] = useState(false);
  const { ref: nearRef, near, onceFree } = useNear(eager);
  if (!near) LazyCodeView.fetch();
  const unlistenPointer = useRef<(() => void) | null>(null);
  const containerRef = useCallback(
    (node: HTMLDivElement | null) => {
      // settling() and pierre pass this ref on and drop a cleanup it returns,
      // so the listener goes here, when the node is replaced or gone (null):
      // it holds the node, and with it the whole diff DOM.
      unlistenPointer.current?.();
      unlistenPointer.current = null;
      if (node === null) return;
      DEGRADE_HANDLERS.set(node, () => {
        if (!warned.current) {
          warned.current = true;
          console.warn(
            "syntax highlighting failed for a patch; showing plain text",
          );
        }
        setDegraded(true);
      });
      READY_HANDLERS.set(node, () => {
        READY_HANDLERS.delete(node);
        settled(() => onceFree(() => setReady(true)));
      });
      const readHeader = () =>
        setHeaderHeight(
          Number.parseFloat(
            getComputedStyle(node).getPropertyValue(
              "--orz-patch-header-height",
            ),
          ) || PATCH_HEADER_HEIGHT,
        );
      readHeader();
      const pointer = window.matchMedia?.("(pointer: coarse)");
      if (pointer == null) return;
      pointer.addEventListener("change", readHeader);
      unlistenPointer.current = () =>
        pointer.removeEventListener("change", readHeader);
    },
    [onceFree],
  );
  const plainView = () => <PlainView contents={text} className={className} />;
  if (degraded) return plainView();
  return (
    <CodeViewBoundary plain={plainView}>
      <div ref={nearRef} data-slot={slotOf("code-block-view")} className={VIEW}>
        {!ready && standIn}
        {near && patches !== null && (
          <div style={ready ? undefined : MOUNTING}>
            <LazyCodeView
              ref={viewRef}
              items={items}
              options={options}
              className={className}
              containerRef={containerRef}
              renderCustomHeader={renderHeader}
            />
          </div>
        )}
      </div>
    </CodeViewBoundary>
  );
}
