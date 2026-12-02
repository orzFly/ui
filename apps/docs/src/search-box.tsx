import {
  type CompletionValue,
  diagnoseQuery,
  parseQuery,
  recognizeCommandLine,
} from "@orz/query";
import { Kbd } from "@orz/ui/components/kbd";
import {
  type OptionProps,
  QueryBox,
  type QuerySubmission,
  type RowSource,
  type ValueRowContent,
} from "@orz/ui/components/query-box";
import {
  highlightCommand,
  highlightQuery,
} from "@orz/ui/components/query-highlight";
import { ThemeSwatch } from "@orz/ui/components/theme-menu";
import { useQueryHistory } from "@orz/ui/hooks/use-query-history";
import { isPlainClick } from "@orz/ui/lib/link";
import { isApplePlatform } from "@orz/ui/lib/platform";
import { cn, mergeRefs } from "@orz/ui/lib/utils";
import { useStyle, useTheme } from "@orz/ui/theme";
import {
  BookOpenIcon,
  CheckIcon,
  FileTextIcon,
  LayoutPanelLeftIcon,
  type LucideIcon,
  SearchIcon,
  SquareSlashIcon,
} from "lucide-react";
import {
  type ReactNode,
  type Ref,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toast } from "sonner";
import { useHydrated } from "./hydrated.tsx";
import {
  matchPages,
  type PageEntry,
  readQuery,
  searchSchema,
} from "./page-match.ts";
import { nav, pages } from "./pages.ts";
import { BASE, useRouter } from "./router.tsx";
import { hrefOf, pagesIn, trail } from "./routes.ts";
import {
  type ExcerptPart,
  hitsFor,
  loadPagefind,
  useSearch,
} from "./search.ts";
import { useShortcutsEnabled } from "./shortcuts.ts";
import {
  isCurrent,
  runSiteCommand,
  type SiteCommand,
  type SiteState,
  siteCommands,
  siteExamples,
  siteProviders,
  summaryOf,
} from "./site-commands.ts";
import { setSizes, useSizes } from "./site-sizes.ts";

/** The nav's top-level directories, which `in:` names. */
const SECTIONS = nav.children.map((node) => node.route.split("/")[1] ?? "");
const SCHEMA = searchSchema(SECTIONS);

/**
 * Every page but the home page, in the nav's reading order, then those the
 * nav leaves out (Settings), which a title still finds.
 */
const PAGES: PageEntry[] = (() => {
  const order = pagesIn(nav).map((node) => node.route);
  const rank = (route: string) => {
    const at = order.indexOf(route);
    return at < 0 ? order.length : at;
  };
  return pages
    .filter(({ route }) => route !== "/")
    .sort((a, b) => rank(a.route) - rank(b.route))
    .map(({ route, meta }) => ({
      route,
      title: meta.title,
      where: whereOf(route),
      section: route.split("/")[1] ?? "",
    }));
})();

/** A page's place in the nav, past Home and short of the page itself. */
function whereOf(route: string): string {
  return trail(nav, route)
    .slice(1, -1)
    .map((node) => node.title)
    .join(" · ");
}

const MAX_PAGES = 5;
const MAX_TEXT = 4;
/** History and examples together in an empty box. */
const MAX_EMPTY = 4;

const SECTION_ICON: Record<string, LucideIcon> = {
  guidelines: BookOpenIcon,
  demos: LayoutPanelLeftIcon,
};

const ICON = "size-3.5 shrink-0 text-muted-foreground";

/** What the panel says for an `in:` that names no section. */
function sectionMistake(typed: string, suggestion: string | null): string {
  const near = suggestion === null ? "" : ` Did you mean “${suggestion}”?`;
  return `“${typed}” is not one of ${SECTIONS.join(", ")}.${near}`;
}

/** A row of the panel the site draws itself. */
type Row =
  | { kind: "page"; page: PageEntry }
  | {
      kind: "text";
      route: string;
      hash: string;
      title: string;
      /** `› Sizes`, the heading it matched under, or the page's place. */
      where: string;
      excerpt: ExcerptPart[];
    }
  | { kind: "example"; line: string; hint: string };

function Excerpt({ parts }: { parts: ExcerptPart[] }) {
  return parts.map((part, i) =>
    part.match ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: an excerpt's parts never reorder.
      <mark key={i} className="bg-transparent font-medium text-foreground">
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}

/** Whether the device's own pointer is coarse; false on the server. */
function useCoarsePointer(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia?.("(pointer: coarse)");
      list?.addEventListener("change", onChange);
      return () => list?.removeEventListener("change", onChange);
    },
    () => window.matchMedia?.("(pointer: coarse)").matches ?? false,
    () => false,
  );
}

/** How the site looks now, as the commands read and change it. */
function useSiteState(): SiteState {
  const theme = useTheme();
  const style = useStyle();
  const sizes = useSizes();
  return {
    pref: theme.pref,
    themes: theme.themes,
    styles: style.styles,
    style: style.committed,
    sizes,
    setPref: theme.setPref,
    setStyle: style.setStyle,
    setSizes,
  };
}

/** The words that searched, taken from a row they found, where they go. */
type Go = { route: string; hash: string };

/**
 * Everything both boxes share: the rows, what Enter and a pick do, the
 * commands and the history. `onDone` closes what holds the box once a
 * pick has gone somewhere or a command has run.
 */
function useSiteSearch(onDone: (ran: "went" | "ran") => void) {
  const [value, setValue] = useState("");
  const { navigate } = useRouter();
  const state = useSiteState();
  const coarse = useCoarsePointer();
  const history = useQueryHistory({
    storageKey: "orz-docs-search",
    scope: "site",
  });
  // Built against the look of the moment, so each says its current value.
  const commands = siteCommands(state);
  const providers = siteProviders(state);

  const typed = value.trim();
  const command = typed.startsWith("/");
  const { words, sections } = readQuery(command ? "" : value);
  const section = sections.length === 1 ? sections[0] : undefined;
  const diagnostic = command
    ? undefined
    : diagnoseQuery(SCHEMA, parseQuery(SCHEMA, value))[0];
  const search = useSearch(
    diagnostic === undefined ? words.join(" ") : "",
    section,
  );

  const found = command ? [] : matchPages(PAGES, value).slice(0, MAX_PAGES);
  const listed = new Set(found.map((page) => page.route));
  const texts =
    words.length === 0 || diagnostic !== undefined
      ? []
      : search.hits
          .filter((hit) => !listed.has(hit.route))
          .slice(0, MAX_TEXT)
          .map((hit): Row => {
            const at = hit.sections[0];
            return {
              kind: "text",
              route: hit.route,
              hash: at?.hash ?? "",
              title: hit.title,
              where: at ? `› ${at.title}` : whereOf(hit.route),
              excerpt: at?.excerpt ?? hit.excerpt,
            };
          });
  const known = new Set(history.entries.map((entry) => entry.q.toLowerCase()));
  const examples: Row[] =
    typed === ""
      ? siteExamples(state, coarse)
          .filter((example) => !known.has(example.line.toLowerCase()))
          .slice(0, Math.max(0, MAX_EMPTY - history.entries.length))
          .map((example) => ({ kind: "example", ...example }))
      : [];

  /** Leaves for `to`, keeping the words that found it. */
  const go = (to: Go, words: string) => {
    history.record(words);
    navigate(to.route, to.hash);
    setValue("");
    onDone("went");
  };

  /** Runs a command, says so with an undo, and keeps its line. */
  const run = (compiled: SiteCommand, line: string) => {
    const summary = summaryOf(compiled, state);
    const undo = runSiteCommand(compiled, state);
    toast(summary, { action: { label: "Undo", onClick: undo } });
    history.record(line);
    onDone("ran");
  };

  /** Where Enter goes with nothing highlighted: the first page, else the first passage. */
  const first = (): Go | undefined => {
    const page = found[0];
    if (page !== undefined) return { route: page.route, hash: "" };
    const text = texts[0];
    return text?.kind === "text"
      ? { route: text.route, hash: text.hash }
      : undefined;
  };

  /** Where a query not typed here goes: a past one, an example's. */
  const firstFor = async (query: string): Promise<Go | undefined> => {
    const page = matchPages(PAGES, query)[0];
    if (page !== undefined) return { route: page.route, hash: "" };
    const { words, sections } = readQuery(query);
    if (words.length === 0) return undefined;
    const hits = await hitsFor(
      await loadPagefind(),
      words.join(" "),
      sections.length === 1 ? sections[0] : undefined,
    );
    const hit = hits[0];
    return hit && { route: hit.route, hash: hit.sections[0]?.hash ?? "" };
  };

  /** A query not typed here: run its command, or go where it finds; false for neither. */
  const take = (query: string): unknown => {
    if (query.startsWith("/")) {
      const compiled = recognizeCommandLine(
        query,
        commands,
        providers,
      )?.compiled;
      if (compiled == null) return false;
      run(compiled, query);
      return undefined;
    }
    // Shown in the box while it looks, and the panel's words if nothing is found.
    setValue(query);
    return firstFor(query).then((to) => to && go(to, query));
  };

  const onSubmit = (query: string, submission: QuerySubmission<Row>) => {
    if (submission.from === "row") {
      const { row } = submission;
      if (row.kind === "example") return take(row.line);
      if (row.kind === "page")
        return go({ route: row.page.route, hash: "" }, query);
      return go({ route: row.route, hash: row.hash }, query);
    }
    if (submission.from === "history") return take(query);
    const to = first();
    if (to === undefined) return false;
    go(to, query);
  };

  const status: ReactNode =
    typed === "" || command
      ? undefined
      : diagnostic !== undefined
        ? sectionMistake(diagnostic.value, diagnostic.suggestion)
        : search.status === "error"
          ? "Search is unavailable right now."
          : found.length + texts.length > 0
            ? undefined
            : search.status === "loading" || search.status === "idle"
              ? words.length === 0
                ? undefined
                : "Searching…"
              : `Nothing matches “${typed}”.`;

  /**
   * A row that goes somewhere: a link, whose plain click the box takes. A
   * new tab or window is the browser's, and `words` still searched.
   */
  const link = (
    to: Go,
    option: OptionProps & Record<string, unknown>,
    children: ReactNode,
    words = typed,
  ) => (
    <a
      {...option}
      href={hrefOf(to.route, BASE) + to.hash}
      onClick={(event) => {
        if (!isPlainClick(event)) {
          history.record(words);
          return;
        }
        event.preventDefault();
        option.onClick();
      }}
      onAuxClick={(event) => {
        if (event.button === 1) history.record(words);
      }}
    >
      {children}
    </a>
  );

  const render = (row: Row, option: OptionProps): ReactNode => {
    if (row.kind === "page") {
      const Icon = SECTION_ICON[row.page.section] ?? FileTextIcon;
      return link(
        { route: row.page.route, hash: "" },
        option,
        <>
          <Icon aria-hidden className={ICON} />
          <span className="shrink-0">{row.page.title}</span>
          <span className="min-w-0 truncate text-muted-foreground text-ui-sm">
            {row.page.where}
          </span>
        </>,
      );
    }
    if (row.kind === "text") {
      const excerpt = `${option.id}-excerpt`;
      return link(
        { route: row.route, hash: row.hash },
        {
          ...option,
          // Its icon stands by the title, over two lines of excerpt.
          className: cn(option.className, "items-start"),
          // Named by where it goes; the excerpt is read after, as more.
          "aria-label": `${row.title} ${row.where}`,
          "aria-describedby": excerpt,
        },
        <>
          <FileTextIcon aria-hidden className={cn(ICON, "mt-0.5")} />
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="flex min-w-0 items-baseline gap-2">
              <span className="shrink-0">{row.title}</span>
              <span className="min-w-0 truncate text-muted-foreground text-ui-sm">
                {row.where}
              </span>
            </span>
            <span
              id={excerpt}
              className="line-clamp-2 text-muted-foreground text-ui-sm"
            >
              <Excerpt parts={row.excerpt} />
            </span>
          </span>
        </>,
      );
    }
    const command = row.line.startsWith("/");
    const Icon = command ? SquareSlashIcon : SearchIcon;
    const content = (
      <>
        <Icon aria-hidden className={ICON} />
        <span className="min-w-0 flex-1 truncate">
          {highlightCommand(row.line, commands, providers) ??
            highlightQuery(row.line, parseQuery(SCHEMA, row.line), SCHEMA)}
        </span>
        <span className="shrink-0 text-muted-foreground text-ui-sm">
          {row.hint}
        </span>
      </>
    );
    // An example that finds a page by its title goes there: a link.
    const page = command ? undefined : matchPages(PAGES, row.line)[0];
    return page === undefined ? (
      <div {...option}>{content}</div>
    ) : (
      link({ route: page.route, hash: "" }, option, content, row.line)
    );
  };

  const key = (row: Row) =>
    row.kind === "page"
      ? row.page.route
      : row.kind === "text"
        ? row.route + row.hash
        : row.line;
  const sources: RowSource<Row>[] = [
    {
      id: "pages",
      label: "Pages",
      matched: found.length > 0,
      rows: found.map((page) => ({ kind: "page", page })),
      key,
      render,
    },
    {
      id: "text",
      label: "In the text",
      matched: texts.length > 0,
      rows: texts,
      key,
      render,
    },
    {
      id: "examples",
      matched: false,
      rows: examples,
      key,
      render,
      apply: (row) =>
        row.kind === "example"
          ? { value: row.line, caret: row.line.length }
          : null,
    },
  ];

  /** A theme value as the theme menu draws it; the value in use, checked. */
  const renderValue = ({
    option,
    key: command,
  }: CompletionValue): ValueRowContent | undefined => {
    const theme =
      command === "theme"
        ? state.themes.find((t) => t.id === option.value)
        : undefined;
    const current = isCurrent(command, option.value, state);
    if (theme === undefined && !current) return undefined;
    return {
      ...(theme === undefined
        ? {}
        : { leading: <ThemeSwatch theme={theme} /> }),
      ...(current
        ? { trailing: <CheckIcon role="img" aria-label="current" /> }
        : {}),
    };
  };

  return {
    value,
    setValue,
    box: {
      schema: SCHEMA,
      providers,
      value,
      onValueChange: setValue,
      onSubmit,
      sources,
      history,
      historyLabel: "Recent",
      commands,
      commandsLabel: "Commands",
      onCommand: run,
      renderValue,
      status,
      countLabel: (n: number) => (n === 1 ? "1 result" : `${n} results`),
      highlightFirst: true,
      limit: 20,
      leading: <SearchIcon />,
    },
  };
}

const INPUT = {
  "aria-label": "Search the docs or run a command",
  placeholder: "Search",
  spellCheck: false,
};

/** The key that reaches the box: `/` while character keys are on, else ⌘K or Ctrl K. */
function useShortcutKey(): string | null {
  const slash = useShortcutsEnabled();
  const hydrated = useHydrated();
  // The platform is the browser's to say; the prerendered page knows only `/`.
  if (slash) return "/";
  if (!hydrated) return null;
  return isApplePlatform() ? "⌘K" : "Ctrl K";
}

/** The top bar's box: its panel grows back from its right edge. */
export function SearchBox({
  inputRef,
  className,
}: {
  inputRef: Ref<HTMLInputElement>;
  className?: string;
}) {
  const own = useRef<HTMLInputElement>(null);
  // One callback for the box's life: a new one each render would detach and
  // reattach the input on every keystroke.
  const refs = useMemo(() => mergeRefs(own, inputRef), [inputRef]);
  const site = useSiteSearch((ran) => {
    // A command leaves the reader in the box; a page leaves the box.
    if (ran === "went") own.current?.blur();
  });
  const key = useShortcutKey();
  return (
    <div className={cn("relative", className)}>
      <QueryBox
        {...site.box}
        listAlign="end"
        panelClassName="w-[30rem]"
        onEscape={() => own.current?.blur()}
        inputProps={{ ...INPUT, ref: refs }}
      />
      {key !== null && site.value === "" && (
        <Kbd className="pointer-events-none absolute top-sunken-centre right-2 -translate-y-1/2">
          {key}
        </Kbd>
      )}
    </div>
  );
}

/**
 * The phone nav's box, heading the sheet. Its panel sets in the flow below
 * it: while the box is empty, the history and the examples stand over the
 * nav; once it holds a query, the panel takes the nav's place.
 */
export function SheetSearch({
  inputRef,
  onPick,
  children,
}: {
  inputRef: Ref<HTMLInputElement>;
  onPick: () => void;
  children: ReactNode;
}) {
  const site = useSiteSearch(() => onPick());
  return (
    <>
      <QueryBox
        {...site.box}
        panel="inline"
        className="mx-1 mt-2"
        inputProps={{ ...INPUT, ref: inputRef }}
      />
      {site.value.trim() === "" && children}
    </>
  );
}
