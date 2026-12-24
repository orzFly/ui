import type * as React from "react";
import { documentOf, isElement, windowOf } from "../../lib/other-window.ts";
import { readLayoutSoon } from "../../lib/read-layout.ts";
import { outerHeight, outerWidth } from "./util.ts";

/** What every part of a row that folds into a ⋯ tells its row. */
export interface PartMeta {
  /** It has a form in the ⋯ menu. */
  overflowable: boolean;
  renderOverflow?: () => React.ReactNode;
}

/** What a part measures at, in a view: its width, and the height it takes. */
export interface PartMeasure {
  width: number;
  height?: number;
}

export interface PartRecord<
  M extends PartMeta,
  X extends PartMeasure = PartMeasure,
> {
  id: string;
  /** The component's own kinds: Toolbar's "unit" | "separator" | "spacer" | "overflow", TabNav's "link". */
  kind: string;
  el: HTMLElement | null;
  meta: M;
  /**
   * The view its element shows: the one it last drew. A new result reaches
   * the element only once the part draws again, so a solve in between
   * measures it as drawn, not as the result has it.
   */
  drawn: string;
  measure(view: string, el: HTMLElement): X;
}

/** A child of the row, in row order: a part, or a child the component does not know. */
export interface RowChild<
  M extends PartMeta,
  X extends PartMeasure = PartMeasure,
> {
  /** A part's id; a child the component does not know is `fixed-<n>`. */
  id: string;
  el: HTMLElement;
  /** `null`: a child the component does not know, never moved. */
  record: PartRecord<M, X> | null;
  /** The view its element shows, the one it is measured in (`PartRecord.drawn`). */
  view: string;
  /** Undisplayed by the caller's CSS. */
  hidden: boolean;
}

export interface PlanInput<
  M extends PartMeta,
  X extends PartMeasure = PartMeasure,
> {
  available: number;
  gap: number;
  coarse: boolean;
  children: readonly RowChild<M, X>[];
}

export interface OverflowResult {
  views: Record<string, string>;
  /** The parts in the menu, in row order. */
  overflow: string[];
  /** Parts in the menu parted from the one before by a separator. */
  breaks: string[];
}

/** The ⋯, or a part by its id; `null`, the row's first element that takes the focus. */
type FocusRescue = { to: "trigger" } | { to: "part"; id: string | null };

/** What takes the focus from a script, a roving item's `tabindex="-1"` included. */
const FOCUSABLE =
  'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]';

/** Can take the focus where it stands: drawn, in no `inert` element and not disabled. */
function takesFocus(el: Element): el is HTMLElement {
  if (!isElement(el) || !el.isConnected) return false;
  if (!el.matches(FOCUSABLE) || el.matches(":disabled")) return false;
  if (el.closest("[inert]")) return false;
  for (let at: Element | null = el; at; at = at.parentElement)
    if (getComputedStyle(at).display === "none") return false;
  return true;
}

/** `el`, or the first element in it that can take the focus. */
function focusableIn(el: Element | null | undefined): HTMLElement | null {
  if (!el) return null;
  if (takesFocus(el)) return el;
  for (const each of el.querySelectorAll(FOCUSABLE))
    if (takesFocus(each)) return each;
  return null;
}

export interface OverflowCloseOptions {
  /**
   * Whether closing the ⋯ menu hands the focus back to its button, as it
   * does by default. An item that opens a surface of its own at once (a
   * `FilterMenu`, a popover) passes `false`, so the two do not race for it.
   */
  restoreFocus?: boolean;
}

/**
 * One row's parts, the layout they were last given and who listens: the
 * parts write themselves in as they render, without re-rendering each
 * other, and each reads back only its own place. What to fold first, how
 * wide the row is in a layout and what the ⋯ looks like are the
 * component's; measuring, when to measure again, holding a folded part's
 * place and the ⋯ menu are here.
 */
export abstract class OverflowStore<
  M extends PartMeta,
  R extends OverflowResult,
  X extends PartMeasure = PartMeasure,
> {
  protected records = new Map<string, PartRecord<M, X>>();
  private listeners = new Set<() => void>();
  private observer: ResizeObserver | null = null;
  private observed = new Set<Element>();
  private scheduled = false;
  /** The row marked `data-relayout`, and the frame that takes the mark off. */
  private relayoutRow: HTMLElement | null = null;
  private relayoutFrame = 0;
  /** The answers since the last one that held, to catch two that alternate. */
  private chain: string[] = [];
  /** At this width, the answer kept over one that would only flip back. */
  private held: {
    width: number;
    coarse: boolean;
    keep: R;
    avoid: string;
  } | null = null;
  result: R;
  /** Bumped when what an overflowed part draws in the menu changes. */
  menuVersion = 0;
  row: HTMLElement | null = null;
  coarse = false;
  overflowOpen = false;
  /** The next close of the ⋯ menu leaves the focus where it is. */
  keepFocusOnClose = false;
  /**
   * Where the focus goes once the layout just solved is drawn, if drawing it
   * took the focus away: the ⋯, when the part holding it went into the menu
   * or the ⋯ holding it is drawn anew; or a part back from the menu, when
   * the ⋯ holding it went.
   */
  private rescue: FocusRescue | null = null;
  /**
   * The parts in the ⋯ menu as it last closed, nearest the ⋯ first
   * (`byNearness`), read while the ⋯ still stood where it did. The row may
   * be solved again before the menu hands the focus back (an item that
   * cleared a filter or hid a panel beside the row), the ⋯ gone by then.
   */
  private closedWith: readonly string[] = [];
  readonly triggerRef: React.RefObject<HTMLButtonElement | null> = {
    current: null,
  };

  constructor(empty: R) {
    this.result = empty;
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  protected emit() {
    for (const listener of [...this.listeners]) listener();
  }

  getResult = () => this.result;

  viewOf(id: string): string {
    return this.result.views[id] ?? "bar";
  }

  setOverflowOpen(open: boolean) {
    if (this.overflowOpen === open) return;
    this.overflowOpen = open;
    if (!open) this.closedWith = this.byNearness(this.result.overflow);
    this.emit();
  }

  closeOverflow = (options?: OverflowCloseOptions) => {
    if (options?.restoreFocus === false) this.keepFocusOnClose = true;
    this.setOverflowOpen(false);
  };

  register(record: PartRecord<M, X>) {
    this.records.set(record.id, record);
    if (record.el) this.observe(record.el);
    this.schedule();
  }

  unregister(id: string) {
    const record = this.records.get(id);
    if (!record) return;
    this.records.delete(id);
    if (record.el) this.unobserve(record.el);
    this.schedule();
  }

  /** The part's latest props: solved again only when they bear on the layout. */
  update(id: string, meta: M) {
    const record = this.records.get(id);
    if (!record) return;
    const was = record.meta;
    record.meta = meta;
    if (this.affectsLayout(was, meta)) this.schedule();
    if (this.overflowOpen && this.drawnInMenu(record)) {
      this.menuVersion++;
      this.emit();
    }
  }

  setElement(id: string, el: HTMLElement | null) {
    const record = this.records.get(id);
    if (!record || record.el === el) return;
    if (record.el) this.unobserve(record.el);
    record.el = el;
    if (el) this.observe(el);
    this.schedule();
  }

  /** The parts in the ⋯ menu, in row order. */
  overflowRecords() {
    return this.result.overflow
      .map((id) => this.records.get(id))
      .filter((record): record is PartRecord<M, X> => record !== undefined);
  }

  observe(el: Element) {
    this.observed.add(el);
    this.observer?.observe(el);
  }

  unobserve(el: Element) {
    this.observed.delete(el);
    this.observer?.unobserve(el);
  }

  /**
   * Starts watching sizes, the pointer and the skin; the returned function
   * stops. All in the row's own window, which lays it out: one a bar was
   * portalled into, a Picture-in-Picture window's, is not this one.
   */
  connect(): () => void {
    const solve = () => this.solve();
    const view = windowOf(this.row);
    if (typeof view.ResizeObserver !== "undefined") {
      this.observer = new view.ResizeObserver(solve);
      for (const el of this.observed) this.observer.observe(el);
    }
    const media =
      typeof view.matchMedia === "function"
        ? view.matchMedia("(pointer: coarse)")
        : null;
    media?.addEventListener("change", solve);
    // A forced pointer or a theme's skin redraws the parts at other sizes, and
    // a margin that changes (the touch room beside an icon button) is no
    // resize of the part itself.
    const mutations =
      typeof view.MutationObserver === "undefined"
        ? null
        : new view.MutationObserver(solve);
    mutations?.observe(view.document.documentElement, {
      attributes: true,
      attributeFilter: ["data-pointer", "data-skin"],
      subtree: true,
    });
    let live = true;
    view.document.fonts?.ready.then(() => {
      if (live) solve();
    });
    return () => {
      live = false;
      if (this.relayoutFrame) view.cancelAnimationFrame(this.relayoutFrame);
      this.relayoutFrame = 0;
      this.relayoutRow?.removeAttribute("data-relayout");
      this.relayoutRow = null;
      this.observer?.disconnect();
      this.observer = null;
      media?.removeEventListener("change", solve);
      mutations?.disconnect();
    };
  }

  /**
   * Solves again once the current commit is done and every ref is set, with every other row that
   * asked to: all measured, then all drawn.
   */
  schedule() {
    if (this.scheduled) return;
    this.scheduled = true;
    readLayoutSoon(() => {
      this.scheduled = false;
      return this.propose();
    });
  }

  private readCoarse(): boolean {
    const forced = this.row
      ?.closest("[data-pointer]")
      ?.getAttribute("data-pointer");
    if (forced === "coarse") return true;
    if (forced === "fine") return false;
    const view = windowOf(this.row);
    return (
      typeof view.matchMedia === "function" &&
      view.matchMedia("(pointer: coarse)").matches
    );
  }

  /** The row's children, parts and others, in row order. */
  private rowChildren(row: HTMLElement): RowChild<M, X>[] {
    const records = [...this.records.values()].filter(
      (record) => record.el?.isConnected,
    );
    const mine = new Set<Element>();
    for (const record of records) if (record.el) mine.add(record.el);
    const children: RowChild<M, X>[] = [];
    for (const record of records) {
      const el = record.el as HTMLElement;
      // A part wrapped in an element of the caller's is that element's; the
      // wrapper is counted whole, below.
      if (el.parentElement !== row) continue;
      children.push({
        id: record.id,
        el,
        record,
        view: record.drawn,
        hidden: getComputedStyle(el).display === "none",
      });
    }
    let fixed = 0;
    for (const child of row.children) {
      if (mine.has(child) || this.isOwn(child)) continue;
      const style = getComputedStyle(child);
      if (style.display === "none" || style.position === "absolute") continue;
      children.push({
        id: `fixed-${fixed++}`,
        el: child as HTMLElement,
        record: null,
        view: "bar",
        hidden: false,
      });
    }
    children.sort((a, b) =>
      a.el === b.el
        ? 0
        : a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1,
    );
    return children;
  }

  /** Measures every part and lays the row out again, notifying only when that changes. */
  solve() {
    this.propose()?.();
  }

  /** Measures every part, and returns what draws the layout they now call for, if it is another. */
  propose(): (() => void) | undefined {
    const row = this.row;
    if (!row?.isConnected) return;
    const coarse = this.readCoarse();
    const coarseChanged = coarse !== this.coarse;
    this.coarse = coarse;
    if (this.skip(coarseChanged)) return;
    const children = this.rowChildren(row);
    const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
    const width = this.available();
    let next = this.plan({ available: width, gap, coarse, children });
    next = this.settle(next, width, coarse);
    const same = JSON.stringify(next) === JSON.stringify(this.result);
    const write = this.ownWrite();
    if (same) {
      this.chain = [];
      if (!coarseChanged) return write;
      return () => {
        write?.();
        this.emit();
      };
    }
    return () => {
      write?.();
      this.take(next, row, width);
    };
  }

  /** What the component writes of its own of what `plan` just measured, which writes nothing. */
  protected ownWrite(): (() => void) | undefined {
    return undefined;
  }

  private take(next: R, row: HTMLElement, width: number) {
    this.noteFocus(next, row);
    const was = this.result;
    this.result = next;
    this.solved(next, width);
    if (next.overflow.length === 0 && !this.keepsMenu()) {
      if (this.overflowOpen) this.closedWith = this.byNearness(was.overflow);
      this.overflowOpen = false;
    }
    this.menuVersion++;
    this.markRelayout();
    this.emit();
  }

  /**
   * Notes where the focus goes if drawing `next` takes it away: from a part
   * going into the menu, from the ⋯ drawn anew, or from the ⋯ going once
   * nothing is folded. The menu hands on its own (`handFocusFromMenu`).
   */
  private noteFocus(next: R, row: HTMLElement) {
    // The row's own document: another window's, for a bar there.
    const owner = row.ownerDocument;
    const active = owner.activeElement;
    if (!active || active === owner.body) return;
    if (row.contains(active)) {
      for (const id of next.overflow) {
        if (this.viewOf(id) === "overflow") continue;
        if (this.records.get(id)?.el?.contains(active)) {
          this.rescue = { to: "trigger" };
          return;
        }
      }
    }
    if (this.triggerRef.current?.contains(active) !== true) return;
    if (next.overflow.length > 0 || this.keepsMenu()) {
      // The ⋯ stays, though it may be drawn anew in another place.
      this.rescue = { to: "trigger" };
      return;
    }
    const back = this.result.overflow.filter(
      (id) => !next.overflow.includes(id),
    );
    this.rescue = { to: "part", id: this.rescueTarget(this.byNearness(back)) };
  }

  /**
   * Parts, given in row order, from the nearest the ⋯ to the farthest: those
   * before it from the last, then those after it from the first. A ⋯ not
   * drawn has them all before it.
   */
  private byNearness(ids: readonly string[]): string[] {
    const trigger = this.triggerRef.current;
    const before: string[] = [];
    const after: string[] = [];
    for (const id of ids) {
      const el = this.records.get(id)?.el;
      if (
        trigger?.isConnected &&
        el?.isConnected &&
        trigger.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
      )
        after.push(id);
      else before.unshift(id);
    }
    return [...before, ...after];
  }

  /**
   * Of the parts back from the menu as the ⋯ goes, nearest it first, the one
   * that takes the focus the ⋯ held: the nearest still drawn, the one
   * standing where it stood if that one is.
   */
  protected rescueTarget(back: readonly string[]): string | null {
    return back.find((id) => this.records.get(id)?.el?.isConnected) ?? null;
  }

  /** Drawing the layout may have taken the focus away, and `handFocus` has yet to see. */
  get owesFocus(): boolean {
    return this.rescue !== null;
  }

  /**
   * Once the layout is drawn, hands the focus on as `rescue` says, if drawing
   * it took the focus away: to the body, or into an inert element. A focus
   * put anywhere else since stays where it is.
   */
  handFocus() {
    const rescue = this.rescue;
    this.rescue = null;
    if (!rescue) return;
    const owner = documentOf(this.row);
    const active = owner.activeElement;
    const lost =
      active === null ||
      active === owner.body ||
      !active.isConnected ||
      active.closest("[inert]") !== null;
    if (lost) this.rescueElement(rescue)?.focus({ preventScroll: true });
  }

  /**
   * As the menu, gone, would hand the focus on the body back to the ⋯: when
   * the ⋯ has gone or turned inert since the menu closed, nothing left in
   * it, the part back from the menu nearest where it stood takes the focus
   * instead. Whether one did.
   */
  handFocusFromMenu(): boolean {
    const trigger = this.triggerRef.current;
    if (trigger !== null && takesFocus(trigger)) return false;
    const back = this.closedWith.filter(
      (id) => !this.result.overflow.includes(id),
    );
    const target = this.rescueElement({
      to: "part",
      id: this.rescueTarget(back),
    });
    target?.focus({ preventScroll: true });
    return target !== null;
  }

  private rescueElement(rescue: FocusRescue): HTMLElement | null {
    if (rescue.to === "trigger") return focusableIn(this.triggerRef.current);
    const part = rescue.id === null ? null : this.records.get(rescue.id)?.el;
    return focusableIn(part) ?? focusableIn(this.row);
  }

  /** The layout for this width: the component's step table and row width. */
  protected abstract plan(input: PlanInput<M, X>): R;

  /** The room the row has for its parts. */
  protected available(): number {
    return this.row ? Math.floor(this.row.clientWidth) : 0;
  }

  /** Skips this solve. */
  protected skip(_coarseChanged: boolean): boolean {
    return false;
  }

  /** Whether a change of meta bears on the layout: any field but a function. */
  protected affectsLayout(was: M, now: M): boolean {
    const keys = new Set([...Object.keys(was), ...Object.keys(now)]);
    for (const key of keys) {
      const a = (was as Record<string, unknown>)[key];
      const b = (now as Record<string, unknown>)[key];
      if (typeof a === "function" || typeof b === "function") continue;
      if (a !== b) return true;
    }
    return false;
  }

  /** What the part draws is in the open menu, so the menu draws again when it changes. */
  protected drawnInMenu(record: PartRecord<M, X>): boolean {
    return this.viewOf(record.id) === "overflow";
  }

  /** After a new result is taken. */
  protected solved(_next: R, _width: number): void {}

  /** The menu stays open with nothing folded. */
  protected keepsMenu(): boolean {
    return false;
  }

  /** A row child that is the component's own, not the caller's: a ruler, a ⋯ held out of sight. */
  protected isOwn(child: Element): boolean {
    return child.hasAttribute("data-overflow-internal");
  }

  /**
   * Marks the row for the frame a new layout is first drawn in, so nothing in
   * it transitions there. A part going into the ⋯ menu moves to the row's
   * start at once, and a `visibility` easing to hidden would draw it there,
   * over the parts at the start, until it is done; one coming back would ease
   * from hidden, leaving a hole for a frame. The mark goes at the start of
   * the next frame, once the values have stopped changing, so taking it off
   * starts nothing either. The row's window's frame: this window's stop
   * while its tab is hidden, and a Picture-in-Picture window's go on.
   */
  protected markRelayout() {
    const row = this.row;
    if (!row) return;
    const view = windowOf(row);
    if (typeof view.requestAnimationFrame !== "function") return;
    row.setAttribute("data-relayout", "");
    this.relayoutRow = row;
    if (this.relayoutFrame) return;
    this.relayoutFrame = view.requestAnimationFrame(() => {
      this.relayoutFrame = 0;
      this.relayoutRow?.removeAttribute("data-relayout");
      this.relayoutRow = null;
    });
  }

  /**
   * Widths read with fractions, and labels estimated while hidden, can put a
   * row on an edge where showing a part makes it not fit and hiding it makes
   * it fit. When an answer comes back before any has held, the more
   * collapsed of the two is kept until the width or the pointer changes.
   */
  private settle(next: R, width: number, coarse: boolean): R {
    const held = this.held;
    if (held && (held.width !== width || held.coarse !== coarse)) {
      this.held = null;
    }
    const key = JSON.stringify(next);
    if (this.held?.avoid === key) return this.held.keep;
    // The answer standing, solved again: nothing has alternated.
    if (key === JSON.stringify(this.result)) return next;
    if (!this.chain.includes(key)) {
      this.chain.push(key);
      return next;
    }
    this.chain = [];
    const folded = (result: R) =>
      Object.values(result.views).filter((view) => view !== "bar").length;
    const keep = folded(next) >= folded(this.result) ? next : this.result;
    const avoid = keep === next ? JSON.stringify(this.result) : key;
    this.held = { width, coarse, keep, avoid };
    return keep;
  }
}

/** A part's own outer width and height, the default measure. */
export function measureOuter(_view: string, el: HTMLElement): PartMeasure {
  return { width: outerWidth(el), height: outerHeight(el) };
}
