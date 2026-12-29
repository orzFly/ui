import { StateEffect, StateField } from "@codemirror/state";
import { EditorView, showTooltip, type Tooltip } from "@codemirror/view";
import { VIEWPORT_CHROME_EVENT } from "@orz/ui/hooks/viewport-chrome";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { DRAGGED, iphone, TYPING } from "../../ui/test/iphone.ts";
import { parkedTooltip } from "../src/extensions/parked-tooltip.ts";
import { popupFollow } from "../src/extensions/popup-follow.ts";
import {
  readSpace,
  SPACE_HEIGHT,
  SPACE_WIDTH,
  tooltipSpace,
  visibleSpace,
} from "../src/extensions/tooltip-space.ts";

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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  document.documentElement.removeAttribute("style");
  Reflect.deleteProperty(document, "elementFromPoint");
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

describe("visibleSpace under pinned bars (UI-737)", () => {
  /** An editor whose caret stands on the line from `top` to 20 below it. */
  function caretAt(top: number, position: "fixed" | "absolute" = "fixed") {
    const { dom } = mount(position);
    return {
      dom,
      state: { selection: { main: { head: 0 } } },
      defaultLineHeight: 20,
      coordsAtPos: () => ({ top, bottom: top + 20, left: 0, right: 0 }),
    } as unknown as EditorView;
  }
  /** Bars as deep as the page's `scroll-padding`, as a page without `useScrollInsets` says it. */
  const bars = (top: number, bottom = 0) => {
    const { style } = document.documentElement;
    style.scrollPaddingTop = `${top}px`;
    style.scrollPaddingBottom = `${bottom}px`;
  };

  it("ends at the bars", () => {
    bars(128, 60);
    expect(visibleSpace(caretAt(400))).toEqual({
      top: 128,
      left: 0,
      bottom: 708,
      right: 1024,
    });
  });

  it("ends at an iPhone's keyboard, and starts where the page is panned to", () => {
    bars(64);
    const phone = iphone();
    phone(TYPING, "scroll");
    expect(visibleSpace(caretAt(200))).toMatchObject({ top: 64, bottom: 377 });
    phone(DRAGGED, "scroll");
    expect(visibleSpace(caretAt(200))).toMatchObject({ top: 64, bottom: 376 });
    // No room beside the caret: over the bars, and still off the keyboard.
    bars(300);
    expect(visibleSpace(caretAt(320))).toMatchObject({ top: 0, bottom: 376 });
  });

  // A comment box pushed up by the keyboard, 8 lines down it (UI-750): the caret is on the screen at
  // 297, a box fixed at the window's top at -331, `pageTop` and `scrollY` both 437. Counted from
  // `offsetTop`, the space was 331 to 714, the caret outside it, and CodeMirror took the list away.
  it("has the caret in it with an iPhone's page pushed up by its keyboard", () => {
    iphone()({ innerHeight: 448, height: 383, offsetTop: 331, fixedTop: -331 });
    const space = visibleSpace(caretAt(297));
    expect(space).toMatchObject({ top: 0, bottom: 383 });
    // Below the line there is no room for the list, so it opens over it.
    expect(space.bottom - (297 + 20)).toBeLessThan(297 - space.top);
  });

  it("is what the clipping ancestors leave, where that is less", () => {
    bars(128, 60);
    expect(visibleSpace(caretAt(300, "absolute"))).toMatchObject({
      top: 200,
      bottom: 400,
    });
    bars(260);
    expect(visibleSpace(caretAt(320, "absolute"))).toMatchObject({
      top: 260,
      bottom: 400,
    });
  });

  it("goes over the bars where they leave no room for a row beside the caret", () => {
    bars(128, 768 - 200);
    // 43 above the line and 9 under it.
    expect(visibleSpace(caretAt(171))).toMatchObject({ top: 0, bottom: 768 });
    expect(visibleSpace(caretAt(172))).toMatchObject({ top: 128, bottom: 200 });
  });

  it("keeps to the last sliver in a panel the bars stand in front of", () => {
    const view = caretAt(262);
    // The dialog reaches up to 200, and a bar is what is seen there.
    document.elementFromPoint = () => document.documentElement;
    bars(240);
    // 22 above the line, and the window under it is taken.
    document.documentElement.style.scrollPaddingBottom = `${768 - 290}px`;
    expect(visibleSpace(view)).toMatchObject({ top: 240, bottom: 290 });
  });
});

describe("popupFollow (UI-750)", () => {
  const show = StateEffect.define<boolean>();
  /** An editor whose popup opens and closes by `show`. */
  function editor() {
    const popup: Tooltip = {
      pos: 0,
      create: () => ({ dom: document.createElement("div") }),
    };
    const open = StateField.define<Tooltip | null>({
      create: () => null,
      update: (now, tr) =>
        tr.effects.reduce(
          (_, e) => (e.is(show) && e.value ? popup : null),
          now,
        ),
      provide: (field) => showTooltip.from(field),
    });
    const view = new EditorView({
      parent: document.body,
      extensions: [parkedTooltip, tooltipSpace, open, popupFollow],
    });
    return { view, asked: vi.spyOn(view, "requestMeasure") };
  }

  it("places an open popup again as the viewport or a bar moves, and listens to nothing without one", async () => {
    const phone = iphone();
    const { view, asked } = editor();
    const placed = (move: () => void) => {
      asked.mockClear();
      move();
      return asked.mock.calls.length > 0;
    };
    const pan = () => phone(DRAGGED, "scroll");
    const bar = () => window.dispatchEvent(new Event(VIEWPORT_CHROME_EVENT));
    expect([placed(pan), placed(bar)]).toEqual([false, false]);
    view.dispatch({ effects: show.of(true) });
    expect([placed(pan), placed(bar)]).toEqual([true, true]);
    expect(document.querySelector("orz-viewport")).not.toBeNull();
    view.dispatch({ effects: show.of(false) });
    expect([placed(pan), placed(bar)]).toEqual([false, false]);
    view.dispatch({ effects: show.of(true) });
    view.destroy();
    expect([placed(pan), placed(bar)]).toEqual([false, false]);
    expect(document.querySelector("orz-viewport")).toBeNull();
  });

  // Logged on iOS 26.4 and 27.3: for two frames after a script has scrolled the page `pageTop` is where it was,
  // and nothing says when it is right again. By then CodeMirror has the popup put away.
  it("has the editor measure again once an iPhone's numbers are right, after a scroll that found them wrong", () => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    iphone();
    let pageTop = 1500;
    Object.defineProperty(window.visualViewport, "pageTop", {
      get: () => pageTop,
    });
    vi.spyOn(window, "scrollY", "get").mockReturnValue(149);
    const { view, asked } = editor();
    const scrolled = () => window.dispatchEvent(new Event("scroll"));
    // The tooltips' own, which only places them, has a key.
    const measures = () =>
      asked.mock.calls.filter(([request]) => request && !("key" in request));
    view.dispatch({ effects: show.of(true) });
    vi.advanceTimersByTime(2000);
    asked.mockClear();
    scrolled();
    scrolled();
    vi.advanceTimersByTime(40);
    expect(measures()).toEqual([]);
    pageTop = 149;
    vi.advanceTimersByTime(40);
    const [[again] = []] = measures();
    expect(measures()).toHaveLength(1);
    // And only then is the popup placed, by what that has found.
    asked.mockClear();
    vi.spyOn(view, "inView", "get").mockReturnValue(true);
    again?.write?.(undefined, view);
    expect(asked).toHaveBeenCalled();
    asked.mockClear();
    scrolled();
    vi.advanceTimersByTime(100);
    expect(measures()).toEqual([]);
    view.destroy();
  });
});

describe("readSpace (UI-737)", () => {
  it("hands each popup the space, before CodeMirror reads how large it is", () => {
    box(document.documentElement, { top: 0, left: 0, width: 390, height: 420 });
    const popup = {
      pos: 0,
      create: () => ({ dom: document.createElement("div") }),
    };
    const view = new EditorView({
      parent: document.body,
      extensions: [tooltipSpace, showTooltip.of(popup)],
    });
    view.coordsAtPos = () => ({ top: 330, bottom: 350, left: 0, right: 0 });
    const list = view.dom.querySelector<HTMLElement>(".cm-tooltip");
    document.documentElement.style.scrollPaddingTop = "128.5px";
    readSpace(view, [popup]);
    expect(list?.style.getPropertyValue(SPACE_WIDTH)).toBe("390px");
    // The room over the line, in whole pixels: a fraction more and CodeMirror cuts the list itself.
    expect(list?.style.getPropertyValue(SPACE_HEIGHT)).toBe("201px");
    view.destroy();
  });

  /**
   * A list `rows` tall and 300 wide, under a cap of 256, whose scroll bar adds its 10 to a width
   * worked out from the rows, as Chromium's does. `room` is what the window leaves under the line.
   */
  function listOf(rows: number) {
    box(document.documentElement, { top: 0, left: 0, width: 800, height: 600 });
    const dom = document.createElement("div");
    let list = dom.appendChild(document.createElement("ul"));
    const at = { rows, wide: 300, line: 0 };
    const px = (name: string) => parseFloat(dom.style.getPropertyValue(name));
    const height = () =>
      Math.min(at.rows, 256, list.style.maxHeight ? 256 : px(SPACE_HEIGHT));
    const width = () => px("width") || at.wide + (at.rows > height() ? 10 : 0);
    dom.getBoundingClientRect = () => new DOMRect(0, 0, width(), height());
    Object.defineProperty(dom, "offsetHeight", { get: height });
    const popup = { pos: 0, create: () => ({ dom }) };
    const view = new EditorView({
      parent: document.body,
      extensions: [tooltipSpace, showTooltip.of(popup)],
    });
    onTestFinished(() => view.destroy());
    view.coordsAtPos = () => ({
      top: at.line - 20,
      bottom: at.line,
      left: 0,
      right: 0,
    });
    /** The room under the line, which is the roomier side of it. */
    const room = (px: number) => {
      box(document.documentElement, {
        top: 0,
        left: 0,
        width: 800,
        height: px + 20,
      });
      at.line = 20;
      readSpace(view, [popup]);
      return [width(), height()];
    };
    const rebuild = (rows: number, wide: number) => {
      Object.assign(at, { rows, wide });
      list.remove();
      list = dom.appendChild(document.createElement("ul"));
    };
    return { dom, room, rebuild, at };
  }

  it("keeps a list's width as the window's edge shortens it and gives its height back (UI-772)", () => {
    const { room } = listOf(190);
    expect([400, 163, 143, 400, 120].map(room)).toEqual([
      [300, 190],
      [300, 163],
      [300, 143],
      [300, 190],
      [300, 120],
    ]);
  });

  it("opens a list short at the edge as wide as it is far from it", () => {
    expect(listOf(190).room(120)).toEqual([300, 120]);
    // Taller than its own cap, it has the bar wherever it opens.
    expect(listOf(400).room(120)).toEqual([310, 120]);
    expect(listOf(400).room(500)).toEqual([310, 256]);
  });

  it("gives a shortened list the width of the rows a key leaves it", () => {
    const { room, rebuild } = listOf(190);
    room(120);
    rebuild(160, 280);
    expect(room(120)).toEqual([280, 120]);
    rebuild(400, 350);
    expect(room(120)).toEqual([360, 120]);
    rebuild(70, 260);
    expect(room(120)).toEqual([260, 70]);
  });

  it("holds no width where the list has its height, for a row that widens later", () => {
    const { dom, room, at } = listOf(190);
    room(120);
    room(400);
    expect(dom.style.width).toBe("");
    at.wide = 320;
    expect(room(400)).toEqual([320, 190]);
    expect(room(120)).toEqual([320, 120]);
  });
});
