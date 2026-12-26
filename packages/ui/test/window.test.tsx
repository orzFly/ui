import { render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { Pane } from "../src/components/pane.tsx";
import { Window, WindowTitleBar } from "../src/components/window.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, type PartLooks, partCascaded } from "./part-css.ts";

type Width = PartLooks["width"];

/** Below every breakpoint, then from each one up. */
const WIDTHS: Width[] = [undefined, "sm", "md", "lg", "xl"];
const SIDES = ["top", "right", "bottom", "left"];
const CORNERS = ["top-left", "top-right", "bottom-right", "bottom-left"];

const first = (element: React.ReactElement) =>
  render(element).container.firstElementChild as HTMLElement;
const windowOf = (props: ComponentProps<typeof Window>) =>
  first(<Window {...props} />);

const ROUND = drawn("window", "rounded-overlay", "border-top-left-radius");
const SQUARE = drawn("window", "rounded-none", "border-top-left-radius");
/** The lip of the groove round what it holds: the window's border, with the groove painted under it. */
const EDGE = drawn(
  "window",
  "border-(length:--orz-spacing-lip)",
  "border-top-width",
);
const NO_EDGE = drawn("window", "border-0", "border-top-width");

/** Each side's edge and each corner's rounding at `width`. */
function frameAt(el: Element, width?: Width) {
  return {
    edges: SIDES.map((side) =>
      partCascaded(el, `border-${side}-width`, { width }),
    ),
    corners: CORNERS.map((corner) =>
      partCascaded(el, `border-${corner}-radius`, { width }),
    ),
  };
}

const FLOATING = {
  edges: [EDGE, EDGE, EDGE, EDGE],
  corners: [ROUND, ROUND, ROUND, ROUND],
};
const FILLING = {
  edges: [NO_EDGE, NO_EDGE, NO_EDGE, NO_EDGE],
  corners: [SQUARE, SQUARE, SQUARE, SQUARE],
};

describe("Window", () => {
  it("frames only a window, square on the side it is docked against, and bare where it fills its space", () => {
    const floating = windowOf({});
    for (const width of WIDTHS)
      expect(frameAt(floating, width), width).toEqual(FLOATING);
    const docked = windowOf({ docked: { initial: "fill", md: "bottom" } });
    expect(frameAt(docked)).toEqual(FILLING);
    expect(frameAt(docked, "sm")).toEqual(FILLING);
    for (const width of ["md", "lg", "xl"] as const)
      expect(frameAt(docked, width), width).toEqual({
        edges: [EDGE, EDGE, EDGE, EDGE],
        corners: [ROUND, ROUND, SQUARE, SQUARE],
      });
    const pane = first(<Pane />);
    expect(frameAt(pane)).toEqual({
      edges: SIDES.map(() => undefined),
      corners: CORNERS.map(() => undefined),
    });
  });

  it("docks from each breakpoint up, each step whole, and draws no frame below the first", () => {
    const moving = windowOf({ docked: { initial: "start", lg: "end" } });
    for (const width of [undefined, "sm", "md"] as const)
      expect(frameAt(moving, width), width).toEqual({
        edges: [EDGE, EDGE, EDGE, EDGE],
        corners: [SQUARE, ROUND, ROUND, SQUARE],
      });
    for (const width of ["lg", "xl"] as const)
      expect(frameAt(moving, width), width).toEqual({
        edges: [EDGE, EDGE, EDGE, EDGE],
        corners: [ROUND, SQUARE, SQUARE, ROUND],
      });
    const late = windowOf({ docked: { initial: "top", xl: "fill" } });
    expect(frameAt(late, "lg")).toEqual({
      edges: [EDGE, EDGE, EDGE, EDGE],
      corners: [SQUARE, SQUARE, ROUND, ROUND],
    });
    expect(frameAt(late, "xl")).toEqual(FILLING);
    const unframed = windowOf({ docked: { md: "none" } });
    expect(readPart(unframed, "window")).toEqual({ "docked-md": "none" });
    expect(frameAt(unframed, "sm")).toEqual({
      edges: SIDES.map(() => undefined),
      corners: CORNERS.map(() => undefined),
    });
    expect(frameAt(unframed, "md")).toEqual(FLOATING);
  });

  it("hands a window's fill down as the ground", () => {
    const window = windowOf({});
    expect(partCascaded(window, "--orz-background")).toBe("var(--orz-card)");
    // The block up to its lip, and the groove under the lip.
    const fill = partCascaded(window, "background")?.replace(/\s+/g, " ");
    expect(fill).toContain("var(--orz-card)");
    expect(fill).toContain("padding-box");
    expect(fill).toMatch(/var\(--orz-color-groove\) border-box$/);
    expect(partCascaded(first(<Pane />), "--orz-background")).toBeUndefined();
  });

  it("is a window by its slot", () => {
    const window = windowOf({});
    expect(window.dataset.slot).toBe("window");
    expect(window.hasAttribute("data-variant")).toBe(false);
    expect(readPart(window, "window")).toEqual({ docked: "none" });
  });
});

describe("WindowTitleBar", () => {
  it("is the groove at that end, and cuts the block's upper corners round", () => {
    const bar = first(<WindowTitleBar />);
    expect(partCascaded(bar, "background-color")).toBe(
      drawn("window-title-bar", "bg-groove", "background-color"),
    );
    expect(partCascaded(bar, "--orz-background")).toBe(
      "var(--orz-color-groove)",
    );
    expect(partCascaded(bar, "border-bottom-width")).toBeUndefined();
    const CORNERS_CUT = { pseudo: "::before" } as const;
    expect(partCascaded(bar, "top", CORNERS_CUT)).toBe("100%");
    expect(partCascaded(bar, "pointer-events", CORNERS_CUT)).toBe("none");
    // What the corners are placed on, with the look off as well.
    expect(partCascaded(bar, "position")).toBe("relative");
  });
});
