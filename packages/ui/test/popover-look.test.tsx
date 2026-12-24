import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SheetFormContext } from "../src/components/menu-sheet/form.ts";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

// A popover is one element in two forms: floating beside its trigger, or, under a FilterMenu
// opening on a phone, that menu's sheet (`data-form="sheet"`). Each form draws its own look and
// none of the other's: the floating zoom, slide and origin never reach the sheet, whatever a
// theme sets their tokens to, and the sheet's sizes are inline, so the width a caller gives the
// floating surface never narrows a sheet.

type Side = "top" | "right" | "bottom" | "left";

function open(sheet: boolean, side: Side = "bottom") {
  render(
    <Popover open>
      <PopoverTrigger>Labels</PopoverTrigger>
      <SheetFormContext.Provider value={sheet}>
        <PopoverContent
          side={side}
          avoidCollisions={false}
          className="w-48"
          style={{ minHeight: "10rem" }}
        >
          bug
        </PopoverContent>
      </SheetFormContext.Provider>
    </Popover>,
  );
  const surface = document.querySelector<HTMLElement>(
    "[data-slot=popover-content]",
  );
  if (!surface) throw new Error("no popover-content");
  expect(readPart(surface, "popover-content")).not.toBeNull();
  expect(surface.getAttribute("data-state")).toBe("open");
  expect(surface.getAttribute("data-side")).toBe(side);
  return surface;
}

/** Orz's CSS alone, without the caller's `w-48`. */
const OWN = { utilities: false } as const;

describe("a popover floating beside its trigger", () => {
  it("draws the floating look, at the caller's width", () => {
    const surface = open(false, "right");
    expect(surface.hasAttribute("data-form")).toBe(false);
    expect(surface.style.width).toBe("");
    expect(surface.style.minHeight).toBe("10rem");
    for (const [property, classes] of [
      ["padding-top", "p-lip"],
      ["border-radius", "rounded-overlay"],
      ["--tw-shadow", "shadow-overlay"],
      ["z-index", "z-50"],
      ["overflow-y", "overflow-y-auto"],
      ["width", "w-72"],
    ] as const)
      expect(partCascaded(surface, property, OWN), property).toBe(
        drawn("popover-content", classes, property),
      );
    // The width it is given wins over its own.
    expect(partDeclaration(surface, "width")?.layer).toBe("utilities");
    expect(partCascaded(surface, "width")).toBe(
      drawn("popover-content", "w-48", "width"),
    );
    // It grows out of its trigger, from the side it opened on.
    expect(partCascaded(surface, "--tw-enter-scale", OWN)).toBe(
      drawn(
        "popover-content",
        "data-open:zoom-in-(--orz-overlay-zoom)",
        "--tw-enter-scale",
        { attributes: { "data-state": "open" } },
      ),
    );
    expect(partCascaded(surface, "--tw-enter-translate-x", OWN)).toBe(
      drawn(
        "popover-content",
        "data-[side=right]:slide-in-from-left-overlay",
        "--tw-enter-translate-x",
        { attributes: { "data-side": "right" } },
      ),
    );
    expect(partCascaded(surface, "transform-origin", OWN)).toBe(
      "var(--radix-popover-content-transform-origin, center)",
    );
    expect(partCascaded(surface, "--orz-background", OWN)).toBe(
      "var(--orz-popover)",
    );
  });
});

describe("a popover drawn as a FilterMenu's sheet", () => {
  it("takes the sheet's own sizes inline, before the caller's own style", () => {
    const surface = open(true);
    expect(surface.getAttribute("data-form")).toBe("sheet");
    expect(surface.style.width).toBe("100%");
    expect(surface.style.maxWidth).toBe("none");
    expect(surface.style.height).toBe("auto");
    expect(surface.style.maxHeight).toContain("--orz-menu-sheet-room");
    expect(surface.style.minHeight).toBe("10rem");
  });

  it("draws the sheet's look, and none of the floating one", () => {
    const surface = open(true, "right");
    for (const [property, classes] of [
      ["padding-top", "p-0"],
      // It stands on the screen's edge: only its upper corners are round.
      ["border-top-left-radius", "rounded-t-overlay"],
      ["border-top-width", "border-0"],
      ["display", "flex"],
      ["flex-direction", "flex-col"],
      ["z-index", "z-50"],
      ["overflow", "overflow-hidden"],
    ] as const)
      expect(partCascaded(surface, property, OWN), property).toBe(
        drawn("popover-content", classes, property),
      );
    for (const property of [
      "border-bottom-left-radius",
      "--tw-enter-scale",
      "--tw-enter-translate-x",
      "transform-origin",
      "overflow-y",
      "width",
    ])
      expect(partDeclaration(surface, property, OWN), property).toBeUndefined();
    // It slides up from the bottom edge, as a sheet does.
    expect(partCascaded(surface, "--tw-enter-translate-y", OWN)).toBe(
      drawn(
        "popover-content",
        "data-open:slide-in-from-bottom-sheet",
        "--tw-enter-translate-y",
        { attributes: { "data-state": "open" } },
      ),
    );
    expect(partCascaded(surface, "--orz-background", OWN)).toBe(
      "var(--orz-popover)",
    );
  });
});
