import { act } from "@testing-library/react";
import { vi } from "vitest";
import { FakeResizeObserver } from "./fake-resize-observer.ts";

const INLINE = new Set(["a", "span", "em", "strong", "code"]);

const DEFAULTS: Record<string, string> = {
  "box-sizing": "content-box",
  "flex-direction": "row",
};

const kebab = (property: string) =>
  property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

function rect(value: string | undefined): DOMRect {
  const [x = 0, y = 0, width = 0, height = 0] = (value ?? "")
    .split(",")
    .map(Number);
  return DOMRect.fromRect({ x, y, width, height });
}

/**
 * happy-dom lays nothing out, so this hands a block and the inline pieces in
 * it the geometry a test writes down: `data-test-rect="left,top,width,height"`
 * is an element's border box (and its `clientWidth`), `data-test-rects` a
 * JSON list of those, the pieces `getClientRects` returns. Computed style is
 * the element's own inline style, `direction` inherited, `display` `inline`
 * for a phrasing tag and `block` for the rest, lengths `0px` when unset. A
 * number set on a style reads back at six significant digits, as Chromium
 * serializes it. `requestAnimationFrame` queues until `flush()`.
 */
export function stubInlineLayout() {
  let frames = new Map<number, FrameRequestCallback>();
  let next = 0;
  const setProperty = CSSStyleDeclaration.prototype.setProperty;
  const serialize = vi
    .spyOn(CSSStyleDeclaration.prototype, "setProperty")
    .mockImplementation(function (
      this: CSSStyleDeclaration,
      property: string,
      value: string | null,
      priority?: string,
    ) {
      const rounded = value?.replace(/\d*\.\d+/g, (n) =>
        String(Number(Number(n).toPrecision(6))),
      );
      setProperty.call(this, property, rounded ?? null, priority);
    });
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    next += 1;
    frames.set(next, callback);
    return next;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal("getComputedStyle", (el: HTMLElement) => {
    const read = (property: string): string => {
      const own = el.style.getPropertyValue(property);
      if (own) return own;
      if (property === "display")
        return INLINE.has(el.tagName.toLowerCase()) ? "inline" : "block";
      if (property === "direction") {
        for (let up = el.parentElement; up; up = up.parentElement) {
          const inherited = up.style.getPropertyValue("direction");
          if (inherited) return inherited;
        }
        return "ltr";
      }
      return DEFAULTS[property] ?? "0px";
    };
    return new Proxy(
      {},
      { get: (_, key) => (typeof key === "string" ? read(kebab(key)) : "") },
    ) as CSSStyleDeclaration;
  });
  const bounding = vi
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      return rect((this as HTMLElement).dataset?.testRect);
    });
  const pieces = vi
    .spyOn(Element.prototype, "getClientRects")
    .mockImplementation(function (this: Element) {
      const list = JSON.parse(
        (this as HTMLElement).dataset?.testRects ?? "[]",
      ) as number[][];
      return list.map((piece) =>
        rect(piece.join(",")),
      ) as unknown as DOMRectList;
    });
  // happy-dom defines it on HTMLElement, below Element.
  const client = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "clientWidth",
  );
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return rect(this.dataset.testRect).width;
    },
  });
  return {
    /** How many frames are waiting. */
    get pending() {
      return frames.size;
    },
    /** Runs the frames waiting, as the next one would. */
    flush() {
      act(() => {
        const due = frames;
        frames = new Map();
        for (const callback of due.values()) callback(0);
      });
    },
    /** Tells every observer that `targets` resized. */
    resize(...targets: Element[]) {
      for (const observer of FakeResizeObserver.instances)
        observer.fire(
          targets
            .filter((target) => observer.observed.includes(target))
            .map((target) => ({ target })),
        );
    },
    restore() {
      serialize.mockRestore();
      bounding.mockRestore();
      pieces.mockRestore();
      if (client)
        Object.defineProperty(HTMLElement.prototype, "clientWidth", client);
      else Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
      FakeResizeObserver.instances = [];
      vi.unstubAllGlobals();
    },
  };
}
