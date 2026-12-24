import {
  builtinThemes,
  type Palette,
  schemesOf,
  type Theme,
} from "@orz/themes";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ThemeSwatch } from "../src/components/theme-menu.tsx";
import { drawn, partCascaded } from "./part-css.ts";

/** A theme with this many sides, their grounds in hex, the one form happy-dom reads back. */
const withSchemes = (count: number): Theme => {
  const theme = builtinThemes.find((t) => schemesOf(t).length === count);
  if (theme === undefined) throw new Error(`no theme with ${count} schemes`);
  const grounds = { light: "#f0f0f0", dark: "#101010" };
  return {
    ...theme,
    ...Object.fromEntries(
      schemesOf(theme).map((scheme) => {
        const side = theme[scheme] as Palette;
        const tokens = { ...side.tokens, background: grounds[scheme] };
        return [scheme, { ...side, tokens }];
      }),
    ),
  } as Theme;
};

/** The swatch's slices, each as the background it paints. */
function slices(theme: Theme): { root: HTMLElement; fills: string[] } {
  const { container } = render(<ThemeSwatch theme={theme} />);
  const root = container.firstElementChild as HTMLElement;
  return {
    root,
    fills: [...root.children].map(
      (slice) => (slice as HTMLElement).style.backgroundColor,
    ),
  };
}

describe("ThemeSwatch", () => {
  it("paints a slice for each scheme a theme has", () => {
    const both = slices(withSchemes(2));
    expect(both.fills).toHaveLength(2);
    expect(both.fills[0]).not.toBe(both.fills[1]);
    expect(slices(withSchemes(1)).fills).toHaveLength(1);
  });

  it("is hidden from a screen reader, which reads the theme's name instead", () => {
    expect(slices(withSchemes(2)).root.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  // Its look, read from its CSS (part-css.ts) and held to the classes it was written in; the
  // colours stay inline, above.
  it("draws 16px of two blocks side by side, round at the outer corners and ringed", () => {
    const { root } = slices(withSchemes(2));
    for (const [property, from] of [
      ["width", "size-4"],
      ["height", "size-4"],
      ["display", "flex"],
      ["gap", "gap-px"],
    ] as const)
      expect(partCascaded(root, property), property).toBe(
        drawn("theme-menu-swatch", from, property),
      );
    // Its size held in a row that narrows.
    expect(partCascaded(root, "flex-shrink")).toBe("0");
    const [slice, last] = [...root.children] as HTMLElement[];
    if (slice === undefined || last === undefined) throw new Error("no slice");
    for (const [property, from] of [
      ["flex-grow", "flex-1"],
      ["align-items", "items-end"],
      ["justify-content", "justify-center"],
      ["--tw-inset-ring-color", "inset-ring-tone-3"],
      // What a contrast theme would paint away is what the swatch is there to show.
      ["forced-color-adjust", "forced-color-adjust-none"],
    ] as const)
      expect(partCascaded(slice, property), property).toBe(
        drawn("theme-menu-swatch-scheme", from, property),
      );
    const corner = drawn(
      "theme-menu-swatch-scheme",
      "rounded-chip",
      "border-radius",
    );
    const corners = (el: Element) =>
      ["top-left", "top-right", "bottom-right", "bottom-left"].map(
        (at) => partCascaded(el, `border-${at}-radius`) === corner,
      );
    expect(corners(slice)).toEqual([true, false, false, true]);
    expect(corners(last)).toEqual([false, true, true, false]);
    const dot = slice.firstElementChild;
    if (dot === null) throw new Error("no dot");
    for (const [property, from] of [
      ["width", "size-1"],
      ["height", "size-1"],
      ["margin-bottom", "mb-[3px]"],
      ["border-top-left-radius", "rounded-full"],
    ] as const)
      expect(partCascaded(dot, property), property).toBe(
        drawn("theme-menu-swatch-dot", from, property),
      );
  });
});
