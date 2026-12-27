import { act, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";

afterEach(closeWindows);

/** Two steps' worth of timers: what a blur sets off is over. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 30)));

/** A list the mouse has just opened there, its button still down at 100, 100. */
async function pressed() {
  const other = openWindow();
  renderThere(
    other,
    <Select defaultValue="Two">
      <SelectTrigger aria-label="Pick">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        {["One", "Two", "Three"].map((name) => (
          <SelectItem key={name} value={name}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>,
  );
  const trigger = other.querySelector('[role="combobox"]') as HTMLElement;
  // Radix takes the pointer's capture back from the trigger, which happy-dom has no part of.
  Object.assign(trigger, {
    hasPointerCapture: () => false,
    releasePointerCapture: () => {},
  });
  fireEvent.pointerDown(trigger, at(100, 100));
  await waitFor(() => expect(options(other)).toHaveLength(3));
  return { other, trigger };
}
const at = (x: number, y: number) => ({
  pointerType: "mouse",
  button: 0,
  ctrlKey: false,
  clientX: x,
  clientY: y,
});
const options = (doc: Document) => [
  ...doc.querySelectorAll<HTMLElement>('[role="option"]'),
];
const isOpen = (trigger: HTMLElement) =>
  trigger.getAttribute("aria-expanded") === "true";

/** A mouse's button let go over `el`, which has seen the mouse. */
function release(el: HTMLElement, x: number, y: number) {
  fireEvent.pointerMove(el, at(x, y));
  fireEvent.pointerUp(el, at(x, y));
}

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("a Select in another window$where (UI-607)", ({ realm }) => {
  if (realm) ownRealm();

  it("stays open, and picks nothing, as the press that opened it lifts over an option", async () => {
    const { other, trigger } = await pressed();
    release(options(other)[0] as HTMLElement, 102, 101);
    expect(isOpen(trigger)).toBe(true);
    expect(trigger.textContent).toBe("Two");
    // The next press is a pick.
    release(options(other)[2] as HTMLElement, 102, 160);
    await waitFor(() => expect(isOpen(trigger)).toBe(false));
    expect(trigger.textContent).toBe("Three");
  });

  it("picks the option the press is dragged to", async () => {
    const { other, trigger } = await pressed();
    release(options(other)[2] as HTMLElement, 102, 160);
    await waitFor(() => expect(isOpen(trigger)).toBe(false));
    expect(trigger.textContent).toBe("Three");
  });

  it("shuts when the press is let go away from it", async () => {
    const { other, trigger } = await pressed();
    release(other.body, 400, 400);
    await waitFor(() => expect(isOpen(trigger)).toBe(false));
    expect(trigger.textContent).toBe("Two");
  });

  it("stays open as this window loses the focus to its own, and shuts as that one does", async () => {
    const { other, trigger } = await pressed();
    act(() => {
      window.dispatchEvent(new Event("blur"));
    });
    await settle();
    expect(isOpen(trigger)).toBe(true);
    act(() => {
      const view = other.defaultView as Window;
      view.dispatchEvent(
        new (view as typeof globalThis & Window).Event("blur"),
      );
    });
    await waitFor(() => expect(isOpen(trigger)).toBe(false));
  });
});
