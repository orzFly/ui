import { cls, sel } from "../../names/index.ts";
import {
  OverflowStore,
  type PartMeta,
  type PlanInput,
} from "../overflow/store.ts";
import { fontTextWidth, inColumn, outerWidth } from "../overflow/util.ts";
import {
  type BreadcrumbLayout,
  type BreadcrumbPart,
  solveBreadcrumb,
} from "./solve.ts";

export interface BreadcrumbResult extends BreadcrumbLayout {
  /**
   * Its parent lays it out in a flex column, where a flex size would be its
   * height: only its width is set there.
   */
  column: boolean;
}

const EMPTY: BreadcrumbResult = {
  views: {},
  overflow: [],
  breaks: [],
  at: null,
  full: 0,
  least: 0,
  column: false,
};

/** A level's own words, which the last level cuts short. */
const WORDS = cls("orz-breadcrumb-words");
/** What a level is named by, and what stands after it. */
const NAMES = [
  sel("orz-breadcrumb-link"),
  sel("orz-breadcrumb-text"),
  sel("orz-breadcrumb-page"),
].join(", ");
const SEPARATORS = [
  sel("orz-breadcrumb-menu-trigger"),
  sel("orz-breadcrumb-separator"),
].join(", ");

const px = (value: string) => Number.parseFloat(value) || 0;

/**
 * A level's name at its width with all its words, and with two letters of
 * them and an ellipsis. Cut short, or squeezed before it was measured, the
 * words show less than they hold.
 */
function nameWidths(el: Element): { width: number; narrowest?: number } {
  const own = outerWidth(el);
  const words = [...el.children].find((child) =>
    child.classList.contains(WORDS),
  );
  if (!words) return { width: own };
  const shown = words.getBoundingClientRect().width;
  const whole = Math.max(shown, words.scrollWidth);
  const width = own - shown + whole;
  const letters = [...(words.textContent ?? "").trim()];
  if (letters.length <= 2) return { width };
  const cut =
    fontTextWidth(words, `${letters.slice(0, 2).join("")}…`) ??
    (whole * 3) / letters.length;
  return { width, narrowest: width - whole + Math.min(cut, whole) };
}

/**
 * A level's widths, whatever view it is drawn in: its name and separator
 * side by side, its separator alone, and its name cut short.
 */
function levelWidths(li: HTMLElement): {
  width: number;
  separatorWidth: number;
  narrowest?: number;
} {
  let name: { width: number; narrowest?: number } | null = null;
  let separator = 0;
  let count = 0;
  for (const child of li.children) {
    if (child.matches(NAMES)) {
      name = nameWidths(child);
      count++;
    } else if (child.matches(SEPARATORS)) {
      separator = outerWidth(child);
      count++;
    }
  }
  const style = getComputedStyle(li);
  const chrome =
    px(style.paddingLeft) +
    px(style.paddingRight) +
    px(style.borderLeftWidth) +
    px(style.borderRightWidth) +
    px(style.marginLeft) +
    px(style.marginRight);
  const gap = px(style.columnGap) * Math.max(count - 1, 0);
  const width = (name?.width ?? 0) + separator + gap + chrome;
  return {
    width,
    separatorWidth: separator + chrome,
    narrowest:
      name?.narrowest === undefined
        ? undefined
        : width - name.width + name.narrowest,
  };
}

/**
 * A Breadcrumb's levels on the shared overflow layer: they fold into the …
 * from the second on, the first last, and the last level's name is cut
 * short. The `nav` around the list is sized from the two widths that
 * measures, so it never resizes with what it has folded.
 */
export class BreadcrumbStore extends OverflowStore<PartMeta, BreadcrumbResult> {
  /** Its widths are written: the `nav` is sized from them. */
  measured = false;
  /** The `nav` around the list, which the widths are written on. */
  box: HTMLElement | null = null;

  constructor() {
    super(EMPTY);
  }

  protected override available(): number {
    const row = this.row;
    if (!row) return 0;
    const style = getComputedStyle(row);
    return Math.floor(
      row.clientWidth - px(style.paddingLeft) - px(style.paddingRight),
    );
  }

  protected override plan({
    available,
    gap,
    children,
  }: PlanInput<PartMeta>): BreadcrumbResult {
    const levels = children.filter((child) => child.record && !child.hidden);
    const parts: BreadcrumbPart[] = levels.map((child, index) => {
      const { width, separatorWidth, narrowest } = levelWidths(child.el);
      const last = index === levels.length - 1;
      return {
        id: child.id,
        width: Math.ceil(width),
        separatorWidth: Math.ceil(separatorWidth),
        narrowest:
          last && narrowest !== undefined ? Math.ceil(narrowest) : undefined,
      };
    });
    const trigger = this.triggerRef.current;
    const layout = solveBreadcrumb({
      available,
      triggerWidth: trigger ? Math.ceil(outerWidth(trigger)) : 0,
      parts,
      gap,
    });
    // Measured as nothing, it is out of sight: it keeps what it had.
    const box = this.box;
    if (layout.full <= 0 || !box) return this.result;
    this.size(box, layout);
    return { ...layout, column: inColumn(box) };
  }

  protected override solved() {
    this.measured = true;
  }

  /**
   * Writes the `nav`'s two widths, with what lies between it and the list's
   * room: every level laid out, and the least before the last level gives
   * any up. A list drawn flush reaches past the `nav`'s start, which takes
   * that much less.
   */
  private size(box: HTMLElement, layout: BreadcrumbLayout) {
    const chromeOf = (el: Element, margins: boolean) => {
      const style = getComputedStyle(el);
      return (
        px(style.paddingLeft) +
        px(style.paddingRight) +
        px(style.borderLeftWidth) +
        px(style.borderRightWidth) +
        (margins ? px(style.marginLeft) + px(style.marginRight) : 0)
      );
    };
    const chrome =
      chromeOf(box, false) + (this.row ? chromeOf(this.row, true) : 0);
    const write = (name: string, width: number) => {
      const value = `${Math.max(width, 0)}px`;
      if (box.style.getPropertyValue(name) !== value) {
        box.style.setProperty(name, value);
      }
    };
    write("--orz-breadcrumb-full", layout.full + chrome);
    write("--orz-breadcrumb-least", layout.least + chrome);
  }
}
