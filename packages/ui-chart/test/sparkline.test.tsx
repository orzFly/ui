import { Button } from "@orz/ui/components/button";
import { NavList, NavListItem, NavListLink } from "@orz/ui/components/nav-list";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { partCascaded } from "../../ui/test/part-css.ts";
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

  // Each of these sizes any svg in it as an icon.
  it("fills its box in a control or a row that sizes its icons", () => {
    const line = (
      <Sparkline aria-label="Sign-ins" data={days([4, 8, 6, 5])} value="n" />
    );
    const { container } = render(
      <>
        <Button>{line}</Button>
        <Button size="xs">{line}</Button>
        <NavList aria-label="Places">
          <NavListItem>
            <NavListLink href="#a">{line}</NavListLink>
          </NavListItem>
        </NavList>
        <SegmentedControl defaultValue="a" aria-label="Range">
          <SegmentedControlItem value="a">{line}</SegmentedControlItem>
        </SegmentedControl>
      </>,
    );
    const plots = [...container.querySelectorAll("svg.orz-sparkline-plot")];
    expect(plots).toHaveLength(4);
    for (const plot of plots)
      expect([
        partCascaded(plot, "width"),
        partCascaded(plot, "height"),
      ]).toEqual(["100%", "100%"]);
  });

  it("dashes the stretch into a row still counting, and ends in a dot", () => {
    const { container } = render(
      <Sparkline aria-label="Sign-ins" data={days([4, 8, 6, 5])} value="n" />,
    );
    const [solid, dashed] = [...container.querySelectorAll("path")];
    expect(points(solid?.getAttribute("d"))).toHaveLength(4);
    expect(partCascaded(solid as Element, "stroke-dasharray")).toBeUndefined();
    expect(partCascaded(solid as Element, "stroke-linecap")).toBe("round");
    expect(partCascaded(dashed as Element, "stroke-dasharray")).toBe("2 2");
    expect(partCascaded(dashed as Element, "stroke-linecap")).toBeUndefined();
    expect(points(dashed?.getAttribute("d"))).toHaveLength(2);
    const dot = container.querySelector<HTMLElement>(".orz-sparkline-dot");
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
    const edge = (bar?: Element) => partCascaded(bar as Element, "border");
    expect(edge(bars[1])).toBeUndefined();
    expect(partCascaded(bars[1] as Element, "background-color")).toBe(
      "var(--orz-series, var(--orz-chart-1))",
    );
    expect(edge(bars[3])).toBe(
      "1px solid var(--orz-series, var(--orz-chart-1))",
    );
    expect(
      partCascaded(bars[3] as Element, "background-color"),
    ).toBeUndefined();
  });

  it("draws nothing for a value not known in a row still counting, not its outline's edge", () => {
    const { container } = render(
      <Sparkline
        aria-label="Sign-ins"
        data={days([4, null])}
        value="n"
        mark="bar"
      />,
    );
    const last = container.querySelector(".orz-sparkline-bar:last-child");
    expect(partCascaded(last as Element, "border")).toBeUndefined();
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
        ?.style.getPropertyValue("--orz-series"),
    ).toBe("var(--orz-chart-3)");
  });
});
