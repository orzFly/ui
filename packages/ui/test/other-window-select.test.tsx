import { act, fireEvent, waitFor } from "@testing-library/react";
import type * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { readPart } from "../src/names/index.ts";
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
async function pressed({
  content = {},
  doc = openWindow(),
}: {
  content?: Partial<React.ComponentProps<typeof SelectContent>>;
  doc?: Document;
} = {}) {
  const other = doc;
  renderThere(
    other,
    <Select defaultValue="Two">
      <SelectTrigger aria-label="Pick">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" {...content}>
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

  /** What stands in for a page there that takes no pointer: a press lands on its root. */
  const outside = (doc: Document) =>
    fireEvent.pointerDown(doc.documentElement, at(400, 400));

  it("shuts on a press outside it, unless the caller refuses (UI-624)", async () => {
    const { other, trigger } = await pressed();
    release(options(other)[1] as HTMLElement, 100, 100);
    outside(other);
    await waitFor(() => expect(isOpen(trigger)).toBe(false));
    expect(trigger.textContent).toBe("Two");
    await closeWindows();

    const refuse = vi.fn((event: Event) => event.preventDefault());
    const kept = await pressed({ content: { onPointerDownOutside: refuse } });
    release(options(kept.other)[1] as HTMLElement, 100, 100);
    outside(kept.other);
    await settle();
    expect(refuse).toHaveBeenCalledTimes(1);
    expect(isOpen(kept.trigger)).toBe(true);
    // A press in the list is none.
    fireEvent.pointerDown(options(kept.other)[0] as HTMLElement, at(100, 130));
    expect(refuse).toHaveBeenCalledTimes(1);
  });

  it("holds its own window's page still, and stays open as this one's wheel turns (UI-654)", async () => {
    const { other, trigger } = await pressed();
    release(options(other)[1] as HTMLElement, 100, 100);
    const root = other.documentElement;
    expect(root.style.overflow).toBe("hidden");
    act(() => {
      window.dispatchEvent(new WheelEvent("wheel", { deltaY: 60 }));
    });
    await settle();
    expect(isOpen(trigger)).toBe(true);
    outside(other);
    await waitFor(() => expect(isOpen(trigger)).toBe(false));
    expect(root.style.overflow).toBe("");
  });
});

describe("a Select's list laid over its field (UI-624)", () => {
  const position = (doc: Document) =>
    readPart(
      doc.querySelector(".orz-select-content") as Element,
      "select-content",
    )?.position;

  it("opens under it in another window, whose height Radix does not read", async () => {
    const there = await pressed({ content: { position: "item-aligned" } });
    expect(position(there.other)).toBe("popper");
  });

  it("lies over it in this one", async () => {
    await pressed({ content: { position: "item-aligned" }, doc: document });
    expect(position(document)).toBe("item-aligned");
  });
});
