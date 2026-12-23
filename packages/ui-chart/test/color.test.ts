import { tagInk } from "@orz/ui/lib/tag-color";
import { afterEach, describe, expect, it, vi } from "vitest";
import { seriesColor, seriesColors } from "../src/lib/color.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("seriesColor", () => {
  it("draws 1 to 5 in the theme's series colours", () => {
    for (const n of [1, 2, 3, 4, 5] as const) {
      expect(seriesColor(n, 0)).toBe(`var(--orz-chart-${n})`);
    }
  });

  it("draws a tag colour's name, or any colour, as a tag of it is drawn", () => {
    expect(seriesColor("red", 0)).toBe(tagInk("red"));
    expect(seriesColor("#3b82f6", 0)).toBe(tagInk("#3b82f6"));
    expect(seriesColor("oklch(0.7 0.15 150)", 0)).toBe(
      tagInk("oklch(0.7 0.15 150)"),
    );
  });

  it("draws a series with no colour, or one that does not parse, by its place", () => {
    expect(seriesColor(undefined, 0)).toBe("var(--orz-chart-1)");
    expect(seriesColor(undefined, 4)).toBe("var(--orz-chart-5)");
    expect(seriesColor("not a colour", 2)).toBe("var(--orz-chart-3)");
  });

  it("repeats the five past the fifth", () => {
    expect(seriesColor(undefined, 5)).toBe("var(--orz-chart-1)");
    expect(seriesColor(undefined, 7)).toBe("var(--orz-chart-3)");
  });
});

describe("seriesColors", () => {
  const named = (labels: string[]) => labels.map((label) => ({ label }));

  it("says once that a sixth series with no colour repeats one", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const series = named(["A", "B", "C", "D", "E", "Sixth"]);
    expect(seriesColors(series)).toEqual([
      "var(--orz-chart-1)",
      "var(--orz-chart-2)",
      "var(--orz-chart-3)",
      "var(--orz-chart-4)",
      "var(--orz-chart-5)",
      "var(--orz-chart-1)",
    ]);
    seriesColors(series);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]?.[0]).toContain('"Sixth"');
  });

  it("says nothing when every series past the fifth has a colour", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    seriesColors([
      ...named(["A", "B", "C", "D", "E"]),
      { label: "Ready", color: "teal" },
    ]);
    expect(error).not.toHaveBeenCalled();
  });

  it("says nothing in a production build", () => {
    vi.stubEnv("NODE_ENV", "production");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    seriesColors(named(["A", "B", "C", "D", "E", "In production"]));
    expect(error).not.toHaveBeenCalled();
  });
});
