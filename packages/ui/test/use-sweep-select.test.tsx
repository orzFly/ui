import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox } from "../src/components/checkbox.tsx";
import { useSelection } from "../src/hooks/use-selection.ts";
import {
  type SweepSelectOptions,
  useSweepSelect,
} from "../src/hooks/use-sweep-select.ts";
import { EDGE_SPEED } from "../src/lib/edge-scroll.ts";
import { ownRealm } from "./other-window.tsx";

// happy-dom has no layout, so rows are stacked by hand: row n spans
// y = 30n .. 30n + 29 of the content, 300 wide, in a scroller `TOP` down the
// window, clear of the page's own edge bands, that shows `view` of it under
// its own and the outer scroller's scrollTop.
const TOP = 100;
const ROW = 30;
const WIDE = 300;
const KEYS = [1, 2, 3, 4, 5, 6];

function List({
  keys,
  onRowClick,
  ...options
}: {
  keys: readonly number[];
  onRowClick?: (key: number) => void;
} & Pick<SweepSelectOptions<number>, "startsAt" | "scrollSideways">) {
  const selection = useSelection(keys);
  const sweep = useSweepSelect({
    isSelected: selection.isSelected,
    paint: selection.paint,
    parse: Number,
    ...options,
  });
  return (
    <div data-testid="outer" style={{ overflowY: "auto" }}>
      <div data-testid="scroller" style={{ overflowY: "auto" }}>
        <ul
          data-testid="root"
          onPointerDownCapture={sweep.onPointerDownCapture}
        >
          {/* A sticky header, over the first row shown. */}
          <li data-testid="header">Header</li>
          {keys.map((key) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: a row that opens its item, as a table's does
            <li
              key={key}
              data-sweep-key={key}
              data-testid={`row-${key}`}
              onClick={() => onRowClick?.(key)}
            >
              <label htmlFor={`box-${key}`} data-sweep-start="">
                <Checkbox
                  id={`box-${key}`}
                  aria-label={`select ${key}`}
                  checked={selection.isSelected(key)}
                  onClick={(e) => selection.toggle(key, { extend: e.shiftKey })}
                />
              </label>
              <span data-testid={`title-${key}`}>title {key}</span>
            </li>
          ))}
        </ul>
      </div>
      <div data-testid="below">Below</div>
    </div>
  );
}

type Layout = {
  keys: readonly number[];
  /** How much of the content the scroller shows. */
  view: number;
  /** The inner scroller holds more than it shows. */
  innerTall: boolean;
  /** The outer scroller holds more than it shows. */
  outerTall: boolean;
  /** The sticky header covers the first row shown. */
  header: boolean;
  /** How wide the root's content is, which it scrolls across. */
  scrollWidth: number;
};

let view: ReturnType<typeof render>;
let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 0;

const el = (id: string) => view.getByTestId(id);

function setup(
  layout: Partial<Layout> = {},
  props: Omit<Parameters<typeof List>[0], "keys"> = {},
) {
  const {
    keys = KEYS,
    view: shows = keys.length * ROW,
    innerTall = false,
    outerTall = false,
    header = false,
    scrollWidth = WIDE,
  } = layout;
  frames = new Map();
  view = render(<List keys={keys} {...props} />);
  const content = keys.length * ROW;
  const box = (height: number) => () =>
    ({
      left: 0,
      top: TOP,
      right: WIDE,
      bottom: TOP + height,
      width: WIDE,
      height,
      x: 0,
      y: TOP,
    }) as DOMRect;
  const size = (id: string, sizes: Record<string, number>, height: number) => {
    const node = el(id);
    node.getBoundingClientRect = box(height);
    for (const [name, value] of Object.entries(sizes))
      Object.defineProperty(node, name, { value, configurable: true });
  };
  size(
    "scroller",
    {
      clientWidth: WIDE,
      clientHeight: shows,
      scrollHeight: innerTall ? content : shows,
    },
    shows,
  );
  size(
    "outer",
    {
      clientWidth: WIDE,
      clientHeight: shows,
      scrollHeight: outerTall ? content : shows,
    },
    shows,
  );
  size(
    "root",
    { clientWidth: WIDE, clientHeight: content, scrollWidth },
    content,
  );
  const stack = (...ids: string[]) => [
    ...ids.map(el),
    el("root"),
    el("scroller"),
    el("outer"),
    document.body,
    document.documentElement,
  ];
  Object.defineProperty(document, "elementsFromPoint", {
    configurable: true,
    value: (x: number, y: number) => {
      if (x < 0 || x >= WIDE) return [document.body, document.documentElement];
      if (y < TOP) return [document.body, document.documentElement];
      if (y >= TOP + shows)
        return [
          el("below"),
          el("outer"),
          document.body,
          document.documentElement,
        ];
      const at = y - TOP + el("scroller").scrollTop + el("outer").scrollTop;
      const key = keys[Math.floor(at / ROW)];
      const under = key === undefined ? [] : [`title-${key}`, `row-${key}`];
      return stack(...(header && y < TOP + ROW ? ["header"] : []), ...under);
    },
  });
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    nextFrame += 1;
    frames.set(nextFrame, callback);
    return nextFrame;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    frames.delete(id);
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "elementsFromPoint");
  frames = new Map();
});

/**
 * Runs the frames asked for, at `now`, then fires the scroll each scroller that moved fires,
 * as the browser does after a frame.
 */
function tick(now = 0) {
  const ids = ["scroller", "outer", "root"];
  const before = ids.map((id) => [el(id).scrollTop, el(id).scrollLeft]);
  const due = [...frames.values()];
  frames = new Map();
  act(() => {
    for (const callback of due) callback(now);
  });
  ids.forEach((id, i) => {
    const [top, left] = before[i] ?? [0, 0];
    if (el(id).scrollTop !== top || el(id).scrollLeft !== left)
      act(() => {
        el(id).dispatchEvent(new Event("scroll"));
      });
  });
}

const yOf = (key: number) => TOP + (key - 1) * ROW + ROW / 2;
const box = (key: number) => view.getByLabelText(`select ${key}`);
const checked = (keys: readonly number[] = KEYS) =>
  keys.filter((key) => box(key).getAttribute("aria-checked") === "true");

function press(key: number, init: Partial<PointerEventInit> = {}) {
  fireEvent.pointerDown(box(key), {
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    clientX: 5,
    clientY: yOf(key),
    ...init,
  });
}
function moveTo(key: number) {
  point(5, yOf(key));
}
function point(x: number, y: number) {
  act(() => {
    window.dispatchEvent(
      new PointerEvent("pointermove", { pointerId: 1, clientX: x, clientY: y }),
    );
  });
}
// Where the release lands decides where the browser sends its click: to the
// box it was pressed on when it comes back to it, and to an ancestor both
// ends share, no box, otherwise.
function release(onKey: number | null) {
  const target = onKey === null ? document.body : box(onKey);
  act(() => {
    target.dispatchEvent(
      new PointerEvent("pointerup", { pointerId: 1, bubbles: true }),
    );
  });
  if (onKey !== null) fireEvent.click(box(onKey));
}

describe("useSweepSelect", () => {
  it("adds every row crossed when it starts on an unchecked box", () => {
    setup();
    press(2);
    moveTo(3);
    moveTo(4);
    release(null);
    expect(checked()).toEqual([2, 3, 4]);
  });

  it("removes, and leaves unchecked rows alone, when it starts on a checked box", () => {
    setup();
    fireEvent.click(box(2));
    fireEvent.click(box(3));
    fireEvent.click(box(5));
    press(3);
    moveTo(4);
    moveTo(5);
    release(null);
    // 4 was unchecked and is crossed by a removing sweep: it stays off,
    // rather than flipping on as a toggle would.
    expect(checked()).toEqual([2]);
  });

  it("does not skip rows a fast move jumps over", () => {
    setup();
    press(1);
    moveTo(6);
    release(null);
    expect(checked()).toEqual(KEYS);
  });

  it("sweeps back up as well as down", () => {
    setup();
    press(5);
    moveTo(3);
    release(null);
    expect(checked()).toEqual([3, 4, 5]);
  });

  it("keeps the first box painted when released back on it", () => {
    setup();
    press(2);
    moveTo(3);
    moveTo(2);
    release(2);
    expect(checked()).toEqual([2, 3]);
    // Only that one click is swallowed; the next one toggles again.
    fireEvent.click(box(2));
    expect(checked()).toEqual([3]);
  });

  it("does not open the first row when released on its title after a sweep", () => {
    const opened = vi.fn();
    setup({}, { onRowClick: opened });
    press(2);
    moveTo(3);
    moveTo(2);
    act(() => {
      el("title-2").dispatchEvent(
        new PointerEvent("pointerup", { pointerId: 1, bubbles: true }),
      );
    });
    // The press was on the box and the release on the title: the browser
    // clicks the row both are in.
    fireEvent.click(el("row-2"));
    expect(opened).not.toHaveBeenCalled();
    expect(checked()).toEqual([2, 3]);
    fireEvent.click(el("row-2"));
    expect(opened).toHaveBeenCalledWith(2);
  });

  it("is an ordinary click when the pointer never leaves the box", () => {
    setup();
    press(2);
    release(2);
    expect(checked()).toEqual([2]);
  });

  it("extends a later shift-click from the last row painted", () => {
    setup();
    press(1);
    moveTo(2);
    release(null);
    fireEvent.click(box(5), { shiftKey: true });
    expect(checked()).toEqual([1, 2, 3, 4, 5]);
  });

  it("keeps shift-click a range rather than a sweep", () => {
    setup();
    fireEvent.click(box(1));
    press(3, { shiftKey: true });
    moveTo(4);
    release(null);
    fireEvent.click(box(3), { shiftKey: true });
    expect(checked()).toEqual([1, 2, 3]);
  });

  it("leaves touch to scroll the list", () => {
    setup();
    press(2, { pointerType: "touch" });
    moveTo(4);
    release(null);
    expect(checked()).toEqual([]);
  });

  it("does not start from a row's text, only from its box", () => {
    setup();
    fireEvent.pointerDown(el("title-2"), {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: 5,
      clientY: yOf(2),
    });
    moveTo(4);
    release(null);
    expect(checked()).toEqual([]);
  });

  it("starts where startsAt says instead of on a marked box", () => {
    setup({}, { startsAt: (_target, x) => x < 20 });
    fireEvent.pointerDown(el("title-2"), {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: 5,
      clientY: yOf(2),
    });
    moveTo(4);
    release(null);
    expect(checked()).toEqual([2, 3, 4]);
    press(5, { clientX: 50 });
    moveTo(6);
    release(null);
    expect(checked()).toEqual([2, 3, 4]);
  });

  it("counts a row under what covers it", () => {
    setup({ header: true });
    press(3);
    moveTo(1);
    release(null);
    expect(checked()).toEqual([1, 2, 3]);
  });

  it("holds off text selection and the browser's drag for the press and only for it", () => {
    setup();
    const fire = (type: string) =>
      el("title-3").dispatchEvent(
        new Event(type, { bubbles: true, cancelable: true }),
      );
    press(2);
    expect(fire("selectstart")).toBe(false);
    expect(fire("dragstart")).toBe(false);
    moveTo(3);
    release(null);
    expect(fire("selectstart")).toBe(true);
    expect(fire("dragstart")).toBe(true);
  });

  it("marks the element the handler is on while the press lasts", () => {
    setup();
    press(2);
    expect(el("root").hasAttribute("data-sweeping")).toBe(true);
    moveTo(3);
    release(null);
    expect(el("root").hasAttribute("data-sweeping")).toBe(false);
    press(2);
    act(() => {
      window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1 }));
    });
    expect(el("root").hasAttribute("data-sweeping")).toBe(false);
  });
});

describe("useSweepSelect at a scroller's edge", () => {
  const MANY = Array.from({ length: 20 }, (_, i) => i + 1);
  // Five rows shown, 100–250; the band at the foot runs from 210.

  it("scrolls once the pointer has moved off the press, and counts the rows it brings in", () => {
    setup({ keys: MANY, view: 150, innerTall: true });
    // Row 5, 220–250, in the band.
    press(5, { clientY: TOP + 135 });
    point(5, TOP + 137);
    tick();
    expect(el("scroller").scrollTop).toBe(0);
    point(5, TOP + 140);
    tick();
    const first = el("scroller").scrollTop;
    expect(first).toBeGreaterThan(0);
    tick();
    expect(el("scroller").scrollTop).toBeGreaterThan(first);
    // 140 + 2 × 14 = 168 under the pointer now, in row 6.
    expect(checked(MANY)).toEqual([5, 6]);
    for (let i = 0; i < 4; i++) tick();
    expect(checked(MANY)).toEqual([5, 6, 7, 8]);
    release(null);
    const stopped = el("scroller").scrollTop;
    tick();
    expect(el("scroller").scrollTop).toBe(stopped);
  });

  it("scrolls the last row's scroller with the pointer below it, and none beside it", () => {
    setup({ keys: MANY, view: 150, innerTall: true });
    press(1);
    point(5, TOP + 200);
    expect(checked(MANY)).toEqual([1, 2, 3, 4, 5]);
    tick();
    expect(el("scroller").scrollTop).toBe(EDGE_SPEED);
    // What came in at the foot passed the pointer's line.
    expect(checked(MANY)).toEqual([1, 2, 3, 4, 5, 6]);
    point(WIDE + 50, TOP + 200);
    tick();
    tick();
    expect(el("scroller").scrollTop).toBe(EDGE_SPEED);
    release(null);
  });

  it("passes over a scroller that holds no more than it shows", () => {
    setup({ keys: MANY, view: 150, outerTall: true });
    press(5, { clientY: TOP + 135 });
    point(5, TOP + 145);
    tick();
    expect(el("scroller").scrollTop).toBe(0);
    expect(el("outer").scrollTop).toBeGreaterThan(0);
    release(null);
  });

  it("counts the rows a wheel's scroll carries under the pointer", () => {
    setup({ keys: MANY, view: 150, innerTall: true });
    press(2);
    act(() => {
      el("scroller").scrollTop = 60;
      el("scroller").dispatchEvent(new Event("scroll"));
    });
    expect(checked(MANY)).toEqual([2, 3, 4]);
    release(null);
  });

  it("scrolls sideways only when asked, and once the pointer has rested at the end", () => {
    setup({ scrollWidth: 900 });
    press(1);
    point(WIDE - 10, yOf(1));
    tick(0);
    tick(300);
    expect(el("root").scrollLeft).toBe(0);
    release(null);
    cleanup();
    vi.restoreAllMocks();

    setup({ scrollWidth: 900 }, { scrollSideways: true });
    press(1);
    point(WIDE - 10, yOf(1));
    tick(0);
    tick(200);
    expect(el("root").scrollLeft).toBe(0);
    tick(260);
    expect(el("root").scrollLeft).toBeGreaterThan(0);
    release(null);
  });

  it("scrolls on to the left where the page is read from the right (UI-691)", () => {
    setup({ scrollWidth: 900 }, { scrollSideways: true });
    el("root").style.direction = "rtl";
    press(1);
    point(10, yOf(1));
    tick(0);
    tick(260);
    expect(el("root").scrollLeft).toBeLessThan(0);
    release(null);
  });
});

// A list in another window is of that window's realm: this one's `Element`
// names none of its nodes. Its rows stand in this document, under classes
// swapped as `ownRealm` swaps them.
describe("useSweepSelect, its rows of another realm (UI-466)", () => {
  ownRealm();

  it("keeps the first box painted when released back on it", () => {
    setup();
    press(2);
    moveTo(3);
    moveTo(2);
    release(2);
    expect(checked()).toEqual([2, 3]);
  });

  it("counts the rows a wheel's scroll carries under the pointer", () => {
    const MANY = Array.from({ length: 20 }, (_, i) => i + 1);
    setup({ keys: MANY, view: 150, innerTall: true });
    press(2);
    act(() => {
      el("scroller").scrollTop = 60;
      el("scroller").dispatchEvent(new Event("scroll"));
    });
    expect(checked(MANY)).toEqual([2, 3, 4]);
    release(null);
  });
});
