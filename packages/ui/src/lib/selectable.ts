import { documentOf, isElement, isShadowRoot } from "./other-window.ts";
import { isFirefox } from "./platform.ts";

/**
 * What `node` stands in as the page draws it: a shadow root's host for the root, and the slot for what
 * a host takes into one (a diff's title).
 */
export function drawnIn(node: Node): Node | null {
  if (isShadowRoot(node)) return node.host;
  return (node as Element).assignedSlot ?? node.parentNode;
}

/** The element `node` stands in as the page draws it, which it has what is handed down from. */
function aroundOf(node: Node): Element | null {
  let at = drawnIn(node);
  while (at !== null && !isElement(at)) at = drawnIn(at);
  return at;
}

/**
 * What the page says of whether the words in `el`, of this style, can be selected, `auto` where that is left open.
 *
 * Safari knew the prefixed name alone until iOS 27.3, and hands that one down. Since then it has both, as two
 * properties: `user-select` goes first and is handed to nobody, and where it is not written the prefixed one goes, but
 * only where that is written. One that is not what is round `el` has was written there; one that is may have been
 * too, which nothing tells (UI-805).
 */
function ruleOf(el: Element, style: CSSStyleDeclaration): string | undefined {
  const { userSelect: rule, webkitUserSelect: prefixed } = style;
  if (rule !== "auto" || !prefixed || prefixed === "auto")
    return rule ?? prefixed;
  const around = aroundOf(el);
  return around !== null &&
    getComputedStyle(around).webkitUserSelect === prefixed
    ? "auto"
    : prefixed;
}

/**
 * Whether `auto` in what cannot be selected was written there. Chrome hands what is round it down, so it was; Firefox
 * leaves it to be looked up, as does Safari once it has the two names as two properties.
 */
function isAutoWritten(el: Element): boolean {
  if (isFirefox()) return false;
  const { style } = documentOf(el).createElement("i");
  style.webkitUserSelect = "none";
  return style.userSelect === "none";
}

/** Whether `rule`, `el`'s, has words selected whatever is round them. */
const isOwnRule = (el: Element, rule: string | undefined): boolean =>
  /^(text|all|contain)$/.test(rule ?? "") ||
  (rule === "auto" && isAutoWritten(el));

/**
 * Whether a reader can select the words straight in `el`, of this style, `isIn` telling it of the element round
 * it. One that cannot be selected may hold what can: a link to press with a person's name in it to copy (UI-799).
 */
export function isSelectableIn(
  el: Element,
  style: CSSStyleDeclaration,
  isIn: boolean,
): boolean {
  const rule = ruleOf(el, style);
  return rule !== "none" && (isIn || isOwnRule(el, rule));
}

/** Whether a reader can select the words straight in `el`. */
export function isSelectable(el: Element): boolean {
  for (let at: Element | null = el; at !== null; at = aroundOf(at)) {
    const rule = ruleOf(at, getComputedStyle(at));
    if (rule === "none") return false;
    if (isOwnRule(at, rule)) return true;
  }
  return true;
}

/** Whether a reader can select the words straight in what is round `node`. */
export function isInSelectable(node: Node): boolean {
  const around = aroundOf(node);
  return around === null || isSelectable(around);
}
