import { fireEvent, render } from "@testing-library/react";
import {
  type CSSProperties,
  createElement,
  type RefObject,
  StrictMode,
  useRef,
} from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  StickyTitle,
  StickyTitleText,
} from "../src/components/sticky-title.tsx";
import {
  blockFor,
  coveredFor,
  holdRevealed,
  isHoldingTarget,
  landAtBottom,
  releaseHold,
  restingScrollY,
  revealBlock,
  usableViewport,
  useScrollInsets,
} from "../src/hooks/scroll-insets.ts";
import {
  useAutoHideHeader,
  useVisualViewportInsets,
  VIEWPORT_CHROME_EVENT,
} from "../src/hooks/viewport-chrome.ts";
import { openOver } from "../src/lib/under-overlays.ts";
import { FakeResizeObserver, resizePage } from "./fake-resize-observer.ts";
import { AT_REST, DRAGGED, iphone, TYPING } from "./iphone.ts";

// Overlays measured on a 1280×800 screen: app header 57, floating title bar
// 40, a composer 93 collapsed — 129, 167 and 385 as a draft grows.
const USABLE = { top: 97, height: 610 };

const CASES: [
  label: string,
  block: { top: number; height: number },
  mode: "auto" | "start" | undefined,
  block_: ScrollLogicalPosition,
  resting: number,
][] = [
  // Centre of the block (1000 + 40) onto centre of the strip (97 + 305).
  [
    "a block shorter than the strip",
    { top: 1000, height: 80 },
    "auto",
    "center",
    638,
  ],
  // Exactly as tall as the strip still centres — `<=`, so the one block that
  // fills the strip perfectly is not thrown to the other branch.
  [
    "a block exactly as tall as the strip",
    { top: 1000, height: 610 },
    "auto",
    "center",
    903,
  ],
  // Top of the block onto top of the strip: 1000 − 97.
  [
    "a block taller than the strip",
    { top: 1000, height: 611 },
    "auto",
    "start",
    903,
  ],
  [
    "a tall block under an explicit start",
    { top: 1000, height: 80 },
    "start",
    "start",
    903,
  ],
  ["no mode given at all", { top: 1000, height: 80 }, undefined, "center", 638],
];

describe("reveal geometry (T-299)", () => {
  for (const [label, block, mode, expectedBlock, resting] of CASES) {
    it(`lands ${label}`, () => {
      expect(blockFor(block, USABLE, mode)).toBe(expectedBlock);
      expect(restingScrollY(block, USABLE, mode)).toBe(resting);
    });
  }

  it.each([0, -120])(
    "tops-aligns rather than centring when the overlays leave %d px",
    (height) => {
      const usable = { top: 97, height };
      const block = { top: 1000, height: 80 };
      expect(blockFor(block, usable)).toBe("start");
      expect(restingScrollY(block, usable)).toBe(903);
    },
  );
});

describe("resting positions keep document order (T-299)", () => {
  // One taller than the strip, so both branches of the mode are in play.
  const BLOCKS = [
    { top: 200, height: 90 },
    { top: 600, height: 1400 },
    { top: 2400, height: 120 },
    { top: 3000, height: 300 },
  ];

  it("rests each block below the one before it", () => {
    const positions = BLOCKS.map((b) => restingScrollY(b, USABLE));
    // Ascending, or ↑↓ would step in the wrong direction: the top-aligned
    // tall block rests above where the next block can come to rest.
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });
});

describe("usableViewport (T-299)", () => {
  afterEach(() => {
    document.documentElement.style.removeProperty("scroll-padding-top");
    document.documentElement.style.removeProperty("scroll-padding-bottom");
  });

  it("reads the strip back off <html>", () => {
    document.documentElement.style.scrollPaddingTop = "97px";
    document.documentElement.style.scrollPaddingBottom = "129px";
    expect(usableViewport()).toEqual({
      top: 97,
      height: window.innerHeight - 226,
    });
  });

  it("treats an unset scroll-padding as no overlay", () => {
    expect(usableViewport()).toEqual({
      top: 0,
      height: window.innerHeight,
    });
  });
});

/**
 * happy-dom answers 0 from every `getBoundingClientRect()`, so heights only
 * reach the hook when the element carries one. `data-h` puts each test's
 * numbers in the markup instead of in a lookup table beside it, `data-y` how
 * far down the window it stands, or `data-foot` how far above its foot, and
 * `data-x` how far in. Each is 100 wide, or `data-w`.
 */
function stubHeights() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const {
        h = 0,
        x = 0,
        y = 0,
        w = 100,
        foot,
      } = (this as HTMLElement).dataset ?? {};
      const height = Number(h);
      const top =
        foot === undefined
          ? Number(y)
          : window.innerHeight - Number(foot) - height;
      return { height, width: Number(w), top, left: Number(x) } as DOMRect;
    },
  );
}

function Harness({ composer }: { composer: "mounted" | "absent" }) {
  const header = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  useScrollInsets({ top: [header, bar], bottom: [composerRef] });
  return createElement(
    "div",
    null,
    createElement("header", { ref: header, "data-h": "57" }),
    createElement("div", { ref: bar, "data-h": "40", "data-y": "57" }),
    composer === "mounted"
      ? createElement(
          "div",
          { ref: composerRef, "data-h": "93", "data-foot": "0" },
          createElement("textarea", { "aria-label": "draft" }),
          createElement("div", null, "quoted line"),
        )
      : null,
    createElement("button", { type: "button" }, "elsewhere"),
  );
}

const insets = () => ({
  top: document.documentElement.style.scrollPaddingTop,
  bottom: document.documentElement.style.scrollPaddingBottom,
});

describe("useScrollInsets (T-299)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    for (const header of document.querySelectorAll("header")) header.remove();
  });

  it("sums the declared overlays and a breathing gap", () => {
    stubHeights();

    const view = render(createElement(Harness, { composer: "mounted" }));
    expect(insets()).toEqual({ top: "105px", bottom: "93px" });

    view.unmount();
    expect(insets()).toEqual({ top: "", bottom: "" });
  });

  it("keeps one set of listeners through StrictMode's second mount", () => {
    stubHeights();
    const added = vi.spyOn(window, "addEventListener");
    const removed = vi.spyOn(window, "removeEventListener");
    const view = render(
      createElement(
        StrictMode,
        null,
        createElement(Harness, { composer: "mounted" }),
      ),
    );
    const presses = (spy: typeof added) =>
      spy.mock.calls.filter(([type]) => type === "pointerdown").length;
    expect(presses(added) - presses(removed)).toBe(1);
    expect(insets()).toEqual({ top: "105px", bottom: "93px" });
    // One press on the page is one press, and let go of.
    const outside = view.getByText("elsewhere");
    fireEvent.pointerDown(outside, { pointerType: "mouse" });
    expect(insets()).toEqual({ top: "97px", bottom: "93px" });
    fireEvent.pointerUp(outside, { pointerType: "mouse" });
    expect(insets()).toEqual({ top: "105px", bottom: "93px" });

    view.unmount();
    expect(presses(added) - presses(removed)).toBe(0);
    expect(insets()).toEqual({ top: "", bottom: "" });
  });

  describe("a bar the text fades out below (UI-706)", () => {
    /** A header, and under it a bar with `fade` pixels of it, by the property foot-fade.css writes. */
    function Fading({ fade }: { fade: string }) {
      const header = useRef<HTMLElement>(null);
      const bar = useRef<HTMLDivElement>(null);
      useScrollInsets({ top: [header, bar] });
      return createElement(
        "div",
        null,
        createElement("header", { ref: header, "data-h": "57" }),
        createElement("div", {
          ref: bar,
          "data-h": "40",
          "data-y": "57",
          style: { "--orz-foot-fade": fade } as CSSProperties,
        }),
      );
    }

    it("lands a target where the fade has ended", () => {
      stubHeights();
      render(createElement(Fading, { fade: "20px" }));
      expect(insets().top).toBe("117px");
    });

    it("keeps the breathing gap where the fade is shorter, or there is none", () => {
      stubHeights();
      const view = render(createElement(Fading, { fade: "4px" }));
      expect(insets().top).toBe("105px");
      view.unmount();
      render(createElement(Fading, { fade: "0px" }));
      expect(insets().top).toBe("105px");
    });

    /** A header, and a StickyTitle under it, whose own box is of no height. */
    function Titled() {
      const header = useRef<HTMLElement>(null);
      const title = useRef<HTMLDivElement>(null);
      const heading = useRef<HTMLHeadingElement>(null);
      useScrollInsets({ top: [header, title] });
      return createElement(
        "div",
        null,
        createElement("header", { ref: header, "data-h": "57" }),
        createElement(
          StickyTitle,
          { ref: title, watch: heading },
          createElement(StickyTitleText, null, "Navigation"),
        ),
        createElement("h1", { ref: heading }, "Navigation"),
      );
    }

    it("counts a StickyTitle's bar, though it does not show before the jump", () => {
      stubHeights();
      const view = render(createElement(Titled));
      const bar = view.container.querySelector<HTMLElement>(
        "[data-slot=sticky-title-bar]",
      );
      if (bar === null) throw new Error("no bar");
      // Hidden, it is out of reach, and its box is laid out all the same.
      expect(bar.inert).toBe(true);
      bar.dataset.h = "40";
      bar.style.setProperty("--orz-foot-fade", "20px");
      fireEvent(window, new Event("resize"));
      expect(insets().top).toBe("117px");
      expect(usableViewport().top).toBe(117);

      // A drag begun on its words has the browser scroll by the padding: the fade is no more over
      // them than the bar is.
      const box = bar.parentElement as HTMLElement;
      box.dataset.y = "57";
      const words = bar.querySelector("[data-slot=sticky-title-text]");
      fireEvent.pointerDown(words as Element, { pointerType: "mouse" });
      expect(insets().top).toBe("49px");
      fireEvent.pointerUp(words as Element, { pointerType: "mouse" });
      expect(insets().top).toBe("117px");
    });
  });

  describe("a gap past an overlay (UI-715)", () => {
    /** A header, a bar with `gaps[0]` past it, and a composer with `gaps[1]`, each `h` tall. */
    function Gapped({
      gaps,
      h = "40",
    }: {
      gaps: [number, number];
      h?: string;
    }) {
      const header = useRef<HTMLElement>(null);
      const bar = useRef<HTMLDivElement>(null);
      const composer = useRef<HTMLDivElement>(null);
      useScrollInsets({
        top: [header, { ref: bar, gap: gaps[0] }],
        bottom: [{ ref: composer, gap: gaps[1] }],
      });
      return createElement(
        "div",
        null,
        createElement("header", { ref: header, "data-h": "57" }),
        createElement(
          "div",
          { ref: bar, "data-h": h, "data-y": "57" },
          "words of the bar",
        ),
        createElement(
          "div",
          { ref: composer, "data-h": h === "0" ? "0" : "93", "data-foot": "0" },
          createElement("textarea", { "aria-label": "draft" }),
        ),
      );
    }

    beforeEach(stubHeights);

    it("keeps a target past both edges, in place of the 8px at the top", () => {
      const view = render(createElement(Gapped, { gaps: [20, 24] }));
      expect(insets()).toEqual({ top: "117px", bottom: "117px" });
      view.rerender(createElement(Gapped, { gaps: [32, 0] }));
      expect(insets()).toEqual({ top: "129px", bottom: "93px" });
      // Never nearer than any overlay's.
      view.rerender(createElement(Gapped, { gaps: [4, 0] }));
      expect(insets().top).toBe("105px");
    });

    it("is none where the overlay is not drawn", () => {
      render(createElement(Gapped, { gaps: [20, 24], h: "0" }));
      expect(insets()).toEqual({ top: "65px", bottom: "0px" });
    });

    it("gives way with the rest to a caret or a press in the overlay", () => {
      const view = render(createElement(Gapped, { gaps: [20, 24] }));
      const words = view.getByText("words of the bar");
      fireEvent.pointerDown(words, { pointerType: "mouse" });
      // Short of the bar, which stands at 57, by the breathing room.
      expect(insets().top).toBe("49px");
      fireEvent.pointerUp(words, { pointerType: "mouse" });
      expect(insets().top).toBe("117px");
      view.getByLabelText("draft").focus();
      expect(insets().bottom).toBe("0px");
    });

    it("is kept once, the largest of them, whoever declares the overlay", () => {
      const shared = { current: null as HTMLElement | null };
      function Shell({ gap }: { gap?: number }) {
        useScrollInsets({
          top: [gap === undefined ? shared : { ref: shared, gap }],
        });
        return null;
      }
      shared.current = document.createElement("header");
      shared.current.dataset.h = "57";
      document.body.append(shared.current);
      render(
        createElement(
          "div",
          null,
          createElement(Shell),
          createElement(Shell, { gap: 20 }),
          createElement(Shell, { gap: 12 }),
        ),
      );
      expect(insets().top).toBe("77px");
    });
  });

  // The browser takes a pointer pressed in the padding for one at the window's edge, and scrolls.
  describe("a mouse pressed on the page's own text (UI-719)", () => {
    const mouse = { pointerType: "mouse" };
    /** A header, what stands under it, a composer with a gap, and the text. */
    function Page({ y, title }: { y?: string; title?: boolean }) {
      const header = useRef<HTMLElement>(null);
      const bar = useRef<HTMLDivElement>(null);
      const composer = useRef<HTMLDivElement>(null);
      const heading = useRef<HTMLHeadingElement>(null);
      useScrollInsets({
        top: [header, title ? bar : { ref: bar, gap: 20 }],
        bottom: [{ ref: composer, gap: 24 }],
      });
      return createElement(
        "div",
        null,
        createElement("header", { ref: header, "data-h": "57" }),
        title
          ? createElement(
              StickyTitle,
              { ref: bar, watch: heading },
              createElement(StickyTitleText, null, "Navigation"),
            )
          : createElement("div", { ref: bar, "data-h": "40", "data-y": y }),
        createElement("h1", { ref: heading }, "Navigation"),
        createElement("p", null, "text"),
        createElement("div", {
          ref: composer,
          "data-h": "93",
          "data-foot": "0",
        }),
      );
    }
    const text = (view: ReturnType<typeof render>) => view.getByText("text");
    const AT_REST = { top: "117px", bottom: "117px" };

    beforeEach(stubHeights);

    it("finds the padding at the bars' own edges, and all of it once let go", () => {
      const view = render(createElement(Page, { y: "57" }));
      expect(insets()).toEqual(AT_REST);
      fireEvent.pointerDown(text(view), mouse);
      expect(insets()).toEqual({ top: "97px", bottom: "93px" });
      fireEvent.pointerUp(text(view), mouse);
      expect(insets()).toEqual(AT_REST);
      // One floating a little off the header covers the page as well.
      view.unmount();
      const floating = render(createElement(Page, { y: "65" }));
      fireEvent.pointerDown(text(floating), mouse);
      expect(insets().top).toBe("105px");
    });

    it("finds none over the text beside a bar still on its way up the page", () => {
      const view = render(createElement(Page, { y: "300" }));
      expect(insets()).toEqual(AT_REST);
      fireEvent.pointerDown(text(view), mouse);
      expect(insets().top).toBe("57px");
    });

    it("counts a StickyTitle's bar only while it shows", () => {
      const view = render(createElement(Page, { title: true }));
      const bar = view.container.querySelector<HTMLElement>(
        "[data-slot=sticky-title-bar]",
      );
      if (bar === null) throw new Error("no bar");
      Object.assign(bar.dataset, { h: "40", y: "57" });
      fireEvent(window, new Event("resize"));
      expect(insets().top).toBe("105px");
      fireEvent.pointerDown(text(view), mouse);
      expect(insets().top).toBe("57px");
      fireEvent.pointerUp(text(view), mouse);
      bar.inert = false;
      fireEvent.pointerDown(text(view), mouse);
      expect(insets().top).toBe("97px");
    });

    it("leaves a landing made meanwhile all of it", async () => {
      const view = render(createElement(Page, { y: "57" }));
      fireEvent.pointerDown(text(view), mouse);
      expect(usableViewport().top).toBe(117);
      expect(insets().top).toBe("117px");
      await Promise.resolve();
      expect(insets().top).toBe("97px");
    });

    it("is over by a click, where nothing told of its end, as after a scroll bar's", () => {
      const view = render(createElement(Page, { y: "57" }));
      fireEvent.pointerDown(document.documentElement, mouse);
      expect(insets().top).toBe("97px");
      fireEvent.click(text(view));
      expect(insets()).toEqual(AT_REST);
    });

    it("is left to a finger, whose press may have no end", () => {
      const view = render(createElement(Page, { y: "57" }));
      fireEvent.pointerDown(text(view), { pointerType: "touch" });
      expect(insets()).toEqual(AT_REST);
    });
  });

  it("counts a ref pointing at nothing as no overlay", () => {
    stubHeights();
    // A read-only view renders no composer at all, and a fallback height would
    // reserve a strip for an overlay that is not there.
    render(createElement(Harness, { composer: "absent" }));
    expect(insets()).toEqual({ top: "105px", bottom: "0px" });
  });

  it("drops an overlay's inset while focus is inside it", () => {
    stubHeights();
    const view = render(createElement(Harness, { composer: "mounted" }));
    expect(insets()).toEqual({ top: "105px", bottom: "93px" });

    // The caret lives inside the sticky composer, so it always sits in the
    // composer's own inset: Chrome's caret reveal scrolled on every keystroke.
    view.getByLabelText("draft").focus();
    expect(insets()).toEqual({ top: "105px", bottom: "0px" });

    view.getByText("elsewhere").focus();
    expect(insets()).toEqual({ top: "105px", bottom: "93px" });
  });

  it("drops an overlay's inset while a mouse press begun inside it lasts", () => {
    stubHeights();
    const view = render(createElement(Harness, { composer: "mounted" }));
    view.getByLabelText("draft").focus();
    const quote = view.getByText("quoted line");

    // Every engine's drag-select autoscroll honours scroll-padding, and a
    // press on the composer's own text takes focus out of it: the pointer sat
    // in the composer's inset and the page scrolled to its end.
    fireEvent.pointerDown(quote, { pointerType: "mouse" });
    view.getByText("elsewhere").focus();
    expect(insets().bottom).toBe("0px");
    fireEvent.pointerUp(quote, { pointerType: "mouse" });
    expect(insets().bottom).toBe("93px");

    // A press outside every overlay leaves them all counted, to their edges: a
    // drag from the page down onto the composer is what the inset is there to
    // scroll.
    const outside = view.getByText("elsewhere");
    fireEvent.pointerDown(outside, { pointerType: "mouse" });
    expect(insets()).toEqual({ top: "97px", bottom: "93px" });
    fireEvent.pointerUp(outside, { pointerType: "mouse" });

    // Dragging a selection starts a drag and drop instead, and Chromium and
    // Firefox end the press with a pointercancel.
    fireEvent.pointerDown(quote, { pointerType: "mouse" });
    expect(insets().bottom).toBe("0px");
    fireEvent.pointerCancel(quote, { pointerType: "mouse" });
    expect(insets().bottom).toBe("93px");

    // Leaving the window mid-press sends its pointerup somewhere else.
    fireEvent.pointerDown(quote, { pointerType: "mouse" });
    expect(insets().bottom).toBe("0px");
    fireEvent.blur(window);
    expect(insets().bottom).toBe("93px");

    // iOS drags a selection handle with one touch pointerdown and never ends
    // it: a finger would leave the inset at 0 until the next press.
    fireEvent.pointerDown(quote, { pointerType: "touch" });
    expect(insets().bottom).toBe("93px");

    // A right-click's menu may keep the pointerup from the page.
    fireEvent.pointerDown(quote, { pointerType: "mouse", button: 2 });
    expect(insets().bottom).toBe("93px");
  });

  describe("the focus on its way (UI-695)", () => {
    const control = (name: string) =>
      createElement("button", { type: "button", key: name }, name);
    /** Two bars at the page's top, one at its foot, and a link between them. */
    function Pinned() {
      const head = useRef<HTMLElement>(null);
      const tools = useRef<HTMLDivElement>(null);
      const foot = useRef<HTMLDivElement>(null);
      useScrollInsets({ top: [head, tools], bottom: [foot] });
      return createElement(
        "div",
        null,
        createElement("header", { ref: head, "data-h": "57" }, [
          control("Home"),
          control("Search"),
        ]),
        createElement(
          "div",
          { ref: tools, "data-h": "40", "data-y": "57" },
          control("Next"),
        ),
        createElement("a", { href: "#text" }, "in the text"),
        createElement(
          "div",
          { ref: foot, "data-h": "93", "data-foot": "0" },
          control("Send"),
        ),
      );
    }

    /** Focuses `name`, and says by what padding Chromium scrolls to it, and WebKit, a moment later. */
    const focusOn = (view: ReturnType<typeof render>, name: string) => {
      const seen: ReturnType<typeof insets>[] = [];
      const look = () => seen.push(insets());
      for (const type of ["focusout", "focusin"])
        window.addEventListener(type, look);
      view.getByText(name).focus();
      for (const type of ["focusout", "focusin"])
        window.removeEventListener(type, look);
      return seen;
    };
    const rest = () => vi.advanceTimersByTime(100);

    beforeEach(() => {
      vi.useFakeTimers();
      stubHeights();
    });

    it("finds no padding over an overlay it goes into, and all of it for the page", () => {
      const view = render(createElement(Pinned));
      const all = { top: "105px", bottom: "93px" };
      focusOn(view, "in the text");
      rest();
      // Next is in the second bar, which stands at 57.
      for (const [name, top] of [
        ["Next", "49px"],
        ["Home", "0px"],
        ["Search", "0px"],
      ] as const) {
        const short = { top, bottom: "93px" };
        expect(focusOn(view, name)).toEqual([short, short]);
        rest();
        expect(insets()).toEqual(all);
      }

      const atFoot = { top: "105px", bottom: "0px" };
      expect(focusOn(view, "Send")).toEqual([atFoot, atFoot]);
      rest();
      expect(focusOn(view, "in the text")).toEqual([all, all]);
    });

    it("waits for a frame, in which WebKit scrolls, however long the page is in drawing it", () => {
      const view = render(createElement(Pinned));
      const frames: FrameRequestCallback[] = [];
      vi.spyOn(window, "requestAnimationFrame").mockImplementation((frame) =>
        frames.push(frame),
      );
      focusOn(view, "Home");
      vi.advanceTimersByTime(500);
      expect(insets().top).toBe("0px");
      for (const frame of frames) frame(0);
      expect(insets().top).toBe("0px");
      vi.advanceTimersByTime(0);
      expect(insets().top).toBe("105px");
    });

    it("leaves a landing in that moment the strip there is", () => {
      const view = render(createElement(Pinned));
      focusOn(view, "in the text");
      focusOn(view, "Search");
      expect(insets().top).toBe("0px");
      expect(usableViewport().top).toBe(105);
    });

    /** The page at `y`, and what puts it elsewhere. */
    const standAt = (y: number) => {
      let now = y;
      vi.spyOn(window, "scrollY", "get").mockImplementation(() => now);
      const to = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
      return {
        to,
        move: (next: number) => {
          now = next;
        },
      };
    };

    it("puts the page back where it stood when nothing had the focus", () => {
      const view = render(createElement(Pinned));
      const page = standAt(2400);
      const tab = () => fireEvent.keyDown(document.body, { key: "Tab" });
      tab();
      page.move(1952);
      view.getByText("Home").focus();
      expect(page.to).toHaveBeenCalledWith({
        left: 0,
        top: 2400,
        behavior: "instant",
      });

      // Not for a link, which the browser has scrolled to.
      page.to.mockClear();
      view.getByText("Home").blur();
      page.move(2400);
      tab();
      page.move(1200);
      view.getByText("in the text").focus();
      // Nor for a scroll of the app's own, with no key.
      view.getByText("in the text").blur();
      page.move(300);
      view.getByText("Home").focus();
      expect(page.to).not.toHaveBeenCalled();
    });

    it("puts it back for a focus from the browser's own bar, wherever it was scrolled meanwhile", () => {
      const view = render(createElement(Pinned));
      const page = standAt(1000);
      const has = vi.spyOn(document, "hasFocus").mockReturnValue(false);
      fireEvent.blur(window);
      page.move(2400);
      fireEvent.scroll(window);
      // The browser scrolls before the page hears that it has the focus.
      page.move(1955);
      has.mockReturnValue(true);
      fireEvent.focus(window);
      view.getByText("Search").focus();
      expect(page.to).toHaveBeenCalledWith({
        left: 0,
        top: 2400,
        behavior: "instant",
      });
    });
  });

  // What a jump lands on is to clear every bar, the one it was made from among them. What the
  // browser goes after, a caret or the end of a drag, is not to be under any part of the padding.
  describe("a caret, a press and a jump in one of several overlays (UI-704)", () => {
    const field = (label: string) =>
      createElement("input", { "aria-label": label, key: label });
    /** A button that leaves the focus, and the caret, where it is. */
    const quiet = createElement(
      "button",
      {
        type: "button",
        key: "quiet",
        onMouseDown: (event: { preventDefault: () => void }) =>
          event.preventDefault(),
      },
      "Next match",
    );
    /** Two bars at the page's top and two at its foot, a field in each and one on the page. */
    function Stacked() {
      const head = useRef<HTMLDivElement>(null);
      const tools = useRef<HTMLDivElement>(null);
      const status = useRef<HTMLDivElement>(null);
      const composer = useRef<HTMLDivElement>(null);
      useScrollInsets({ top: [head, tools], bottom: [status, composer] });
      return createElement(
        "div",
        null,
        createElement(
          "div",
          { ref: head, "data-h": "52", "data-y": "0" },
          createElement("span", null, "words in the header"),
          createElement("button", { type: "button" }, "Down"),
          field("search"),
          quiet,
        ),
        createElement(
          "div",
          { ref: tools, "data-h": "40", "data-y": "52" },
          field("find"),
        ),
        createElement("p", { id: "far" }, field("on the page")),
        createElement(
          "div",
          { ref: composer, "data-h": "48", "data-foot": "30" },
          createElement("textarea", { "aria-label": "draft" }),
        ),
        createElement(
          "div",
          { ref: status, "data-h": "30", "data-foot": "0" },
          field("rename"),
        ),
      );
    }
    /** 8 and both bars at the top, both at the foot. */
    const ALL = { top: "100px", bottom: "78px" };
    const mouse = { pointerType: "mouse", button: 0 };
    let view: ReturnType<typeof render>;
    const into = (label: string) => {
      view.getByLabelText(label).focus();
      vi.advanceTimersByTime(100);
    };

    beforeEach(() => {
      vi.useFakeTimers();
      stubHeights();
      view = render(createElement(Stacked));
    });

    it("ends the padding short of the overlay a caret is in", () => {
      into("search");
      expect(insets()).toEqual({ top: "0px", bottom: "78px" });
      into("find");
      expect(insets()).toEqual({ top: "44px", bottom: "78px" });
      into("draft");
      expect(insets()).toEqual({ top: "100px", bottom: "22px" });
      into("rename");
      expect(insets()).toEqual({ top: "100px", bottom: "0px" });
      // Under a bar, a caret on the page is to be brought out.
      into("on the page");
      expect(insets()).toEqual(ALL);
    });

    it("writes nothing as the reader types", () => {
      into("search");
      const writes = new MutationObserver(() => {});
      writes.observe(document.documentElement, { attributes: true });
      const search = view.getByLabelText("search");
      for (const key of ["a", "b", "ArrowLeft", "Backspace"])
        fireEvent.keyDown(search, { key });
      expect(writes.takeRecords()).toEqual([]);
      writes.disconnect();
    });

    it("counts them all with the focus on a button, and from its click on", () => {
      const down = view.getByText("Down");
      down.focus();
      expect(insets().top).toBe("0px");
      vi.advanceTimersByTime(100);
      expect(insets()).toEqual(ALL);

      // Pressed and let go sooner than the browser is given to scroll for the focus.
      into("on the page");
      fireEvent.pointerDown(down, mouse);
      down.focus();
      fireEvent.pointerUp(down, mouse);
      expect(insets().top).toBe("0px");
      let landing: ReturnType<typeof insets> | undefined;
      down.addEventListener("click", () => {
        landing = insets();
      });
      fireEvent.click(down);
      expect(landing).toEqual(ALL);
    });

    it("counts them all for a button that leaves the caret in its field, until the next key", () => {
      into("search");
      const next = view.getByText("Next match");
      fireEvent.pointerDown(next, mouse);
      expect(insets().top).toBe("0px");
      fireEvent.pointerUp(next, mouse);
      fireEvent.click(next);
      expect(insets()).toEqual(ALL);

      const search = view.getByLabelText("search");
      expect(document.activeElement).toBe(search);
      fireEvent.keyDown(search, { key: "a" });
      expect(insets().top).toBe("0px");
      // A press in the field itself puts the caret somewhere, and jumps nowhere.
      fireEvent.click(search);
      expect(insets().top).toBe("0px");
      // Pasted from a menu, with no key.
      fireEvent.click(next);
      fireEvent(
        search,
        new InputEvent("beforeinput", {
          inputType: "insertFromPaste",
          bubbles: true,
        }),
      );
      expect(insets().top).toBe("0px");
    });

    it("takes Enter in a one-line field for a jump, and in a text for a line", () => {
      into("search");
      const search = view.getByLabelText("search");
      fireEvent.keyDown(search, { key: "Enter", isComposing: true });
      expect(insets().top).toBe("0px");
      fireEvent.keyDown(search, { key: "Enter" });
      fireEvent(
        search,
        new InputEvent("beforeinput", {
          inputType: "insertLineBreak",
          bubbles: true,
        }),
      );
      expect(insets()).toEqual(ALL);

      into("draft");
      fireEvent.keyDown(view.getByLabelText("draft"), { key: "Enter" });
      expect(insets().bottom).toBe("22px");
    });

    it("counts them all for a landing made as the reader types, and only for it", async () => {
      into("search");
      let landing: ReturnType<typeof insets> | undefined;
      const far = document.getElementById("far") as HTMLElement;
      far.scrollIntoView = () => {
        landing = insets();
      };
      revealBlock(far);
      expect(landing).toEqual(ALL);
      await Promise.resolve();
      expect(insets().top).toBe("0px");
    });

    it("ends it short of an overlay under a drag, whatever has the focus", () => {
      const words = view.getByText("words in the header");
      fireEvent.pointerDown(words, mouse);
      expect(insets()).toEqual({ top: "0px", bottom: "78px" });
      fireEvent.pointerUp(words, mouse);
      expect(insets()).toEqual(ALL);

      // A drag from the page onto a bar is what the padding is there to scroll, from the bar's edge on.
      into("draft");
      fireEvent.pointerDown(
        document.getElementById("far") as HTMLElement,
        mouse,
      );
      expect(insets()).toEqual({ top: "92px", bottom: "78px" });
    });

    it("takes a sticky overlay not yet at its edge to be there", () => {
      const tools = view.getByLabelText("find").parentElement as HTMLElement;
      tools.style.position = "sticky";
      tools.style.top = "52px";
      tools.dataset.y = "300";
      into("find");
      expect(insets().top).toBe("44px");
    });
  });

  // A column beside the text covers none of it and is not declared, and yet what stands at its top
  // is in the padding's strip, as wide as the window.
  describe("something else pinned to the window (UI-705)", () => {
    const button = (name: string, y: number) =>
      createElement(
        "button",
        { type: "button", key: name, "data-h": "30", "data-y": String(y) },
        name,
      );
    const at = (h: number, y: number) => ({
      "data-h": String(h),
      "data-y": String(y),
    });
    /** A header of 52 and a bar of 88 under it over the text, and a column from 52 down beside it. */
    function Beside({ style }: { style: CSSProperties }) {
      const head = useRef<HTMLDivElement>(null);
      const tools = useRef<HTMLDivElement>(null);
      useScrollInsets({ top: [head, tools] });
      return createElement(
        "div",
        null,
        createElement("div", { ref: head, ...at(52, 0), id: "head" }),
        createElement("aside", { ...at(500, 52), style }, [
          button("Inbox", 60),
          button("Archive", 900),
          createElement("input", {
            "aria-label": "filter",
            key: "f",
            ...at(30, 100),
          }),
        ]),
        createElement("div", { ref: tools, ...at(88, 52), "data-x": "100" }),
        createElement(
          "div",
          { style: { overflowY: "auto" }, ...at(300, 200), "data-x": "100" },
          createElement(
            "div",
            { style: { position: "sticky", top: "0px" }, ...at(30, 200) },
            button("Sort", 200),
          ),
        ),
        createElement("a", { href: "#text", ...at(20, 400) }, "in the text"),
      );
    }
    const ALL = "148px";
    const STICKY: CSSProperties = { position: "sticky", top: "52px" };
    /** What lies at a point: the last drawn that covers it, unless `over` does. */
    let over: Element | null = null;
    /** The padding at the top as the browser goes after `name`, which has just been given the focus. */
    const goesTo = (view: ReturnType<typeof render>, name: string) => {
      let seen = "";
      const look = () => {
        seen = insets().top;
      };
      window.addEventListener("focusin", look);
      view.getByText(name).focus();
      window.removeEventListener("focusin", look);
      vi.advanceTimersByTime(100);
      expect(insets().top).toBe(ALL);
      return seen;
    };

    beforeEach(() => {
      vi.useFakeTimers();
      stubHeights();
      over = null;
      Object.defineProperty(document, "elementFromPoint", {
        configurable: true,
        value: (x: number, y: number) =>
          over ??
          [...document.querySelectorAll("[data-h]")].findLast((el) => {
            const { left, top, width, height } = el.getBoundingClientRect();
            return (
              left <= x && x < left + width && top <= y && y < top + height
            );
          }) ??
          null,
      });
    });
    afterEach(() => {
      Reflect.deleteProperty(document, "elementFromPoint");
    });

    it.each([
      ["sticky", STICKY],
      ["fixed", { position: "fixed", top: "52px" }],
    ] as const)(
      "finds no padding over a control in sight in a %s column",
      (_, style) => {
        const view = render(createElement(Beside, { style }));
        expect(goesTo(view, "Inbox")).toBe("44px");
        expect(goesTo(view, "in the text")).toBe(ALL);
      },
    );

    it("finds all of it for one that is not pinned, out of the window, or under a bar", () => {
      const view = render(createElement(Beside, { style: {} }));
      expect(goesTo(view, "Inbox")).toBe(ALL);
      view.rerender(createElement(Beside, { style: STICKY }));
      window.dispatchEvent(new Event("resize"));
      view.getByText("Inbox").blur();
      expect(goesTo(view, "Inbox")).toBe("44px");
      expect(goesTo(view, "Archive")).toBe(ALL);
      over = document.getElementById("head");
      expect(goesTo(view, "Inbox")).toBe(ALL);
    });

    it("goes by a column that scrolls, whose own scroll brings the control in", () => {
      const view = render(
        createElement(Beside, { style: { ...STICKY, overflowY: "auto" } }),
      );
      expect(goesTo(view, "Archive")).toBe("44px");
    });

    it("leaves out what is sticky in a scroller on the page", () => {
      const view = render(createElement(Beside, { style: STICKY }));
      expect(goesTo(view, "Sort")).toBe(ALL);
    });

    it("ends the padding short of a caret there, for as long as the column is in sight", () => {
      const view = render(createElement(Beside, { style: STICKY }));
      const filter = view.getByLabelText("filter");
      filter.focus();
      vi.advanceTimersByTime(100);
      expect(insets().top).toBe("44px");

      over = document.getElementById("head");
      fireEvent.keyDown(filter, { key: "a" });
      expect(insets().top).toBe(ALL);
      over = null;
      fireEvent.keyDown(filter, { key: "b" });
      expect(insets().top).toBe("44px");
    });
  });

  it("keeps reveals clear of an on-screen keyboard", () => {
    stubHeights();
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(714);
    // The keyboard is up and the page has been panned 100px down the layout
    // viewport: the top 100 and the bottom 237 are both out of sight.
    const vv = new EventTarget();
    Object.defineProperties(vv, {
      offsetTop: { value: 100 },
      height: { value: 377 },
      scale: { value: 1 },
    });
    vi.stubGlobal("visualViewport", vv);
    render(createElement(Harness, { composer: "mounted" }));
    expect(insets()).toEqual({ top: "205px", bottom: "330px" });
  });

  it("leaves the padding alone while the visual viewport shakes by less than a pixel", () => {
    stubHeights();
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(714);
    vi.stubGlobal("devicePixelRatio", 1.7647);
    const state = { offsetTop: 0, height: 714 };
    const vv = new EventTarget();
    Object.defineProperties(vv, {
      offsetTop: { get: () => state.offsetTop },
      height: { get: () => state.height },
      scale: { value: 1 },
    });
    vi.stubGlobal("visualViewport", vv);
    const move = (next: Partial<typeof state>) => {
      Object.assign(state, next);
      vv.dispatchEvent(new Event("scroll"));
    };
    render(createElement(Harness, { composer: "mounted" }));
    expect(insets()).toEqual({ top: "105px", bottom: "93px" });

    // Firefox at 175%, mid-scroll with a wheel (UI-460).
    const writes = new MutationObserver(() => {});
    writes.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["style"],
    });
    for (const offsetTop of [0.083, -0.217, 0.267, 0.1, -0.283, 0]) {
      move({ offsetTop });
    }
    expect(writes.takeRecords()).toEqual([]);
    expect(insets()).toEqual({ top: "105px", bottom: "93px" });

    // The keyboard, as the test above has it, still counts.
    move({ offsetTop: 100, height: 377 });
    expect(writes.takeRecords()).not.toEqual([]);
    expect(insets()).toEqual({ top: "205px", bottom: "330px" });
    writes.disconnect();
  });

  it("takes a slid-away header's share off the top", () => {
    vi.useFakeTimers();
    let y = 2000;
    vi.spyOn(window, "scrollY", "get").mockImplementation(() => y);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(714);
    vi.spyOn(document.documentElement, "scrollHeight", "get").mockReturnValue(
      5000,
    );
    const header = document.createElement("header");
    Object.defineProperty(header, "offsetHeight", { value: 57 });
    document.body.append(header);
    const ref = { current: header };
    const slide = render(
      createElement(() => {
        useAutoHideHeader(ref, true);
        return null;
      }),
    );
    window.dispatchEvent(new Event("touchstart"));
    y = 2057;
    window.dispatchEvent(new Event("scroll"));

    stubHeights();
    render(createElement(Harness, { composer: "mounted" }));
    expect(insets()).toEqual({ top: "48px", bottom: "93px" });
    slide.unmount();
  });

  it("adds no header it was not given", () => {
    // A <header> elsewhere on the page is no overlay of this one's.
    const stray = document.createElement("header");
    stray.dataset.h = "300";
    document.body.append(stray);
    stubHeights();

    render(createElement(Harness, { composer: "mounted" }));
    expect(insets()).toEqual({ top: "105px", bottom: "93px" });
  });
});

describe("useScrollInsets with an overlay pinned over a keyboard (UI-515)", () => {
  /** The keyboard the T-299 test opens: 237 of a 714 window covered, the page panned 100. */
  const openKeyboard = () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(714);
    const vv = new EventTarget();
    Object.defineProperties(vv, {
      offsetTop: { value: 100 },
      height: { value: 377 },
      scale: { value: 1 },
    });
    vi.stubGlobal("visualViewport", vv);
  };
  const pin = (el: HTMLElement, bottom: string) => {
    el.style.position = "sticky";
    el.style.bottom = bottom;
    window.dispatchEvent(new Event("resize"));
  };

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("stands an overlay on the keyboard, and counts only what shows above it where it is pinned lower", () => {
    stubHeights();
    openKeyboard();
    const view = render(createElement(Harness, { composer: "absent" }));
    expect(insets()).toEqual({ top: "205px", bottom: "237px" });

    // Riding the keyboard, as `bottom: var(--orz-vv-bottom)` has it.
    view.rerender(createElement(Harness, { composer: "mounted" }));
    const composer = view.container.querySelector<HTMLElement>("[data-h='93']");
    if (composer === null) throw new Error("no composer");
    expect(insets().bottom).toBe("330px");
    pin(composer, "237px");
    expect(insets().bottom).toBe("330px");

    // Left at the window's edge, behind the keyboard.
    pin(composer, "0px");
    expect(insets().bottom).toBe("237px");
  });
});

// WebKit there scrolls into what is in sight, and counts the padding in from its edges.
describe("useScrollInsets on an iPhone (UI-730)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("pads by the bars alone, whatever the keyboard takes and however far the page is panned", () => {
    stubHeights();
    const phone = iphone();
    render(createElement(Harness, { composer: "mounted" }));
    for (const [numbers, height] of [
      [AT_REST, 714],
      [TYPING, 377],
      [DRAGGED, 376],
    ] as const) {
      phone(numbers, "resize", "scroll");
      expect(insets()).toEqual({ top: "105px", bottom: "93px" });
      expect(usableViewport()).toEqual({ top: 105, height: height - 105 - 93 });
    }
  });

  it("counts of a bar left at the window's foot what shows over the keyboard", () => {
    stubHeights();
    const phone = iphone();
    const view = render(createElement(Harness, { composer: "mounted" }));
    const composer = view.container.querySelector<HTMLElement>("[data-h='93']");
    if (composer === null) throw new Error("no composer");
    composer.style.position = "sticky";
    composer.style.bottom = "0px";
    // 61 of its 93 are behind the keyboard.
    phone(DRAGGED, "scroll");
    expect(insets().bottom).toBe("32px");
  });

  it("measures the window by one box, there for as long as the hook is", () => {
    const phone = iphone();
    const view = render(createElement(Harness, { composer: "absent" }));
    const box = document.querySelector("orz-viewport");
    expect(box).not.toBeNull();
    phone(TYPING, "scroll");
    expect(document.querySelector("orz-viewport")).toBe(box);
    view.unmount();
    expect(document.querySelector("orz-viewport")).toBeNull();
  });
});

// Logged on iOS 26.4 and 27.3 as the ✓ over the keys was tapped on pinyin with no word picked (UI-769, UI-778):
// the focus back and the word in it a few ms later, the field let go of once more, and then the page scrolled
// until the caret stood clear of the padding, by 48 where a composer of one line had its own back too soon.
describe("a word of the input method still open as an iPhone's keyboard goes (UI-778)", () => {
  const UP = { ...AT_REST, innerHeight: 448, height: 383 };
  const HEADER = 57;

  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** An app's shell: a header, a composer `height` tall that rides the keyboard, and a field in the text. */
  function Shell({ height }: { height: number }) {
    const header = useRef<HTMLElement>(null);
    const composer = useRef<HTMLDivElement>(null);
    useVisualViewportInsets();
    useScrollInsets({ top: [header], bottom: [composer] });
    return createElement(
      "div",
      null,
      createElement("header", {
        ref: header,
        style: { position: "sticky", top: 0 },
      }),
      createElement("input", { "aria-label": "In the text" }),
      createElement(
        "div",
        {
          ref: composer,
          "data-vv-follow": "",
          "data-testid": "composer",
          "data-height": height,
          style: { position: "sticky", bottom: "var(--orz-vv-bottom, 0px)" },
        },
        createElement("textarea", { "aria-label": "Comment" }),
        createElement("input", { "aria-label": "Title" }),
      ),
    );
  }

  /** The shell, its composer typed in for a while, with a word open and the keyboard up. */
  async function composing(height: number) {
    const foots = (el: HTMLElement) =>
      el.style.getPropertyValue("--orz-vv-bottom");
    const { getBoundingClientRect } = Element.prototype;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.localName === "header") return new DOMRect(0, 0, 390, HEADER);
        const composer = this.closest<HTMLElement>("[data-height]");
        if (composer === null) return getBoundingClientRect.call(this);
        const foot = 714 - Number.parseFloat(foots(composer) || "0");
        return new DOMRect(0, foot - height, 390, height);
      },
    );
    const phone = iphone();
    const view = render(createElement(Shell, { height }));
    const field = view.getByLabelText("Comment");
    const composer = view.getByTestId("composer");
    const word = (type: "start" | "end") =>
      field.dispatchEvent(
        new CompositionEvent(`composition${type}`, { bubbles: true }),
      );
    const bottom = () => document.documentElement.style.scrollPaddingBottom;
    field.focus();
    phone(UP, "resize", "scroll");
    await vi.advanceTimersByTimeAsync(1100);
    word("start");
    expect(foots(composer)).toBe("331px");
    expect(bottom()).toBe("0px");
    /** The padding, and where the bar's foot is, each time either is found changed, over `ms`. */
    const seen: string[] = [];
    const look = () => {
      const now = `${bottom()} on ${foots(composer) || "the window"}`;
      if (now !== seen.at(-1)) seen.push(now);
    };
    const over = async (ms: number) => {
      for (let i = 0; i < ms; i++) {
        look();
        await vi.advanceTimersByTimeAsync(1);
      }
      look();
      return seen;
    };
    return { ...{ phone, view, field, word, over, seen, look, bottom } };
  }

  // One line, eight, and thirty.
  describe.each([139, 248, 338])("in a composer %i tall", (height) => {
    it.each([
      ["26", 4, 31],
      ["26, late to the word", 41, 118],
      ["27", 9, 123],
    ])(
      "counts for no landing until Safari has looked for the caret: iOS %s",
      async (_, back, scrolled) => {
        const { phone, field, word, over, look } = await composing(height);
        field.blur();
        look();
        await over(back);
        field.focus();
        look();
        word("end");
        expect(await over(scrolled)).toEqual(["0px on 331px"]);
        expect(document.activeElement).toBe(document.body);
        // The bar goes down, once, and is to be kept clear of again once the keyboard has gone.
        await over(465 - back - scrolled);
        phone(AT_REST, "resize");
        expect(await over(1500)).toEqual([
          "0px on 331px",
          "0px on the window",
          `${height}px on the window`,
        ]);
      },
    );
  });

  it("counts again for a jump all the same", async () => {
    const { field, over } = await composing(139);
    field.blur();
    await over(10);
    // 383 in sight, less the bar and the header with its room.
    expect(usableViewport().height).toBe(383 - 139 - HEADER - 8);
    await over(2);
    expect(document.documentElement.style.scrollPaddingBottom).toBe("0px");
  });

  it("counts again at once where no word is open", async () => {
    const { field, word, bottom } = await composing(139);
    word("end");
    field.blur();
    expect(bottom()).toBe("139px");
  });

  it("counts again after a second where the keyboard says nothing of having gone", async () => {
    const { field, word, over, bottom } = await composing(139);
    field.blur();
    expect(await over(900)).toEqual(["0px on 331px"]);
    await over(300);
    expect(bottom()).toBe("139px");
    field.focus();
    word("start");
    field.blur();
    field.focus();
    word("end");
    await over(900);
    expect(bottom()).toBe("0px");
    await over(300);
    expect(bottom()).toBe("139px");
  });

  it("counts again at once for a reader who touches the page", async () => {
    const { field, over, bottom } = await composing(139);
    field.blur();
    await over(20);
    expect(bottom()).toBe("0px");
    fireEvent.pointerDown(document.body, { pointerType: "touch" });
    expect(bottom()).toBe("139px");
  });

  it("counts for a reader who goes on to a field in the text", async () => {
    const { view, bottom } = await composing(139);
    view.getByLabelText("In the text").focus();
    expect(bottom()).toBe("139px");
  });
});

/** A page with a bar of its own over the top, and the app's header when it is given one. */
function Page({
  h,
  header,
  covered = false,
}: {
  h: string;
  header?: RefObject<HTMLElement | null>;
  covered?: boolean;
}) {
  const bar = useRef<HTMLDivElement>(null);
  useScrollInsets({ top: header ? [header, bar] : [bar] });
  return createElement(
    "div",
    { inert: covered, "data-testid": `page-${h}` },
    createElement("div", { ref: bar, "data-h": h }),
  );
}

/** Two pages under one header, as a collection and the item a ModalPage opens over it. */
function TwoPages({ covered = false }: { covered?: boolean }) {
  const header = useRef<HTMLElement>(null);
  return createElement(
    "div",
    null,
    createElement("header", { ref: header, "data-h": "57" }),
    createElement(Page, { h: "40", header, covered }),
    createElement(Page, { h: "30", header }),
  );
}

describe("useScrollInsets on several pages at once (UI-502)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sums every page's overlays", () => {
    stubHeights();
    render(
      createElement(
        "div",
        null,
        createElement(Page, { h: "40" }),
        createElement(Page, { h: "30" }),
      ),
    );
    expect(insets()).toEqual({ top: "78px", bottom: "0px" });
  });

  it("counts an overlay both pages declare once", () => {
    stubHeights();
    render(createElement(TwoPages));
    // 8 + the header 57 + each page's bar.
    expect(insets()).toEqual({ top: "135px", bottom: "0px" });
  });

  it("leaves out what stands over an inert page until it comes back", () => {
    stubHeights();
    const view = render(createElement(TwoPages, { covered: true }));
    expect(insets()).toEqual({ top: "95px", bottom: "0px" });

    // What ModalPage does as it closes: the page behind it is live again,
    // and the measure is asked for.
    view.getByTestId("page-40").removeAttribute("inert");
    window.dispatchEvent(new Event(VIEWPORT_CHROME_EVENT));
    expect(insets()).toEqual({ top: "135px", bottom: "0px" });
  });

  it("keeps the others' padding as one page unmounts, and takes it off with the last", () => {
    stubHeights();
    const both = (one: boolean) =>
      createElement(
        "div",
        null,
        one ? createElement(Page, { key: "a", h: "40" }) : null,
        createElement(Page, { key: "b", h: "30" }),
      );
    const view = render(both(true));
    expect(insets()).toEqual({ top: "78px", bottom: "0px" });

    view.rerender(both(false));
    expect(insets()).toEqual({ top: "38px", bottom: "0px" });

    view.unmount();
    expect(insets()).toEqual({ top: "", bottom: "" });
  });
});

describe("one hold per page", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    FakeResizeObserver.instances = [];
    document.body.replaceChildren();
  });

  function target(id: string) {
    const el = document.createElement("div");
    el.id = id;
    document.body.append(el);
    return el;
  }

  it("re-reveals the target on every resize until the reader's first input", () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const reveal = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(() => {});
    holdRevealed(target("anchor"), document.body);
    resizePage();
    resizePage();
    expect(reveal).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new Event("wheel"));
    resizePage();
    expect(reveal).toHaveBeenCalledTimes(2);
    expect(isHoldingTarget()).toBe(false);
  });

  it("retires the older landing when a newer one is held", () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const reveals: string[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
    ) {
      reveals.push(this.id);
    });
    const bottoms = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const releaseAnchor = holdRevealed(target("anchor"), document.body);
    expect(isHoldingTarget()).toBe(true);
    const releaseEnd = landAtBottom();
    // The end is not a target an arriving item would be yanked off.
    expect(isHoldingTarget()).toBe(false);
    resizePage();
    expect(reveals).toEqual([]);
    expect(bottoms).toHaveBeenCalledTimes(2);
    // The stale release must not drop the newer hold on its way out.
    releaseAnchor();
    resizePage();
    expect(bottoms).toHaveBeenCalledTimes(3);
    releaseEnd();
    resizePage();
    expect(bottoms).toHaveBeenCalledTimes(3);
  });

  it("lands on the largest offset, not past the end", () => {
    const to = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const root = document.documentElement;
    vi.spyOn(root, "scrollHeight", "get").mockReturnValue(5000);
    vi.spyOn(root, "clientHeight", "get").mockReturnValue(714);
    landAtBottom()();
    expect(to).toHaveBeenCalledWith(0, 4286);
  });

  it("lets go of the hold when asked to, before the window goes to something else", () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    holdRevealed(target("anchor"), document.body);
    const [observer] = FakeResizeObserver.instances;
    expect(isHoldingTarget()).toBe(true);
    expect(observer?.observed).toEqual([document.body]);

    releaseHold();
    expect(isHoldingTarget()).toBe(false);
    expect(observer?.observed).toEqual([]);
    // Nothing held: nothing to do.
    releaseHold();
  });

  it("lets go of a target that has left the document", () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const reveal = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(() => {});
    const el = target("gone");
    holdRevealed(el, document.body);
    el.remove();
    resizePage();
    expect(reveal).not.toHaveBeenCalled();
    expect(isHoldingTarget()).toBe(false);
  });
});

/** What a popup keeps off, by the bars as they stand rather than by where a jump would land. */
describe("coveredFor (UI-737)", () => {
  /** What is drawn over the rest where it reaches. */
  let front: Element | null = null;

  beforeEach(() => {
    stubHeights();
    front = null;
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: (x: number, y: number) =>
        [front, ...document.querySelectorAll("[data-h]")].find((el) => {
          const box = el?.getBoundingClientRect();
          return (
            box &&
            box.top <= y &&
            y < box.top + box.height &&
            box.left <= x &&
            x < box.left + box.width
          );
        }) ?? null,
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, "elementFromPoint");
    document.documentElement.removeAttribute("style");
  });

  /** A header, a bar under it, a composer, and a panel `y` down the window with a field in it. */
  function Page({ y = "300", bar = "57" }: { y?: string; bar?: string }) {
    const header = useRef<HTMLElement>(null);
    const tools = useRef<HTMLDivElement>(null);
    const composer = useRef<HTMLDivElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const title = useRef<HTMLDivElement>(null);
    useScrollInsets({
      top: [header, title, { ref: tools, gap: 12 }],
      bottom: [composer],
    });
    return createElement(
      "div",
      null,
      createElement(
        "header",
        { ref: header, "data-h": "57" },
        createElement("input", { "aria-label": "search" }),
      ),
      createElement(
        StickyTitle,
        { ref: title, watch: heading },
        createElement(StickyTitleText, null, "Navigation"),
      ),
      createElement("h1", { ref: heading }, "Navigation"),
      createElement("div", { ref: tools, "data-h": "40", "data-y": bar }),
      createElement("textarea", { "aria-label": "in the page" }),
      createElement(
        "div",
        {
          style: { position: "fixed" },
          "data-testid": "panel",
          "data-h": "400",
          "data-y": y,
        },
        createElement("textarea", {
          "aria-label": "in the panel",
          "data-h": "40",
          "data-y": "200",
        }),
      ),
      createElement("div", {
        ref: composer,
        "data-h": "93",
        "data-foot": "0",
      }),
    );
  }

  it("is the bars' depth and the room past them, for a field in the page", () => {
    const view = render(createElement(Page));
    expect(coveredFor(view.getByLabelText("in the page"))).toEqual({
      top: 109,
      bottom: 101,
      behind: false,
    });
  });

  it("leaves out a toolbar that is still on its way up, and a title that does not show", () => {
    const view = render(createElement(Page, { bar: "240" }));
    // A jump lands clear of both.
    expect(usableViewport().top).toBe(109);
    expect(coveredFor(view.getByLabelText("in the page")).top).toBe(65);
  });

  it("counts the bars whole for a field in a panel behind them, though the padding gives way", () => {
    const view = render(createElement(Page, { y: "30" }));
    const panel = view.getByTestId("panel");
    const field = view.getByLabelText("in the panel");
    // The middle of the panel is in sight, so the browser scrolls nothing for the caret in it.
    field.focus();
    fireEvent(window, new Event("resize"));
    expect(insets().top).toBe("22px");
    expect(coveredFor(field)).toMatchObject({ top: 109, behind: true });
    expect(insets().top).toBe("22px");
    // And where it stands in front, only what shows past its edge.
    front = panel;
    expect(coveredFor(field)).toMatchObject({ top: 30, behind: false });
  });

  /** Bars that leave part of the window's width free, and a panel 20 in from either side of it. */
  describe("a bar narrower than the panel (UI-746)", () => {
    const WIDE = window.innerWidth;
    type Place = { x: number; w: number; h?: number };
    /** Only the page's stylesheet tells of the bars, unless `refs` hands them on. */
    function Narrow({
      bars,
      refs = [],
    }: {
      bars: Place[];
      refs?: RefObject<HTMLDivElement | null>[];
    }) {
      return createElement(
        "div",
        null,
        bars.map(({ x, w, h = 90 }, at) =>
          createElement("div", {
            key: x,
            ref: refs[at],
            "data-h": h,
            "data-x": x,
            "data-w": w,
          }),
        ),
        createElement(
          "div",
          {
            style: { position: "fixed" },
            "data-testid": "panel",
            "data-h": "400",
            "data-y": "30",
            "data-x": "20",
            "data-w": WIDE - 40,
          },
          createElement("textarea", { "aria-label": "draft" }),
        ),
      );
    }
    function Declared({ bars }: { bars: Place[] }) {
      const refs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)];
      useScrollInsets({ top: refs });
      return createElement(Narrow, { bars, refs });
    }
    const half = WIDE * 0.45;

    it.each<[string, Place[], number]>([
      ["over its start", [{ x: 0, w: half }], 98],
      ["over its end", [{ x: WIDE - half, w: half }], 98],
      ["over a strip of it", [{ x: 0, w: 28 }], 98],
      [
        "at either end, the deeper first",
        [
          { x: 0, w: 200 },
          { x: WIDE - 200, w: 200, h: 60 },
        ],
        98,
      ],
      [
        "at either end, the deeper last",
        [
          { x: 0, w: 200, h: 60 },
          { x: WIDE - 200, w: 200 },
        ],
        98,
      ],
    ])("counts whole %s", (_, bars, top) => {
      const view = render(createElement(Declared, { bars }));
      const field = view.getByLabelText("draft");
      expect(coveredFor(field)).toMatchObject({ top, behind: true });
      front = view.getByTestId("panel");
      expect(coveredFor(field)).toMatchObject({ top: 30, behind: false });
    });

    it("lies over none of a panel it stands beside", () => {
      const bars = [{ x: 0, w: 15 }];
      const view = render(createElement(Declared, { bars }));
      const field = view.getByLabelText("draft");
      expect(coveredFor(field)).toMatchObject({ top: 30, behind: false });
    });

    it.each([
      ["start", 0],
      ["end", WIDE - half],
    ])("is found at the %s where only the stylesheet tells of it", (_, x) => {
      const view = render(createElement(Narrow, { bars: [{ x, w: half }] }));
      const field = view.getByLabelText("draft");
      document.documentElement.style.scrollPaddingTop = "98px";
      expect(coveredFor(field)).toMatchObject({ top: 98, behind: true });
      front = view.getByTestId("panel");
      expect(coveredFor(field)).toMatchObject({ top: 30, behind: false });
    });
  });

  it("counts no bar for a field in the bar, nor one under the modal overlay it is in", () => {
    const view = render(createElement(Page));
    expect(coveredFor(view.getByLabelText("search")).top).toBe(0);

    const close = openOver(document.body, null);
    const dialog = document.createElement("div");
    document.body.append(dialog);
    expect(coveredFor(dialog)).toMatchObject({ top: 0, bottom: 0 });
    // The page's own field is under it with them.
    expect(coveredFor(view.getByLabelText("in the page")).top).toBe(109);
    close();
    dialog.remove();
  });

  it("goes by the stylesheet's scroll-padding where no bar is declared", () => {
    const root = document.documentElement;
    root.style.scrollPaddingTop = "64px";
    const field = document.body.appendChild(document.createElement("textarea"));
    expect(coveredFor(field)).toMatchObject({ top: 64, bottom: 0 });
    root.style.scrollPaddingTop = "";
    expect(coveredFor(field)).toMatchObject({ top: 0, bottom: 0 });
    field.remove();
  });

  it("adds what a keyboard covers, and the strip it has moved the window's top by", () => {
    vi.stubGlobal("visualViewport", {
      ...{ scale: 1, offsetTop: 100, height: window.innerHeight - 400 },
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    const field = document.body.appendChild(document.createElement("textarea"));
    expect(coveredFor(field)).toMatchObject({ top: 100, bottom: 300 });
    field.remove();
  });
});
