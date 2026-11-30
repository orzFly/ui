import {
  createContext,
  Fragment,
  type ReactNode,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ContentCopy,
  type ContentCopyProps,
} from "./attachment/content-commands.tsx";
import type { ContentSource } from "./types.ts";
import type { ContentView } from "./view.ts";

type Entries = readonly (readonly [string, ReactNode])[];

type CopyText = ContentCopyProps["text"];

/**
 * A spot a surface (a card, the viewer) lends in its title bar or its status line: what renderers
 * put in it, in the order they put it. Opaque outside this file.
 */
export class ContentTitleBarSlot {
  private nodes = new Map<string, ReactNode>();
  private copies = new Map<string, CopyText | undefined>();
  private notes = new Map<string, ReactNode>();
  private views = new Map<string, ContentView | undefined>();
  private listeners = new Set<() => void>();
  private entries: Entries = [];
  private copy: CopyText | undefined = undefined;
  private view: ContentView | undefined = undefined;
  private noteEntries: Entries = [];

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = (): Entries => this.entries;

  /** The text lent to copy: the one put by whatever was mounted last and lends some. */
  copySnapshot = (): CopyText | undefined => this.copy;

  /** The notes lent for the surface's meta, in the order they were put. */
  metaSnapshot = (): Entries => this.noteEntries;

  /**
   * The view the renderer reports it shows (`useContentView`): the one reported by whatever was
   * mounted last and reports one. Read when the surface opens the source elsewhere.
   */
  viewSnapshot = (): ContentView | undefined => this.view;

  /** Its place is kept when `id` is already in: only what it draws changes. */
  put(id: string, node: ReactNode) {
    if (this.nodes.has(id) && this.nodes.get(id) === node) return;
    this.nodes.set(id, node);
    this.entries = [...this.nodes];
    this.changed();
  }

  remove(id: string) {
    if (!this.nodes.delete(id)) return;
    this.entries = [...this.nodes];
    this.changed();
  }

  /** As `put`, for the text to copy; `undefined` holds the place and lends nothing. */
  putCopy(id: string, text: CopyText | undefined) {
    if (this.copies.has(id) && this.copies.get(id) === text) return;
    this.copies.set(id, text);
    this.copyChanged();
  }

  removeCopy(id: string) {
    if (!this.copies.delete(id)) return;
    this.copyChanged();
  }

  /** As `put`, for a note after the surface's own meta. */
  putMeta(id: string, node: ReactNode) {
    if (this.notes.has(id) && this.notes.get(id) === node) return;
    this.notes.set(id, node);
    this.noteEntries = [...this.notes];
    this.changed();
  }

  removeMeta(id: string) {
    if (!this.notes.delete(id)) return;
    this.noteEntries = [...this.notes];
    this.changed();
  }

  /** As `putCopy`, for the view shown; `undefined` holds the place and reports nothing. */
  putView(id: string, view: ContentView | undefined) {
    if (this.views.has(id) && this.views.get(id) === view) return;
    this.views.set(id, view);
    this.viewChanged();
  }

  removeView(id: string) {
    if (!this.views.delete(id)) return;
    this.viewChanged();
  }

  private viewChanged() {
    let latest: ContentView | undefined;
    for (const view of this.views.values()) {
      if (view !== undefined) latest = view;
    }
    if (latest === this.view) return;
    this.view = latest;
    this.changed();
  }

  private copyChanged() {
    let latest: CopyText | undefined;
    for (const text of this.copies.values()) {
      if (text !== undefined) latest = text;
    }
    if (latest === this.copy) return;
    this.copy = latest;
    this.changed();
  }

  private changed() {
    for (const listener of [...this.listeners]) listener();
  }
}

/** A slot for a surface's title bar, the same one for the component's whole life. */
export function useContentTitleBarSlot(): ContentTitleBarSlot {
  const [slot] = useState(() => new ContentTitleBarSlot());
  return slot;
}

export type ContentTitleBarOutletProps = {
  slot: ContentTitleBarSlot;
  /**
   * What it draws of what was lent: `controls`, the renderers' controls, or `copy`, one Copy of
   * the text lent with `ContentTitleBarCopy`. Default `controls`.
   */
  part?: "controls" | "copy";
  /**
   * With `part="copy"`: copied when no renderer lent any text, so a surface whose renderer lends
   * none still has its Copy, and never two.
   */
  fallback?: CopyText;
};

/**
 * Draws what was lent in `slot` where it stands in the title bar, wrapping it in nothing: in a
 * `Toolbar` it is the row's own parts. The controls come in the order they were put; Copy, which
 * stands last on a bar, is a part of its own.
 */
export function ContentTitleBarOutlet({
  slot,
  part = "controls",
  fallback,
}: ContentTitleBarOutletProps) {
  return part === "copy" ? (
    <CopyOutlet slot={slot} fallback={fallback} />
  ) : (
    <ControlsOutlet slot={slot} />
  );
}

function ControlsOutlet({ slot }: { slot: ContentTitleBarSlot }) {
  const entries = useSyncExternalStore(
    slot.subscribe,
    slot.snapshot,
    slot.snapshot,
  );
  return (
    <>
      {entries.map(([id, node]) => (
        <Fragment key={id}>{node}</Fragment>
      ))}
    </>
  );
}

function CopyOutlet({
  slot,
  fallback,
}: {
  slot: ContentTitleBarSlot;
  fallback: CopyText | undefined;
}) {
  const lent = useSyncExternalStore(
    slot.subscribe,
    slot.copySnapshot,
    slot.copySnapshot,
  );
  const text = lent ?? fallback;
  return text === undefined ? null : <ContentCopy text={text} />;
}

type Lent = { source: ContentSource; slot: ContentTitleBarSlot };

type LentTitleBar = Lent & { view: ContentView | undefined };

const TitleBarContext = createContext<LentTitleBar | null>(null);

/**
 * Lends `slot`, a spot in a surface's title bar, to the renderer that draws `source` below, for
 * controls that belong next to the surface's own (a patch's file list, an image's zoom).
 *
 * Keyed by the source object rather than by nesting: a renderer hands a nested source a new
 * object (a markdown fence, an embedded file), so only the one drawing `source` itself sees the
 * spot, and a `diff` fence inside a markdown card never takes over the card's bar.
 *
 * The controls render at the `ContentTitleBarOutlet`, so they read the context around the title
 * bar (its `Toolbar`), not the renderer's: what the renderer gives them it passes as props.
 *
 * `view` is lent the same way: the view the renderer drawing `source` starts in, when it has more
 * than one (`useContentView`), such as the one a card showed when it opened the viewer. What that
 * renderer shows is reported back to `slot` (`viewSnapshot`).
 */
export function ContentTitleBar({
  source,
  slot,
  view,
  children,
}: {
  source: ContentSource;
  slot: ContentTitleBarSlot;
  /** The view the renderer drawing `source` starts in. */
  view?: ContentView;
  children?: ReactNode;
}) {
  const lent = useMemo(() => ({ source, slot, view }), [source, slot, view]);
  return (
    <TitleBarContext.Provider value={lent}>{children}</TitleBarContext.Provider>
  );
}

/** What was lent with the title bar for this very source object, or null. */
export function useLentTitleBar(source: ContentSource): LentTitleBar | null {
  const lent = useContext(TitleBarContext);
  return lent !== null && lent.source === source ? lent : null;
}

/**
 * The slot lent for this source's controls, to fill with `ContentTitleBarControls`; undefined
 * when no surface lent one for it, in which case the renderer draws a bar of its own if it needs
 * one.
 */
export function useContentTitleBar(
  source: ContentSource,
): ContentTitleBarSlot | undefined {
  return useLentTitleBar(source)?.slot;
}

const StatusBarContext = createContext<Lent | null>(null);

/**
 * Lends `slot`, a spot in a surface's status line (the viewer's footer), to the renderer that
 * draws `source` below, for what it reports about what it shows (a hex dump's selection). Keyed by
 * the source object, as `ContentTitleBar` is; what is put in it renders at its
 * `ContentTitleBarOutlet`, in the context around the status line.
 */
export function ContentStatusBar({
  source,
  slot,
  children,
}: {
  source: ContentSource;
  slot: ContentTitleBarSlot;
  children?: ReactNode;
}) {
  const lent = useMemo(() => ({ source, slot }), [source, slot]);
  return (
    <StatusBarContext.Provider value={lent}>
      {children}
    </StatusBarContext.Provider>
  );
}

/**
 * The slot lent for this source's status, to fill with `ContentTitleBarControls`; undefined when
 * no surface lent one for it, in which case the renderer reports in a line of its own.
 */
export function useContentStatusBar(
  source: ContentSource,
): ContentTitleBarSlot | undefined {
  const lent = useContext(StatusBarContext);
  return lent !== null && lent.source === source ? lent.slot : undefined;
}

/**
 * A renderer's controls for the title bar it was lent: put in `slot` when it mounts, updated on
 * each render, taken out when it unmounts. It draws nothing where it stands. Several in one slot
 * line up in the order they mounted, those of one commit in tree order; an update keeps a place.
 */
export function ContentTitleBarControls({
  slot,
  children,
}: {
  slot: ContentTitleBarSlot;
  children?: ReactNode;
}): null {
  const id = useId();
  // Two effects: one that ran on every render would take its entry out and put it back each
  // time, moving it after the others. This one holds the place, the next fills it.
  useLayoutEffect(() => {
    slot.put(id, null);
    return () => slot.remove(id);
  }, [slot, id]);
  useLayoutEffect(() => {
    slot.put(id, children);
  });
  return null;
}

/**
 * The text a renderer lends its title bar to copy: put in `slot` when it mounts, updated on each
 * render, taken out when it unmounts, drawn as the bar's one Copy by its outlet's `copy` part.
 * `undefined` lends nothing, for text not loaded yet. It draws nothing where it stands.
 */
export function ContentTitleBarCopy({
  slot,
  text,
}: {
  slot: ContentTitleBarSlot;
  text: CopyText | undefined;
}): null {
  const id = useId();
  // As `ContentTitleBarControls`: this one holds the place, the next fills it.
  useLayoutEffect(() => {
    slot.putCopy(id, undefined);
    return () => slot.removeCopy(id);
  }, [slot, id]);
  useLayoutEffect(() => {
    slot.putCopy(id, text);
  });
  return null;
}

/**
 * A note a renderer adds to the meta of the title bar it was lent, after the surface's own (a
 * log's line count after a card's size): put in `slot` when it mounts, updated on each render,
 * taken out when it unmounts. What a block reports is never a command, so a note stays by the
 * name rather than going into the bar's ⋯. It draws nothing where it stands; a surface with no
 * meta of its own, such as the viewer, whose footer reports instead, draws none.
 */
export function ContentTitleBarMeta({
  slot,
  children,
}: {
  slot: ContentTitleBarSlot;
  children?: ReactNode;
}): null {
  const id = useId();
  // As `ContentTitleBarControls`: this one holds the place, the next fills it.
  useLayoutEffect(() => {
    slot.putMeta(id, null);
    return () => slot.removeMeta(id);
  }, [slot, id]);
  useLayoutEffect(() => {
    slot.putMeta(id, children);
  });
  return null;
}

/**
 * The notes lent to `slot` with `ContentTitleBarMeta`, for the surface to draw after its own
 * meta, keyed and in the order they were put; one that draws nothing is left out.
 */
export function useContentTitleBarMeta(
  slot: ContentTitleBarSlot,
): readonly (readonly [key: string, note: ReactNode])[] {
  const notes = useSyncExternalStore(
    slot.subscribe,
    slot.metaSnapshot,
    slot.metaSnapshot,
  );
  return notes.filter(
    ([, note]) => note !== null && note !== undefined && note !== false,
  );
}
