import { readPart } from "@orz/ui/names";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drawn, partCascaded } from "../../../ui/test/part-css.ts";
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
      {state !== null && (
        <button type="button" onClick={state.expand}>
          jump past the cut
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
  "max-h-[calc(min(416px,50vh)+var(--spacing-row,1.75rem))]",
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

  it("drops the bar and the fade from print, and the cut too", () => {
    draw({ collapse: true });
    const print = { print: true } as const;
    for (const el of [bar(), fade()]) {
      expect(partCascaded(el as Element, "display", print)).toBe("none");
      expect(partCascaded(el as Element, "display")).not.toBe("none");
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

  it("draws the bar a row tall, a hit area tall on touch", () => {
    draw({ collapse: true });
    const foot = bar() as Element;
    expect(readPart(foot, "frame-bar")).toEqual({ side: "bottom" });
    expect(partCascaded(foot, "min-height")).toBe(
      drawn("frame-bar", "min-h-row", "min-height"),
    );
    expect(partCascaded(foot, "min-height", { touch: true })).toBe(
      drawn("frame-bar", "touch:min-h-touch", "min-height", { touch: true }),
    );
    for (const property of ["outline-width", "outline-offset"])
      expect(
        partCascaded(foot, property, { focusVisible: true }),
        property,
      ).toBe(
        drawn("frame-bar", "focus-visible:focus-ring-inset", property, {
          focusVisible: true,
        }),
      );
  });

  it("draws the bar as a lit band at the block's foot, a key under the pointer", () => {
    draw({ collapse: true });
    const foot = bar() as Element;
    for (const [property, from] of [
      ["border-top-width", "border-t"],
      ["border-top-color", "border-border"],
      ["background-color", "bg-key"],
      ["--tw-shadow", "shadow-lid"],
    ] as const)
      expect(partCascaded(foot, property), property).toBe(
        drawn("frame-bar", from, property),
      );
    expect(partCascaded(foot, "background-color")).not.toBe(
      drawn("frame-bar", "bg-muted", "background-color"),
    );
    for (const [property, from, looks] of [
      ["background-color", "hover:bg-key-hover", { hover: true }],
      ["background-color", "active:bg-key-held", { hover: true, active: true }],
      ["--tw-shadow", "active:shadow-pressed", { hover: true, active: true }],
    ] as const)
      expect(partCascaded(foot, property, looks), from).toBe(
        drawn("frame-bar", from, property, looks),
      );
    // The glyph of the header's commands.
    expect(partCascaded(foot.querySelector("svg") as Element, "width")).toBe(
      drawn("content-collapse-bar", "size-3", "width"),
    );
    // A FrameBar's room above and below is its toolbar's: the bar sets its own.
    expect(partCascaded(foot, "padding-top")).toBeUndefined();
  });

  it("keeps what is past the cut in the document", () => {
    draw({ collapse: true });
    expect(screen.getByText("body")).toBeTruthy();
  });
});
