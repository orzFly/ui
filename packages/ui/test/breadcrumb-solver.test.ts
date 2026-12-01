import { describe, expect, it } from "vitest";
import {
  type BreadcrumbPart,
  solveBreadcrumb,
} from "../src/components/breadcrumb/solve.ts";

const level = (
  id: string,
  width: number,
  separatorWidth = 20,
  narrowest?: number,
): BreadcrumbPart => ({ id, width, separatorWidth, narrowest });

/**
 * Project 80, Docs 60, Guides 70, Setup 50 (no separator), each with a
 * separator of 20 but the last: 260 in all, the … 30.
 */
const path = (narrowest?: number) => [
  level("project", 80),
  level("docs", 60),
  level("guides", 70),
  level("setup", 50, 0, narrowest),
];

const solve = (available: number, parts: BreadcrumbPart[] = path()) =>
  solveBreadcrumb({ available, triggerWidth: 30, parts });

describe("solveBreadcrumb", () => {
  it("keeps every level on the bar, with no …, when they fit", () => {
    const layout = solve(260);
    expect(Object.values(layout.views)).toEqual(["bar", "bar", "bar", "bar"]);
    expect(layout.overflow).toEqual([]);
    expect(layout.at).toBeNull();
    expect(layout.breaks).toEqual([]);
  });

  it("folds from the second level on, the last one folded keeping its separator", () => {
    // Docs folds: 80 + 30 + 20 + 70 + 50 = 250.
    const second = solve(259);
    expect(second.views).toEqual({
      project: "bar",
      docs: "separator",
      guides: "bar",
      setup: "bar",
    });
    expect(second.overflow).toEqual(["docs"]);
    expect(second.at).toBe("docs");
    expect(solve(250).views.docs).toBe("separator");
    // Guides too: 80 + 30 + 20 + 50 = 180.
    const third = solve(249);
    expect(third.views).toEqual({
      project: "bar",
      docs: "overflow",
      guides: "separator",
      setup: "bar",
    });
    expect(third.overflow).toEqual(["docs", "guides"]);
    expect(third.at).toBe("docs");
  });

  it("folds the first level once the first, the … and the last do not fit", () => {
    expect(solve(180).views.project).toBe("bar");
    // The first goes too: 30 + 20 + 50 = 100.
    const all = solve(179);
    expect(all.views).toEqual({
      project: "overflow",
      docs: "overflow",
      guides: "separator",
      setup: "bar",
    });
    expect(all.overflow).toEqual(["project", "docs", "guides"]);
    expect(all.at).toBe("project");
    // The last level never folds.
    expect(solve(10).views.setup).toBe("bar");
  });

  it("cuts the last level's name short once everything else has folded", () => {
    const parts = path(25);
    expect(solve(100, parts).views.setup).toBe("bar");
    // 30 + 20 + 25 = 75.
    const cut = solve(99, parts);
    expect(cut.views.setup).toBe("cut");
    expect(cut.views.guides).toBe("separator");
    expect(solve(10, parts).views.setup).toBe("cut");
  });

  it("never cuts a last level that has no narrower form", () => {
    expect(solve(99).views.setup).toBe("bar");
    expect(solve(99, path(50)).views.setup).toBe("bar");
    expect(solve(99, path(60)).views.setup).toBe("bar");
  });

  it("shows no … for a single level", () => {
    const one = [level("setup", 50, 20, 25)];
    expect(solve(50, one).views).toEqual({ setup: "bar" });
    const cut = solve(40, one);
    expect(cut.views).toEqual({ setup: "cut" });
    expect(cut.at).toBeNull();
    expect(cut.overflow).toEqual([]);
    expect(solve(10, [level("setup", 50)]).views).toEqual({ setup: "bar" });
  });

  it("folds the first level of two into the …, its separator staying", () => {
    const two = [level("project", 80), level("setup", 50, 0)];
    expect(solve(130, two).views.project).toBe("bar");
    expect(solve(129, two).views).toEqual({
      project: "separator",
      setup: "bar",
    });
  });

  it("gives one layout for a width, narrowing or widening", () => {
    const parts = path(25);
    const down = new Map<number, string>();
    for (let width = 300; width >= 0; width--) {
      down.set(width, JSON.stringify(solve(width, parts)));
    }
    for (let width = 0; width <= 300; width++) {
      expect(JSON.stringify(solve(width, parts))).toBe(down.get(width));
    }
  });

  it("counts the gaps between what stands on the bar", () => {
    const layout = solveBreadcrumb({
      available: 0,
      triggerWidth: 30,
      parts: path(),
      gap: 4,
    });
    // Four levels, three gaps.
    expect(layout.full).toBe(272);
    // The …, the separator of Guides and Setup, two gaps.
    expect(layout.least).toBe(108);
  });

  it("measures the full width and the least before the last level gives way", () => {
    const layout = solve(1000, path(25));
    expect(layout.full).toBe(260);
    // The …, Guides's separator and Setup in full.
    expect(layout.least).toBe(100);
    const one = solve(1000, [level("setup", 50, 0, 25)]);
    expect(one.least).toBe(50);
    expect(one.full).toBe(50);
  });

  it("lays nothing out at no width", () => {
    const layout = solve(0);
    expect(Object.values(layout.views)).toEqual(["bar", "bar", "bar", "bar"]);
    expect(layout.at).toBeNull();
  });
});
