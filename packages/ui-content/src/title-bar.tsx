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
import type { ContentSource } from "./types.ts";

type Entries = readonly (readonly [string, ReactNode])[];

/**
 * A spot a surface (a card, the viewer) lends in its title bar or its status line: what renderers
 * put in it, in the order they put it. Opaque outside this file.
 */
export class ContentTitleBarSlot {
  private nodes = new Map<string, ReactNode>();
  private listeners = new Set<() => void>();
  private entries: Entries = [];

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  snapshot = (): Entries => this.entries;

  /** Its place is kept when `id` is already in: only what it draws changes. */
  put(id: string, node: ReactNode) {
    if (this.nodes.has(id) && this.nodes.get(id) === node) return;
    this.nodes.set(id, node);
    this.changed();
  }

  remove(id: string) {
    if (!this.nodes.delete(id)) return;
    this.changed();
  }

  private changed() {
    this.entries = [...this.nodes];
    for (const listener of [...this.listeners]) listener();
  }
}

/** A slot for a surface's title bar, the same one for the component's whole life. */
export function useContentTitleBarSlot(): ContentTitleBarSlot {
  const [slot] = useState(() => new ContentTitleBarSlot());
  return slot;
}

/**
 * Draws the controls put in `slot`, in the order they were put, where it stands in the title
 * bar, wrapping them in nothing: in a `Toolbar` they are its row's own parts.
 */
export function ContentTitleBarOutlet({ slot }: { slot: ContentTitleBarSlot }) {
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

type Lent = { source: ContentSource; slot: ContentTitleBarSlot };

const TitleBarContext = createContext<Lent | null>(null);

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
 */
export function ContentTitleBar({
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
    <TitleBarContext.Provider value={lent}>{children}</TitleBarContext.Provider>
  );
}

/**
 * The slot lent for this source's controls, to fill with `ContentTitleBarControls`; undefined
 * when no surface lent one for it, in which case the renderer draws a bar of its own if it needs
 * one.
 */
export function useContentTitleBar(
  source: ContentSource,
): ContentTitleBarSlot | undefined {
  const lent = useContext(TitleBarContext);
  return lent !== null && lent.source === source ? lent.slot : undefined;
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
