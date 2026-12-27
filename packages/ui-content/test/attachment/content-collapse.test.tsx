import { readPart } from "@orz/ui/names";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drawn, partCascaded, putAway } from "../../../ui/test/part-css.ts";
import {
  ContentCollapse,
  ContentCollapseBody,
  type ContentCollapseProps,
  useContentCollapse,
} from "../../src/attachment/index.ts";
import {
  type ViewerImage,
  ViewerImageContext,
} from "../../src/attachment/viewer-image.ts";

/** The observers the body made, to be told of a change of size by hand. */
let observers: (() => void)[] = [];
let height = 0;

beforeEach(() => {
  observers = [];
  height = 1000;
  // A window 800px tall: cut at 400, drawn whole up to 600.
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    () => height,
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        observers.push(callback);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(window, "scrollBy").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Probe() {
  const state = useContentCollapse();
  return (
    <>
      <span data-testid="probe">
        {state === null ? "none" : String(state.expanded)}
      </span>
      <span data-testid="cut">
        {state === null ? "none" : String(state.cut)}
      </span>
      {state !== null && (
        <button type="button" onClick={state.expand}>
          jump past the cut
        </button>
      )}
      {state !== null && (
        <button
          type="button"
          onClick={(event) => {
            const [top, bottom] = (event.currentTarget.value || "0 0")
              .split(" ")
              .map(Number);
            event.currentTarget.dataset.shows = String(
              state.shows(top as number, bottom as number),
            );
          }}
        >
          shows
        </button>
      )}
    </>
  );
}

function draw(props: Omit<ContentCollapseProps, "children">, around?: string) {
  const tree = (
    <ContentCollapse {...props}>
      <Probe />
      <ContentCollapseBody>
        <p>body</p>
      </ContentCollapseBody>
    </ContentCollapse>
  );
  return render(
    around === "viewer" ? (
      <ViewerImageContext.Provider value={{} as ViewerImage}>
        {tree}
      </ViewerImageContext.Provider>
    ) : (
      tree
    ),
  );
}

const bar = () =>
  document.querySelector<HTMLButtonElement>("[data-slot=content-collapse-bar]");
const box = () =>
  document.querySelector<HTMLElement>("[data-slot=content-collapse] > div");
const fade = () =>
  document.querySelector<HTMLElement>(
    "[data-slot=content-collapse] > [aria-hidden]",
  );
const probe = () => screen.getByTestId("probe").textContent;
/** Whether the hook says the block is cut now. */
const cutNow = () => screen.getByTestId("cut").textContent;
/** What `shows` answers for what stands from `top` to `bottom` in the window. */
const shows = (top: number, bottom: number) => {
  const button = screen.getByRole("button", {
    name: "shows",
  }) as HTMLButtonElement;
  button.value = `${top} ${bottom}`;
  fireEvent.click(button);
  return button.dataset.shows;
};
/** The box from 100 to 500 in the window, its fade over the last 48. */
const placed = () =>
  vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      if (this.dataset.slot === "content-collapse-box")
        return new DOMRect(0, 100, 300, 400);
      if (this.dataset.slot === "content-collapse-fade")
        return new DOMRect(0, 452, 300, 48);
      return new DOMRect(0, 0, 300, 2000);
    });
const jump = () =>
  fireEvent.click(screen.getByRole("button", { name: "jump past the cut" }));
/** The height the look cuts the body at; undefined where it is drawn whole. */
const cutAt = () => partCascaded(box() as Element, "max-height");
const CUT = drawn(
  "content-collapse-box",
  "max-h-[min(416px,50vh)]",
  "max-height",
);
const MEASURING = drawn(
  "content-collapse-box",
  // The cut and its bar.
  "max-h-[calc(min(416px,50vh)+var(--orz-spacing-row,1.875rem))]",
  "max-height",
);
/** The lucide glyph the bar draws, read off its own class, as icon.test.tsx does. */
const glyph = () =>
  [...(bar()?.querySelector("svg")?.classList ?? [])].find(
    (c) => c.startsWith("lucide-") && c !== "lucide-icon",
  );

function resize(next: number) {
  height = next;
  act(() => {
    for (const observer of observers) observer();
  });
}

describe("ContentCollapse", () => {
  it("cuts a count known up front from the first frame", () => {
    // Not measured: a fence's line count says it is long.
    height = 0;
    draw({ collapse: true });
    expect(bar()).not.toBeNull();
    expect(cutAt()).toBe(CUT);
    expect(probe()).toBe("false");
  });

  it("cuts a measured body only past 1.5 times the cut, and again as it changes", () => {
    height = 500;
    draw({ collapse: "measure" });
    expect(bar()).toBeNull();
    expect(cutAt()).toBeUndefined();

    resize(700);
    expect(bar()).not.toBeNull();
    expect(cutAt()).toBe(CUT);

    resize(550);
    expect(bar()).toBeNull();
  });

  it("measures again when the window changes", () => {
    height = 610;
    draw({ collapse: "measure" });
    expect(bar()).not.toBeNull();
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(1200);
    // Drawn whole up to 1.5 times the full 416px cut, 624.
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(bar()).toBeNull();
  });

  it("never cuts when collapse is false, and says so to the hook", () => {
    draw({ collapse: false });
    expect(bar()).toBeNull();
    expect(document.querySelector("[data-slot=content-collapse]")).toBeNull();
    expect(probe()).toBe("none");
  });

  it("is null to the hook outside any collapse", () => {
    render(<Probe />);
    expect(probe()).toBe("none");
    expect(screen.queryByRole("button", { name: "jump past the cut" })).toBe(
      null,
    );
  });

  describe("in place", () => {
    it("names the lines it would show, and controls the box", () => {
      draw({ collapse: true, lines: 1240 });
      const show = bar() as HTMLButtonElement;
      expect(show.textContent).toBe("Show all 1,240 lines");
      expect(glyph()).toBe("lucide-chevron-down");
      expect(show.getAttribute("aria-expanded")).toBe("false");
      expect(show.getAttribute("aria-haspopup")).toBeNull();
      expect(show.getAttribute("aria-controls")).toBe(box()?.id);
      expect(box()?.id).not.toBe("");
    });

    it("says Show all without a count", () => {
      draw({ collapse: true });
      expect(bar()?.textContent).toBe("Show all");
    });

    it("expands and collapses, keeping the bar where it was on screen", () => {
      vi.spyOn(
        HTMLElement.prototype,
        "getBoundingClientRect",
      ).mockImplementation(function (this: HTMLElement) {
        // The bar sits lower while the body is drawn whole.
        const top = box()?.hasAttribute("data-cut") ? 400 : 1000;
        return { top } as DOMRect;
      });
      draw({ collapse: true, lines: 40 });
      const show = bar() as HTMLButtonElement;

      fireEvent.click(show);
      expect(probe()).toBe("true");
      expect(show.getAttribute("aria-expanded")).toBe("true");
      expect(show.textContent).toBe("Show less");
      expect(glyph()).toBe("lucide-chevron-up");
      expect(cutAt()).toBeUndefined();
      expect(fade()).toBeNull();
      expect(window.scrollBy).not.toHaveBeenCalled();

      fireEvent.click(show);
      expect(probe()).toBe("false");
      expect(show.textContent).toBe("Show all 40 lines");
      expect(cutAt()).toBe(CUT);
      expect(window.scrollBy).toHaveBeenCalledWith(0, -600);
    });

    it("expands when something past the cut scrolls the box, keeping it in place", () => {
      draw({ collapse: true });
      const cut = box() as HTMLElement;
      cut.scrollTop = 120;
      fireEvent.scroll(cut);
      expect(probe()).toBe("true");
      expect(window.scrollBy).toHaveBeenCalledWith(0, 120);
    });

    it("ignores a scroll back to the top", () => {
      draw({ collapse: true });
      const cut = box() as HTMLElement;
      cut.scrollTop = 0;
      fireEvent.scroll(cut);
      expect(probe()).toBe("false");
    });

    it("lifts the cut for a part that asks", () => {
      draw({ collapse: true, lines: 40 });
      jump();
      expect(probe()).toBe("true");
      expect(cutAt()).toBeUndefined();
      expect(bar()?.textContent).toBe("Show less");
    });
  });

  describe("opening the viewer", () => {
    it("opens rather than expands, and says so", () => {
      const onOpen = vi.fn();
      draw({ collapse: true, lines: 40, onOpen });
      const show = bar() as HTMLButtonElement;
      // The header's Open in the viewer wears the same glyph.
      expect(show.textContent).toBe("Show all in the viewer");
      expect(glyph()).toBe("lucide-maximize-2");
      expect(show.getAttribute("aria-haspopup")).toBe("dialog");
      expect(show.hasAttribute("aria-expanded")).toBe(false);
      expect(show.hasAttribute("aria-controls")).toBe(false);
      fireEvent.click(show);
      expect(onOpen).toHaveBeenCalledTimes(1);
      expect(probe()).toBe("false");
      expect(cutAt()).toBe(CUT);
    });

    it("does not expand on a scroll of the box", () => {
      draw({ collapse: true, onOpen: () => {} });
      const cut = box() as HTMLElement;
      cut.scrollTop = 120;
      fireEvent.scroll(cut);
      expect(probe()).toBe("false");
      expect(window.scrollBy).not.toHaveBeenCalled();
    });

    it("expands in place inside the viewer", () => {
      const onOpen = vi.fn();
      draw({ collapse: true, onOpen }, "viewer");
      const show = bar() as HTMLButtonElement;
      expect(show.getAttribute("aria-haspopup")).toBeNull();
      expect(show.textContent).toBe("Show all");
      fireEvent.click(show);
      expect(onOpen).not.toHaveBeenCalled();
      expect(probe()).toBe("true");
    });

    it("lifts the cut in place for a part that asks, the bar then cutting it again", () => {
      const onOpen = vi.fn();
      draw({ collapse: true, lines: 40, onOpen });
      jump();
      expect(probe()).toBe("true");
      expect(cutAt()).toBeUndefined();
      expect(fade()).toBeNull();

      const show = bar() as HTMLButtonElement;
      expect(show.textContent).toBe("Show less");
      expect(show.getAttribute("aria-haspopup")).toBeNull();
      expect(show.getAttribute("aria-expanded")).toBe("true");
      expect(show.getAttribute("aria-controls")).toBe(box()?.id);

      fireEvent.click(show);
      expect(onOpen).not.toHaveBeenCalled();
      expect(probe()).toBe("false");
      expect(cutAt()).toBe(CUT);
      expect(show.textContent).toBe("Show all in the viewer");
      expect(show.getAttribute("aria-haspopup")).toBe("dialog");
    });
  });

  describe("find in page", () => {
    // happy-dom, as a browser of before it, knows no `beforematch`.
    const known = () =>
      Object.defineProperty(HTMLElement.prototype, "onbeforematch", {
        configurable: true,
        value: null,
      });
    afterEach(() => {
      Reflect.deleteProperty(HTMLElement.prototype, "onbeforematch");
    });
    const inner = () => box()?.firstElementChild as HTMLElement;
    /** What a browser does as it lands on something in the cut box, before it scrolls there. */
    const land = () => {
      const el = inner();
      if (el.getAttribute("hidden") !== "until-found") return;
      act(() => {
        el.dispatchEvent(new Event("beforematch", { bubbles: true }));
      });
      el.removeAttribute("hidden");
    };

    it.each([
      ["expands in place", undefined],
      ["opens the viewer", vi.fn()],
    ])(
      "opens a block whose bar %s before the browser scrolls to what it found",
      (_, onOpen) => {
        known();
        draw({ collapse: "measure", onOpen });
        expect(bar()?.textContent).toContain("Show all");
        land();
        expect(cutNow()).toBe("false");
        expect(bar()?.textContent).toBe("Show less");
        expect(inner().hasAttribute("hidden")).toBe(false);
        if (onOpen) expect(onOpen).not.toHaveBeenCalled();
        // Cut again, it can be found in again.
        fireEvent.click(bar() as HTMLButtonElement);
        expect(cutNow()).toBe("true");
        land();
        expect(cutNow()).toBe("false");
      },
    );

    it("draws what it marks to be found, which the browser would hide", () => {
      known();
      draw({ collapse: true });
      expect(inner().getAttribute("hidden")).toBe("until-found");
      expect(partCascaded(inner(), "content-visibility")).toBe("visible");
    });

    it("marks nothing that shows whole, nor in a browser that would only hide it", () => {
      known();
      height = 300;
      const { unmount } = draw({ collapse: "measure" });
      expect(inner().hasAttribute("hidden")).toBe(false);
      unmount();
      Reflect.deleteProperty(HTMLElement.prototype, "onbeforematch");
      draw({ collapse: true });
      expect(inner().hasAttribute("hidden")).toBe(false);
    });

    // Bootstrap's reset, and others', on a page that is not ours.
    it("takes the mark back where the page's own styles hide whatever has it", () => {
      known();
      const real = getComputedStyle;
      vi.stubGlobal("getComputedStyle", (el: Element) =>
        el.hasAttribute("hidden")
          ? ({
              display: "none",
              contentVisibility: "visible",
            } as CSSStyleDeclaration)
          : real(el),
      );
      draw({ collapse: true });
      expect(cutNow()).toBe("true");
      expect(inner().hasAttribute("hidden")).toBe(false);
    });
  });

  it("scrolls what Tab reaches past the cut clear of the fade", () => {
    draw({ collapse: true });
    expect(partCascaded(box() as Element, "scroll-padding-bottom")).toBe(
      partCascaded(fade() as Element, "height"),
    );
  });

  it("tells a view inside whether it is cut now: once measured tall, and not expanded", () => {
    // Before it is measured, as a server sends it, nothing is known to be cut.
    const server = document.createElement("div");
    server.innerHTML = renderToString(
      <ContentCollapse collapse="measure">
        <Probe />
      </ContentCollapse>,
    );
    expect(server.querySelector("[data-testid=cut]")?.textContent).toBe(
      "false",
    );
    height = 600;
    draw({ collapse: "measure" });
    expect(cutNow()).toBe("false");
    resize(601);
    expect(cutNow()).toBe("true");
    jump();
    expect(cutNow()).toBe("false");
    fireEvent.click(bar() as HTMLButtonElement);
    expect(cutNow()).toBe("true");
  });

  it("is cut from the first frame where the length was known", () => {
    draw({ collapse: true });
    expect(cutNow()).toBe("true");
  });

  it("tells a view inside what shows whole: above the fade, and all of it once it is not cut", () => {
    const boxes = placed();
    draw({ collapse: true });
    expect(shows(100, 452)).toBe("true");
    // Under the fade, past the cut, and over the box's top.
    expect(shows(440, 460)).toBe("false");
    expect(shows(900, 920)).toBe("false");
    expect(shows(90, 110)).toBe("false");
    jump();
    expect(shows(900, 920)).toBe("true");
    boxes.mockRestore();
  });

  it("drops the bar and the fade from print, and the cut too", () => {
    draw({ collapse: true });
    const print = { print: true } as const;
    for (const el of [bar(), fade()]) {
      expect(putAway(el as Element, print)).toBe(true);
      expect(putAway(el as Element)).toBe(false);
    }
    const cut = box() as Element;
    expect(partCascaded(cut, "overflow")).toBe("hidden");
    expect(partCascaded(cut, "max-height", print)).toBe("none");
    expect(partCascaded(cut, "overflow", print)).toBe("visible");
  });

  it("holds a body to the cut and its bar until it is measured, as a server sends it", () => {
    const host = document.createElement("div");
    host.innerHTML = renderToString(
      <ContentCollapse collapse="measure">
        <ContentCollapseBody>
          <p>body</p>
        </ContentCollapseBody>
      </ContentCollapse>,
    );
    document.body.append(host);
    expect(bar()).toBeNull();
    expect(cutAt()).toBe(MEASURING);
    const unmeasured = box() as Element;
    expect(partCascaded(unmeasured, "overflow")).toBe("hidden");
    expect(partCascaded(unmeasured, "max-height", { print: true })).toBe(
      "none",
    );
    host.remove();
  });

  it("cuts a body that grows long before the frame it grew in is painted", () => {
    height = 100;
    draw({ collapse: "measure" });
    expect(bar()).toBeNull();
    height = 1000;
    // Outside act(), as in a browser: React's own next task would come after the paint.
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
    for (const tell of observers) tell();
    expect(bar()).not.toBeNull();
    expect(cutAt()).toBe(CUT);
  });

  it("draws the bar a row tall, on touch a hit area and the lip over it", () => {
    draw({ collapse: true });
    const foot = bar() as Element;
    expect(readPart(foot, "frame-bar")).toEqual({ side: "bottom" });
    expect(partCascaded(foot, "min-height")).toBe(
      drawn("frame-bar", "min-h-row", "min-height"),
    );
    expect(partCascaded(foot, "min-height", { touch: true })).toBe(
      "calc(var(--orz-spacing-touch) + var(--orz-spacing-lip))",
    );
  });

  it("draws the bar as the groove at the block's foot, with a key round its words under the pointer", () => {
    draw({ collapse: true });
    const foot = bar() as Element;
    expect(partCascaded(foot, "background-color")).toBe(
      "var(--orz-frame-floor)",
    );
    expect(partCascaded(foot, "--orz-frame-floor")).toBe(
      "var(--orz-color-groove)",
    );
    expect(partCascaded(foot, "border-top-width")).toBeUndefined();
    // The key is under the words, clear of the lip that parts it from the block.
    const key = { pseudo: "::after" } as const;
    expect(partCascaded(foot, "isolation")).toBe("isolate");
    expect(partCascaded(foot, "z-index", key)).toBe("-1");
    expect(partCascaded(foot, "inset", key)).toBe("var(--orz-spacing-lip) 0 0");
    expect(partCascaded(foot, "background-color", key)).toBeUndefined();
    for (const [property, from, looks] of [
      ["background-color", "bg-tone-2", { hover: true }],
      ["background-color", "bg-pressed", { hover: true, active: true }],
      ["--tw-shadow", "shadow-pressed", { hover: true, active: true }],
      ["outline-width", "focus-ring-inset", { focusVisible: true }],
      ["outline-offset", "focus-ring-inset", { focusVisible: true }],
    ] as const)
      expect(partCascaded(foot, property, { ...key, ...looks }), from).toBe(
        drawn("frame-bar", from, property),
      );
    // The glyph of the header's commands.
    expect(partCascaded(foot.querySelector("svg") as Element, "width")).toBe(
      drawn("content-collapse-bar", "size-3", "width"),
    );
    // The lip between it and the block it closes.
    expect(partCascaded(foot, "padding-top")).toBe(
      drawn("frame-bar", "p-lip", "padding-top"),
    );
  });

  it("keeps what is past the cut in the document", () => {
    draw({ collapse: true });
    expect(screen.getByText("body")).toBeTruthy();
  });
});
