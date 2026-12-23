import { act } from "@testing-library/react";
import { vi } from "vitest";
import { cls, readPart, sel } from "../src/names/index.ts";
import { FakeResizeObserver } from "./fake-resize-observer.ts";

/** An element's size: a Button's or a Toolbar's, from its classes. */
const sizeOf = (el: Element) =>
  readPart(el, "button")?.size ?? readPart(el, "toolbar")?.size;

/** Parts whose look, not a class of theirs, sets them out of the flow. */
const PLACED = [
  sel("orz-toolbar-search-glass"),
  sel("orz-toolbar-search-clear"),
].join(", ");

/** The size of the nearest element around `el`, itself included, that has one. */
function closestSize(el: Element) {
  for (let at: Element | null = el; at; at = at.parentElement) {
    const size = sizeOf(at);
    if (size !== undefined) return size;
  }
  return undefined;
}

/**
 * happy-dom lays nothing out, so a toolbar would read every width as 0 and
 * never move a part. This gives it a small model to read instead: an icon
 * 16px, a letter 7px (a `ToolbarLabel`'s 6px in the smaller type of an `xs`
 * or `sm` button, or of the `--orz-text-ui-sm` a hidden one keeps on itself,
 * `textType`, which an icon button does not set),
 * an icon button 28px (24 at `icon-sm`), the ⋯'s count
 * its letters plus 4px each side, at least 16px, and the ⋯ holding one 3px
 * and the count wider than its icon button, a text button its content plus
 * 10px each side and 6px between (its `column-gap`), a separator 9px, an
 * input 200px, and the row the width the test sets. Everything is 28px
 * tall, an input 32px, and a box as tall as its tallest child; a
 * `data-test-width` or `data-test-height` sets either. Out-of-flow elements
 * (held so by the overflow machinery, `data-out-of-flow`; a caller's
 * `absolute`; or a part its look places so, `PLACED`) keep their own size
 * but add none to their parent's. `row` is the part, or the `data-slot`, of
 * the element whose `clientWidth` is the width set. A part is known by its
 * class, which a build with short names gives it as well.
 */
export function stubToolbarLayout(initial: number, row = "toolbar-row") {
  let rowWidth = initial;
  const rowClass = cls(`orz-${row}` as Parameters<typeof cls>[0]);
  const isRow = (el: Element) =>
    el.classList.contains(rowClass) ||
    (el as HTMLElement).dataset?.slot === row;
  const classes = (el: Element) =>
    (el.getAttribute("class") ?? "").split(/\s+/);
  const inFlow = (el: Element) =>
    !el.hasAttribute("data-out-of-flow") &&
    !classes(el).includes("absolute") &&
    !el.matches(PLACED) &&
    (el as HTMLElement).style?.display !== "none";
  /** A text button's size: one that sets `column-gap`, not an icon button or the bar. */
  const textButton = (el: Element) => {
    const size = sizeOf(el);
    return (
      size !== undefined &&
      !size.startsWith("icon") &&
      !el.classList.contains(cls("orz-toolbar"))
    );
  };
  const letter = (label: Element) => {
    if (
      /^var\(--orz-text-ui-sm[,)]/.test((label as HTMLElement).style.fontSize)
    )
      return 6;
    const size = closestSize(label);
    return size === "xs" || size === "sm" ? 6 : 7;
  };
  const width = (el: Element): number => {
    const html = el as HTMLElement;
    if (html.dataset?.testWidth) return Number(html.dataset.testWidth);
    if (el.tagName.toLowerCase() === "svg") return 16;
    if (el.tagName === "INPUT") return 200;
    if (el.matches(sel("orz-toolbar-label")))
      return (el.textContent?.length ?? 0) * letter(el);
    if (el.matches(sel("orz-toolbar-separator"))) return 9;
    if (el.matches(sel("orz-toolbar-spacer"))) return 0;
    if (el.matches(sel("orz-toolbar-overflow-count")))
      return Math.max(16, (el.textContent?.length ?? 0) * 7 + 8);
    const size = sizeOf(el);
    if (size?.startsWith("icon")) {
      const icon = size === "icon-sm" ? 24 : 28;
      const count = [...el.children].find((kid) =>
        kid.matches(sel("orz-toolbar-overflow-count")),
      );
      return count ? icon + 3 + width(count) : icon;
    }
    const kids = [...el.children].filter(inFlow).map(width);
    const text = [...el.childNodes]
      .filter((node) => node.nodeType === 3)
      .reduce(
        (sum, node) => sum + (node.textContent?.trim().length ?? 0) * 7,
        0,
      );
    const parts = kids.length + (text > 0 ? 1 : 0);
    const content = kids.reduce((sum, w) => sum + w, 0) + text;
    if (size) return 20 + content + 6 * Math.max(parts - 1, 0);
    return content;
  };
  const height = (el: Element): number => {
    const html = el as HTMLElement;
    if (html.dataset?.testHeight) return Number(html.dataset.testHeight);
    if (el.tagName === "INPUT") return 32;
    return Math.max(28, ...[...el.children].filter(inFlow).map(height));
  };
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  const style = globalThis.getComputedStyle;
  vi.stubGlobal("getComputedStyle", (el: Element, pseudo?: string | null) => {
    const real = style(el, pseudo);
    if (!textButton(el)) return real;
    return new Proxy(real, {
      get(target, key) {
        if (key === "columnGap") return "6px";
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  });
  const rect = vi
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      return DOMRect.fromRect({
        x: 0,
        y: 0,
        width: width(this),
        height: height(this),
      });
    });
  // happy-dom defines it on HTMLElement, below Element.
  const client = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "clientWidth",
  );
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: Element) {
      return isRow(this) ? rowWidth : width(this);
    },
  });
  return {
    /** Resizes the row without telling anyone. */
    setWidth(next: number) {
      rowWidth = next;
    },
    /** Resizes the row and lets the toolbar hear of it. */
    async resize(next: number) {
      rowWidth = next;
      await act(async () => {
        for (const observer of FakeResizeObserver.instances) observer.fire();
      });
    },
    restore() {
      rect.mockRestore();
      if (client)
        Object.defineProperty(HTMLElement.prototype, "clientWidth", client);
      else Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
      FakeResizeObserver.instances = [];
      vi.unstubAllGlobals();
    },
  };
}
