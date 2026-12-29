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
