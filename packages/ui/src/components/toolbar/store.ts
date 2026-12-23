import * as React from "react";
import { windowOf } from "../../lib/other-window.ts";
import { cls, sel } from "../../names/index.ts";
import { useOverflowPart } from "../overflow/part.ts";
import {
  OverflowStore,
  type PartRecord,
  type PlanInput,
  type RowChild,
} from "../overflow/store.ts";
import {
  dev,
  flexes,
  measuredAs,
  outerHeight,
  outerWidth,
} from "../overflow/util.ts";
import type { ToolbarSize } from "./look.ts";
import {
  type SolverResult,
  type SolverUnit,
  solveToolbar,
  type ToolbarPriority,
  type UnitView,
} from "./solver.ts";

export {
  dev,
  outerHeight,
  outerWidth,
  outOfFlow,
  slotProps,
  useComposedRef,
} from "../overflow/util.ts";
export type { ToolbarPriority, UnitView };

export interface ToolbarCloseOverflowOptions {
  /**
   * Whether closing the ⋯ menu hands the focus back to its button, as it
   * does by default. An item that opens a surface of its own at once (a
   * `FilterMenu`, a popover) passes `false`, so the two do not race for it.
   */
  restoreFocus?: boolean;
}

/** What any part inside a `Toolbar` can read about it, through `useToolbar`. */
export interface ToolbarContextValue {
  inToolbar: true;
  /** The size its controls take when they are given none. */
  size: ToolbarSize;
  /** The pointer is coarse: a `[data-pointer]` ancestor first, then `(pointer: coarse)`. */
  coarsePointer: boolean;
  /** Some part has hidden its labels to fit. */
  anyLabelsHidden: boolean;
  /** A search holds the whole bar. */
  searchTakeover: boolean;
  /** Some part is in the ⋯ menu. */
  hasOverflow: boolean;
  /** The ⋯ button, which an overflowed part's own surface anchors to and hands the focus back to. */
  overflowTriggerRef: React.RefObject<HTMLButtonElement | null>;
  closeOverflow: (options?: ToolbarCloseOverflowOptions) => void;
}

/** What a part reads about where it stands, through `useToolbarItem`. */
export interface ToolbarItemContextValue {
  /** On the bar, or drawn in the ⋯ menu. */
  surface: "bar" | "overflow";
  /** Its place on the bar is held, out of sight, while it is drawn in the ⋯ menu. */
  overflowed: boolean;
  /** Its labels are hidden to fit (a fine pointer only). */
  labelHidden: boolean;
  /** A segmented control shown as a dropdown of its current value. */
  collapsedToDropdown: boolean;
  /** An empty search shown as its icon. */
  collapsedToIcon: boolean;
  /** Closes the ⋯ menu; nothing on the bar. */
  closeOverflow: (options?: ToolbarCloseOverflowOptions) => void;
}

export interface UnitMeasure {
  width: number;
  labelWidth?: number;
  dropdownWidth?: number;
  iconWidth?: number;
  /** What a `flex` part keeps when the bar is short even with every step taken: its `minWidth`, or what is around its text. */
  minWidth?: number;
  /** The tallest it is drawn in any of its forms, the one on the bar or one held out of sight. */
  height?: number;
}

export interface UnitMeta {
  priority?: ToolbarPriority;
  active?: boolean;
  overflowable: boolean;
  group?: boolean;
  pinned?: boolean;
  /** Its surface is open: the bar keeps it where it is until it closes. */
  held?: boolean;
  /** A `ToolbarOverflow` with items of its own. */
  permanent?: boolean;
  /** A `flex` part: its measured width is the least it takes, and it grows into what the row leaves. */
  flex?: boolean;
  /** It takes the room left by its own look and reports the least it takes, as a search does. */
  grows?: boolean;
  renderOverflow?: () => React.ReactNode;
  /** A `ToolbarOverflow`'s menu class. */
  contentClassName?: string;
}

type UnitKind = "unit" | "separator" | "spacer" | "overflow";

type UnitRecord = PartRecord<UnitMeta, UnitMeasure>;

/** A label that hides to fit: how much room it gives back when it does. */
export interface LabelEntry {
  el: HTMLElement;
  /** `swap`: its button turns from a text size to an icon size; `stay`: its button keeps its size. */
  mode: "swap" | "stay";
  button: React.RefObject<HTMLElement | null>;
}

/** Lays a part a caller's class lets grow or shrink out at the width of what it holds. */
const OWN_SIZE = {
  "flex-grow": "0",
  "flex-shrink": "0",
  "flex-basis": "auto",
};

/** `measured`, in no view narrower than the basis its class starts the part from (`basis-40`). */
function fromBasis(el: HTMLElement, measured: UnitMeasure): UnitMeasure {
  const { flexBasis } = getComputedStyle(el);
  const basis = flexBasis.endsWith("px") ? Number.parseFloat(flexBasis) : 0;
  if (!(basis > 0)) return measured;
  const least = basis + outerWidth(el) - el.getBoundingClientRect().width;
  const raise = (width: number | undefined) =>
    width === undefined ? undefined : Math.max(width, least);
  return {
    ...measured,
    width: Math.max(measured.width, least),
    labelWidth: raise(measured.labelWidth),
    dropdownWidth: raise(measured.dropdownWidth),
  };
}

const EMPTY: SolverResult = {
  views: {},
  overflow: [],
  breaks: [],
  trigger: null,
  activeCount: 0,
  takeover: false,
  scrollable: false,
  floors: {},
};

/**
 * One toolbar's parts on the shared overflow layer: its steps (labels,
 * dropdowns, icons, then the ⋯ by priority), its rulers, a search that
 * takes the bar, and a height kept to the tallest form of any part.
 */
export class ToolbarStore extends OverflowStore<
  UnitMeta,
  SolverResult,
  UnitMeasure
> {
  /** The row's width when a search took it. */
  private takeoverWidth = 0;
  /** The row's min-height, and the frame that will write it. */
  private minHeight = "";
  private frame = 0;
  private warnedSized = false;
  /** Under `fit`: the box the toolbar may grow to fill. */
  shell: HTMLElement | null = null;
  pane: HTMLElement | null = null;
  iconRuler: HTMLElement | null = null;
  textRuler: HTMLElement | null = null;
  /** The ⋯ with a one-digit count, and with the widest, `9+`. */
  countRuler: HTMLElement | null = null;
  wideCountRuler: HTMLElement | null = null;
  /**
   * The element in the bar that last took the focus, a surface opened from
   * it and the ⋯ menu included. Kept when it is removed while holding the
   * focus, so whoever reads it after a commit learns where the focus was
   * without catching the part before it unmounts.
   */
  lastFocused: Element | null = null;
  /**
   * The command Tab reaches, the one Tab stop of the bar's commands: the one
   * the focus or a press went to last, while it can take the focus, else the
   * first that can. It stands where it is drawn, so Tab meets it and the
   * bar's other stops (a search's field) in the order they stand.
   */
  stop: HTMLElement | null = null;
  /** The commands in the arrow-key order, as their `Roving` gave them. */
  private rovers = new Set<HTMLElement>();
  /** The one the focus or a press went to last. */
  private rover: HTMLElement | null = null;
  private stopListeners = new Set<() => void>();
  private stopScheduled = false;

  constructor() {
    super(EMPTY);
  }

  subscribeStop = (listener: () => void) => {
    this.stopListeners.add(listener);
    return () => {
      this.stopListeners.delete(listener);
    };
  };

  addRover(el: HTMLElement): () => void {
    this.rovers.add(el);
    this.scheduleStop();
    return () => {
      this.rovers.delete(el);
      this.scheduleStop();
    };
  }

  /** A command the focus or a press went to: Tab comes back to it. */
  pointAt(el: HTMLElement) {
    // A press on a disabled one takes no focus, and leaves the stop be.
    if (this.rover === el || !this.rovers.has(el) || !this.canTakeFocus(el))
      return;
    this.rover = el;
    this.scheduleStop();
  }

  /**
   * Works the stop out again once the current commit is done: a command
   * that goes and comes back within it (a ref given anew) moves nothing.
   */
  scheduleStop() {
    if (this.stopScheduled) return;
    this.stopScheduled = true;
    queueMicrotask(() => {
      this.stopScheduled = false;
      this.refreshStop();
    });
  }

  private refreshStop() {
    const rover = this.rover;
    let next =
      rover && this.rovers.has(rover) && this.canTakeFocus(rover)
        ? rover
        : null;
    if (!next) {
      for (const el of this.rovers) {
        if (!this.canTakeFocus(el)) continue;
        if (
          !next ||
          next.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING
        ) {
          next = el;
        }
      }
    }
    if (next === this.stop) return;
    this.stop = next;
    for (const listener of [...this.stopListeners]) listener();
  }

  /**
   * For the bar's own reasons: held in place for the ⋯ menu, disabled,
   * undisplayed while a search holds the bar, or undisplayed inside it by
   * the caller's class (a Back only a phone shows), which each layout looks
   * at again. A bar made inert or hidden from outside keeps its stop for
   * when it is back, which nothing here would hear.
   */
  private canTakeFocus(el: HTMLElement): boolean {
    const pane = this.pane;
    if (!pane?.contains(el) || el.matches(":disabled")) return false;
    const inert = el.closest("[inert]");
    if (inert && inert !== pane && pane.contains(inert)) return false;
    for (let at: Element | null = el; at && at !== pane; at = at.parentElement)
      if (getComputedStyle(at).display === "none") return false;
    return (
      !this.result.takeover || el.closest(sel("orz-toolbar-search")) !== null
    );
  }

  focusIn = (event: React.FocusEvent) => {
    this.pointAt(event.target as HTMLElement);
    // A handler deeper in may have moved the focus on before this event got
    // here (a menu handing it to its first item, the bar to its current
    // command): the events of that move have said where it went.
    if (event.target !== event.target.ownerDocument.activeElement) return;
    this.lastFocused = event.target;
  };

  focusOut = (event: React.FocusEvent) => {
    // Gone to another element: if that one is in the bar too, its focus
    // event, next, writes it back.
    if (event.relatedTarget) {
      if (this.lastFocused === event.target) this.lastFocused = null;
      return;
    }
    // Gone to nothing: a click on blank space or another window lets go of
    // it, while a removal (its part unmounting) keeps it. Which one is only
    // known once the commit that may remove it is done.
    const left = event.target;
    queueMicrotask(() => {
      if (left.isConnected && this.lastFocused === left) {
        this.lastFocused = null;
      }
    });
  };

  override viewOf(id: string): UnitView {
    return (this.result.views[id] ?? "bar") as UnitView;
  }

  permanentRecord() {
    for (const record of this.records.values()) {
      if (record.kind === "overflow") return record;
    }
    return undefined;
  }

  override connect(): () => void {
    const view = windowOf(this.row);
    const stop = super.connect();
    return () => {
      if (this.frame) view.cancelAnimationFrame(this.frame);
      this.frame = 0;
      stop();
    };
  }

  /** The room the row has for its parts. */
  protected override available(): number {
    const row = this.row;
    if (!row) return 0;
    if (this.shell && this.pane) {
      // Under `fit` the bar is as wide as its parts, so its room is the
      // shell's less the bar's own padding and border.
      const chrome =
        this.pane.getBoundingClientRect().width -
        row.getBoundingClientRect().width;
      return Math.floor(this.shell.clientWidth - chrome);
    }
    return Math.floor(row.clientWidth);
  }

  /**
   * A search that holds the bar keeps it until it lets go or the bar
   * widens; the other parts are undisplayed meanwhile and measure as
   * nothing, so they are measured again once they are back.
   */
  protected override skip(coarseChanged: boolean): boolean {
    if (!this.result.takeover) return false;
    if (this.available() > this.takeoverWidth) this.releaseTakeover();
    else if (coarseChanged) this.emit();
    return true;
  }

  protected override affectsLayout(was: UnitMeta, meta: UnitMeta): boolean {
    return (
      was.priority !== meta.priority ||
      was.active !== meta.active ||
      was.overflowable !== meta.overflowable ||
      was.group !== meta.group ||
      was.pinned !== meta.pinned ||
      was.held !== meta.held ||
      was.permanent !== meta.permanent ||
      was.flex !== meta.flex
    );
  }

  /** A `ToolbarOverflow`'s own items are in the menu whether or not anything is folded. */
  protected override drawnInMenu(record: UnitRecord): boolean {
    return super.drawnInMenu(record) || record.kind === "overflow";
  }

  protected override isOwn(child: Element): boolean {
    // The ⋯ the toolbar places itself is counted by the solver.
    return (
      super.isOwn(child) ||
      child.hasAttribute("data-toolbar-internal") ||
      child.classList.contains(cls("orz-toolbar-overflow-trigger"))
    );
  }

  /** A `ToolbarOverflow` with items of its own keeps the ⋯ and its menu. */
  protected override keepsMenu(): boolean {
    for (const record of this.records.values()) {
      if (
        record.el?.isConnected &&
        record.kind === "overflow" &&
        record.meta.permanent
      )
        return true;
    }
    return false;
  }

  protected override solved(next: SolverResult, width: number) {
    if (next.takeover) this.takeoverWidth = width;
  }

  /** What a label gives back when it hides. */
  labelDelta(entry: LabelEntry): number {
    const width = entry.el.getBoundingClientRect().width;
    if (entry.mode === "swap") {
      const text = this.textRuler ? outerWidth(this.textRuler) : 0;
      const icon = this.iconRuler ? outerWidth(this.iconRuler) : 0;
      return Math.max(text - icon, 0) + width;
    }
    const button = entry.button.current;
    const gap = button
      ? Number.parseFloat(getComputedStyle(button).columnGap) || 0
      : 0;
    return gap + width;
  }

  protected override plan({
    available,
    gap,
    coarse,
    children,
  }: PlanInput<UnitMeta, UnitMeasure>): SolverResult {
    const ruler = (el: HTMLElement | null, otherwise: number) =>
      el ? Math.ceil(outerWidth(el)) : otherwise;
    const triggerWidth = ruler(this.iconRuler, 0);
    const countWidth = ruler(this.countRuler, triggerWidth);
    const wideCountWidth = ruler(this.wideCountRuler, triggerWidth);
    const units: SolverUnit[] = [];
    const flexed = this.measureFlexed(children);
    let tallest = 0;
    for (const child of children) {
      const { el, record } = child;
      if (!record) {
        this.warnSized(el);
        tallest = Math.max(tallest, outerHeight(el));
        units.push({
          id: child.id,
          kind: "fixed",
          width: Math.ceil(outerWidth(el)),
          priority: "pin",
        });
        continue;
      }
      const unit: SolverUnit = {
        id: record.id,
        kind: record.kind as UnitKind,
        width: 0,
        priority: record.meta.priority,
        active: record.meta.active,
        overflowable: record.meta.overflowable,
        group: record.meta.group,
        pinned: record.meta.pinned,
        flex: record.meta.flex,
      };
      if (record.meta.held) unit.held = this.viewOf(record.id);
      if (child.hidden) unit.cssHidden = true;
      else if (record.kind === "overflow") {
        if (record.meta.permanent) {
          // Without the count it shows now, which the solver adds back for
          // the parts each step moves into it.
          const shown = el.querySelector(sel("orz-toolbar-overflow-count"));
          const count = !shown
            ? 0
            : (shown.textContent === "9+" ? wideCountWidth : countWidth) -
              triggerWidth;
          unit.width =
            Math.ceil(outerWidth(el.firstElementChild ?? el)) - count;
        }
      } else if (record.kind !== "spacer") {
        const measured =
          flexed.get(record.id) ?? record.measure(child.view, el);
        tallest = Math.max(tallest, measured.height ?? 0);
        unit.width = Math.ceil(measured.width);
        if (measured.labelWidth !== undefined)
          unit.labelWidth = Math.ceil(measured.labelWidth);
        if (measured.dropdownWidth !== undefined)
          unit.dropdownWidth = Math.ceil(measured.dropdownWidth);
        if (measured.iconWidth !== undefined)
          unit.iconWidth = Math.ceil(measured.iconWidth);
        if (measured.minWidth !== undefined)
          unit.minWidth = Math.ceil(measured.minWidth);
      }
      units.push(unit);
    }
    this.tallest = tallest;
    // A part the caller's class shows or hides at a width moves no other
    // part, so the result, and the render that would ask, may stay the same.
    this.scheduleStop();
    return solveToolbar({
      availableWidth: available,
      gap,
      overflowTriggerWidth: triggerWidth,
      overflowTriggerCountWidth: countWidth,
      overflowTriggerWideCountWidth: wideCountWidth,
      permanentOverflow: this.keepsMenu(),
      coarsePointer: coarse && !this.labelsUnderFinger,
      units,
    });
  }

  /**
   * The widths of the parts a caller's class lets grow or shrink (`flex-1` on a button), each
   * laid out at its own. Drawn, such a part is as wide as the room the others leave it: counted
   * so, the parts left on a bar that ran short fill it, and what went into the ⋯ never comes back
   * (UI-547). A part that takes the room left by design reports its own least width, and is left
   * as it is.
   */
  private measureFlexed(
    children: readonly RowChild<UnitMeta, UnitMeasure>[],
  ): Map<string, UnitMeasure> {
    const flexed = children.flatMap(({ record, el, view, hidden }) =>
      record &&
      !hidden &&
      (record.kind === "unit" || record.kind === "separator") &&
      !record.meta.flex &&
      !record.meta.grows &&
      flexes(el)
        ? [{ record, el, view }]
        : [],
    );
    if (flexed.length === 0) return new Map();
    const own = measuredAs(
      flexed.map(({ el }) => [el, OWN_SIZE]),
      () => flexed.map(({ record, el, view }) => record.measure(view, el)),
    );
    return new Map(
      flexed.map(({ record, el }, i) => [
        record.id,
        fromBasis(el, own[i] as UnitMeasure),
      ]),
    );
  }

  /** The tallest part as last measured. */
  private tallest = 0;

  protected override ownWrite() {
    const { row, tallest } = this;
    const height = `${tallest}px`;
    // Measured as nothing, the bar is out of sight: it keeps what it had.
    if (!row || tallest <= 0) return undefined;
    if (row.style.minHeight === height && this.minHeight === height) {
      return undefined;
    }
    return () => this.hold(tallest);
  }

  /**
   * Keeps the row as tall as its tallest part in any form, so the bar keeps
   * its height as a search turns into its icon or a part goes into the ⋯
   * menu. Only the first height is written at once. A later one comes from
   * parts that changed size (a pointer of another kind, a transition), heard
   * through the ResizeObserver: the row resized while it delivers is a
   * change it cannot deliver until the next frame, and it reports a loop.
   */
  private hold(tallest: number) {
    const row = this.row;
    if (!row) return;
    this.minHeight = `${tallest}px`;
    if (row.style.minHeight === this.minHeight) return;
    // The row's window's frame, as `markRelayout` takes.
    const view = windowOf(row);
    if (
      row.style.minHeight === "" ||
      typeof view.requestAnimationFrame !== "function"
    ) {
      row.style.minHeight = this.minHeight;
      return;
    }
    if (this.frame) return;
    this.frame = view.requestAnimationFrame(() => {
      this.frame = 0;
      if (this.row) this.row.style.minHeight = this.minHeight;
    });
  }

  /**
   * A child the bar does not know is counted at the width it is drawn at,
   * which a browser that grows it into spare room, or shrinks it below its
   * content, has already set from the bar's room: counted that way the parts
   * either never come back from the ⋯ or never go into it.
   */
  private warnSized(el: HTMLElement) {
    if (this.warnedSized || !dev()) return;
    const style = getComputedStyle(el);
    const grows = (Number.parseFloat(style.flexGrow) || 0) > 0;
    const shrink =
      style.flexShrink === "" ? 1 : Number.parseFloat(style.flexShrink);
    const below =
      (style.minWidth !== "" && style.minWidth !== "auto") ||
      (style.overflowX !== "" && style.overflowX !== "visible");
    if (!grows && !(shrink > 0 && below)) return;
    this.warnedSized = true;
    console.warn(
      "Toolbar: a child it does not know grows into the room left or shrinks below its content, so the bar counts it at the width the browser gave it and moves the wrong parts. Leave room with `ToolbarSpacer`, and put text that takes the room left in a `ToolbarItem` with `flex` and a `minWidth`.",
      el,
    );
  }

  /**
   * Under a finger too, the words of commands hide before a command goes into the ⋯ menu:
   * `labelCollapse="always"`.
   */
  private labelsUnderFinger = false;

  setLabelsUnderFinger(on: boolean) {
    if (on === this.labelsUnderFinger) return;
    this.labelsUnderFinger = on;
    this.markRelayout();
    this.schedule();
  }

  /** Lets go of a search's hold on the bar. */
  releaseTakeover() {
    if (!this.result.takeover) return;
    this.result = { ...this.result, takeover: false };
    this.markRelayout();
    this.emit();
    this.schedule();
  }
}

export interface ToolbarInternal {
  store: ToolbarStore;
  size: ToolbarSize;
  labelCollapse: "auto" | "never" | "always";
}

export const ToolbarInternalContext =
  React.createContext<ToolbarInternal | null>(null);
export const ToolbarContext = React.createContext<ToolbarContextValue | null>(
  null,
);
export const ToolbarItemContext =
  React.createContext<ToolbarItemContextValue | null>(null);

/** The toolbar a part stands in, or `null` outside one. */
export function useToolbar(): ToolbarContextValue | null {
  return React.useContext(ToolbarContext);
}

/** Where a part stands in its toolbar, or `null` outside one. */
export function useToolbarItem(): ToolbarItemContextValue | null {
  return React.useContext(ToolbarItemContext);
}

/** A unit's labels, which it counts to know its width with them hidden. */
export interface UnitLabels {
  add(entry: LabelEntry): () => void;
}
export const UnitLabelsContext = React.createContext<UnitLabels | null>(null);

/** The button a `ToolbarLabel` sits in: how it hides, and where its text goes. */
export interface LabelHost {
  mode: "swap" | "stay";
  /**
   * Its label may hide: `labelCollapse` not `never`, and something left to show. The bar hides
   * it on a fine pointer, and under a finger too for `always`.
   */
  collapsible: boolean;
  hidden: boolean;
  /** The type its words show in, which they keep while hidden in a button that swaps to an icon size. */
  font?: React.CSSProperties;
  button: React.RefObject<HTMLElement | null>;
  setText: (text: string) => void;
  /** What its `ToolbarCount` reads, `""` without one: said after the words while they hide. */
  setCount: (text: string) => void;
}
export const LabelHostContext = React.createContext<LabelHost | null>(null);

export interface UnitOptions {
  kind?: UnitKind;
  /** `false` keeps a part that could be a unit out of the count. */
  enabled?: boolean;
  meta: UnitMeta;
  /** Widths besides the part's own outer width and its labels. */
  measure?: (
    view: UnitView,
    el: HTMLElement,
    own: number,
  ) => Partial<UnitMeasure>;
}

export interface Unit {
  id: string;
  /** Written in and laid out by the toolbar: on its bar, and not inside another part. */
  registered: boolean;
  view: UnitView;
  ref: (el: HTMLElement | null) => void;
  labels: UnitLabels;
  internal: ToolbarInternal | null;
  item: ToolbarItemContextValue;
}

/**
 * Writes a part into its toolbar and reads back where it stands. Outside a
 * toolbar, in the ⋯ menu or inside another part, it counts nothing and
 * reads `"bar"`.
 */
export function useToolbarUnit(options: UnitOptions): Unit {
  const internal = React.useContext(ToolbarInternalContext);
  const parent = React.useContext(ToolbarItemContext);
  const store = internal?.store ?? null;
  const labels = React.useRef(new Set<LabelEntry>());
  const part = useOverflowPart<UnitMeta, UnitMeasure>({
    store,
    enabled: options.enabled !== false && parent === null,
    kind: options.kind,
    meta: options.meta,
    measure: (view: UnitView, node) => {
      const own = outerWidth(node);
      const result: UnitMeasure = { width: own, height: outerHeight(node) };
      if (labels.current.size > 0 && store) {
        let delta = 0;
        for (const entry of labels.current) delta += store.labelDelta(entry);
        if (view === "label") {
          result.width = own + delta;
          result.labelWidth = own;
        } else {
          result.labelWidth = own - delta;
        }
      }
      return { ...result, ...options.measure?.(view, node, own) };
    },
  });
  const view = part.view as UnitView;

  const labelsApi = React.useMemo<UnitLabels>(
    () => ({
      add(entry) {
        labels.current.add(entry);
        store?.observe(entry.el);
        store?.schedule();
        return () => {
          labels.current.delete(entry);
          store?.unobserve(entry.el);
          store?.schedule();
        };
      },
    }),
    [store],
  );

  const closeOverflow = store?.closeOverflow ?? noClose;
  const item = React.useMemo<ToolbarItemContextValue>(
    () =>
      parent ?? {
        surface: "bar",
        overflowed: view === "overflow",
        labelHidden: view === "label",
        collapsedToDropdown: view === "dropdown",
        collapsedToIcon: view === "icon",
        closeOverflow,
      },
    [parent, view, closeOverflow],
  );

  return {
    id: part.id,
    registered: part.registered,
    view,
    ref: part.ref,
    labels: labelsApi,
    internal,
    item,
  };
}

function noClose() {}
