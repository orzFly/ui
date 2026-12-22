import * as React from "react";

// Written on the element, after the caller's own style: it wins over every
// look and every class in every state, and holds with any look turned off, so
// a bar in an app's own skin still folds. `display` is left alone: a search's
// takeover hides the part, and the solver reads that.
const HELD_OUT: React.CSSProperties = {
  position: "absolute",
  top: 0,
  insetInlineStart: 0,
  visibility: "hidden",
  pointerEvents: "none",
  whiteSpace: "nowrap",
  // The longhand: beside a caller's own `transitionDuration`, a shorthand
  // would make React warn each time the part folds or comes back.
  transitionProperty: "none",
};
// A caller's shorthand over one of those, or a longhand of `white-space`: left
// beside them, React would warn as the part folds or comes back, and take the
// shared longhand off the caller's value as it did. Folded, the part draws
// none of them.
const OVERLAPPING = [
  "inset",
  "insetInline",
  "transition",
  "textWrap",
  "textWrapMode",
  "whiteSpaceCollapse",
] as const;

/**
 * The props that hold a part out of the flow and out of sight, still
 * measured: a part in the ⋯ menu, a hidden label, a probe. Spread on the
 * element in place of its `style`, which it keeps. Its width is its own,
 * unwrapped: no `width: max-content`, which would take a button's size with
 * it. Nothing in it transitions: it is never seen to move, and the width it is
 * measured at is the one it ends at; what is under it, each row's look stops
 * (`[data-out-of-flow] *`, in orz.context).
 */
export function outOfFlow(
  on: boolean,
  style?: React.CSSProperties,
): { "data-out-of-flow"?: ""; style?: React.CSSProperties } {
  if (!on) return { style };
  const kept = { ...style };
  for (const key of OVERLAPPING) delete kept[key];
  return { "data-out-of-flow": "", style: { ...kept, ...HELD_OUT } };
}

/** The width a part takes in its row, margins included. */
export function outerWidth(el: Element): number {
  const style = getComputedStyle(el);
  return (
    el.getBoundingClientRect().width +
    (Number.parseFloat(style.marginLeft) || 0) +
    (Number.parseFloat(style.marginRight) || 0)
  );
}

/** The height a part takes in its row, margins included. */
export function outerHeight(el: Element): number {
  const style = getComputedStyle(el);
  return (
    el.getBoundingClientRect().height +
    (Number.parseFloat(style.marginTop) || 0) +
    (Number.parseFloat(style.marginBottom) || 0)
  );
}

/** Whether the box that lays `el` out is a flex column, past any `display: contents` between. */
export function inColumn(el: HTMLElement): boolean {
  let parent = el.parentElement;
  while (parent && getComputedStyle(parent).display === "contents") {
    parent = parent.parentElement;
  }
  if (!parent) return false;
  const style = getComputedStyle(parent);
  return (
    style.display.includes("flex") && style.flexDirection.startsWith("column")
  );
}

/** Writes `value` over everything else `name` is set to on `style`; the returned function puts back what was there. */
function overwrite(style: CSSStyleDeclaration, name: string, value: string) {
  const was = style.getPropertyValue(name);
  const priority = style.getPropertyPriority(name);
  style.setProperty(name, value, "important");
  return () => {
    if (was === "") style.removeProperty(name);
    else style.setProperty(name, was, priority);
  };
}

/**
 * What `read` returns with `styles` written on their elements over everything
 * else, laid out within the call and put back before it returns: nothing is
 * painted so, and no observer hears of a size that is as it was again.
 * Nothing on them transitions meanwhile: a button's `transition-all` would
 * have it measured where it still stood, and then ease back into place.
 */
export function measuredAs<T>(
  styles: readonly (readonly [HTMLElement, Readonly<Record<string, string>>])[],
  read: () => T,
): T {
  const moving = styles.map(([{ style }]) =>
    overwrite(style, "transition-property", "none"),
  );
  const undo = styles.flatMap(([{ style }, declared]) =>
    Object.entries(declared).map(([name, value]) =>
      overwrite(style, name, value),
    ),
  );
  try {
    return read();
  } finally {
    for (const put of undo) put();
    // Taken in before anything may transition again, or the way back would.
    for (const [el] of styles) getComputedStyle(el).getPropertyValue("width");
    for (const put of moving) put();
  }
}

/**
 * Whether the row's room sets how wide `el` is drawn: it grows into what is
 * spare (`flex-1`), or shrinks as the row runs short.
 */
export function flexes(el: Element): boolean {
  const { flexGrow, flexShrink } = getComputedStyle(el);
  return Number.parseFloat(flexGrow) > 0 || Number.parseFloat(flexShrink) > 0;
}

const contexts = new WeakMap<Document, CanvasRenderingContext2D | null>();

/**
 * How wide `text` is in `el`'s font; `null` without a canvas to measure on.
 * On a canvas of `el`'s own document, which has loaded the font it draws
 * `el` in: another window's may not have, and measures in a fallback.
 */
export function fontTextWidth(el: Element, text: string): number | null {
  const owner = el.ownerDocument;
  let context = contexts.get(owner);
  if (context === undefined) {
    try {
      context = owner.createElement("canvas").getContext("2d");
    } catch {
      context = null;
    }
    contexts.set(owner, context);
  }
  if (!context) return null;
  const style = getComputedStyle(el);
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return context.measureText(text).width;
}

/** The props that hold an overflowed part's place on the bar. */
export function slotProps(overflowed: boolean) {
  return overflowed
    ? ({ inert: true, "data-overflowed": "" } as const)
    : ({} as const);
}

/** Calls every ref it is given. */
export function useComposedRef<T>(
  ...refs: Array<React.Ref<T> | undefined>
): React.RefCallback<T> {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the refs are the dependencies
  return React.useCallback(compose(refs), refs);
}

function compose<T>(refs: Array<React.Ref<T> | undefined>) {
  return (node: T | null) => {
    for (const ref of refs) {
      if (typeof ref === "function") ref(node);
      else if (ref) (ref as React.RefObject<T | null>).current = node;
    }
  };
}

// Only what is read here: the package builds without Node's types.
declare const process: { env: { NODE_ENV?: string } };

/** A bundler writes NODE_ENV in; a page loaded with none gets no warnings rather than an error. */
export const dev = () => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
};
