"use client";

import type { TagColor } from "@orz/themes";
import { FoldHorizontalIcon, UnfoldHorizontalIcon } from "lucide-react";
import { Slot } from "radix-ui";
import * as React from "react";
import { flushSync } from "react-dom";

import { useSweepSelect } from "../hooks/use-sweep-select.ts";
import {
  type BoardColumnPlaces,
  type BoardMove,
  type BoardPlace,
  type BoardStep,
  boardOrder,
  columnAt,
  columnOf,
  dropIndex,
  isMove,
  landingOf,
  placeOf,
  stepCards,
} from "../lib/board-places.ts";
import { EDGE_PX, edgeScrollBy } from "../lib/edge-scroll.ts";
import { isNode } from "../lib/other-window.ts";
import { tagInkOf } from "../lib/tag-color.ts";
import { cn, mergeRefs } from "../lib/utils.ts";
import { Button } from "./button.tsx";
import { Checkbox } from "./checkbox.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./tooltip.tsx";

export {
  type BoardColumnPlaces,
  type BoardMove,
  type BoardPlace,
  moveCards,
} from "../lib/board-places.ts";

export interface BoardLabels {
  /**
   * Said once the board shows a move. Default `${name} moved to ${column}, ${position} of
   * ${count}`; `name` is the card's, or `cards(n)` for several, and `count` the column's
   * `count`, or else how many cards it has.
   */
  moved: (
    name: string,
    column: string,
    position: number,
    count: number,
  ) => string;
  /** Several cards at once. Default `${count} cards`. */
  cards: (count: number) => string;
  /** A card's box to tick. Default `Select ${name}`. */
  select: (name: string) => string;
  /** A column's button that folds it to a strip. Default `Fold ${column}`. */
  fold: (column: string) => string;
  /** A folded column's button that opens it again. Default `Unfold ${column}`. */
  unfold: (column: string) => string;
}

const LABELS: BoardLabels = {
  moved: (name, column, position, count) =>
    `${name} moved to ${column}, ${position} of ${count}`,
  cards: (count) => `${count} cards`,
  select: (name) => `Select ${name}`,
  fold: (column) => `Fold ${column}`,
  unfold: (column) => `Unfold ${column}`,
};

export type BoardProps = React.ComponentProps<"div"> & {
  /** The columns, in order, each with its cards' ids. */
  columns: readonly BoardColumnPlaces[];
  /**
   * Called once for each drop that moves a card and each Alt+arrow that does: a drop where the
   * cards stood, or within a column with `landsAt`, is none. `moveCards` applies it.
   */
  onMove: (move: BoardMove) => void;
  /** The cards ticked: grabbing one of them carries them all. */
  selected?: readonly string[];
  /** Hears each tick and untick of a `BoardCardSelect`, with the ids in the board's order. */
  onSelectedChange?: (selected: string[]) => void;
  /** Default: every card moves. */
  canMove?: (id: string) => boolean;
  /** No card moves for now, while a move is being saved say. */
  disabled?: boolean;
  labels?: Partial<BoardLabels>;
  /**
   * How a column with a `color` wears it: the whole lane (`column`, the default) or only its
   * header (`header`). The band along its top and a folded column's strip take it either way.
   */
  tint?: "column" | "header";
  /** The ids of the columns folded to a strip. */
  folded?: readonly string[];
  /**
   * Hears each fold and unfold, with the folded ids in the board's order. With it every column's
   * header draws its button to fold, and a folded one's strip its button to open.
   */
  onFoldedChange?: (folded: string[]) => void;
};

/** How far a mouse goes before a press on a card becomes a drag. */
const START_PX = 4;
/** How long a finger rests on a card before it lifts; moving first scrolls instead. */
const HOLD_MS = 400;
/** How far a resting finger may wander before the hold gives way to a scroll. */
const HOLD_SLOP_PX = 8;
/** How long a drag rests at the board's end between one column's scroll and the next. */
const COLUMN_REST_MS = 1000;
/** How long a drag stays near the board's end before the first column's scroll. */
const COLUMN_DWELL_MS = 250;
/** When a glide is over, past its 150ms, with room for a late frame. */
const SETTLE_MS = 200;
/** Room for the frames' clock to wobble, judging whether a glide ends before the next frame. */
const FRAME_SLACK_MS = 1;
/**
 * The longest gap between frames taken to say when the next comes, a 60Hz display's. A longer
 * gap is a frame the page held up, as when the app renders the move, and judged by it the copy
 * would land with much of its glide still to go.
 */
const FRAME_MS = 1000 / 60;

// The box's room around it as well as the box: a press there sweeps, never drags.
const NO_DRAG =
  "button, input, select, textarea, label, [role=checkbox], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [data-slot=board-card-select], [data-board-no-drag]";

const KEYS: Record<string, BoardStep> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

interface DragState {
  ids: readonly string[];
  /** How tall the place it would land is kept open: everything it carries. */
  height: number;
  to: BoardPlace | null;
  /**
   * The cards a stack carried besides the grabbed one, let down where they land as the copy
   * settles, which fade in there.
   */
  landing?: readonly string[];
}

/** Where something stands on the page, as a rect gives it. */
type Box = Pick<DOMRect, "left" | "right" | "top" | "bottom">;

interface Registered {
  el: HTMLElement;
  name?: string;
}

interface Press {
  id: string;
  pointerId: number;
  touch: boolean;
  x: number;
  y: number;
  timer?: ReturnType<typeof setTimeout>;
}

interface Drag {
  ids: readonly string[];
  /** The card grabbed, which the copy is of. */
  id: string;
  /** Whether a finger holds it, which leaves no hover behind once it lets go. */
  touch: boolean;
  own: BoardPlace;
  to: BoardPlace;
  x: number;
  y: number;
  /** Where the pointer holds the card, from its corner. */
  dx: number;
  dy: number;
  ghost: HTMLElement;
  height: number;
  /** The grabbed card's own height, the place it keeps once the rest of a stack is let down. */
  single: number;
  /** Each card's height as it was lifted, in the board's order, and the room between them. */
  heights: readonly number[];
  gap: number;
  /** The move the drop handed over, which the board shows once the app makes it. */
  handed?: Saying;
  /** Set once the copy is let go, to glide into place. */
  settling?: boolean;
  /** The card's name as it was lifted, which a column that draws only some may then drop. */
  name: string;
  frame?: number;
  /**
   * The column the drag is over, from when, and whether the place it would land there has
   * been scrolled into view since.
   */
  over?: { column: string; since: number; shown: boolean };
}

interface Saying {
  ids: readonly string[];
  to: BoardPlace;
  /** Taken as the move is made, while the card is drawn: once moved, it may not be. */
  name: string;
  /** Where each card stood in its column as it moved. */
  places: readonly BoardPlace[];
}

/** A card moved by key into a folded column, which Alt and an arrow on its strip move on. */
interface Carry {
  id: string;
  column: string;
}

interface Rules {
  columns: readonly BoardColumnPlaces[];
  selected: readonly string[];
  onMove: (move: BoardMove) => void;
  onSelectedChange?: (selected: string[]) => void;
  canMove?: (id: string) => boolean;
  disabled: boolean;
  labels: BoardLabels;
  folded: ReadonlySet<string>;
  onFoldedChange?: (folded: string[]) => void;
  setDrag: (drag: DragState | null) => void;
  setCarry: (carry: Carry | null) => void;
  setLanded: (id: string | null) => void;
}

/**
 * What a `Board` keeps outside React: its columns' and cards' elements, the press and the drag
 * under way. A drag moves a copy of the card on `body` and renders only when the place it would
 * land changes.
 */
class Engine {
  rules!: Rules;
  root: HTMLElement | null = null;
  region: HTMLElement | null = null;
  readonly cards = new Map<string, Registered>();
  readonly columns = new Map<string, Registered>();
  readonly lists = new Map<string, HTMLElement>();
  /** Each column's button to fold it, which takes the focus of a card moved by key into it. */
  readonly folds = new Map<string, HTMLElement>();
  /** The `scrollToRow` of each column that draws only the rows near its view. */
  readonly reveal = new Map<string, (index: number) => void>();
  /**
   * The place the board last drew open, which the cards' layout shows: the lifted cards' own
   * until the render that opens it.
   */
  drawn: BoardPlace | null = null;
  press: Press | undefined;
  drag: Drag | undefined;
  /** A card moved by key, to take the focus back once the board shows the move. */
  focusing: { id: string; name: string } | undefined;
  /**
   * A card moved by key into a folded column, its name as it was drawn, while the focus is on
   * that column's button.
   */
  carry: (Carry & { name: string }) | undefined;
  private carryOff: (() => void) | undefined;
  /** The card the focus was last in, and the element in it or in its menu that had it. */
  held: { id: string; el: Element } | undefined;
  /** The last move handed to `onMove`, to say once the board shows it. */
  saying: Saying | undefined;
  /**
   * A card to give the focus to once its column draws it, and how to stop listening for the
   * reader's own moves, which call it off.
   */
  private awaiting: { id: string; off: () => void } | undefined;
  anchor: string | undefined;
  /**
   * The ticks as last reported, ahead of the render that shows them: a sweep paints on every
   * pointer move, and two moves can land before the next render. Each render puts it back to
   * what is shown, which the app may have turned down.
   */
  pending: ReadonlySet<string> = new Set();
  /** When the board last scrolled a column over under a drag. */
  private stepped = Number.NEGATIVE_INFINITY;
  /** When the pointer came to rest near the board's end, so passing by it scrolls nothing. */
  private entered: number | undefined;
  /** Where the cards were laid out before the render that moves the open place. */
  private first: Map<string, number> | undefined;
  private shifting: ReturnType<typeof setTimeout> | undefined;
  private unlisten: (() => void) | undefined;
  /** Stops holding a dropped card's box up for the hover the browser has yet to give it. */
  private unhover: (() => void) | undefined;
  /**
   * A card let go under the pointer that its column had not drawn while it was lifted, a column
   * of rows say: React draws it marked hovered, and once it is drawn the board holds the mark as
   * for any other card.
   */
  private hovering: string | undefined;

  register(map: Map<string, Registered>, id: string, name?: string) {
    return (el: HTMLElement | null) => {
      if (!el) return;
      const entry = { ...map.get(id), el, name };
      map.set(id, entry);
      if (map === this.cards && this.awaiting?.id === id) this.arrived(el);
      if (map === this.cards && this.hovering === id) {
        this.hovering = undefined;
        this.hovered(el, () => this.rules.setLanded(null));
      }
      return () => {
        if (map.get(id) === entry) map.delete(id);
      };
    };
  }

  registerFold(column: string) {
    return (el: HTMLElement | null) => {
      if (!el) return;
      this.folds.set(column, el);
      return () => {
        if (this.folds.get(column) === el) this.folds.delete(column);
      };
    };
  }

  registerList(id: string) {
    return (el: HTMLElement | null) => {
      if (!el) return;
      this.lists.set(id, el);
      return () => {
        if (this.lists.get(id) === el) this.lists.delete(id);
      };
    };
  }

  nameOf(id: string) {
    const card = this.cards.get(id);
    if (card?.name) return card.name;
    // A folded column draws no card to read it from.
    if (!card && this.carry?.id === id) return this.carry.name;
    const link = card?.el.querySelector("[data-slot=board-card-link]");
    return (link ?? card?.el)?.textContent?.trim() ?? id;
  }

  /** What a move of `ids` is said to move: the card's name, or `cards(n)` for several. */
  nameFor(ids: readonly string[]) {
    const [only] = ids;
    return ids.length === 1 && only !== undefined
      ? this.nameOf(only)
      : this.rules.labels.cards(ids.length);
  }

  /** Hands a move to `onMove`, keeping what to say once the board shows it. */
  private hand(
    move: BoardMove,
    name: string,
    focus?: { id: string; name: string },
  ) {
    const { columns, onMove } = this.rules;
    const places = move.ids.map((id) => {
      const column = columns.find((each) => each.items.includes(id));
      return {
        column: column?.id ?? "",
        index: column?.items.indexOf(id) ?? -1,
      };
    });
    this.saying = { ids: move.ids, to: move.to, name, places };
    this.focusing = focus;
    onMove(move);
  }

  /**
   * Whether `columns` show the move `saying` names: every card in the column it went to, and
   * not every one where it stood. A move the app turned down never shows.
   */
  private shown(saying: Saying, columns: readonly BoardColumnPlaces[]) {
    const column = columns.find((each) => each.id === saying.to.column);
    if (!column) return false;
    const now = saying.ids.map((id) => column.items.indexOf(id));
    if (now.some((index) => index < 0)) return false;
    return now.some((index, i) => {
      const was = saying.places[i];
      return was?.column !== column.id || was.index !== index;
    });
  }

  columnName(id: string) {
    const column = this.columns.get(id);
    if (column?.name) return column.name;
    return (
      column?.el
        .querySelector("[data-slot=board-column-title]")
        ?.textContent?.trim() ?? id
    );
  }

  /**
   * The ids a move from `id` carries: the selection, when `id` is in it, less the cards of a
   * folded column other than its own, which nobody sees.
   */
  carried(id: string) {
    const { selected, columns } = this.rules;
    if (!selected.includes(id)) return [id];
    const own = columnOf(columns, id)?.id;
    return boardOrder(
      columns.filter(
        (column) => column.id === own || !this.isFolded(column.id),
      ),
    ).filter((each) => selected.includes(each));
  }

  isFolded(column: string) {
    return this.rules.folded.has(column);
  }

  /** The cards of the columns not folded, column by column, as a range of ticks runs. */
  private openOrder() {
    return boardOrder(
      this.rules.columns.filter((column) => !this.isFolded(column.id)),
    );
  }

  movable(id: string) {
    const { disabled, canMove } = this.rules;
    return !disabled && (!canMove || canMove(id));
  }

  pointerDown(id: string, event: React.PointerEvent<HTMLElement>) {
    if (this.press || this.drag) return;
    if (!event.isPrimary || event.button !== 0) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as Element;
    if (target.closest(NO_DRAG)) return;
    if (!this.movable(id)) return;
    const touch = event.pointerType === "touch";
    const press: Press = {
      id,
      pointerId: event.pointerId,
      touch,
      x: event.clientX,
      y: event.clientY,
    };
    this.press = press;
    if (touch) press.timer = setTimeout(() => this.begin(), HOLD_MS);
    this.listen(touch ? target : undefined);
  }

  /** Listens for the press's moves and its end; `origin` is the node a finger came down on. */
  private listen(origin?: Element) {
    const win = this.root?.ownerDocument.defaultView;
    if (!win) return;
    const move = (e: PointerEvent) => this.pointerMove(e);
    const up = (e: PointerEvent) => this.pointerUp(e);
    const cancel = (e: PointerEvent) => {
      if (e.pointerId !== this.press?.pointerId) return;
      if (this.drag) this.cancel();
      else this.release();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !this.drag) return;
      e.preventDefault();
      e.stopPropagation();
      this.cancel();
    };
    // A finger that has lifted a card drags it, not the page under it.
    const touchMove = (e: Event) => {
      if (this.drag) e.preventDefault();
    };
    const menu = (e: Event) => {
      if (this.press?.touch) e.preventDefault();
    };
    // The text a press on a card would select: WebKit goes on selecting under a drag that holds
    // the pointer, from where the press began, and a finger held on a card picks a word. Turned
    // down from the press on, as a selection begins before a drag is known.
    const hold = (e: Event) => e.preventDefault();
    const doc = win.document;
    const scroll = () => this.retarget();
    win.addEventListener("pointermove", move, true);
    win.addEventListener("pointerup", up, true);
    win.addEventListener("pointercancel", cancel, true);
    win.addEventListener("keydown", key, true);
    win.addEventListener("touchmove", touchMove, {
      capture: true,
      passive: false,
    });
    // A touch's moves all go to the node it came down on, even once that node has left the
    // page, and from there they never reach `window`: a column that draws only the rows near
    // its view takes a lifted card's node off. Let through, the first one starts a scroll, whose
    // `pointercancel` calls the drag off.
    origin?.addEventListener("touchmove", touchMove, { passive: false });
    win.addEventListener("contextmenu", menu, true);
    doc.addEventListener("selectstart", hold, true);
    this.root?.addEventListener("scroll", scroll, true);
    const root = this.root;
    this.unlisten = () => {
      win.removeEventListener("pointermove", move, true);
      win.removeEventListener("pointerup", up, true);
      win.removeEventListener("pointercancel", cancel, true);
      win.removeEventListener("keydown", key, true);
      win.removeEventListener("touchmove", touchMove, true);
      origin?.removeEventListener("touchmove", touchMove);
      win.removeEventListener("contextmenu", menu, true);
      doc.removeEventListener("selectstart", hold, true);
      root?.removeEventListener("scroll", scroll, true);
    };
  }

  private release() {
    const press = this.press;
    if (press?.timer) clearTimeout(press.timer);
    // Called off with the button still down, the pointer is the page's again at once.
    if (press && this.root?.hasPointerCapture?.(press.pointerId))
      this.root.releasePointerCapture(press.pointerId);
    this.press = undefined;
    this.unlisten?.();
    this.unlisten = undefined;
  }

  private pointerMove(e: PointerEvent) {
    const press = this.press;
    if (!press || e.pointerId !== press.pointerId) return;
    if (!this.drag) {
      const far = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      if (press.touch) {
        // Moved before the hold: a scroll, which the browser has taken over.
        if (far > HOLD_SLOP_PX) this.release();
        return;
      }
      if (far <= START_PX) return;
      this.begin();
      if (!this.drag) return;
    }
    const drag = this.drag;
    drag.x = e.clientX;
    drag.y = e.clientY;
    this.place();
    this.retarget();
    this.scrollLoop();
  }

  private pointerUp(e: PointerEvent) {
    if (e.pointerId !== this.press?.pointerId) return;
    if (this.drag) this.drop();
    else this.release();
  }

  /** Lifts the pressed card, and the selection with it when it is ticked. */
  private begin() {
    const press = this.press;
    const root = this.root;
    const card = press && this.cards.get(press.id)?.el;
    if (!press || !root || !card) return this.release();
    if (press.timer) clearTimeout(press.timer);
    this.entered = undefined;
    this.stepped = Number.NEGATIVE_INFINITY;
    const ids = this.carried(press.id);
    const own = placeOf(this.rules.columns, press.id, ids);
    if (!own) return this.release();
    const rect = card.getBoundingClientRect();
    const ghost = this.ghostOf(card, rect, ids.length, press.touch);
    // The place it would land is as tall as everything it carries, so nothing jumps on the drop;
    // a card its column has not drawn is taken to be as tall as the one grabbed.
    const list = this.lists.get(own.column);
    const gap = list
      ? Number.parseFloat(getComputedStyle(list).rowGap) || 0
      : 0;
    const heights = ids.map((id) => {
      const el = this.cards.get(id)?.el;
      return el?.isConnected ? el.getBoundingClientRect().height : rect.height;
    });
    const height =
      heights.reduce((sum, each) => sum + each, 0) + gap * (ids.length - 1);
    this.drag = {
      ids,
      id: press.id,
      touch: press.touch,
      own,
      to: own,
      x: press.x,
      y: press.y,
      dx: press.x - rect.left,
      dy: press.y - rect.top,
      ghost,
      height,
      single: rect.height,
      heights,
      gap,
      name: this.nameFor(ids),
    };
    this.hovering = undefined;
    this.drawn = own;
    root.ownerDocument.getSelection()?.removeAllRanges();
    root.setAttribute("data-dragging", "");
    // The board takes the pointer until the release, so no card under it hovers, nor takes the
    // cursor in Chromium and Firefox: the cards change nothing of their own as the drag starts and
    // ends, where taking their pointer events off restyled each and everything in it. A wheel
    // still scrolls what is under it. A finger hovers nothing, and holds its node anyway.
    if (!press.touch) {
      try {
        root.setPointerCapture(press.pointerId);
      } catch {
        // An id no pointer of the browser's has, a made-up event's: the drag goes on uncaptured.
      }
    }
    this.swallowClick();
    this.place();
    this.first = this.layout();
    this.rules.setDrag({ ids, height, to: own });
  }

  /** Where each card on the board is laid out, less any slide it is in the middle of. */
  private layout() {
    const tops = new Map<string, number>();
    for (const [id, { el }] of this.cards) {
      if (!el.isConnected || el.hasAttribute("data-dragging")) continue;
      tops.set(id, el.getBoundingClientRect().top - slidOf(el));
    }
    return tops;
  }

  /**
   * Slides the cards the open place moved from where they were laid out before (`first`) to
   * where they are now. Under reduced motion and raymond the class that eases it is off, and
   * they are there at once.
   */
  slide() {
    const first = this.first;
    this.first = undefined;
    if (!first) return;
    const moving: HTMLElement[] = [];
    for (const [id, { el }] of this.cards) {
      const from = first.get(id);
      if (from === undefined || el.hasAttribute("data-dragging")) continue;
      el.removeAttribute("data-shifting");
      // `translate`, which composes with a `transform` the app places the card by.
      el.style.removeProperty("translate");
      const by = from - el.getBoundingClientRect().top;
      if (Math.abs(by) < 0.5) continue;
      el.style.setProperty("translate", `0 ${by}px`);
      moving.push(el);
    }
    if (moving.length === 0) return;
    // Lays the cards out where they were before the slide back toward none begins.
    this.root?.getBoundingClientRect();
    for (const el of moving) {
      el.setAttribute("data-shifting", "");
      el.style.removeProperty("translate");
    }
    clearTimeout(this.shifting);
    this.shifting = setTimeout(() => {
      for (const el of moving) el.removeAttribute("data-shifting");
    }, SETTLE_MS);
  }

  /** A copy of the card that follows the pointer, stacked when it stands for several. */
  private ghostOf(
    card: HTMLElement,
    rect: DOMRect,
    count: number,
    touch: boolean,
  ) {
    const doc = card.ownerDocument;
    const ghost = doc.createElement("ul");
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("data-slot", "board-ghost");
    ghost.className = GHOST;
    ghost.style.width = `${rect.width}px`;
    // The copy stands out of the board, where its box cannot see the board's ticks.
    if (this.rules.selected.length > 0)
      ghost.setAttribute("data-selecting", "");
    const copy = card.cloneNode(true) as HTMLElement;
    copy.setAttribute("data-lifted", "");
    // Floating while the pointer holds it; let go, it eases back to the card's own look.
    copy.setAttribute("data-held", "");
    // Under the pointer, which it takes none of: its box shows as it does on hover. A finger
    // hovers nothing, and a box with an icon shows the icon under it, as on the card.
    if (!touch) copy.setAttribute("data-hovered", "");
    // Two more cards' edges peek out behind it; written here, as a class could not take the
    // overlay's shadow after them. Let go, they slide in under it as the shadow eases.
    if (count > 1)
      copy.style.boxShadow =
        "5px 5px 0 -1px var(--card), 5px 5px 0 0 var(--border), 10px 10px 0 -1px var(--card), 10px 10px 0 0 var(--border), var(--shadow-overlay)";
    copy.style.removeProperty("order");
    // Wherever the app places the card, its copy stands in the overlay under the pointer.
    // `relative` is the card's own, which its link's hit area stretches over.
    Object.assign(copy.style, {
      position: "relative",
      inset: "auto",
      transform: "none",
      translate: "none",
      margin: "0",
    });
    // A copy, not the card: nothing in it answers for the card's id or a test's handle on it.
    for (const el of [copy, ...copy.querySelectorAll("*")]) {
      el.removeAttribute("id");
      el.removeAttribute("data-testid");
    }
    ghost.append(copy);
    if (count > 1) {
      const badge = doc.createElement("span");
      badge.className = GHOST_COUNT;
      badge.textContent = String(count);
      ghost.append(badge);
    }
    doc.body.append(ghost);
    return ghost;
  }

  private place() {
    const drag = this.drag;
    if (!drag) return;
    drag.ghost.style.transform = `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px)`;
  }

  /** Works out where the cards would land under the pointer, and shows it when it changed. */
  retarget() {
    const drag = this.drag;
    if (!drag) return;
    const { columns } = this.rules;
    const spans = columns.map((column) => {
      const el = this.columns.get(column.id)?.el;
      const r = el?.getBoundingClientRect();
      return { left: r?.left ?? 0, right: r?.right ?? 0 };
    });
    let at = columnAt(spans, drag.x);
    // Near the board's end, where it scrolls on to the next column, a column peeking in at the
    // edge is not the target yet: the one nearest that end at least half in view is, so a finger
    // resting there drops into the column the scroll has just brought in.
    const box = this.root?.getBoundingClientRect();
    if (box && (drag.x < box.left + EDGE_PX || drag.x > box.right - EDGE_PX)) {
      const inView = (i: number) => {
        const span = spans[i];
        if (!span || span.right <= span.left) return false;
        const seen =
          Math.min(span.right, box.right) - Math.max(span.left, box.left);
        return seen / (span.right - span.left) >= 0.5;
      };
      const order = spans.map((_, i) => i);
      if (drag.x > box.right - EDGE_PX) order.reverse();
      const nearest = order.find(inView);
      if (!inView(at) && nearest !== undefined) at = nearest;
    }
    const column = columns[at];
    if (!column) return;
    // A folded column draws no card for the pointer's height to fall between.
    const to = this.isFolded(column.id)
      ? { column: column.id, index: landingOf(column, drag.ids) ?? 0 }
      : (this.landing(column) ?? {
          column: column.id,
          index: dropIndex(this.middles(column), drag.y),
        });
    if (samePlace(to, drag.to)) return;
    const entered = to.column !== drag.to.column;
    drag.to = to;
    this.first = this.layout();
    this.rules.setDrag({ ids: drag.ids, height: drag.height, to });
    // A column the board's own scroll brought under a still pointer starts its rest too.
    if (entered) this.scrollLoop();
  }

  /**
   * Where a drag over a column that keeps its own order lands, whatever the pointer's height:
   * its `landsAt` for cards coming in, where the card was for a drag within it. Undefined for a
   * column ordered by hand.
   */
  private landing(column: BoardColumnPlaces): BoardPlace | undefined {
    const drag = this.drag;
    if (!drag) return undefined;
    const index = landingOf(column, drag.ids);
    if (index === undefined) return undefined;
    const within = drag.ids.every((id) => column.items.includes(id));
    return within ? drag.own : { column: column.id, index };
  }

  /** The middles of the cards that stay in `column`, top to bottom, as a drop reads them. */
  private middles(column: BoardColumnPlaces) {
    const drag = this.drag;
    if (!drag) return [];
    const stay = column.items.filter((id) => !drag.ids.includes(id));
    // The open place pushes the cards after it down; their middles are read where they stood
    // without it, so the place does not chase the pointer. The cards stand where the last
    // render put them, around the place it drew, which a newer target may not have reached.
    const drawn = this.drawn;
    const open =
      drawn?.column === column.id ? drawn.index : Number.POSITIVE_INFINITY;
    const by = open < stay.length ? this.opened(column.id, stay[open]) : 0;
    // A column may draw only the cards near its view, and the pointer is in view: a card not
    // drawn before the first drawn one lies above it, and any other below.
    const first = stay.findIndex((id) => this.cards.get(id)?.el.isConnected);
    return stay.map((id, i) => {
      const el = this.cards.get(id)?.el;
      if (!el?.isConnected)
        return i < first ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
      const r = el.getBoundingClientRect();
      const mid = r.top - slidOf(el) + r.height / 2;
      return i >= open ? mid - by : mid;
    });
  }

  /**
   * How far the open place in `column` pushes down `next`, the card after it: from the place's
   * top to the card's as laid out, which takes in a gap the app sets apart from the column's
   * own; the place's height and the column's gap while it is not drawn there.
   */
  private opened(column: string, next: string | undefined) {
    const list = this.lists.get(column);
    const slot = list?.querySelector<HTMLElement>(
      "[data-slot=board-placeholder]",
    );
    const card = next === undefined ? undefined : this.cards.get(next)?.el;
    if (slot && card)
      return (
        card.getBoundingClientRect().top -
        slidOf(card) -
        slot.getBoundingClientRect().top
      );
    const gap = list
      ? Number.parseFloat(getComputedStyle(list).rowGap) || 0
      : 0;
    return (this.drag?.height ?? 0) + gap;
  }

  /**
   * Scrolls the board a column over while the pointer rests near either end, with a rest
   * between columns so a held finger lands in the next one rather than running past it; the
   * column under the pointer steadily while it rests near its top or foot; and a column that
   * keeps its own order to the place the cards would land, once the drag has stayed over it.
   */
  private scrollLoop() {
    const drag = this.drag;
    const root = this.root;
    if (!drag || !root || drag.frame !== undefined) return;
    const win = root.ownerDocument.defaultView;
    const step = (now: number) => {
      const d = this.drag;
      if (!d) return;
      d.frame = undefined;
      const box = root.getBoundingClientRect();
      const across = edgeScrollBy(d.x, box.left, box.right);
      const still = win?.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let waiting = false;
      if (across !== 0) {
        const room =
          across < 0
            ? root.scrollLeft > 0
            : root.scrollLeft + root.clientWidth < root.scrollWidth - 1;
        this.entered ??= now;
        const rested =
          now - this.entered >= COLUMN_DWELL_MS &&
          now - this.stepped >= COLUMN_REST_MS;
        if (room && rested) {
          this.stepped = now;
          const gap = Number.parseFloat(getComputedStyle(root).columnGap) || 0;
          const by = (this.coming(across, box)?.width ?? box.width) + gap;
          root.scrollBy({
            left: across < 0 ? -by : by,
            behavior: still ? "instant" : "smooth",
          });
        }
        waiting ||= room;
      } else this.entered = undefined;
      if (d.over?.column !== d.to.column)
        d.over = { column: d.to.column, since: now, shown: false };
      const target = this.rules.columns.find((c) => c.id === d.to.column);
      // Out of view, the place the cards land is brought in once, after a rest long enough
      // that a drag only passing over the column scrolls nothing.
      if (
        target?.landsAt !== undefined &&
        !d.over.shown &&
        !samePlace(d.to, d.own)
      ) {
        if (now - d.over.since >= COLUMN_DWELL_MS) {
          d.over.shown = true;
          this.showPlace(still ? "instant" : "smooth");
        } else waiting = true;
      }
      // Over a column that keeps its own order, the pointer's height decides nothing.
      const list =
        target?.landsAt === undefined ? this.lists.get(d.to.column) : undefined;
      if (list) {
        const r = list.getBoundingClientRect();
        const down = edgeScrollBy(d.y, r.top, r.bottom);
        if (down !== 0) {
          const before = list.scrollTop;
          list.scrollTop += down;
          if (list.scrollTop !== before) {
            waiting = true;
            this.retarget();
          }
        }
      }
      if (waiting && d.frame === undefined)
        d.frame = win?.requestAnimationFrame(step);
    };
    drag.frame = win?.requestAnimationFrame(step);
  }

  /**
   * The box of the column a scroll toward `across` brings in: the first past the board's edge
   * that way. Columns differ in width once one is folded to a strip.
   */
  private coming(across: number, box: DOMRect) {
    const boxes = this.rules.columns.flatMap((column) => {
      const el = this.columns.get(column.id)?.el;
      return el ? [el.getBoundingClientRect()] : [];
    });
    const past =
      across > 0
        ? boxes.find((r) => r.right > box.right + 0.5)
        : boxes.findLast((r) => r.left < box.left - 0.5);
    return past ?? boxes[0];
  }

  /**
   * Scrolls the column the cards would land in, nearest, until the place they would land shows
   * whole.
   */
  private showPlace(behavior: ScrollBehavior) {
    const drag = this.drag;
    const list = drag && this.lists.get(drag.to.column);
    if (!drag || !list) return;
    const slot = list.querySelector<HTMLElement>(
      "[data-slot=board-placeholder]",
    );
    const by = slot ? offView(list, slot) : undefined;
    // A column the app lays out scrolls itself, to the place's row; one not drawn is out of view.
    const reveal = this.reveal.get(drag.to.column);
    if (reveal) {
      if (by !== 0) reveal(drag.to.index);
    } else if (by) list.scrollTo({ top: list.scrollTop + by, behavior });
  }

  /** The click a drag's release would fire on what lies under it. */
  private swallowClick() {
    const win = this.root?.ownerDocument.defaultView;
    if (!win) return;
    const swallow = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    win.addEventListener("click", swallow, true);
    const off = () => win.removeEventListener("click", swallow, true);
    const end = () => {
      win.removeEventListener("pointerup", end, true);
      win.removeEventListener("pointercancel", end, true);
      setTimeout(off, 0);
    };
    win.addEventListener("pointerup", end, true);
    win.addEventListener("pointercancel", end, true);
  }

  private drop() {
    const drag = this.drag;
    if (!drag) return;
    const { columns } = this.rules;
    const moves = isMove(columns, drag.ids, drag.to);
    if (moves) {
      this.hand({ ids: [...drag.ids], to: drag.to }, drag.name);
      drag.handed = this.saying;
    }
    // A column that keeps its own order may have opened the place out of view.
    const sorted =
      columns.find((c) => c.id === drag.to.column)?.landsAt !== undefined;
    this.settle(moves && sorted);
  }

  private cancel() {
    const drag = this.drag;
    if (!drag) return;
    drag.to = drag.own;
    this.first = this.layout();
    this.rules.setDrag({ ids: drag.ids, height: drag.height, to: drag.own });
    this.settle();
  }

  /**
   * Glides the copy into the open place, then puts the cards back on the board; into a folded
   * column, to the strip's corner, fading as it goes. A stack whose move the app has yet to show
   * glides into the grabbed card's share of its place, where the move puts it.
   */
  private settle(reveal = false) {
    const drag = this.drag;
    if (!drag) return;
    if (drag.frame !== undefined)
      this.root?.ownerDocument.defaultView?.cancelAnimationFrame(drag.frame);
    this.release();
    const { ghost } = drag;
    const copy = ghost.firstElementChild as HTMLElement | null;
    // Whether the pointer rests where the copy lands, hovering the card it lands as.
    let under = false;
    const finish = (keep = false) => {
      if (this.drag === drag) {
        this.drag = undefined;
        // Before the render that draws it, so its box is there from its first frame.
        const card = under ? this.cards.get(drag.id)?.el : undefined;
        if (card?.isConnected) this.hovered(card);
        // A column of rows draws it afresh in that render, where it is marked as it is drawn:
        // marked once in the page, it would take its first style unmarked when the column
        // measures its rows, and its box fade in from nothing.
        const fresh = under && !card?.isConnected;
        if (fresh) this.hovering = drag.id;
        this.root?.removeAttribute("data-dragging");
        this.root?.removeAttribute("data-settling");
        // Rendered before the copy goes: from a transition's end or a frame, outside React's
        // events, the render would come after the next paint, and that frame show the place
        // empty.
        flushSync(() => {
          this.rules.setDrag(null);
          if (fresh) this.rules.setLanded(drag.id);
        });
        // Not drawn soon, scrolled out of the column's rows say: unmarked.
        if (fresh)
          setTimeout(() => {
            if (this.hovering !== drag.id) return;
            this.hovering = undefined;
            this.rules.setLanded(null);
          }, SETTLE_MS);
      }
      if (!keep) ghost.remove();
    };
    // Until the board shows the move the drop handed over, it would draw the cards where they
    // stood: the copy stays where it lands until then, as long as a glide takes at most.
    const deadline = performance.now() + SETTLE_MS;
    const whenShown = (then: () => void) => {
      if (
        this.drag !== drag ||
        this.landed(drag) ||
        performance.now() >= deadline
      )
        return then();
      requestAnimationFrame(() => whenShown(then));
    };
    // After the render that puts the open place where the cards land, which a quick release
    // can come before.
    requestAnimationFrame(() => {
      const strip = this.isFolded(drag.to.column)
        ? this.columns.get(drag.to.column)?.el
        : undefined;
      // The copy is of the grabbed card, which need not be the first of a stack.
      if (!strip) this.unfold(drag);
      // So the copy glides into a place in view.
      if (reveal) this.showPlace("instant");
      const slot =
        strip ??
        this.root?.querySelector<HTMLElement>("[data-slot=board-placeholder]");
      const r = slot?.getBoundingClientRect();
      // A stack still whole, its move yet to show, has its grabbed card's share of the place.
      let into: Box | undefined = r && !strip ? this.share(drag, r) : r;
      ghost.setAttribute("data-settling", "");
      if (strip) ghost.setAttribute("data-vanishing", "");
      if (into)
        ghost.style.transform = `translate(${into.left}px, ${into.top}px)`;
      // In the same glide the copy takes the card's own size and shadow, so the card that
      // replaces it looks the same; its box, which shows there only under the pointer; and the
      // ticks the board shows now, which the app may have changed on the drop.
      copy?.removeAttribute("data-held");
      copy?.style.removeProperty("box-shadow");
      const hover = (at: Box | undefined) => {
        under =
          !drag.touch &&
          !strip &&
          at !== undefined &&
          drag.x >= at.left &&
          drag.x < at.right &&
          drag.y >= at.top &&
          drag.y < at.bottom;
        copy?.toggleAttribute("data-hovered", under);
        this.retick(drag);
      };
      hover(into);
      // From here on the copy follows the ticks the app shows.
      drag.settling = true;
      // The place's dashed edge fades as the copy fills it, or it would show through the card's.
      this.root?.setAttribute("data-settling", "");
      // Under reduced motion and raymond the duration stays and the eased properties go.
      const { transitionDuration, transitionProperty } =
        getComputedStyle(ghost);
      const slides =
        r !== undefined &&
        transitionProperty !== "none" &&
        Number.parseFloat(transitionDuration) > 0;
      if (!slides) return whenShown(() => finish());
      const glides = () => ghost.getAnimations?.({ subtree: true }) ?? [];
      // Whether the last frame drew the copy short of where it lands.
      let short = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let frame = 0;
      const done = (event?: Event) => {
        // The glide's own, or the copy's: what fades inside them may end first.
        if (event && event.target !== ghost && event.target !== copy) return;
        clearTimeout(timer);
        cancelAnimationFrame(frame);
        ghost.removeEventListener("transitionend", done);
        if (!this.landed(drag) && performance.now() < deadline) {
          for (const each of glides())
            if (Number.isFinite(timeLeft(each))) each.finish();
          return whenShown(() => finish());
        }
        if (!short) return finish();
        // A late frame skipped the glide's last, and the first past its end draws the card: the
        // copy stays over it there, drawn where it lands, and goes in the next, so the card
        // never shows a step on from the copy's last frame.
        for (const each of glides())
          if (Number.isFinite(timeLeft(each))) each.finish();
        finish(true);
        // The end is heard in a frame before its callbacks run, so a frame asked for here can be
        // the one that draws the card: the copy goes in the frame after that one.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => ghost.remove()),
        );
      };
      ghost.addEventListener("transitionend", done);
      timer = setTimeout(done, SETTLE_MS);
      // A stack still whole is let down once the app shows its move; should the app have put
      // the grabbed card elsewhere than the move said, the copy turns to where it is.
      let whole = !strip && drag.ids.length > 1;
      // The glide ends between two frames, and its end is heard in the later, which draws the
      // card: the copy's last frame would stand a step short of it, the longer the glide the
      // farther. So the last frame before the end draws the copy where it lands, and the next
      // the card, judging when the next comes by the quickest gap between frames so far, a
      // 60Hz frame at most.
      let then: number | undefined;
      let gap = Number.POSITIVE_INFINITY;
      const near = (now: number) => {
        if (!ghost.isConnected) return;
        if (whole && this.landed(drag)) {
          whole = false;
          if (this.unfold(drag)) {
            const at = this.root
              ?.querySelector<HTMLElement>("[data-slot=board-placeholder]")
              ?.getBoundingClientRect();
            if (
              at &&
              into &&
              (Math.abs(at.left - into.left) >= 0.5 ||
                Math.abs(at.top - into.top) >= 0.5)
            ) {
              ghost.style.transform = `translate(${at.left}px, ${at.top}px)`;
              clearTimeout(timer);
              timer = setTimeout(done, SETTLE_MS);
            }
            into = at ?? into;
            hover(into);
          }
        }
        if (then !== undefined) gap = Math.min(gap, now - then);
        then = now;
        const all = glides();
        // As for the end heard: the glide's own, or the copy's look should it glide nowhere;
        // what never ends aside.
        const own = all.filter((each) => {
          const effect = each.effect as KeyframeEffect | null;
          return (
            (effect?.target === ghost || effect?.target === copy) &&
            Number.isFinite(Number(effect.getComputedTiming().endTime))
          );
        });
        const next = Math.min(gap, FRAME_MS) + FRAME_SLACK_MS;
        const due = (each: Animation) => timeLeft(each) <= next;
        short = own.some((each) => timeLeft(each) > 0);
        if (!short || gap === Number.POSITIVE_INFINITY || !own.every(due)) {
          frame = requestAnimationFrame(near);
          return;
        }
        for (const each of all) if (due(each)) each.finish();
        short = false;
        ghost.removeEventListener("transitionend", done);
        frame = requestAnimationFrame(() => done());
      };
      frame = requestAnimationFrame(near);
    });
  }

  /** Whether the board shows the move a drop handed over; a drop that handed none shows at once. */
  private landed(drag: Drag) {
    return !drag.handed || this.shown(drag.handed, this.rules.columns);
  }

  /**
   * The grabbed card's share of `place`, a stack's place still whole: the move puts the stack
   * there in the board's order, each card as tall as it was lifted. The first card's share too
   * ends at its own foot, or a pointer let go over the cards under it would hover the copy.
   */
  private share(drag: Drag, place: Box): Box {
    const i = Math.max(0, drag.ids.indexOf(drag.id));
    const top = drag.heights
      .slice(0, i)
      .reduce((at, height) => at + height + drag.gap, place.top);
    return {
      left: place.left,
      right: place.right,
      top,
      bottom: top + drag.single,
    };
  }

  /**
   * Gives a drag's copy the ticks the board shows now, which the app may have changed since the
   * lift, clearing them as it moves the cards, say: let go, the copy eases them off as it eases
   * off its lift. A box the card it lands as will show shows that card's tick; one that goes in
   * the glide keeps the copy's, and fades with it.
   */
  private retick(drag: Drag) {
    const { ghost } = drag;
    const copy = ghost.firstElementChild;
    const { selected } = this.rules;
    ghost.toggleAttribute("data-selecting", selected.length > 0);
    if (!copy) return;
    const on = selected.includes(drag.id);
    // As React writes the card's: shadcn's `data-selected:`, which an app's build takes, reads
    // `="true"` alone.
    if (on) copy.setAttribute("data-selected", "true");
    else copy.removeAttribute("data-selected");
    const check = copy.querySelector(
      "[data-slot=board-card-select] [role=checkbox]",
    );
    const shows =
      drag.touch || selected.length > 0 || copy.hasAttribute("data-hovered");
    if (!shows || !check) return;
    const mark = "[data-slot=checkbox-indicator]";
    if ((check.getAttribute("data-state") === "checked") !== on) {
      check.setAttribute("data-state", on ? "checked" : "unchecked");
      check.setAttribute("aria-checked", String(on));
      if (!on) check.querySelector(mark)?.remove();
    }
    // The card's own, which the board draws hidden while it is lifted. A box ticked now draws its
    // mark a render or two after the board's: a render later for an app whose cards do not
    // render with the board, and one more for the mark's own presence. Both come before the
    // next frame, which asks again.
    if (on && !check.querySelector(mark)) {
      const own = this.cards.get(drag.id)?.el.querySelector(mark);
      if (own) check.append(own.cloneNode(true));
      else requestAnimationFrame(() => this.ruled());
    }
  }

  /** The board's rules changed: a copy gliding into place takes on the ticks shown now. */
  ruled() {
    const drag = this.drag;
    if (drag?.settling) this.retick(drag);
  }

  /**
   * Lets a stack's cards down where the board shows them, the grabbed one's place alone kept
   * open for the copy: they land in the order the app gives them, the grabbed one wherever that
   * puts it, and called off, each goes back to where it stood. A card between them that this
   * moves slides there. A move the app has yet to make shows nowhere, and leaves the place open
   * whole: false then.
   */
  private unfold(drag: Drag) {
    if (drag.ids.length < 2 || !this.landed(drag)) return false;
    const to = placeOf(this.rules.columns, drag.id, [drag.id]);
    if (!to) return false;
    const landing = drag.ids.filter((id) => id !== drag.id);
    drag.ids = [drag.id];
    drag.to = to;
    drag.height = drag.single;
    this.first = this.layout();
    flushSync(() =>
      this.rules.setDrag({ ids: drag.ids, height: drag.height, to, landing }),
    );
    return true;
  }

  /**
   * The card a drag let go of under the pointer: its box shows, as the copy's did, until the
   * browser's hover has it, which comes a frame or more after a card is drawn under a pointer at
   * rest; for a glide's length at most, should it never come.
   */
  private hovered(card: HTMLElement, after?: () => void) {
    this.unhover?.();
    const win = card.ownerDocument.defaultView;
    if (!win) return;
    card.setAttribute("data-hovered", "");
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = () => {
      win.cancelAnimationFrame(frame);
      clearTimeout(timer);
      card.removeAttribute("data-hovered");
      if (this.unhover === off) this.unhover = undefined;
      after?.();
    };
    const check = () => {
      if (card.matches(":hover")) off();
      else frame = win.requestAnimationFrame(check);
    };
    frame = win.requestAnimationFrame(check);
    timer = setTimeout(off, SETTLE_MS);
    this.unhover = off;
  }

  key(id: string, step: BoardStep) {
    if (this.drag || !this.movable(id)) return;
    const { columns, folded } = this.rules;
    const ids = this.carried(id);
    const to = stepCards(columns, id, ids, step, folded);
    if (!to || !isMove(columns, ids, to)) return;
    this.hand({ ids, to }, this.nameFor(ids), { id, name: this.nameOf(id) });
  }

  /**
   * Folds `column` to a strip, or opens it: the folded ids go to `onFoldedChange` in the board's
   * order, after any the app keeps for a column not on the board. Folding takes the column's
   * cards out of the ticks first, so nobody moves cards they cannot see.
   */
  fold(column: string) {
    const { columns, folded, onFoldedChange, onSelectedChange } = this.rules;
    if (!onFoldedChange) return;
    const folding = !folded.has(column);
    if (folding && onSelectedChange) {
      const hidden = new Set(
        columns.find((each) => each.id === column)?.items ?? [],
      );
      const kept = boardOrder(columns).filter(
        (each) => this.pending.has(each) && !hidden.has(each),
      );
      if (kept.length < this.pending.size) {
        this.pending = new Set(kept);
        onSelectedChange(kept);
      }
    }
    const ids = new Set(columns.map((each) => each.id));
    onFoldedChange([
      ...columns
        .map((each) => each.id)
        .filter((each) => (each === column ? folding : folded.has(each))),
      ...[...folded].filter((each) => !ids.has(each)),
    ]);
  }

  /** Starts `carry`, or stops it, until the next press anywhere on the page. */
  private carryTo(carry: (Carry & { name: string }) | undefined) {
    this.carryOff?.();
    this.carryOff = undefined;
    const was = this.carry;
    this.carry = carry;
    if (carry) {
      const doc = this.root?.ownerDocument;
      const off = () => this.carryTo(undefined);
      doc?.addEventListener("pointerdown", off, true);
      this.carryOff = () => doc?.removeEventListener("pointerdown", off, true);
    }
    if (was?.id !== carry?.id || was?.column !== carry?.column)
      this.rules.setCarry(
        carry ? { id: carry.id, column: carry.column } : null,
      );
  }

  /** The focus left `column`'s button: Alt and an arrow there no longer move the card. */
  leftFold(column: string) {
    if (this.carry?.column === column) this.carryTo(undefined);
  }

  /**
   * The board's data changed: once it shows the last move handed over, say where it landed and
   * give the focus back. A change that does not show it, the app's own or someone else's, says
   * nothing and keeps the focus where the reader left it.
   */
  changed(before: readonly BoardColumnPlaces[]) {
    const { columns, labels } = this.rules;
    const saying = this.saying;
    let focus: { id: string; name?: string } | undefined;
    if (saying && this.shown(saying, columns)) {
      this.saying = undefined;
      const [first] = saying.ids;
      const column = columns.find((c) => c.id === saying.to.column);
      if (first !== undefined && column)
        this.announce(
          labels.moved(
            saying.name,
            this.columnName(column.id),
            column.items.indexOf(first) + 1,
            column.count ?? column.items.length,
          ),
        );
      const focusing = this.focusing;
      this.focusing = undefined;
      if (focusing && this.focusFree(focusing.id)) focus = focusing;
    }
    // Moved on from the folded column it was carried into, by whatever means.
    const carry = this.carry;
    if (carry && columnOf(columns, carry.id)?.id !== carry.column)
      this.carryTo(undefined);
    if (!focus) {
      const id = this.dropped(before);
      if (id !== undefined) focus = { id };
    }
    if (focus) this.giveFocus(focus.id, focus.name);
  }

  /**
   * Gives the focus to card `id`'s link. A card its column has not drawn takes it once the app,
   * asked through the column's `scrollToRow`, draws it, if the reader has not acted meanwhile.
   * A card in a folded column is drawn nowhere: its column's button takes the focus, and with
   * the `name` of a card moved there by key, Alt and an arrow there move it on.
   */
  private giveFocus(id: string, name?: string) {
    const column = columnOf(this.rules.columns, id);
    if (column && this.isFolded(column.id)) {
      const button = this.folds.get(column.id);
      if (!button?.isConnected) return;
      // Before the focus moves, so the button it leaves does not call the new carry off.
      this.carryTo(
        name === undefined ? undefined : { id, column: column.id, name },
      );
      button.focus();
      return;
    }
    const card = this.cards.get(id)?.el;
    if (card?.isConnected) return focusCard(card);
    const doc = this.root?.ownerDocument;
    if (!doc || (doc.activeElement && doc.activeElement !== doc.body)) return;
    const reveal = column && this.reveal.get(column.id);
    if (!column || !reveal) return;
    this.await(id);
    // Not dragging, a column's rows are its cards, one for one.
    reveal(column.items.indexOf(id));
  }

  /** Waits for card `id` to be drawn, until the reader presses, types or puts the focus elsewhere. */
  private await(id: string) {
    this.forget();
    const doc = this.root?.ownerDocument;
    if (!doc) return;
    const forget = () => this.forget();
    const focusin = (e: FocusEvent) => {
      const to = e.target as Node | null;
      if (to === doc.body || (to && this.cards.get(id)?.el.contains(to)))
        return;
      this.forget();
    };
    doc.addEventListener("pointerdown", forget, true);
    doc.addEventListener("keydown", forget, true);
    doc.addEventListener("focusin", focusin, true);
    this.awaiting = {
      id,
      off: () => {
        doc.removeEventListener("pointerdown", forget, true);
        doc.removeEventListener("keydown", forget, true);
        doc.removeEventListener("focusin", focusin, true);
      },
    };
  }

  private forget() {
    this.awaiting?.off();
    this.awaiting = undefined;
  }

  /** The card awaited has been drawn: it takes the focus, still on the page. */
  private arrived(card: HTMLElement) {
    this.forget();
    const doc = card.ownerDocument;
    if (doc.activeElement && doc.activeElement !== doc.body) return;
    focusCard(card);
  }

  /**
   * Whether the focus is still the card's to take: on the page, in the card itself, or on the
   * button of the folded column it was carried into.
   */
  private focusFree(id: string) {
    const doc = this.root?.ownerDocument;
    const active = doc?.activeElement;
    if (!doc || !active || active === doc.body) return true;
    const carry = this.carry;
    if (carry?.id === id && this.folds.get(carry.column) === active)
      return true;
    return this.cards.get(id)?.el.contains(active) ?? false;
  }

  /**
   * The card whose focus this change dropped to the page: a control in it, a menu's Move to say,
   * moved it to another column, which takes the card down with the element focused in it and
   * puts it up anew there. Focus left somewhere still on the page is the user's, and stays. A
   * card only scrolled out of a column that draws the rows near its view took the focus with
   * it, which is no move, and the column is not scrolled back to it.
   */
  private dropped(before: readonly BoardColumnPlaces[]) {
    const held = this.held;
    if (!held || held.el.isConnected) return;
    const doc = held.el.ownerDocument;
    if (doc.activeElement && doc.activeElement !== doc.body) return;
    const drawn = this.cards.get(held.id)?.el.isConnected;
    const now = columnOf(this.rules.columns, held.id);
    if (!drawn && (!now || now.id === columnOf(before, held.id)?.id)) return;
    this.held = undefined;
    return held.id;
  }

  announce(text: string) {
    const region = this.region;
    if (!region) return;
    region.textContent = "";
    // A new node each time, so the same words twice are said twice.
    const span = region.ownerDocument.createElement("span");
    span.textContent = text;
    region.append(span);
  }

  /** Ticks or unticks `id`; with `extend`, every card from the last one ticked takes its state. */
  select(id: string, on: boolean, extend: boolean) {
    // A folded column's cards are out of sight, and out of the range.
    const order = this.openOrder();
    const from = extend && this.anchor ? order.indexOf(this.anchor) : -1;
    const to = order.indexOf(id);
    const span =
      from >= 0 && to >= 0
        ? order.slice(Math.min(from, to), Math.max(from, to) + 1)
        : [id];
    this.anchor = id;
    this.tick(span, on);
  }

  /** Sets the cards a sweep crossed to `on`; a Shift-click then runs from the last of them. */
  paint(ids: readonly string[], on: boolean) {
    const last = ids.at(-1);
    if (last === undefined) return;
    this.anchor = last;
    this.tick(ids, on);
  }

  private tick(ids: readonly string[], on: boolean) {
    const { columns, onSelectedChange } = this.rules;
    if (!onSelectedChange) return;
    const picked = new Set(this.pending);
    for (const each of ids) {
      if (on) picked.add(each);
      else picked.delete(each);
    }
    const next = boardOrder(columns).filter((each) => picked.has(each));
    this.pending = new Set(next);
    onSelectedChange(next);
  }

  destroy() {
    this.forget();
    this.unhover?.();
    this.hovering = undefined;
    this.carryOff?.();
    this.carryOff = undefined;
    if (this.drag) {
      this.drag.ghost.remove();
      this.drag = undefined;
    }
    this.release();
  }
}

/** Puts the focus on a card's link, and the card in view. */
function focusCard(card: HTMLElement) {
  const target =
    card.querySelector<HTMLElement>("[data-slot=board-card-link]") ?? card;
  target.focus({ preventScroll: false });
  target.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

const samePlace = (a: BoardPlace, b: BoardPlace) =>
  a.column === b.column && a.index === b.index;

/**
 * How far `list` scrolls, nearest, to show `el` whole inside its padding: 0 when it shows, and
 * to its top when it is taller than the room.
 */
function offView(list: HTMLElement, el: HTMLElement) {
  const style = getComputedStyle(list);
  const box = list.getBoundingClientRect();
  const top =
    box.top + list.clientTop + (Number.parseFloat(style.paddingTop) || 0);
  const bottom =
    box.top +
    list.clientTop +
    list.clientHeight -
    (Number.parseFloat(style.paddingBottom) || 0);
  const r = el.getBoundingClientRect();
  if (r.top < top) return r.top - top;
  if (r.bottom > bottom) return Math.min(r.bottom - bottom, r.top - top);
  return 0;
}

/** How far a slide has an element from where it is laid out, read from its `translate` now. */
function slidOf(el: HTMLElement) {
  const { translate } = getComputedStyle(el);
  if (!translate || translate === "none") return 0;
  return Number.parseFloat(translate.split(" ")[1] ?? "0") || 0;
}

/**
 * How long an animation has yet to run, on its own clock: one endless, or not yet started, never
 * ends.
 */
function timeLeft(animation: Animation) {
  const { endTime, localTime } = animation.effect?.getComputedTiming() ?? {};
  return typeof endTime === "number" && typeof localTime === "number"
    ? endTime - localTime
    : Number.POSITIVE_INFINITY;
}

// Literal, not built from shared strings: Tailwind only generates the classes it finds written
// out. The copy floats as a menu does; it glides into place only once it is let go, and into a
// folded column fades as it goes. Its count fades as the cards it stood for land.
const GHOST =
  "group/board-ghost pointer-events-none fixed top-0 left-0 z-50 m-0 list-none p-0 data-settling:transition-[transform,opacity] data-settling:duration-150 data-settling:ease-out data-vanishing:opacity-0 motion-reduce:data-settling:transition-none raymond:data-settling:transition-none";

const GHOST_COUNT =
  "absolute -top-2 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 font-medium text-primary-foreground text-ui-xs tabular-nums shadow-raised transition-opacity duration-150 ease-out [:where([data-slot=board-ghost])[data-settling]_&]:opacity-0 motion-reduce:transition-none raymond:rounded-none raymond:shadow-none raymond:transition-none";

/** What a board's parts draw from: its drag's state, and the props it last rendered with. */
interface BoardShared {
  drag: DragState | null;
  carry: Carry | null;
  /** A card let go under the pointer that a column of rows draws afresh, marked hovered. */
  landed: string | null;
  columns: readonly BoardColumnPlaces[];
  selected: ReadonlySet<string>;
  labels: BoardLabels;
  folded: ReadonlySet<string>;
  /** Whether each column's header draws its button to fold. */
  foldable: boolean;
  tint: "column" | "header";
}

/**
 * Holds what a board's parts draw from, each part reading only its share (`useShare`): a change
 * draws again the parts whose share it changed, not every card and column on the board, as a
 * context's new value would.
 */
class BoardStore {
  state: BoardShared;
  private readonly listeners = new Set<() => void>();

  constructor(state: BoardShared) {
    this.state = state;
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Changes the drag's state, outside a render, and has the parts it changes draw again. */
  set(change: Partial<BoardShared>) {
    this.state = { ...this.state, ...change };
    this.emit();
  }

  emit() {
    for (const listener of [...this.listeners]) listener();
  }
}

/**
 * A part's share of what its board shares, worked out as the part renders. When the board's
 * state changes outside a render that drew the part, the part draws again only if its share did;
 * an equal share keeps the value it had, so what is worked out from it need not be again.
 */
function useShare<T>(
  store: BoardStore | null,
  select: (state: BoardShared) => T,
  same: (a: T, b: T) => boolean = Object.is,
  none?: T,
): T {
  const drawn = React.useRef<{
    select: (state: BoardShared) => T;
    same: (a: T, b: T) => boolean;
    value: T;
  } | null>(null);
  const next = store ? select(store.state) : (none as T);
  const last = drawn.current;
  const value = last && same(last.value, next) ? last.value : next;
  const [, redraw] = React.useReducer((n: number) => n + 1, 0);
  React.useLayoutEffect(() => {
    drawn.current = { select, same, value };
  });
  // A layout effect, so the board's own, which runs after its parts', finds each one listening.
  React.useLayoutEffect(() => {
    if (!store) return;
    return store.subscribe(() => {
      const shown = drawn.current;
      if (shown && !shown.same(shown.value, shown.select(store.state)))
        redraw();
    });
  }, [store]);
  return value;
}

/** Whether two shares of plain values hold the same values. */
function sameFields<T extends object>(a: T, b: T) {
  for (const key in a) if (!Object.is(a[key], b[key])) return false;
  return true;
}

const BoardContext = React.createContext<{
  engine: Engine;
  store: BoardStore;
} | null>(null);
const ColumnContext = React.createContext<string | null>(null);
/** Whether the column is folded to a strip, and the name its `BoardColumn` was given. */
const ColumnStateContext = React.createContext<{
  folded: boolean;
  name?: string;
}>({ folded: false });
/** Whether the cards stand in rows the app lays out, which the board puts in no order. */
const RowsContext = React.createContext(false);
const CardContext = React.createContext<{ id: string; name?: string } | null>(
  null,
);

function useBoard(part: string) {
  const context = React.useContext(BoardContext);
  if (!context) throw new Error(`${part} must be inside a Board.`);
  return context;
}

/**
 * Cards in columns, moved between them by hand: each column a `BoardColumn` with its
 * `BoardCards`, each card a `BoardCard`. A card is dragged anywhere but its controls, lifted by a
 * held finger on a touch screen, or moved with Alt and the arrow keys from its link; a ticked
 * card carries the others ticked with it. With `onSelectedChange`, a press on a card's box
 * dragged across other cards ticks them all, across columns, or unticks them from a ticked box;
 * the board scrolls a column at its top and foot and itself at its ends on the way. A column
 * with `landsAt` keeps its own order: cards move into it, never within it. A column in `folded`
 * is a strip that draws none of its cards, and still takes them dragged or moved by key; with
 * `onFoldedChange` each column's header has its button to fold and open it. The component
 * changes no data: `onMove` hears each move, which `moveCards` applies. The board is a group,
 * named by its `aria-label`.
 */
function Board({
  columns,
  onMove,
  selected = [],
  onSelectedChange,
  canMove,
  disabled = false,
  labels,
  tint = "column",
  folded = NONE,
  onFoldedChange,
  className,
  ref,
  children,
  onPointerDownCapture,
  ...props
}: BoardProps) {
  const merged = { ...LABELS, ...labels };
  const picked = React.useMemo(() => new Set(selected), [selected]);
  const shut = React.useMemo(() => new Set(folded), [folded]);
  const given = {
    columns,
    selected: picked,
    labels: merged,
    folded: shut,
    foldable: onFoldedChange !== undefined,
    tint,
  };
  const [board] = React.useState(() => ({
    engine: new Engine(),
    store: new BoardStore({ drag: null, carry: null, landed: null, ...given }),
  }));
  const { engine, store } = board;
  // As it renders, so the parts that render with it draw from these props; those that do not
  // are checked once it has rendered.
  store.state = { ...store.state, ...given };
  const sweep = useSweepSelect({
    isSelected: (id) => picked.has(id),
    paint: (ids, on) => engine.paint(ids, on),
    scrollSideways: true,
  });

  // The parts whose share of these props changed, though they did not render with the board.
  React.useLayoutEffect(() => {
    store.emit();
  });

  // Runs before any handler can: the handlers read the rules from here.
  React.useLayoutEffect(() => {
    engine.pending = picked;
    engine.rules = {
      columns,
      selected,
      onMove,
      onSelectedChange,
      canMove,
      disabled,
      labels: merged,
      folded: shut,
      onFoldedChange,
      setDrag: (drag) => store.set({ drag }),
      setCarry: (carry) => store.set({ carry }),
      setLanded: (landed) => store.set({ landed }),
    };
    engine.ruled();
  });

  const shape = JSON.stringify(columns.map((c) => [c.id, c.items]));
  const last = React.useRef({ shape, columns });
  React.useLayoutEffect(() => {
    if (last.current.shape === shape) return;
    const before = last.current.columns;
    last.current = { shape, columns };
    engine.changed(before);
  }, [engine, shape, columns]);

  React.useEffect(() => {
    const root = engine.root;
    if (!root) return;
    const region = root.ownerDocument.createElement("span");
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    region.className = "sr-only";
    root.after(region);
    engine.region = region;
    return () => {
      engine.destroy();
      region.remove();
      if (engine.region === region) engine.region = null;
    };
  }, [engine]);

  const rootRef = React.useMemo(
    () =>
      mergeRefs((el: HTMLElement | null) => {
        engine.root = el;
      }, ref),
    [engine, ref],
  );

  return (
    <BoardContext.Provider value={board}>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is a form's, and holds its min-content width, so the board would not scroll sideways */}
      <div
        ref={rootRef}
        data-slot="board"
        data-selecting={selected.length > 0 ? "" : undefined}
        role="group"
        // Its parts read the states it toggles under a drag (data-dragging, data-settling,
        // data-selecting) as `[:where([data-slot=board])[data-…]_&]:`, never
        // `group-data-…/board:`: Tailwind writes that `.part:is(… [data-…] *)`, from which
        // Chromium cannot tell which elements the state styles, and each toggle restyled
        // everything in the board. The copy's and a column's cards' states likewise, and a
        // card's and a header's own, their hover included (`group-hover/…:` is the same). The grab
        // cursor is set here alone: Chromium and Firefox show the cursor of the element holding
        // the pointer, the board, wherever the pointer goes. Each column sets its own under a
        // drag, so the change stops there: inherited further, it restyled every element of the
        // board outside the cards, and every card. WebKit shows the cursor of what is under the
        // pointer: over a card the grab cursor its hit area draws (BoardCardLink), over the place
        // the place's (BoardPlaceholder), over the rest of a column the column's own. Nothing
        // the cards inherit changes under a drag (the engine captures the pointer instead), as a
        // change there restyles every element of every card.
        className={cn(
          "group/board flex min-h-0 gap-3 overflow-x-auto overscroll-x-contain p-3 data-dragging:cursor-grabbing max-md:snap-x max-md:snap-mandatory max-md:data-dragging:snap-none max-md:data-sweeping:snap-none max-md:scroll-px-3 max-md:gap-2 raymond:gap-2",
          className,
        )}
        onPointerDownCapture={
          onSelectedChange
            ? (event) => {
                onPointerDownCapture?.(event);
                sweep.onPointerDownCapture(event);
              }
            : onPointerDownCapture
        }
        {...props}
      >
        <TooltipProvider>{children}</TooltipProvider>
        <BoardSlide engine={engine} store={store} />
      </div>
    </BoardContext.Provider>
  );
}

const NONE: readonly string[] = [];

/**
 * Slides the cards the open place moved, after the render that moved it and before it is
 * painted. Last in the board, so its effect runs after every part's in that render; a component
 * of its own, so a drag that moves the place renders it and the parts, not the board and what
 * the board wraps.
 */
function BoardSlide({ engine, store }: { engine: Engine; store: BoardStore }) {
  const drag = useShare(store, (state) => state.drag);
  React.useLayoutEffect(() => {
    engine.drawn = drag?.to ?? null;
    engine.slide();
  });
  return null;
}

/**
 * A column of the board: a lane sunk to the page's ground, which its cards stand in. `name`
 * is what a move is said to land in, and what its button to fold names; by default its
 * `BoardColumnTitle`'s text. A `color` runs a band of it along the lane's top and tints the
 * lane, or its header (the board's `tint`); `--board-column-color` holds it for a mark of the
 * app's own in the header.
 */
function BoardColumn({
  id,
  name,
  color,
  exact = false,
  className,
  style,
  ref,
  ...props
}: React.ComponentProps<"section"> & {
  id: string;
  name?: string;
  /**
   * The colour of the column's stage: a name from `TAG_COLORS`, which the theme draws, or any
   * CSS colour value, drawn from the theme's tag colours at its hue, as `Badge` draws a tag's.
   * Absent, or a value that does not parse, the lane is the ground's.
   */
  color?: TagColor | (string & {});
  /** Draw a colour value as it is, as `Badge`'s `exact` does. */
  exact?: boolean;
}) {
  const { engine, store } = useBoard("BoardColumn");
  const { target, shut, tint } = useShare(
    store,
    (state) => ({
      target: state.drag?.to?.column === id,
      shut: state.folded.has(id),
      tint: state.tint,
    }),
    sameFields,
  );
  const register = React.useMemo(
    () => mergeRefs(engine.register(engine.columns, id, name), ref),
    [engine, id, name, ref],
  );
  const state = React.useMemo(() => ({ folded: shut, name }), [shut, name]);
  const ink = tagInkOf(color, exact);
  // A colour as it is may not stand off the strip it rings: the ring takes the theme's at its hue.
  const ring = tagInkOf(color, false);
  return (
    <ColumnContext.Provider value={id}>
      <ColumnStateContext.Provider value={state}>
        <section
          ref={register}
          data-slot="board-column"
          data-target={target ? "" : undefined}
          data-folded={shut ? "" : undefined}
          data-color={ink === undefined ? undefined : ""}
          data-tint={ink === undefined ? undefined : tint}
          className={cn(COLUMN, className)}
          style={
            ink === undefined
              ? style
              : ({
                  "--board-column-color": ink,
                  "--board-column-ring": ring,
                  ...style,
                } as React.CSSProperties)
          }
          {...props}
        />
      </ColumnStateContext.Provider>
    </ColumnContext.Provider>
  );
}

// Folded, the lane is a strip 40px wide at every width, its button's hit area stretched over
// it. A strip a drag would drop into takes a ring inside its edge: the primary's, as what may be
// done; under raymond inside the sunken bevel, which stays. A colour runs a band 3px tall along
// the top and is mixed into the lane's ground, the whole lane's or, with the board's tint
// `header`, the header's alone; a strip takes it whole either way, a step more of it under a
// drag, and the ring in the colour, the theme's at its hue. The shares are LANE_TINT's and
// LANE_TARGET's (@orz/themes), written out as Tailwind needs them; a test holds them alike.
// Under raymond the ground is the window, the band takes the window text's edge a tag's swatch
// has, and the ring stays the highlight: the style's tag colours are Windows' own, yellow among
// them. Under a drag a column takes `cursor: auto`, the value it inherits where the app sets
// none around the board: its style stays as it was, and the board's grab cursor reaches no
// further (see Board). Out of a drag, it inherits whatever the app sets.
const COLUMN = [
  "group/board-column flex min-h-0 w-[85%] shrink-0 snap-start flex-col rounded-surface bg-ground [:where([data-slot=board])[data-dragging]_&]:cursor-auto md:w-auto md:min-w-56 md:max-w-[28rem] md:flex-1 md:basis-0 data-folded:relative data-folded:w-10 data-folded:min-w-0 data-folded:max-w-none data-folded:flex-none data-folded:data-target:shadow-[inset_0_0_0_2px_var(--board-column-ring,var(--primary))] raymond:rounded-none raymond:bg-(--window) raymond:shadow-sunken raymond:data-folded:data-target:shadow-[var(--shadow-sunken),inset_0_0_0_4px_var(--primary)]",
  "[--board-lane:var(--ground)] [--board-tint:8%] [--board-target:11%] dark:[--board-tint:11%] dark:[--board-target:14%] raymond:[--board-lane:var(--window)]",
  "data-color:border-t-3 data-color:border-t-(color:--board-column-color) data-[tint=column]:data-color:bg-[color-mix(in_oklab,var(--board-column-color)_var(--board-tint),var(--board-lane))] data-folded:data-color:bg-[color-mix(in_oklab,var(--board-column-color)_var(--board-tint),var(--board-lane))] data-folded:data-target:data-color:bg-[color-mix(in_oklab,var(--board-column-color)_var(--board-target),var(--board-lane))]",
  "raymond:data-color:border-t-5 raymond:data-color:[border-image:linear-gradient(var(--foreground)_1px,var(--board-column-color)_1px_4px,var(--foreground)_4px)_5_0_0/5px_0_0]",
];

/**
 * The button at the end of a column's header that folds it to a strip, and at the top of the
 * strip that opens it again, its hit area the whole strip. Open, it waits for the pointer on
 * the header, or the focus; a touch screen shows it throughout.
 */
function BoardColumnFold() {
  const { engine, store } = useBoard("BoardColumnHeader");
  const column = React.useContext(ColumnContext);
  const { folded, name } = React.useContext(ColumnStateContext);
  if (column === null)
    throw new Error("BoardColumnHeader must be inside a BoardColumn.");
  const [text, setText] = React.useState<string>();
  // The title's text is read once the column has registered it; a server render has none.
  React.useEffect(() => {
    if (name === undefined) setText(engine.columnName(column));
  });
  const register = React.useMemo(
    () => engine.registerFold(column),
    [engine, column],
  );
  const named = name ?? text ?? column;
  const { label, carrying } = useShare(
    store,
    (state) => ({
      label: folded ? state.labels.unfold(named) : state.labels.fold(named),
      carrying: state.carry?.column === column,
    }),
    sameFields,
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          ref={register}
          type="button"
          variant="ghost"
          size="icon"
          data-slot="board-column-fold"
          aria-label={label}
          aria-keyshortcuts={
            carrying ? "Alt+ArrowLeft Alt+ArrowRight" : undefined
          }
          className={folded ? FOLD_SHUT : FOLD_OPEN}
          onClick={() => engine.fold(column)}
          onBlur={() => engine.leftFold(column)}
          onKeyDown={(event) => {
            const step = KEYS[event.key];
            if (
              (step !== "left" && step !== "right") ||
              !event.altKey ||
              event.ctrlKey ||
              event.metaKey ||
              event.shiftKey
            )
              return;
            const carried = engine.carry;
            if (carried?.column !== column) return;
            event.preventDefault();
            engine.key(carried.id, step);
          }}
        >
          {folded ? <UnfoldHorizontalIcon /> : <FoldHorizontalIcon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

// Open, it stands 6px in from the lane's edge. Where the pointer can hover it shows under the
// pointer on the header or with the focus, which are written under can-hover: as the class that
// hides it is, so they outweigh it; a drag hides it, and takes no pointer on it either way. On
// touch under raymond it is a pixel taller than the room a band leaves the header, and gives the
// pixel back rather than push the cards down.
const FOLD_OPEN =
  "-mr-1.5 ml-auto text-muted-foreground duration-100 raymond:group-data-color/board-column:touch:-my-px can-hover:opacity-0 can-hover:[@media(hover:hover)]:[:where([data-slot=board-column-header]):hover_&]:opacity-100 can-hover:focus-visible:opacity-100 [:where([data-slot=board])[data-dragging]_&]:invisible [:where([data-slot=board])[data-dragging]_&]:pointer-events-none motion-reduce:transition-none raymond:transition-none";
// Folded, it heads the strip, and its ::before covers the strip, which is what it is placed by:
// not the button, nor on touch its hit area's layout containment, nor a press's nudge, whose
// translate would shrink the ::before to the button under the pointer and send the click that
// ends the press to the header.
const FOLD_SHUT =
  "static order-first text-muted-foreground translate-none! before:absolute before:inset-0 touch:contain-none [:where([data-slot=board])[data-dragging]_&]:pointer-events-none";

// Its text starts where a card's does: the lane's padding, the card's edge and its own. A lane's
// band takes its height out of the header's, under every pointer, so the cards stay where they
// were: 3px, and under raymond 5px with its edge.
const HEADER =
  "group/board-column-header flex min-h-11 shrink-0 items-center gap-2 pt-1 pr-3 pl-[calc(--spacing(5)+1px)] text-ui touch:min-h-touch group-data-color/board-column:min-h-[calc(--spacing(11)-3px)] group-data-color/board-column:pt-px group-data-color/board-column:touch:min-h-[calc(var(--spacing-touch)-3px)] raymond:group-data-color/board-column:min-h-[calc(--spacing(11)-5px)] raymond:group-data-color/board-column:pt-0 raymond:group-data-color/board-column:touch:min-h-[calc(var(--spacing-touch)-5px)]";
// With the board's tint `header`, the lane's colour is the header's alone; under raymond the
// header stands inside the well's 2px bevel, its text where it was.
const HEADER_TINT =
  "group-data-[tint=header]/board-column:bg-[color-mix(in_oklab,var(--board-column-color)_var(--board-tint),var(--board-lane))] raymond:group-data-[tint=header]/board-column:mx-0.5 raymond:group-data-[tint=header]/board-column:mt-0.5 raymond:group-data-[tint=header]/board-column:pr-2.5 raymond:group-data-[tint=header]/board-column:pl-[calc(--spacing(5)-1px)] raymond:group-data-color/board-column:group-data-[tint=header]/board-column:min-h-[calc(--spacing(11)-7px)] raymond:group-data-color/board-column:group-data-[tint=header]/board-column:touch:min-h-[calc(var(--spacing-touch)-7px)]";
// Down the strip, Han upright and Latin on its side; nothing an app hangs past the header's
// edge, a dot before the title say, leaves the strip. Its button stands 6px from the strip's
// top, a band's included.
const HEADER_FOLDED =
  "min-h-0 px-0 pt-1.5 [writing-mode:vertical-rl] *:m-0 touch:min-h-0 group-data-color/board-column:pt-[3px] raymond:group-data-color/board-column:pt-px";

/**
 * The column's heading row: its `BoardColumnTitle`, a `BoardColumnCount`, and any actions; at
 * its end, the board's button to fold the column when it has `onFoldedChange`. Folded, it runs
 * down the strip, under that button.
 */
function BoardColumnHeader({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const foldable = useShare(
    React.useContext(BoardContext)?.store ?? null,
    (state) => state.foldable,
    Object.is,
    false,
  );
  const { folded } = React.useContext(ColumnStateContext);
  return (
    <div
      data-slot="board-column-header"
      className={cn(HEADER, folded ? HEADER_FOLDED : HEADER_TINT, className)}
      {...props}
    >
      {children}
      {/* Last whether folded or not, so it is the same element and keeps the focus. */}
      {foldable && <BoardColumnFold />}
    </div>
  );
}

/** The column's name; an `h3` unless `asChild` makes it the heading the page needs. */
function BoardColumnTitle({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"h3"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "h3";
  return (
    <Comp
      data-slot="board-column-title"
      className={cn(
        "flex min-w-0 items-center gap-2 font-semibold text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/** How many cards the column holds. */
function BoardColumnCount({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="board-column-count"
      className={cn("text-muted-foreground tabular-nums", className)}
      {...props}
    />
  );
}

/**
 * The column's cards, which scroll on their own. While a drag hangs over the column it holds
 * the place the cards would land, as tall as the card grabbed. A folded column draws none of
 * it.
 */
function BoardCards({
  scrollToRow,
  className,
  children,
  ref,
  ...props
}: React.ComponentProps<"ul"> & {
  /**
   * For a column that draws only the rows near its view: brings row `index` of
   * `useBoardRows` into view, so a card moved there can take the focus. With it the column
   * lays out the rows `useBoardRows` gives, the place a drag opens as a `BoardPlaceholder`,
   * and the board draws no place and orders no card in it.
   */
  scrollToRow?: (index: number) => void;
}) {
  const { engine, store } = useBoard("BoardCards");
  const column = React.useContext(ColumnContext);
  if (column === null)
    throw new Error("BoardCards must be inside a BoardColumn.");
  const { folded } = React.useContext(ColumnStateContext);
  // Where in it the drag would land, if it would land here.
  const at = useShare(store, (state) =>
    state.drag?.to?.column === column ? state.drag.to.index : null,
  );
  const register = React.useMemo(
    () => mergeRefs(engine.registerList(column), ref),
    [engine, column, ref],
  );
  React.useLayoutEffect(() => {
    if (!scrollToRow || folded) return;
    engine.reveal.set(column, scrollToRow);
    return () => {
      if (engine.reveal.get(column) === scrollToRow)
        engine.reveal.delete(column);
    };
  });
  const rows = scrollToRow !== undefined;
  // A strip draws none of its cards, nor what stands among them.
  if (folded) return null;
  return (
    <RowsContext.Provider value={rows}>
      <ul
        ref={register}
        data-slot="board-cards"
        data-open={at === null ? undefined : ""}
        className={cn(
          // Padded by the focus ring's room, so a card's ring is not cut by the scroller; under a
          // tinted header, by 8px at least, so the first card does not sit against the tint.
          "group/board-cards flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-y-contain p-2 pt-[calc(var(--focus-width)+var(--focus-offset))] group-data-[tint=header]/board-column:pt-[max(--spacing(2),calc(var(--focus-width)+var(--focus-offset)))]",
          className,
        )}
        {...props}
      >
        {children}
        {at !== null && !rows && <BoardPlaceholder style={{ order: 2 * at }} />}
      </ul>
    </RowsContext.Provider>
  );
}

/**
 * The place a drag would land, as tall as what it carries: a `BoardCards` draws its own, and
 * one with `scrollToRow` leaves it to the app to lay out among its rows.
 */
function BoardPlaceholder({
  className,
  style,
  ...props
}: React.ComponentProps<"li">) {
  const { store } = useBoard("BoardPlaceholder");
  const height = useShare(store, (state) => state.drag?.height ?? 0);
  // It opens under the pointer, the cards sliding away from it, and is drawn only under a drag:
  // its own grab cursor is the one WebKit shows there, as it shows what is under the pointer
  // when it moves, and the one the place keeps through the copy's glide, the pointer let go.
  return (
    <li
      aria-hidden
      data-slot="board-placeholder"
      style={{ ...style, height }}
      className={cn(
        "shrink-0 cursor-grabbing rounded-surface border border-input/60 border-dashed transition-[border-color] duration-150 ease-out [:where([data-slot=board])[data-settling]_&]:border-transparent motion-reduce:transition-none raymond:rounded-none raymond:border-foreground raymond:border-dotted raymond:transition-none",
        className,
      )}
      {...props}
    />
  );
}

/** A row of a column's cards as `useBoardRows` gives it: a card, or the place a drag opens. */
export type BoardRow =
  | { type: "card"; id: string }
  | { type: "place"; height: number };

/**
 * The rows of the `BoardColumn` it is called in, for a `BoardCards` with `scrollToRow`: the
 * column's cards in order, less those a drag has lifted, and the place the drag would land
 * among them, as tall as what it carries.
 */
function useBoardRows(): readonly BoardRow[] {
  const board = React.useContext(BoardContext);
  const column = React.useContext(ColumnContext);
  if (!board || column === null)
    throw new Error("useBoardRows must be inside a BoardColumn.");
  return useShare(
    board.store,
    ({ columns, drag }) => {
      const items = columns.find((each) => each.id === column)?.items ?? [];
      const rows: BoardRow[] = items
        .filter((id) => !drag?.ids.includes(id))
        .map((id) => ({ type: "card", id }));
      if (drag?.to?.column === column)
        rows.splice(drag.to.index, 0, { type: "place", height: drag.height });
      return rows;
    },
    sameRows,
  );
}

function sameRows(a: readonly BoardRow[], b: readonly BoardRow[]) {
  return (
    a.length === b.length &&
    a.every((row, i) => {
      const other = b[i];
      return row.type === "card"
        ? other?.type === "card" && other.id === row.id
        : other?.type === "place" && other.height === row.height;
    })
  );
}

/** What an empty column shows; it gives way to the place a drag would land. */
function BoardColumnEmpty({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li
      data-slot="board-column-empty"
      className={cn(
        "px-1 py-2 text-muted-foreground text-ui-sm [:where([data-slot=board-cards])[data-open]_&]:hidden",
        className,
      )}
      {...props}
    />
  );
}

/**
 * What stays at the foot of a column's cards, after every card and the place a drag opens: a
 * `LoadMoreFooter`, say.
 */
function BoardCardsFooter({ style, ...props }: React.ComponentProps<"li">) {
  const { store } = useBoard("BoardCardsFooter");
  const column = React.useContext(ColumnContext);
  if (column === null)
    throw new Error("BoardCardsFooter must be inside a BoardColumn.");
  const count = useShare(
    store,
    ({ columns }) =>
      columns.find((each) => each.id === column)?.items.length ?? 0,
  );
  // After the last card's order and the open place's, which a drag gives them.
  return (
    <li
      data-slot="board-cards-footer"
      style={{ ...style, order: 2 * count + 2 }}
      {...props}
    />
  );
}

/**
 * A card on the board: a raised box standing in its column's lane. Put its title in a
 * `BoardCardLink`, which takes a click anywhere on the card; controls in it (a `BoardCardSelect`,
 * a menu) keep their own. `name` is what a move says; by default the link's text. A card a
 * control in it moves to another column, a menu's Move to say, takes the focus back on its link
 * there.
 */
function BoardCard({
  id,
  name,
  current = false,
  className,
  style,
  onPointerDown,
  onKeyDown,
  onFocus,
  onBlur,
  onDragStart,
  ref,
  children,
  ...props
}: React.ComponentProps<"li"> & {
  id: string;
  name?: string;
  /** The card whose details are open. */
  current?: boolean;
}) {
  const { engine, store } = useBoard("BoardCard");
  // While a drag is on, the cards of the column the place opens in are put in order around it by
  // `order`, so the tree stays as it is. Elsewhere they stand in their order already, and are
  // left alone: each card given an order draws again when the drag ends.
  const rows = React.useContext(RowsContext);
  const { selected, lifted, landing, hovered, order } = useShare(
    store,
    ({ drag, columns, selected, landed }) => {
      const lifted = drag?.ids.includes(id) ?? false;
      const at =
        drag && !rows && !lifted ? placeOf(columns, id, drag.ids) : undefined;
      return {
        selected: selected.has(id),
        lifted,
        landing: drag?.landing?.includes(id) ?? false,
        hovered: landed === id,
        order:
          at && at.column === drag?.to?.column ? 2 * at.index + 1 : undefined,
      };
    },
    sameFields,
  );
  const register = React.useMemo(
    () => mergeRefs(engine.register(engine.cards, id, name), ref),
    [engine, id, name, ref],
  );
  const card = React.useMemo(() => ({ id, name }), [id, name]);
  return (
    <li
      ref={register}
      data-slot="board-card"
      data-sweep-key={id}
      data-selected={selected || undefined}
      data-current={current ? "" : undefined}
      data-dragging={lifted ? "" : undefined}
      data-landing={landing ? "" : undefined}
      data-hovered={hovered ? "" : undefined}
      style={order === undefined ? style : { ...style, order }}
      className={cn(CARD, className)}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        if (!event.defaultPrevented && within(event))
          engine.pointerDown(id, event);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || !within(event)) return;
        const step = KEYS[event.key];
        if (
          !step ||
          !event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey
        )
          return;
        // Alt and an arrow on a card are the board's, as its link's aria-keyshortcuts says,
        // whether or not the card can move now: let through, Alt+← would take the browser Back.
        event.preventDefault();
        engine.key(id, step);
      }}
      // React's focus events come up from the card's menus too, which render on body.
      onFocus={(event) => {
        onFocus?.(event);
        engine.held = { id, el: event.target };
      }}
      onBlur={(event) => {
        onBlur?.(event);
        const to = event.relatedTarget;
        if (isNode(to) && !event.currentTarget.contains(to))
          engine.held = undefined;
      }}
      // A link would start the browser's own drag of its address.
      onDragStart={(event) => {
        onDragStart?.(event);
        event.preventDefault();
      }}
      {...props}
    >
      <CardContext.Provider value={card}>{children}</CardContext.Provider>
    </li>
  );
}

/**
 * Whether an event on a card came from the card itself. React carries an event from a portal (a
 * card's ⋯ menu, a dialog it opens) up to the card, but a press or a key there is not on the card.
 */
function within(event: React.SyntheticEvent<HTMLElement>) {
  return event.currentTarget.contains(event.target as Node);
}

// The card stands in its lane as a module stands on the ground: the hairline and the surface
// shadow, lifted a step on hover. The one whose details are open takes the primary's tint, as a
// nav marks the place you are in; a ticked one takes the primary's edge. Held, the copy floats
// as a menu does; let go, it eases back to the card's own look as it glides into place, its tick
// too should the app clear it on the drop, and the other cards of a stack fade in where they
// land in the same time. An app that shows the move late starts their fade late, and it runs on
// past the drop's end, which the opacity among a card's own transitions lets it. Under raymond a
// card is a raised face, and a ticked one the highlight, as a picked icon in Explorer.
const CARD =
  "group/board-card relative flex shrink-0 cursor-default flex-col data-dragging:hidden gap-1.5 rounded-surface border bg-card px-3 py-2.5 text-ui shadow-surface transition-[box-shadow,background-color,border-color,opacity] duration-100 hover:shadow-surface-hover has-[[data-slot=board-card-link]:focus-visible]:focus-ring data-current:border-tint-edge data-current:shadow-surface-hover data-current:state-cue data-selected:border-primary data-selected:ring-1 data-selected:ring-primary data-shifting:transition-transform data-shifting:duration-150 data-shifting:ease-out motion-reduce:data-shifting:transition-none data-held:scale-[1.02] data-held:shadow-overlay data-lifted:transition-[scale,box-shadow,border-color] data-lifted:duration-150 data-lifted:ease-out motion-reduce:data-held:scale-100 motion-reduce:data-lifted:transition-none data-landing:duration-150 data-landing:ease-out data-landing:starting:opacity-0 motion-reduce:data-landing:transition-none raymond:rounded-none raymond:border-0 raymond:bg-(--3d-face) raymond:shadow-raised raymond:transition-none raymond:hover:shadow-raised raymond:data-current:outline-1 raymond:data-current:outline-dotted raymond:data-current:-outline-offset-4 raymond:data-current:outline-foreground raymond:data-selected:ring-0 raymond:data-selected:bg-primary raymond:data-selected:text-primary-foreground raymond:data-selected:[--foreground:var(--primary-foreground)] raymond:data-selected:[--muted-foreground:var(--primary-foreground)] raymond:data-shifting:transition-none raymond:data-held:scale-100 raymond:data-held:shadow-raised raymond:data-lifted:transition-none raymond:data-landing:transition-none";

/**
 * The card's title as a link to what it stands for. Its hit area covers the whole card; a
 * plain click handled in place (opening details beside the board) keeps the `href` and checks
 * `isPlainClick`.
 */
function BoardCardLink({
  asChild = false,
  className,
  ...props
}: React.ComponentProps<"a"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "a";
  const column = React.useContext(ColumnContext);
  // A column that keeps its own order takes no step up or down.
  const sorted = useShare(
    React.useContext(BoardContext)?.store ?? null,
    ({ columns }) =>
      columns.find((each) => each.id === column)?.landsAt !== undefined,
    Object.is,
    false,
  );
  return (
    <Comp
      data-slot="board-card-link"
      aria-keyshortcuts={
        sorted
          ? "Alt+ArrowLeft Alt+ArrowRight"
          : "Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown"
      }
      draggable={false}
      // Under a drag, WebKit takes the cursor from what is under the pointer, not the board that
      // holds it: the hit area, on its own, draws the board's. A lifted card's own underline
      // gave way to the hover's when `group-data-lifted/board-card:` sorted before `hover:`;
      // read from the card it sorts after, so the hover's keeps a rule of its own.
      className={cn(
        "min-w-0 font-medium text-foreground outline-none [-webkit-touch-callout:none] after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] [:where([data-slot=board])[data-dragging]_&]:after:cursor-grabbing hover:underline [:where([data-slot=board-card])[data-lifted]_&]:no-underline [:where([data-slot=board-card])[data-lifted]_&]:hover:underline",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The card's box to tick, above its link. It shows on hover, on focus, ticked, and on every card
 * once any is ticked; a touch screen shows it throughout. Shift and a click ticks the cards
 * between it and the last one ticked, in the board's order; a press on it dragged across other
 * cards ticks every card it crosses, in any column, or unticks them from a ticked box, where a
 * drag from the card's body moves the card. A finger on it scrolls as anywhere else. Its label
 * is `labels.select` of `name`, by default its `BoardCard`'s, or else the link's text.
 *
 * Given an `icon`, it is a cell of the card's content, as wide as an icon, that draws the icon
 * until the box shows, as a `SelectSlot` does: on a touch screen too, until a card is ticked. The
 * box stays over the icon, so a press on the icon ticks and a drag from it sweeps. The icon is
 * hidden from a screen reader.
 */
function BoardCardSelect({
  id,
  name,
  icon,
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof Checkbox>,
  "checked" | "onCheckedChange" | "id"
> & { id: string; name?: string; icon?: React.ReactNode }) {
  const { engine, store } = useBoard("BoardCardSelect");
  const card = React.useContext(CardContext);
  const given = name ?? (card?.id === id ? card.name : undefined);
  const [text, setText] = React.useState<string>();
  // The link's text is read once the card's ref has registered it, which a layout effect here
  // would run before; a server render has no text to read.
  React.useEffect(() => {
    if (given === undefined) setText(engine.nameOf(id));
  });
  const { on, label } = useShare(
    store,
    ({ selected, labels }) => ({
      on: selected.has(id),
      label: labels.select(given ?? text ?? id),
    }),
    sameFields,
  );
  const box = (
    <Checkbox
      checked={on}
      aria-label={label}
      onClick={(event) => {
        event.preventDefault();
        engine.select(id, !on, event.shiftKey);
      }}
      {...props}
    />
  );
  if (icon !== undefined)
    return (
      <span
        data-slot="board-card-select"
        data-sweep-start=""
        className={cn(SELECT_SLOT, className)}
      >
        <span
          aria-hidden
          data-slot="board-card-select-icon"
          className={SELECT_ICON}
        >
          {icon}
        </span>
        <span data-slot="board-card-select-box" className={SELECT_BOX}>
          {box}
        </span>
      </span>
    );
  return (
    <span
      data-slot="board-card-select"
      data-sweep-start=""
      // On touch the box keeps below it the room its hit area reaches past it (a 16px box, 13px
      // under raymond), so a control on the line under it, a card's ⋯, stands the touch spacing
      // apart. None above: the box stays on the title's first line, and the link it overlaps
      // there covers the whole card. A drag's copy stands out of the board, under no hover: the
      // board marks it hovered and its holder selecting. Let go, its box goes as the copy
      // glides, where the card it lands as shows none, and shows the tick the card will.
      className={cn(
        "relative z-1 inline-flex shrink-0 opacity-0 transition-opacity duration-100 [@media(hover:hover)]:[:where([data-slot=board-card]):hover_&]:opacity-100 [:where([data-slot=board-card])[data-hovered]_&]:opacity-100 [:where([data-slot=board])[data-selecting]_&]:opacity-100 [:where([data-slot=board-ghost])[data-selecting]_&]:opacity-100 [:where([data-slot=board-card][data-selected=true])_&]:opacity-100 has-focus-visible:opacity-100 touch:opacity-100 touch:mb-[calc((var(--spacing-touch)-1rem)/2)] [:where([data-slot=board-ghost])[data-settling]_&]:duration-150 [:where([data-slot=board-ghost])[data-settling]_&]:ease-out raymond:transition-none raymond:touch:mb-[calc((var(--spacing-touch)-0.8125rem)/2)]",
        className,
      )}
    >
      {box}
    </span>
  );
}

// With an icon the box leads a line of the card's content, a 16px cell under raymond too, where
// the 13px box stands centred: on touch the cell keeps the room its hit area reaches past it
// above and below, so the line it leads is the touch spacing tall, the box centred in it.
const SELECT_SLOT =
  "relative z-1 inline-grid size-4 shrink-0 place-items-center *:[grid-area:1/1] touch:my-[calc((var(--spacing-touch)-1rem)/2)]";

// The icon gives way to the box whenever a box without one would show, but on a touch screen,
// where that box shows throughout: the icon shows there until a card is ticked. The two fade
// across each other as that box fades, the copy's in its glide. The box fades on a span of its
// own, as in a `SelectSlot`, so a disabled box's own opacity cannot draw it over the icon.
const SELECT_ICON =
  "inline-grid place-items-center transition-opacity duration-100 [@media(hover:hover)]:[:where([data-slot=board-card]):hover_&]:opacity-0 [:where([data-slot=board-card])[data-hovered]_&]:opacity-0 [:where([data-slot=board])[data-selecting]_&]:opacity-0 [:where([data-slot=board-ghost])[data-selecting]_&]:opacity-0 [:where([data-slot=board-card][data-selected=true])_&]:opacity-0 [:where([data-slot=board-card-select]):has(:focus-visible)_&]:opacity-0 [:where([data-slot=board-ghost])[data-settling]_&]:duration-150 [:where([data-slot=board-ghost])[data-settling]_&]:ease-out raymond:transition-none";
const SELECT_BOX =
  "inline-grid place-items-center opacity-0 transition-opacity duration-100 [@media(hover:hover)]:[:where([data-slot=board-card]):hover_&]:opacity-100 [:where([data-slot=board-card])[data-hovered]_&]:opacity-100 [:where([data-slot=board])[data-selecting]_&]:opacity-100 [:where([data-slot=board-ghost])[data-selecting]_&]:opacity-100 [:where([data-slot=board-card][data-selected=true])_&]:opacity-100 [:where([data-slot=board-card-select]):has(:focus-visible)_&]:opacity-100 [:where([data-slot=board-ghost])[data-settling]_&]:duration-150 [:where([data-slot=board-ghost])[data-settling]_&]:ease-out raymond:transition-none";

/**
 * The card's own controls, a ⋯ menu say, set above its link so a click on them is theirs. A drag
 * never starts on them, nor in a menu they open.
 */
function BoardCardActions({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="board-card-actions"
      data-board-no-drag=""
      className={cn(
        "relative z-1 flex shrink-0 items-center gap-1 touch:min-h-touch",
        className,
      )}
      {...props}
    />
  );
}

export {
  Board,
  BoardCard,
  BoardCardActions,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardCardsFooter,
  BoardColumn,
  BoardColumnCount,
  BoardColumnEmpty,
  BoardColumnHeader,
  BoardColumnTitle,
  BoardPlaceholder,
  useBoardRows,
};
