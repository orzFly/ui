import { fireEvent } from "@testing-library/react";

/** The keys that move something, in one component or another. */
export const MOVING_KEYS = [
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "PageUp",
  "PageDown",
] as const;

const HELD = { Alt: "altKey", Ctrl: "ctrlKey", "⌘": "metaKey" } as const;

/**
 * Which of `keys`, pressed on `el` with Alt, Ctrl or ⌘ held, with Shift too and without, the component
 * takes: holds up from the browser, keeps from an app that listens on the window, or acts on, as `read`
 * tells by what it shows.
 */
export function keysTaken(
  el: Element,
  read: () => unknown,
  keys: readonly string[] = MOVING_KEYS,
): string[] {
  const taken: string[] = [];
  let heard = 0;
  const hear = () => {
    heard++;
  };
  window.addEventListener("keydown", hear);
  for (const [name, held] of Object.entries(HELD))
    for (const shiftKey of [false, true])
      for (const key of keys) {
        const before = JSON.stringify(read());
        heard = 0;
        const went = fireEvent.keyDown(el, { key, [held]: true, shiftKey });
        const press = `${name}+${shiftKey ? "Shift+" : ""}${key}`;
        if (!went) taken.push(`${press} held up`);
        if (heard === 0) taken.push(`${press} not heard`);
        if (JSON.stringify(read()) !== before) taken.push(`${press} acted on`);
      }
  window.removeEventListener("keydown", hear);
  return taken;
}
