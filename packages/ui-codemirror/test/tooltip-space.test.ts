import type { EditorView } from "@codemirror/view";
import { afterEach, describe, expect, it } from "vitest";
import { visibleSpace } from "../src/extensions/tooltip-space.ts";

/** happy-dom has no layout: give an element the box a browser would. */
function box(
  el: HTMLElement,
  rect: { top: number; left: number; width: number; height: number },
) {
  el.getBoundingClientRect = () =>
    ({
      ...rect,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
    }) as DOMRect;
  for (const [key, value] of [
    ["clientWidth", rect.width],
    ["clientHeight", rect.height],
  ] as const) {
    Object.defineProperty(el, key, { value, configurable: true });
  }
}

/** dialog (fixed, scrolling) > wrapper > .cm-editor > .cm-tooltip */
function mount(position: "fixed" | "absolute") {
  box(document.documentElement, { top: 0, left: 0, width: 1024, height: 768 });
  const dialog = document.createElement("div");
  dialog.style.position = "fixed";
  dialog.style.overflowY = "auto";
  box(dialog, { top: 200, left: 300, width: 400, height: 200 });
  const outer = document.createElement("div");
  outer.style.overflow = "hidden";
  box(outer, { top: 0, left: 0, width: 1000, height: 120 });
  const dom = document.createElement("div");
  const tooltip = document.createElement("div");
  tooltip.className = "cm-tooltip";
  tooltip.style.position = position;
  dom.append(tooltip);
  dialog.append(dom);
  outer.append(dialog);
  document.body.append(outer);
  return { dom } as unknown as EditorView;
}

const SCROLL_X = Object.getOwnPropertyDescriptor(window, "scrollX");

afterEach(() => {
  document.body.replaceChildren();
  if (SCROLL_X) Object.defineProperty(window, "scrollX", SCROLL_X);
  else Reflect.deleteProperty(window, "scrollX");
});

/**
 * The root as a browser reads it: its box against the window, which may sit
 * apart from the `clientWidth` it reports, and the window scrolled sideways.
 */
function windowOf({
  box: [left, right],
  clientWidth,
  scrollX = 0,
}: {
  box: [number, number];
  clientWidth: number;
  scrollX?: number;
}) {
  const view = mount("fixed");
  const root = document.documentElement;
  root.getBoundingClientRect = () =>
    ({ top: 0, bottom: 0, left, right, width: right - left }) as DOMRect;
  Object.defineProperty(root, "clientWidth", {
    value: clientWidth,
    configurable: true,
  });
  Object.defineProperty(window, "scrollX", {
    value: scrollX,
    configurable: true,
  });
  const { left: from, right: to } = visibleSpace(view);
  return [from, to];
}

describe("visibleSpace", () => {
  it("is the window while tooltips are fixed", () => {
    expect(visibleSpace(mount("fixed"))).toEqual({
      top: 0,
      left: 0,
      bottom: 768,
      right: 1024,
    });
  });

  // The readings below are Chromium's and Firefox's, a 390px window with a
  // 15px (Firefox: 12px) gutter kept and no scroll bar drawn in it.
  it("leaves out an empty gutter the root keeps, which Chromium counts in clientWidth", () => {
    expect(windowOf({ box: [0, 375], clientWidth: 390 })).toEqual([0, 375]);
  });

  it("leaves out the gutters both-edges keeps, however a browser counts clientWidth", () => {
    // Chromium counts both gutters in, Firefox starts at the left one.
    expect(windowOf({ box: [15, 375], clientWidth: 390 })).toEqual([15, 375]);
    expect(windowOf({ box: [12, 378], clientWidth: 366 })).toEqual([12, 378]);
  });

  it("stays the window while the page is scrolled sideways", () => {
    expect(
      windowOf({ box: [-100, 275], clientWidth: 390, scrollX: 100 }),
    ).toEqual([0, 375]);
  });

  it("stops at the window's edge for a root wider than the window", () => {
    expect(
      windowOf({ box: [-100, 2900], clientWidth: 375, scrollX: 100 }),
    ).toEqual([0, 375]);
  });

  it("shrinks to the clipping ancestors of an absolute tooltip, up to the first fixed one", () => {
    // The outer box would cut the bottom to 120 — but the dialog is fixed,
    // so nothing above it clips what is inside.
    expect(visibleSpace(mount("absolute"))).toEqual({
      top: 200,
      left: 300,
      bottom: 400,
      right: 700,
    });
  });
});
