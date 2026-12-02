import { builtinThemes, schemesOf, type Theme } from "@orz/themes";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ThemeSwatch } from "../src/components/theme-menu.tsx";

const withSchemes = (count: number): Theme => {
  const theme = builtinThemes.find((t) => schemesOf(t).length === count);
  if (theme === undefined) throw new Error(`no theme with ${count} schemes`);
  return theme;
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
});
