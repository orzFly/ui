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
  it("draws a 16px disc, edged, turned 45° so its slices part on the diagonal", () => {
    const { root } = slices(withSchemes(2));
    for (const [property, from] of [
      ["width", "size-4"],
      ["height", "size-4"],
      ["rotate", "-rotate-45"],
      ["border-top-left-radius", "rounded-full"],
      ["border-top-width", "border"],
      ["overflow", "overflow-hidden"],
      ["display", "flex"],
    ] as const)
      expect(partCascaded(root, property), property).toBe(
        drawn("theme-menu-swatch", from, property),
      );
    // Its size held in a row that narrows.
    expect(partCascaded(root, "flex-shrink")).toBe("0");
    const [slice] = [...root.children] as HTMLElement[];
    if (slice === undefined) throw new Error("no slice");
    for (const [property, from] of [
      ["flex-grow", "flex-1"],
      ["align-items", "items-end"],
      ["justify-content", "justify-center"],
    ] as const)
      expect(partCascaded(slice, property), property).toBe(
        drawn("theme-menu-swatch-scheme", from, property),
      );
    const dot = slice.firstElementChild;
    if (dot === null) throw new Error("no dot");
    for (const [property, from] of [
      ["width", "size-1"],
      ["height", "size-1"],
      ["margin-bottom", "mb-0.5"],
      ["border-top-left-radius", "rounded-full"],
    ] as const)
      expect(partCascaded(dot, property), property).toBe(
        drawn("theme-menu-swatch-dot", from, property),
      );
  });
});
