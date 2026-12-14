import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sparkline } from "../src/sparkline.tsx";

type Day = { start: number; end: number; partial?: boolean; n: number | null };

const days = (counts: (number | null)[]): Day[] =>
  counts.map((n, i) => ({
    start: i * 86_400_000,
    end: (i + 1) * 86_400_000,
    n,
    ...(i === counts.length - 1 && { partial: true }),
  }));

/** The points of a path's `d`, as [x, y]. */
const points = (d: string | null | undefined) =>
  [...(d ?? "").matchAll(/[ML]([\d.-]+),([\d.-]+)/g)].map((match) => [
    Number(match[1]),
    Number(match[2]),
  ]);

describe("Sparkline", () => {
  it("is an image named by its label", () => {
    const { container } = render(
      <Sparkline
        aria-label="Sign-ins a day"
        data={days([1, 2, 3])}
        value="n"
      />,
    );
    const root = container.querySelector("[data-slot=sparkline]");
    expect(root?.getAttribute("role")).toBe("img");
    expect(root?.getAttribute("aria-label")).toBe("Sign-ins a day");
  });

  it("runs a line from its least value at the foot to its most at the top", () => {
    const { container } = render(
      <Sparkline aria-label="Sign-ins" data={days([4, 8, 6, 5])} value="n" />,
    );
    const solid = container.querySelector("path");
    const ys = points(solid?.getAttribute("d")).map(([, y]) => y);
    expect(Math.max(...ys)).toBe(100);
    expect(Math.min(...ys)).toBe(0);
  });

  it("dashes the stretch into a row still counting, and ends in a dot", () => {
    const { container } = render(
      <Sparkline aria-label="Sign-ins" data={days([4, 8, 6, 5])} value="n" />,
    );
    const [solid, dashed] = [...container.querySelectorAll("path")];
    expect(points(solid?.getAttribute("d"))).toHaveLength(4);
    expect(dashed?.getAttribute("class")).toContain("dasharray");
    expect(points(dashed?.getAttribute("d"))).toHaveLength(2);
    const dot = container.querySelector<HTMLElement>("span.rounded-full");
    expect(dot?.style.left).toBe("100%");
  });

  it("breaks the line where a value is not known", () => {
    const { container } = render(
      <Sparkline
        aria-label="Sign-ins"
        data={days([4, 8, null, 6, 5]).map((day) => ({
          ...day,
          partial: false,
        }))}
        value="n"
      />,
    );
    const d = container.querySelector("path")?.getAttribute("d") ?? "";
    // Each stretch is drawn on its own: none runs through the gap.
    const xs = points(d).map(([x]) => x);
    expect(xs).not.toContain(50);
    expect(d.match(/M/g)).toHaveLength(2);
  });

  it("draws bars from 0, a value not known as none and one still counting outlined", () => {
    const { container } = render(
      <Sparkline
        aria-label="Sign-ins"
        data={days([0, 4, null, 8])}
        value="n"
        mark="bar"
      />,
    );
    const bars = [
      ...container.querySelectorAll<HTMLElement>(
        "[data-slot=sparkline] span span",
      ),
    ];
    expect(bars.map((bar) => bar.style.height)).toEqual([
      "1px",
      "50%",
      "0px",
      "100%",
    ]);
    expect(bars[2]?.getAttribute("class")).not.toContain("bg-(--series)");
    expect(bars[3]?.dataset.partial).toBe("true");
    expect(bars[3]?.getAttribute("class")).toContain("border-(--series)");
  });

  it("draws in the series colour asked for", () => {
    const { container } = render(
      <Sparkline
        aria-label="Sign-ins"
        data={days([1, 2])}
        value="n"
        color={3}
      />,
    );
    expect(
      container
        .querySelector<HTMLElement>("[data-slot=sparkline]")
        ?.style.getPropertyValue("--series"),
    ).toBe("var(--chart-3)");
  });
});
