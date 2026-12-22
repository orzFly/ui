import * as React from "react";
import {
  OverflowStore,
  type PartMeta,
  type PlanInput,
  type RowChild,
} from "../overflow/store.ts";
import {
  fontTextWidth,
  inColumn,
  measuredAs,
  outerWidth,
} from "../overflow/util.ts";
import { solveTabNav, type TabNavLayout, type TabNavPart } from "./solve.ts";

export interface TabNavMeta extends PartMeta {
  current: boolean;
  /** Its name for the ⋯'s while it is in the menu; empty to read its text. */
  name: string;
}

export interface TabNavResult extends TabNavLayout {
  /**
   * Its parent lays it out in a flex column, where a flex size would be its
   * height: only its width is set there.
   */
  column: boolean;
}

const EMPTY: TabNavResult = {
  views: {},
  overflow: [],
  breaks: [],
  more: false,
  currentFolded: false,
  currentName: null,
  full: 0,
  least: 0,
  column: false,
};

/** What a row of tabs calls its parts' words and the widths it sizes its box by. */
export interface TabRowNames {
  /** The `data-slot` of a part's own words, which the current one cuts short. */
  words: string;
  /** The custom property holding the box's width with every part laid out. */
  full: string;
  /** The one holding its width before the current part gives up any room. */
  least: string;
}

const TAB_NAV: TabRowNames = {
  words: "tab-nav-link-text",
  full: "--tab-nav-full",
  least: "--tab-nav-least",
};

const px = (value: string) => Number.parseFloat(value) || 0;

/**
 * A link's width with all its words, and, when it has words of its own to
 * cut short, its width with two letters of them and an ellipsis.
 */
function linkWidths(
  el: HTMLElement,
  view: string,
  slot: string,
): { width: number; narrowest?: number } {
  const own = outerWidth(el);
  const words = [...el.children].find(
    (child) => child.getAttribute("data-slot") === slot,
  );
  if (!words) return { width: own };
  const shown = words.getBoundingClientRect().width;
  // Cut short, the words show less than they hold.
  const whole = view === "cut" ? Math.max(shown, words.scrollWidth) : shown;
  const width = own - shown + whole;
  const letters = [...(words.textContent ?? "").trim()];
  if (letters.length <= 2) return { width };
  const cut =
    fontTextWidth(words, `${letters.slice(0, 2).join("")}…`) ??
    (whole * 3) / letters.length;
  return { width, narrowest: width - whole + Math.min(cut, whole) };
}

/** One child's widths, whole pixels. */
type Widths = Pick<TabNavPart, "width" | "narrowest">;

/**
 * Whether the row's room sets how wide a child is drawn: it grows into what
 * is spare (`flex-1`), or shrinks as the row runs short. Not the current part
 * cut short, which this library's own rule shrinks.
 */
function flexes({ el, view, hidden }: RowChild<TabNavMeta>): boolean {
  if (hidden) return false;
  const { flexGrow, flexShrink } = getComputedStyle(el);
  return px(flexGrow) > 0 || (view !== "cut" && px(flexShrink) > 0);
}

/** The row at a width of its own, whatever box it stands in and however that lays it out. */
const rowAs = (width: string) => ({
  "flex-grow": "0",
  "flex-shrink": "0",
  "flex-basis": "auto",
  width,
  "min-width": "0",
  "max-width": "none",
  "transition-property": "none",
});

/**
 * One row of tabs on the shared overflow layer, a TabNav's links or a
 * TabsList's tabs: they fold from the end, the current one cut short and
 * then last, and the row's box is sized from the two widths that measures,
 * so it never resizes with what it has folded.
 */
export class TabNavStore extends OverflowStore<TabNavMeta, TabNavResult> {
  /** Its widths are written: the box is sized from them. */
  measured = false;
  /** The box's least width, its padding and border added. */
  boxLeast = 0;

  private readonly names: TabRowNames;

  constructor(names: TabRowNames = TAB_NAV) {
    super(EMPTY);
    this.names = names;
  }

  /** The box the parts and the ⋯ share, whose width is their room: the row itself. */
  protected box(): HTMLElement | null {
    return this.row;
  }

  protected override available(): number {
    const box = this.box();
    if (!box) return 0;
    const style = getComputedStyle(box);
    return Math.floor(
      box.clientWidth - px(style.paddingLeft) - px(style.paddingRight),
    );
  }

  protected override plan({
    available,
    gap,
    children,
  }: PlanInput<TabNavMeta>): TabNavResult {
    const shown = children.filter((child) => !child.hidden);
    const { whole, least } = this.widths(shown);
    let currentName: string | null = null;
    const parts = shown.map(({ id, el, record }, i): TabNavPart => {
      const { width, narrowest } = whole[i] as Widths;
      if (!record) return { id, kind: "fixed", width };
      const floor = Math.min((least[i] as Widths).width, width);
      const { current, name } = record.meta;
      if (current && currentName === null) {
        currentName = name || el.textContent?.trim() || null;
      }
      return {
        id,
        kind: "link",
        width,
        floor,
        current,
        // One free to shrink gives its words up on its own.
        narrowest: current && floor === width ? narrowest : undefined,
      };
    });
    const trigger = this.triggerRef.current;
    const layout = solveTabNav({
      available,
      triggerWidth: trigger ? Math.ceil(outerWidth(trigger)) : 0,
      parts,
      gap,
      currentName,
    });
    // Measured as nothing, it is out of sight: it keeps what it had.
    const box = this.box();
    if (layout.full <= 0 || !box) return this.result;
    this.size(box, layout);
    return { ...layout, column: inColumn(box) };
  }

  /**
   * Each child's width with the row as wide as what it holds, and at its
   * least, the row given no room at all. The same as drawn, unless a child
   * flexes: its drawn width is the row's room shared out, so a row sized from
   * it would keep the least room it ever had (UI-545). Measured with every
   * part back on the row and none cut short, so what comes out depends on
   * what the parts hold and never on the layout before.
   */
  private widths(children: readonly RowChild<TabNavMeta>[]): {
    whole: Widths[];
    least: Widths[];
  } {
    const read = (as?: string) =>
      children.map(({ el, record, view }): Widths => {
        if (!record) return { width: Math.ceil(outerWidth(el)) };
        const { width, narrowest } = linkWidths(
          el,
          as ?? view,
          this.names.words,
        );
        return {
          width: Math.ceil(width),
          narrowest: narrowest === undefined ? undefined : Math.ceil(narrowest),
        };
      });
    const row = this.row;
    if (!row || !children.some(flexes)) {
      const drawn = read();
      return { whole: drawn, least: drawn };
    }
    const parts = children.filter(({ record }) => record !== null);
    const cut = parts.flatMap(({ el }) => [
      ...(el.matches("[data-cut]") ? [el] : []),
      ...el.querySelectorAll("[data-cut]"),
    ]);
    for (const el of cut) el.removeAttribute("data-cut");
    try {
      const back = parts.map(({ el }) => [el, { position: "static" }] as const);
      return {
        whole: measuredAs([[row, rowAs("max-content")], ...back], () =>
          read("bar"),
        ),
        least: measuredAs([[row, rowAs("0")], ...back], () => read("bar")),
      };
    } finally {
      for (const el of cut) el.setAttribute("data-cut", "");
    }
  }

  protected override solved() {
    this.measured = true;
  }

  /**
   * Writes the box's two widths, its padding and border added: every link
   * laid out, and the least before the current one folds. Written on every
   * measure, as a change to the padding alone may change nothing else.
   */
  private size(row: HTMLElement, layout: TabNavLayout) {
    const style = getComputedStyle(row);
    const chrome =
      px(style.paddingLeft) +
      px(style.paddingRight) +
      px(style.borderLeftWidth) +
      px(style.borderRightWidth);
    const write = (name: string, width: number) => {
      const value = `${width}px`;
      if (row.style.getPropertyValue(name) !== value) {
        row.style.setProperty(name, value);
      }
    };
    write(this.names.full, layout.full + chrome);
    write(this.names.least, layout.least + chrome);
    this.boxLeast = layout.least + chrome;
  }
}

export const TabNavContext = React.createContext<TabNavStore | null>(null);
