import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "../src/components/selection-action.tsx";
import { POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { readsDirections } from "./directions.ts";
import { FakeResizeObserver } from "./fake-resize-observer.ts";
import { compiledFile, partCascaded, partPx, putAway } from "./part-css.ts";
import { type SetText, stubTextLayout } from "./stub-text-layout.ts";

// The floating bar has a point at the letter it is about (UI-751): the last one a reader sees picked
// where it stands under them, the first where it stands over them. A window of 800 by 600, a region
// from 100 to 700 across, a bar 120 by 34.

const WIDTH = 120;
const HEIGHT = 34;
/** Between the words' line and the bar, and from the bar's start to its point. */
const GAP = 10;
const LEAD = 32;

const root = document.documentElement;
const slot = (name: string) =>
  document.querySelector<HTMLElement>(`[data-slot=${name}]`);
const bar = () => slot("selection-action");

readsDirections();

let region = { left: 100, right: 700 };
let boxes: Record<string, DOMRect> = {};
const texts = new Map<Node, SetText>();

beforeEach(() => {
  region = { left: 100, right: 700 };
  boxes = {};
  texts.clear();
  for (const [key, value] of [
    ["clientWidth", 800],
    ["clientHeight", 600],
  ] as const)
    Object.defineProperty(root, key, { configurable: true, value });
  FakeResizeObserver.instances = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  stubTextLayout(texts, (el) => {
    if (el === bar())
      return DOMRect.fromRect({ x: 0, y: 0, width: WIDTH, height: HEIGHT });
    if (el.id === "region")
      return DOMRect.fromRect({
        x: region.left,
        y: 0,
        width: region.right - region.left,
        height: 580,
      });
    return boxes[el.id];
  });
});

afterEach(() => {
  getSelection()?.removeAllRanges();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  root.removeAttribute("dir");
  for (const key of ["clientWidth", "clientHeight"])
    Reflect.deleteProperty(root, key);
});

function Region({ children }: { children: ReactNode }) {
  return (
    <div id="region" ref={useSelectionRegion("one")}>
      {children}
    </div>
  );
}

const textOf = (id: string) => document.getElementById(id)?.firstChild as Text;

/** The region with `body` in it, the text in each element of `places` set where that says. */
function show(body: ReactNode, places: Record<string, SetText>) {
  render(
    <SelectionActionProvider>
      <Region>{body}</Region>
      <SelectionAction>
        {() => <button type="button">Quote reply</button>}
      </SelectionAction>
    </SelectionActionProvider>,
  );
  for (const [id, set] of Object.entries(places)) texts.set(textOf(id), set);
}

/** Picks from one place to another, and waits for the bar to be placed. */
async function pick(
  start: [Node, number],
  end: [Node, number],
): Promise<HTMLElement> {
  const range = document.createRange();
  range.setStart(...start);
  range.setEnd(...end);
  getSelection()?.removeAllRanges();
  getSelection()?.addRange(range);
  return waitFor(() => {
    const el = bar();
    if (!el?.style.top) throw new Error("not placed");
    return el;
  });
}

/** Where the middle of the point goes across the window, before the bar's corner stops it. */
function aimOf(el: HTMLElement): number {
  const left = Number.parseFloat(el.style.left);
  const tip = Number.parseFloat(
    slot("selection-action-point")?.style.getPropertyValue(
      "--orz-selection-action-tip",
    ) ?? "",
  );
  return root.dir === "rtl" ? left + WIDTH - tip : left + tip;
}

const WORDS = "Alpha beta gamma delta epsilon zeta eta theta";

describe("The bar beside picked words", () => {
  it("stands under the last letter picked, its point at the letter's middle", async () => {
    show(<p id="a">{WORDS}</p>, { a: { left: 120, top: 100 } });
    const el = await pick([textOf("a"), 6], [textOf("a"), 22]);
    // The 22nd letter, from 330 to 340.
    expect(aimOf(el)).toBe(335);
    expect(el.style.left).toBe(`${335 - LEAD}px`);
    expect(el.style.top).toBe(`${120 + GAP}px`);
    expect(el.dataset.side).toBe("bottom");
    expect(putAway(slot("selection-action-point") as HTMLElement)).toBe(false);
  });

  it("stands under the last that can be selected, of a region in what cannot be", async () => {
    show(
      <p>
        <span id="a" style={{ userSelect: "all" }}>
          @bot-one
        </span>
        <span id="b"> wrote it</span>
      </p>,
      { a: { left: 120, top: 100 }, b: { left: 200, top: 100 } },
    );
    const around = document.getElementById("region")?.parentElement;
    around?.style.setProperty("user-select", "none");
    const el = await pick([textOf("a"), 0], [textOf("b"), 9]);
    // The 8th letter, from 190 to 200.
    expect(aimOf(el)).toBe(195);
  });

  it("stops at the region's end, and the point goes on to the letter", async () => {
    show(<p id="a">{WORDS}</p>, { a: { left: 290, top: 100 } });
    const el = await pick([textOf("a"), 0], [textOf("a"), 35]);
    expect(el.style.left).toBe(`${700 - WIDTH}px`);
    expect(aimOf(el)).toBe(635);
  });

  it("stops at the region's start", async () => {
    show(<p id="a">{WORDS}</p>, { a: { left: 100, top: 100 } });
    const el = await pick([textOf("a"), 0], [textOf("a"), 2]);
    expect(el.style.left).toBe("100px");
    expect(aimOf(el)).toBe(115);
  });

  it("covers the whole of a region narrower than itself, and points at the letter in it", async () => {
    region = { left: 300, right: 360 };
    show(<p id="a">{WORDS}</p>, { a: { left: 300, top: 100, perLine: 6 } });
    const el = await pick([textOf("a"), 0], [textOf("a"), 5]);
    const left = Number.parseFloat(el.style.left);
    expect(left).toBeLessThanOrEqual(300);
    expect(left + WIDTH).toBeGreaterThanOrEqual(360);
    expect(aimOf(el)).toBe(345);
  });

  it("keeps 8px from the window's edges, whatever the region does", async () => {
    region = { left: 0, right: 800 };
    show(<p id="a">{WORDS}</p>, { a: { left: 0, top: 100 } });
    const start = await pick([textOf("a"), 0], [textOf("a"), 1]);
    expect(start.style.left).toBe("8px");
    texts.set(textOf("a"), { left: 390, top: 100 });
    const end = await pick([textOf("a"), 1], [textOf("a"), 40]);
    await waitFor(() => expect(end.style.left).toBe(`${800 - 8 - WIDTH}px`));
  });

  it("stands on the screen's own pixels", async () => {
    vi.stubGlobal("devicePixelRatio", 1.25);
    show(<p id="a">{WORDS}</p>, { a: { left: 120.3, top: 100.3 } });
    const el = await pick([textOf("a"), 6], [textOf("a"), 22]);
    for (const at of [el.style.left, el.style.top]) {
      const pixels = Number.parseFloat(at) * 1.25;
      expect(pixels).toBeCloseTo(Math.round(pixels), 6);
    }
    expect(aimOf(el)).toBeCloseTo(335.3, 6);
  });

  describe("points at the last letter a reader sees, not at where the selection ends", () => {
    const two = (
      <>
        <p id="a">{WORDS}</p>
        <p id="b">Kappa lambda</p>
      </>
    );
    const set = {
      a: { left: 120, top: 100, perLine: 30 },
      b: { left: 120, top: 160 },
    };
    // The last letter of the first paragraph, the 15th on its second line.
    const last = { x: 120 + 145, bottom: 140 };

    it("where it ends at the start of the next block, as three clicks have it", async () => {
      show(two, set);
      const el = await pick([textOf("a"), 0], [textOf("b"), 0]);
      expect(aimOf(el)).toBe(last.x);
      expect(el.style.top).toBe(`${last.bottom + GAP}px`);
    });

    it("where it ends before the next block's own content", async () => {
      show(two, set);
      const next = document.getElementById("b") as HTMLElement;
      const el = await pick([textOf("a"), 0], [next, 0]);
      expect(aimOf(el)).toBe(last.x);
      expect(el.style.top).toBe(`${last.bottom + GAP}px`);
    });

    it("where it ends in the title a diff's host takes into a slot, with nothing of it picked (UI-783)", async () => {
      show(
        <>
          <p id="a">{WORDS}</p>
          <div id="host">
            <div slot="title">
              <span id="title">a.patch</span>
            </div>
          </div>
        </>,
        { a: set.a, title: { left: 120, top: 200 } },
      );
      const host = document.getElementById("host") as HTMLElement;
      host.attachShadow({ mode: "open" }).innerHTML =
        '<slot name="title"></slot><div>let a = 1;</div>';
      const title = document.getElementById("title") as HTMLElement;
      // happy-dom tells a slot what it takes, not what it takes which slot it is in.
      Object.defineProperty(title.parentNode, "assignedSlot", {
        value: host.shadowRoot?.querySelector("slot"),
      });
      const el = await pick([textOf("a"), 0], [title, 0]);
      expect(aimOf(el)).toBe(last.x);
      expect(el.style.top).toBe(`${last.bottom + GAP}px`);
      expect(el.dataset.side).toBe("bottom");
    });

    it("where it ends on a line feed, or on an empty line after it", async () => {
      show(<pre id="a">{"one two\n\nthree"}</pre>, {
        a: { left: 120, top: 100 },
      });
      for (const end of [8, 9]) {
        const el = await pick([textOf("a"), 0], [textOf("a"), end]);
        await waitFor(() => expect(aimOf(el)).toBe(185));
        expect(el.style.top).toBe(`${120 + GAP}px`);
      }
    });

    it("where it ends in words for a screen reader alone, or in what cannot be picked", async () => {
      const hidden = {
        position: "absolute",
        width: "1px",
        height: "1px",
      } as const;
      show(
        <>
          <p id="a">{WORDS}</p>
          <span id="b" style={hidden}>
            opens in a new tab
          </span>
          <span id="c" style={{ userSelect: "none" }}>
            12
          </span>
        </>,
        {
          a: set.a,
          b: { left: 400, top: 200 },
          c: { left: 600, top: 200 },
        },
      );
      for (const end of ["b", "c"]) {
        const el = await pick([textOf("a"), 0], [textOf(end), 2]);
        await waitFor(() => expect(aimOf(el)).toBe(last.x));
        expect(el.style.top).toBe(`${last.bottom + GAP}px`);
      }
    });

    it("at the end of a picture, where that is last", async () => {
      show(
        <>
          <p id="a">{WORDS}</p>
          <p id="holder">
            <img id="img" alt="" />
          </p>
        </>,
        { a: set.a },
      );
      boxes.img = DOMRect.fromRect({ x: 120, y: 200, width: 300, height: 90 });
      const holder = document.getElementById("holder") as HTMLElement;
      const el = await pick([textOf("a"), 0], [holder, 1]);
      expect(aimOf(el)).toBe(420 - 16);
      expect(el.style.top).toBe(`${290 + GAP}px`);
    });

    it("under a picture with a border, which cuts nothing of itself off", async () => {
      show(
        <>
          <p id="a">{WORDS}</p>
          <p id="holder">
            <img id="img" alt="" style={{ overflowY: "clip" }} />
          </p>
        </>,
        { a: set.a },
      );
      boxes.img = DOMRect.fromRect({ x: 120, y: 200, width: 300, height: 90 });
      const img = document.getElementById("img") as HTMLElement;
      Object.defineProperty(img, "clientTop", { value: 5 });
      Object.defineProperty(img, "clientHeight", { value: 80 });
      const holder = document.getElementById("holder") as HTMLElement;
      const el = await pick([textOf("a"), 0], [holder, 1]);
      expect(el.dataset.side).toBe("bottom");
      expect(el.style.top).toBe(`${290 + GAP}px`);
    });

    it("on a line of nothing but its break, at the line's start", async () => {
      show(<pre id="a">{"one two\nthree"}</pre>, {
        a: { left: 120, top: 100 },
      });
      const el = await pick([textOf("a"), 7], [textOf("a"), 8]);
      expect(aimOf(el)).toBe(190);
    });
  });

  it("measures a selection of any size", async () => {
    show(<p id="a">{WORDS}</p>, { a: { left: 120, top: 100 } });
    // As many boxes as a function takes no longer as arguments of its own.
    const many = Array.from({ length: 200_000 }, () =>
      DOMRect.fromRect({ x: 120, y: 100, width: 10, height: 20 }),
    );
    const rects = vi.mocked(Range.prototype.getClientRects);
    const own = rects.getMockImplementation();
    rects.mockImplementation(function (this: Range) {
      return this.toString().length > 10
        ? (many as unknown as DOMRectList)
        : (own?.call(this) as DOMRectList);
    });
    const el = await pick([textOf("a"), 6], [textOf("a"), 22]);
    expect(aimOf(el)).toBe(335);
  });

  it("leaves the room a line set wide has under its letters", async () => {
    show(
      <p id="a" style={{ lineHeight: "32px" }}>
        {WORDS}
      </p>,
      { a: { left: 120, top: 100 } },
    );
    const el = await pick([textOf("a"), 6], [textOf("a"), 22]);
    expect(el.style.top).toBe(`${120 + 6 + GAP}px`);
  });

  it("goes over the first line at the window's foot, its point at the first letter", async () => {
    show(<p id="a">{WORDS}</p>, { a: { left: 120, top: 520, perLine: 30 } });
    const el = await pick([textOf("a"), 20], [textOf("a"), 40]);
    expect(el.style.top).toBe(`${520 - GAP - HEIGHT}px`);
    expect(el.dataset.side).toBe("top");
    expect(aimOf(el)).toBe(325);
    const point = slot("selection-action-point") as HTMLElement;
    expect(partCascaded(point, "top")).toBe("100%");
    expect(partCascaded(point, "bottom")).toBe("auto");
    expect(partCascaded(point, "rotate")).toBe("180deg");
  });

  it("has no point where it lies on the words", async () => {
    show(<p id="a">{WORDS}</p>, { a: { left: 120, top: 2, perLine: 1 } });
    const el = await pick([textOf("a"), 0], [textOf("a"), 40]);
    expect(el.style.top).toBe(`${600 - 8 - HEIGHT}px`);
    expect(el.hasAttribute("data-side")).toBe(false);
    expect(putAway(slot("selection-action-point") as HTMLElement)).toBe(true);
  });

  it("points at what shows of a line that runs on past its box's edge", async () => {
    show(
      <div id="box" style={{ overflowX: "auto", overflowY: "auto" }}>
        <pre id="a">{WORDS}</pre>
      </div>,
      { a: { left: 120, top: 100 } },
    );
    boxes.box = DOMRect.fromRect({ x: 120, y: 60, width: 200, height: 200 });
    const box = document.getElementById("box") as HTMLElement;
    Object.defineProperty(box, "clientWidth", { value: 200 });
    Object.defineProperty(box, "clientHeight", { value: 200 });
    const el = await pick([textOf("a"), 0], [textOf("a"), 40]);
    expect(aimOf(el)).toBe(320);
  });

  it("is turned round on a page read from the right", async () => {
    root.dir = "rtl";
    show(<p id="a">{WORDS}</p>, {
      a: { left: 680, top: 100, fromRight: true },
    });
    const el = await pick([textOf("a"), 6], [textOf("a"), 22]);
    // The 22nd letter from the right, from 460 to 470.
    expect(aimOf(el)).toBe(465);
    expect(el.style.left).toBe(`${465 + LEAD - WIDTH}px`);
    texts.set(textOf("a"), { left: 440, top: 100, fromRight: true });
    const end = await pick([textOf("a"), 0], [textOf("a"), 33]);
    await waitFor(() => expect(end.style.left).toBe("100px"));
    expect(aimOf(end)).toBe(115);
  });

  describe("goes with the words", () => {
    /** What the bar is watched by, past the first report, which tells of what is placed already. */
    async function shown() {
      show(<p id="a">{WORDS}</p>, { a: { left: 120, top: 100 } });
      const el = await pick([textOf("a"), 6], [textOf("a"), 22]);
      const sizes = await waitFor(() => {
        const found = FakeResizeObserver.instances.find((each) =>
          each.observed.some(({ id }) => id === "region"),
        );
        if (!found) throw new Error("nothing watches the region");
        return found;
      });
      return { el, sizes };
    }

    it("as something round them changes its size", async () => {
      const { el, sizes } = await shown();
      expect(sizes.observed).toContain(document.body);
      expect(sizes.observed).toContain(el);
      const reads = vi.mocked(Range.prototype.getClientRects);
      const before = reads.mock.calls.length;
      // It tells of each as it begins to watch, and nothing has moved yet.
      sizes.fire();
      await act(() => new Promise((then) => setTimeout(then, 50)));
      expect(reads.mock.calls.length).toBe(before);
      texts.set(textOf("a"), { left: 120, top: 180 });
      sizes.fire();
      await waitFor(() => expect(el.style.top).toBe(`${200 + GAP}px`));
    });

    it("as the words before them change", async () => {
      const { el } = await shown();
      texts.set(textOf("a"), { left: 170, top: 100 });
      const line = document.getElementById("a") as HTMLElement;
      line.prepend(document.createElement("b"));
      await waitFor(() => expect(aimOf(el)).toBe(385));
    });
  });
});

describe("The point", () => {
  const point = (side: "bottom" | "top" = "bottom") => {
    render(
      <div className="orz-selection-action" data-side={side}>
        <span className="orz-selection-action-point" data-testid="point" />
      </div>,
    );
    return screen.getByTestId("point");
  };

  it("stands on the bar's edge by a variable, with the look off as well", () => {
    const el = point();
    expect(partCascaded(el, "position")).toBe("absolute");
    expect(partCascaded(el, "bottom")).toBe("100%");
    expect(partCascaded(el, "inset-inline-start")).toContain(
      "var(--orz-selection-action-tip)",
    );
    expect(partPx(el, "width")).toBe(14);
    const css = compiledFile("selection-action.base.css");
    for (const token of [
      "--orz-selection-action-tip",
      "--orz-selection-action-corner",
    ])
      expect(css).toMatch(new RegExp(`orz\\.tokens[^@]*:root[^}]*${token}:`));
  });
});

describe("The point and the bar are one shape", () => {
  const theme = readFileSync(
    join(import.meta.dirname, "../theme.css"),
    "utf8",
  ).replace(/\s+/g, " ");
  /** The layers of the shadow every float has, on light and on dark, as theme.css writes them. */
  const [light, dark] = [
    ...theme.matchAll(/--orz-shadow-overlay: ([^;]+);/g),
  ].map(([, value]) =>
    (value as string).split(/, (?=\d|inset)/).map((each) => each.trim()),
  ) as [string[], string[]];

  const edge = (side: "bottom" | "top", isDark: boolean) => {
    render(
      <div className="orz-selection-action" data-side={side}>
        <span className="orz-selection-action-point" data-testid="point" />
      </div>,
    );
    return partCascaded(
      screen.getByTestId("point"),
      "--orz-selection-action-edge",
      { dark: isDark },
    )?.replace(/\s+/g, " ");
  };
  /** A layer's blur and colour. The square is turned by 45 degrees, and so is a way down written for it. */
  const shade = (layer: string) => layer.replace(/^0 2px /, "");

  it("by the line round every float on light, and by its shade where it hangs", () => {
    expect(edge("bottom", false)).toBe(light[0]);
    cleanup();
    expect(edge("top", false)).toBe(
      `${light[0]}, -1.4px -1.4px ${shade(light[1] as string)}`,
    );
  });

  it("by the light along its top on dark, and by none at its foot", () => {
    expect(dark[0]).toBe("inset 0 1px 0 var(--orz-color-tone-3)");
    expect(edge("bottom", true)).toBe(
      "inset 1px 1px 0 var(--orz-color-tone-3)",
    );
    cleanup();
    expect(edge("top", true)).toBe(`-1.4px -1.4px ${shade(dark[1] as string)}`);
  });
});

describe("On touch", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query !== POINTER_FINE,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
  });

  it("is a bar at the window's foot with no point, clear of a keyboard", async () => {
    const vv = Object.assign(new EventTarget(), {
      height: 600,
      offsetTop: 0,
      scale: 1,
    });
    vi.stubGlobal("visualViewport", vv);
    vi.stubGlobal("innerHeight", 600);
    show(<p id="a">{WORDS}</p>, { a: { left: 120, top: 100 } });
    const range = document.createRange();
    range.selectNodeContents(textOf("a"));
    getSelection()?.addRange(range);
    await screen.findByRole("button", { name: "Quote reply" });
    const el = bar() as HTMLElement;
    expect(slot("selection-action-point")).toBeNull();
    expect(el.dataset.form).toBe("foot");
    const lift = () => el.style.getPropertyValue("--orz-selection-action-lift");
    expect(lift()).toBe("0px");
    expect(partCascaded(el, "bottom")).toContain(
      "var(--orz-selection-action-lift",
    );
    act(() => {
      vv.height = 300;
      vv.dispatchEvent(new Event("resize"));
    });
    expect(lift()).toBe("300px");
  });
});
