import { isElement } from "./other-window.ts";

/** Input types that bring no keyboard. */
const KEYLESS =
  /^(?:button|checkbox|color|date|datetime-local|file|hidden|image|month|radio|range|reset|submit|time|week)$/;

/** Whether a phone brings its keyboard as `target` takes the focus. */
export function bringsKeyboard(target: unknown): target is HTMLElement {
  if (!isElement(target)) return false;
  const field = target as HTMLElement & Partial<HTMLInputElement>;
  if (field.inputMode === "none") return false;
  const isTyped =
    field.tagName === "TEXTAREA" ||
    (field.tagName === "INPUT" && !KEYLESS.test(field.type ?? ""));
  return isTyped ? !field.readOnly : field.isContentEditable;
}

/** Whether `field` has the focus, in the page or in a shadow root of its own. */
export const hasFocus = (field: Element): boolean =>
  (field.getRootNode() as Document | ShadowRoot).activeElement === field;

/** What has the focus in `doc`, in a shadow root it is let into too. */
export function focusedIn(doc: Document): Element | null {
  let at = doc.activeElement;
  while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
  return at;
}

/**
 * Whether what has the focus in `doc` may have a keyboard up: not where it surely has none. A frame
 * says nothing of what is typed in within it, nor does an element that keeps its own parts shut away.
 */
export function mayBeTyping(doc: Document): boolean {
  const at = focusedIn(doc);
  if (at === null) return false;
  const isShut = at.localName.includes("-") && at.shadowRoot === null;
  return at.localName === "iframe" || isShut || bringsKeyboard(at);
}
