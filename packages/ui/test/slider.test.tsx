import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Slider } from "../src/components/slider.tsx";
import { readPart } from "../src/names/index.ts";
import {
  type DrawnQuery,
  drawn,
  partCascaded,
  partDeclaration,
  partPx,
  px,
} from "./part-css.ts";

// What a slider draws, read from its CSS (css/slider.css, css/slider.base.css) and held to the
// classes it was written in: a value as orz's Tailwind compiles that class.

const slot = (root: Element, name: string) =>
  root.querySelector(`[data-slot="${name}"]`) as Element;

/** A slider across and one down, rendered afresh, each with its track, range and thumb. */
function sliders() {
  const { container } = render(
    <>
      <Slider aria-label="Across" defaultValue={[40]} />
      <Slider aria-label="Down" orientation="vertical" defaultValue={[40]} />
    </>,
  );
  const [across, down] = container.querySelectorAll('[data-slot="slider"]');
  if (!across || !down) throw new Error("no sliders");
  return { across, down };
}

const along = (orientation: string): DrawnQuery => ({
  attributes: { "data-orientation": orientation },
});

describe("Slider", () => {
  it("carries its orientation as the root's class, and leaves Radix's attributes as they are", () => {
    const { across, down } = sliders();
    expect(readPart(across, "slider")).toEqual({ orientation: "horizontal" });
    expect(readPart(down, "slider")).toEqual({ orientation: "vertical" });
    expect(down.getAttribute("data-orientation")).toBe("vertical");
    expect(readPart(slot(down, "slider-track"), "slider-track")).toEqual({});
    expect(readPart(slot(down, "slider-range"), "slider-range")).toEqual({});
    const thumb = screen.getByRole("slider", { name: "Down" });
    expect(readPart(thumb, "slider-thumb")).toEqual({});
    expect(thumb.getAttribute("aria-orientation")).toBe("vertical");
  });

  // Its parts are spans: in the flow the bar was 0px wide, and every press and drag set the least
  // value there is.
  it("lays its track along the bar with the look off", () => {
    const { across, down } = sliders();
    for (const bar of [across, down]) {
      const display = partDeclaration(bar, "display");
      expect(display?.value).toBe("flex");
      expect(display?.layer).toBe("orz.base");
    }
    // Along a row a vertical track would grow wide instead of tall.
    const direction = partDeclaration(down, "flex-direction");
    expect(direction?.value).toBe("column");
    expect(direction?.layer).toBe("orz.base");
  });

  it("is a bar across what holds it, or down it at least as tall as it was", () => {
    const { across, down } = sliders();
    expect(partCascaded(across, "width")).toBe(
      drawn("slider", "w-full", "width"),
    );
    expect(partCascaded(across, "flex-direction")).toBeUndefined();
    expect(partCascaded(down, "height")).toBe(
      drawn("slider", "data-vertical:h-full", "height", along("vertical")),
    );
    expect(partPx(down, "min-height")).toBe(
      px(
        drawn(
          "slider",
          "data-vertical:min-h-40",
          "min-height",
          along("vertical"),
        ),
      ),
    );
    expect(partCascaded(down, "width")).toBe("auto");
    expect(partCascaded(down, "flex-direction")).toBe(
      drawn(
        "slider",
        "data-vertical:flex-col",
        "flex-direction",
        along("vertical"),
      ),
    );
    for (const root of [across, down])
      expect(partCascaded(root, "touch-action")).toBe("none");
  });

  it("lays its track along the bar and the run up to the value inside it", () => {
    const { across, down } = sliders();
    const track = {
      across: slot(across, "slider-track"),
      down: slot(down, "slider-track"),
    };
    expect(partPx(track.across, "height")).toBe(
      px(
        drawn(
          "slider-track",
          "data-horizontal:h-1.5",
          "height",
          along("horizontal"),
        ),
      ),
    );
    expect(partCascaded(track.across, "width")).toBe(
      drawn(
        "slider-track",
        "data-horizontal:w-full",
        "width",
        along("horizontal"),
      ),
    );
    expect(partPx(track.down, "width")).toBe(
      px(
        drawn(
          "slider-track",
          "data-vertical:w-1.5",
          "width",
          along("vertical"),
        ),
      ),
    );
    expect(partCascaded(track.down, "height")).toBe(
      drawn(
        "slider-track",
        "data-vertical:h-full",
        "height",
        along("vertical"),
      ),
    );
    for (const [classes, property] of [
      ["bg-groove", "background-color"],
      ["shadow-groove", "--tw-shadow"],
      ["overflow-hidden", "overflow"],
    ])
      expect(partCascaded(track.across, property), classes).toBe(
        drawn("slider-track", classes, property),
      );
    const range = {
      across: slot(across, "slider-range"),
      down: slot(down, "slider-range"),
    };
    expect(partCascaded(range.across, "position")).toBe("absolute");
    expect(partCascaded(range.across, "height")).toBe("100%");
    expect(partCascaded(range.down, "width")).toBe("100%");
    expect(partCascaded(range.across, "background-color")).toBe(
      drawn("slider-range", "bg-primary", "background-color"),
    );
  });

  it("draws its thumb across the slot, a block with a line cut in it, which rises under the pointer, sinks held and is ringed from the keyboard", () => {
    sliders();
    const across = screen.getByRole("slider", { name: "Across" });
    const down = screen.getByRole("slider", { name: "Down" });
    const cut = { pseudo: "::before" } as const;
    for (const [thumb, orientation, width, height, wide, tall] of [
      [across, "horizontal", "w-2.5", "h-4.5", 2, 8],
      [down, "vertical", "data-vertical:w-4.5", "data-vertical:h-2.5", 8, 2],
    ] as const) {
      expect(partPx(thumb, "width"), orientation).toBe(
        px(drawn("slider-thumb", width, "width", along(orientation))),
      );
      expect(partPx(thumb, "height"), orientation).toBe(
        px(drawn("slider-thumb", height, "height", along(orientation))),
      );
      expect(partPx(thumb, "width", cut), orientation).toBe(wide);
      expect(partPx(thumb, "height", cut), orientation).toBe(tall);
    }
    expect(partCascaded(across, "background-color")).toBe(
      "var(--orz-slider-cap)",
    );
    expect(partCascaded(across, "--orz-slider-cap")).toBe("var(--orz-card)");
    for (const [looks, shadow] of [
      [{}, "raised"],
      [{ hover: true }, "raised-hover"],
      [{ hover: true, active: true }, "raised-held"],
    ] as const)
      expect(partCascaded(across, "--tw-shadow", looks), shadow).toBe(
        `var(--orz-shadow-${shadow})`,
      );
    expect(partCascaded(across, "outline-color", { focusVisible: true })).toBe(
      drawn("slider-thumb", "focus-visible:focus-ring", "outline-color", {
        focusVisible: true,
      }),
    );
    // Half a step past each edge takes a press under any pointer.
    expect(partCascaded(across, "inset", { pseudo: "::after" })).toBe(
      drawn("slider-thumb", "after:-inset-2", "inset", { pseudo: "::after" }),
    );
  });

  it("is faint as a whole while disabled", () => {
    render(
      <>
        <Slider aria-label="On" defaultValue={[40]} />
        <Slider aria-label="Off" defaultValue={[40]} disabled />
      </>,
    );
    const [on, off] = document.querySelectorAll('[data-slot="slider"]');
    if (!on || !off) throw new Error("no sliders");
    expect(off.hasAttribute("data-disabled")).toBe(true);
    expect(partCascaded(on, "opacity")).toBeUndefined();
    expect(partCascaded(off, "opacity")).toBe(
      drawn("slider", "data-disabled:opacity-50", "opacity", {
        attributes: { "data-disabled": "" },
      }),
    );
  });

  it("gives way to a caller's size, as media controls' upright volume sets its own", () => {
    render(
      <Slider
        aria-label="Volume"
        orientation="vertical"
        className="data-vertical:h-24 data-vertical:min-h-0"
        defaultValue={[40]}
      />,
    );
    const root = document.querySelector('[data-slot="slider"]') as Element;
    for (const property of ["height", "min-height"])
      expect(partDeclaration(root, property)?.layer, property).toBe(
        "utilities",
      );
    expect(partPx(root, "min-height")).toBe(0);
  });
});
