import { TimestampProvider } from "@orz/ui/components/timestamp";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { Bar, ComposedChart, XAxis, YAxis } from "recharts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { drawn, partCascaded } from "../../ui/test/part-css.ts";
import { readPart } from "../src/names.ts";
import {
  TimeChart,
  type TimeChartBand,
  type TimeChartProps,
  type TimeChartRow,
  type TimeChartSeries,
} from "../src/time-chart.tsx";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const TODAY = Date.parse("2026-12-01T00:00:00Z");
const NOW = Date.parse("2026-12-01T13:50:00Z");
const COUNTS = [9, 11, 10, 4, 3, 12, 13, 11, 12, 10, 3, 2, 12, 7];

type Day = TimeChartRow & {
  signIns: number | null;
  other?: number | null;
  third?: number | null;
};

const days = (counts: (number | null)[] = COUNTS): Day[] =>
  counts.map((signIns, i) => {
    const start = TODAY - (counts.length - 1 - i) * DAY;
    return {
      start,
      end: start + DAY,
      signIns,
      other: signIns === null ? null : signIns + 1,
      third: 2,
      ...(i === counts.length - 1 && { partial: true }),
    };
  });

const SIGN_INS = [{ key: "signIns" as const, label: "Sign-ins" }];

afterEach(() => {
  vi.restoreAllMocks();
});

function inUtc(children: ReactNode) {
  return (
    <TimestampProvider locale="en-US" timeZone="UTC" now={NOW}>
      {children}
    </TimestampProvider>
  );
}

/** Draws a chart of the given props and waits for recharts to have measured and drawn it. */
async function draw(
  props: Partial<TimeChartProps<Day>> = {},
  wrap: (chart: ReactNode) => ReactNode = (chart) => chart,
) {
  const result = render(
    inUtc(
      wrap(
        <TimeChart<Day>
          aria-label="Sign-ins a day"
          data={days()}
          series={SIGN_INS}
          {...(props as object)}
        />,
      ),
    ),
  );
  await waitFor(() =>
    expect(result.container.querySelector(".recharts-surface")).not.toBeNull(),
  );
  // The plot's geometry comes back up in an effect, then the parts drawn on it.
  await waitFor(() =>
    expect(
      result.container.querySelectorAll("[data-slot=chart-plot] text").length,
    ).toBeGreaterThan(0),
  );
  return result;
}

const plot = (container: HTMLElement, nth = 0) =>
  container.querySelectorAll<HTMLElement>("[data-slot=chart-plot]")[
    nth
  ] as HTMLElement;
const surface = (container: HTMLElement, nth = 0) =>
  container.querySelectorAll<SVGSVGElement>(".recharts-surface")[
    nth
  ] as SVGSVGElement;
const readout = (container: HTMLElement) =>
  container.querySelector("[data-slot=chart-readout]");
const live = (container: HTMLElement) =>
  container.querySelector("[aria-live=polite]")?.textContent;

/** The x of bucket `i` of `count`, in the plot element's px, as recharts lays them out here. */
function bucketX(container: HTMLElement, i: number, count = COUNTS.length) {
  const lines = container.querySelectorAll("[data-slot=chart-plot] line");
  const left = Number(lines[0]?.getAttribute("x1"));
  const right = Number(lines[0]?.getAttribute("x2"));
  return left + ((i + 0.5) * (right - left)) / count;
}

function point(
  container: HTMLElement,
  i: number,
  pointerType = "mouse",
  nth = 0,
) {
  fireEvent.pointerMove(plot(container, nth), {
    pointerType,
    clientX: bucketX(container, i),
    clientY: 70,
  });
}

/** Sets the plot `top` px down the page, which happy-dom lays out at the window's own top. */
function lower(container: HTMLElement, top: number) {
  const { x, width, height } = plot(container).getBoundingClientRect();
  vi.spyOn(plot(container), "getBoundingClientRect").mockReturnValue(
    new DOMRect(x, top, width, height),
  );
}

function tap(container: HTMLElement, i: number, clientY = 70) {
  const target = plot(container);
  const at = {
    pointerType: "touch",
    clientX: bucketX(container, i),
    clientY,
  };
  fireEvent.pointerDown(target, at);
  fireEvent.pointerUp(target, at);
}

const SERIES = "var(--orz-series, var(--orz-chart-1))";
const SURFACE = "var(--orz-chart-surface, var(--orz-background))";
const clip = (bar?: Element) => partCascaded(bar as Element, "clip-path");

const bars = (container: HTMLElement) =>
  [
    ...container.querySelectorAll(".recharts-bar-rectangle rect"),
  ] as SVGRectElement[];

describe("recharts under happy-dom", () => {
  // The charts' drawing is tested here only if recharts draws in happy-dom once given a size.
  it("draws a bar a row once its box has a size", async () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ i, n: i + 1 }));
    const { container } = render(
      <div style={{ width: 400, height: 160 }}>
        <ComposedChart
          responsive
          style={{ width: "100%", height: "100%" }}
          data={rows}
        >
          <XAxis dataKey="i" />
          <YAxis />
          <Bar dataKey="n" isAnimationActive={false} />
        </ComposedChart>
      </div>,
    );
    await waitFor(() =>
      expect(
        container.querySelectorAll(".recharts-bar-rectangle"),
      ).toHaveLength(14),
    );
    // Laid out across the box, the tallest bar the tallest.
    const shapes = [
      ...container.querySelectorAll(".recharts-bar-rectangle path"),
    ].map((path) => path.getAttribute("d") ?? "");
    expect(new Set(shapes).size).toBe(14);
  });
});

describe("TimeChart", () => {
  it("is a named group whose SVG is an image, not recharts' application", async () => {
    const { container } = await draw();
    const root = container.querySelector("[data-slot=time-chart]");
    expect(root?.getAttribute("role")).toBe("group");
    expect(root?.getAttribute("aria-label")).toBe("Sign-ins a day");
    const svg = surface(container);
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toBe("Sign-ins a day");
    expect(svg.getAttribute("tabindex")).toBe("0");
    const described = svg.getAttribute("aria-describedby");
    expect(
      container.querySelector(`#${described}`)?.getAttribute("aria-live"),
    ).toBe("polite");
    // No tooltip of recharts' own.
    expect(container.querySelector(".recharts-tooltip-wrapper")).toBeNull();
  });

  it("draws a bar a bucket, as wide as the rule gives and centred in it", async () => {
    const { container } = await draw();
    const drawn = bars(container);
    expect(drawn).toHaveLength(14);
    const band = bucketX(container, 1) - bucketX(container, 0);
    const width = Number(drawn[0]?.getAttribute("width"));
    expect(width).toBeCloseTo(
      Math.min(40, band - 2, Math.max(band * 0.62, 24)),
    );
    const middle = Number(drawn[0]?.getAttribute("x")) + width / 2;
    expect(middle).toBeCloseTo(bucketX(container, 0));
  });

  it("draws 0 as a 2px stub and a value not known as nothing", async () => {
    const counts: (number | null)[] = [...COUNTS];
    counts[3] = 0;
    counts[5] = null;
    const { container } = await draw({ data: days(counts) });
    const drawn = bars(container);
    expect(drawn).toHaveLength(13);
    const stub = drawn[3];
    expect(stub?.getAttribute("height")).toBe("2");
    // The bars after the gap stay in their buckets.
    const sixth =
      Number(drawn[5]?.getAttribute("x")) +
      Number(drawn[5]?.getAttribute("width")) / 2;
    expect(sixth).toBeCloseTo(bucketX(container, 6));
  });

  it("outlines and hatches a bucket still counting", async () => {
    const { container } = await draw();
    const last = bars(container).at(-1);
    expect(last?.getAttribute("fill")).toMatch(/^url\(#.+-hatch-0\)$/);
    expect(partCascaded(last as Element, "stroke")).toBe(SERIES);
    // Its hatch is an attribute, which any `fill` of the look's would beat.
    expect(partCascaded(last as Element, "fill")).toBeUndefined();
    const whole = bars(container)[0] as Element;
    expect(partCascaded(whole, "fill")).toBe(SERIES);
    expect(partCascaded(whole, "stroke")).toBeUndefined();
    const id = /url\(#(.+)\)/.exec(last?.getAttribute("fill") ?? "")?.[1];
    expect(container.querySelector(`pattern[id="${id}"]`)).not.toBeNull();
  });

  it("gives a bar its colour in --orz-series, a chart colour or a tag's", async () => {
    const { container } = await draw({
      series: [{ key: "signIns", label: "Sign-ins", color: "red" }],
    });
    expect(bars(container)[0]?.getAttribute("style")).toContain(
      "--orz-series: var(--orz-tag-red)",
    );
  });

  it("stacks bars in the series' order, the top segment alone rounded, a gap below each on another", async () => {
    const { container } = await draw({
      series: [
        { key: "signIns", label: "Sign-ins" },
        { key: "other", label: "Other" },
      ],
      stack: true,
    });
    const drawn = bars(container);
    expect(drawn).toHaveLength(28);
    const lower = drawn[0];
    const upper = drawn[14];
    // The lower segment's top meets the upper's bottom.
    expect(
      Number(upper?.getAttribute("y")) + Number(upper?.getAttribute("height")),
    ).toBeCloseTo(Number(lower?.getAttribute("y")));
    expect(clip(lower)).toBe("none");
    expect(clip(upper)).toBe(
      "inset(0 0 2px 0 round var(--orz-bar-corner) var(--orz-bar-corner) 0 0)",
    );
  });

  it("cuts a segment by its place, its sign and whether it still counts", async () => {
    const start = TODAY - 3 * DAY;
    const { container } = await draw({
      data: [
        [4, 3, 2],
        [4, -3, null],
        [4, 3, 2],
        [-4, null, null],
      ].map(([signIns = null, other = null, third = null], i) => ({
        start: start + i * DAY,
        end: start + (i + 1) * DAY,
        signIns,
        other,
        third,
        partial: i > 1,
      })),
      series: [
        { key: "signIns", label: "Sign-ins" },
        { key: "other", label: "Other" },
        { key: "third", label: "Third" },
      ],
      stack: true,
    });
    const up = "round var(--orz-bar-corner) var(--orz-bar-corner) 0 0)";
    const down = "round 0 0 var(--orz-bar-corner) var(--orz-bar-corner))";
    expect(bars(container).map(clip)).toEqual([
      // The bottom segments, a day each: only the last stands alone, below 0.
      "none",
      "none",
      "none",
      `inset(-1px ${down}`,
      // The middle ones, the second below 0.
      "inset(0 0 2px)",
      `inset(0 ${down}`,
      "inset(-1px -1px 1.25px)",
      // The tops.
      `inset(0 0 2px 0 ${up}`,
      `inset(-1px -1px 1.25px -1px ${up}`,
    ]);
  });

  it("joins a line's samples, broken where a value is not known", async () => {
    const counts: (number | null)[] = [...COUNTS];
    counts[5] = null;
    const { container } = await draw({
      data: days(counts),
      series: [{ key: "signIns", label: "Sign-ins", mark: "line" }],
    });
    const lines = [
      ...container.querySelectorAll(".recharts-zIndex-layer_400 path"),
    ];
    // Before the gap, after it to the last full day, and the dashed stretch into today.
    expect(lines).toHaveLength(3);
    expect(lines.map((line) => partCascaded(line, "stroke-dasharray"))).toEqual(
      [undefined, undefined, "3 3"],
    );
    expect(lines[0]?.getAttribute("d")?.split("L")).toHaveLength(5);
  });

  it("holds a step line's values across their buckets, the first and last whole", async () => {
    const { container } = await draw({
      data: days().map((day) => ({ ...day, partial: false })),
      series: [
        { key: "signIns", label: "Sign-ins", mark: "line", curve: "step" },
      ],
    });
    const d = container
      .querySelector(".recharts-zIndex-layer_400 path")
      ?.getAttribute("d");
    const xs = (d ?? "")
      .slice(1)
      .split("L")
      .map((pair) => Number(pair.split(",")[0]));
    const lines = container.querySelectorAll("[data-slot=chart-plot] line");
    expect(xs[0]).toBeCloseTo(Number(lines[0]?.getAttribute("x1")));
    expect(xs.at(-1)).toBeCloseTo(Number(lines[0]?.getAttribute("x2")));
  });

  it("draws a lone area faint under its line, and stacked areas opaque in the surface's gaps", async () => {
    const single = await draw({
      series: [{ key: "signIns", label: "Sign-ins", mark: "area" }],
    });
    const faint = [...single.container.querySelectorAll(".orz-chart-area")].map(
      (area) => Number(partCascaded(area, "fill-opacity")),
    );
    // The stretch into today, still counting, at half.
    expect(faint).toEqual([0.14, 0.07]);
    single.unmount();
    const { container } = await draw({
      series: [
        { key: "signIns", label: "Sign-ins", mark: "area", curve: "step" },
        { key: "other", label: "Other", mark: "area", curve: "step" },
      ],
      stack: true,
    });
    const areas = [
      ...container.querySelectorAll(".recharts-zIndex-layer_100 path"),
    ];
    expect(
      areas.map((area) => [
        partCascaded(area, "fill-opacity"),
        partCascaded(area, "stroke"),
        partCascaded(area, "opacity"),
      ]),
    ).toEqual([
      ["1", SURFACE, "var(--orz-chart-strength, 1)"],
      ["1", SURFACE, ".5"],
      ["1", SURFACE, "var(--orz-chart-strength, 1)"],
      ["1", SURFACE, ".5"],
    ]);
    // Drawn top first, so the lower's edge parts the two.
    expect(
      areas[0]?.parentElement?.parentElement?.getAttribute("style"),
    ).toContain("--orz-chart-2");
  });

  describe("min", () => {
    const LARGE = COUNTS.map((count) => 1000 + count * 10);
    const line = (
      ...others: TimeChartSeries<Day>[]
    ): TimeChartSeries<Day>[] => [
      { key: "signIns", label: "Sign-ins", mark: "line" },
      ...others,
    ];
    /** The value axis's labels, from its foot up. */
    const axis = (container: HTMLElement) =>
      [...container.querySelectorAll("[data-slot=chart-plot] text")]
        .filter((text) => text.getAttribute("dy") === "0.35em")
        .map((text) => text.textContent);

    it("starts at 0 by default, and with auto at the gridline under the lowest value", async () => {
      const from0 = await draw({ data: days(LARGE), series: line() });
      expect(axis(from0.container)).toEqual(["0", "500", "1,000", "1,500"]);
      from0.unmount();
      const { container } = await draw({
        data: days(LARGE),
        series: line(),
        min: "auto",
      });
      expect(axis(container)).toEqual(["1,000", "1,050", "1,100", "1,150"]);
      // The seam is 0's alone.
      expect(
        container.querySelector(".orz-chart-grid-line[data-zero]"),
      ).toBeNull();
      // The table says what it said.
      expect(
        container.querySelector("[data-slot=chart-table] tbody td")
          ?.textContent,
      ).toBe("1,090");
    });

    it("leaves a value not known out of where auto starts", async () => {
      const { container } = await draw({
        data: days([null, ...LARGE.slice(1)]),
        series: line(),
        min: "auto",
      });
      expect(axis(container)[0]).toBe("1,000");
    });

    it.each(["bar", "area"] as const)(
      "keeps auto at 0 where a series is a %s, read by its height",
      async (mark) => {
        const { container } = await draw({
          data: days(LARGE),
          series: line({ key: "other", label: "Other", mark }),
          min: "auto",
        });
        expect(axis(container)[0]).toBe("0");
      },
    );

    it("starts at a number as it is given, and cuts a line and an area off there", async () => {
      const { container } = await draw({
        data: days(LARGE),
        series: line({ key: "other", label: "Other", mark: "area" }),
        min: 1050,
      });
      expect(axis(container)[0]).toBe("1,050");
      const [grid] = container.querySelectorAll(".orz-chart-grid-line");
      const foot = Number(grid?.getAttribute("y1")) + 0.5;
      const layers = [
        ...container.querySelectorAll(".orz-chart-layer[clip-path]"),
      ];
      expect(layers).toHaveLength(2);
      for (const layer of layers) {
        const rect = layer.querySelector("clipPath rect") as Element;
        expect(layer.getAttribute("clip-path")).toBe(
          `url(#${rect.parentElement?.id})`,
        );
        expect(
          Number(rect.getAttribute("y")) + Number(rect.getAttribute("height")),
        ).toBeCloseTo(foot + 1);
      }
      // A point under the foot has no dot: only the readout says it.
      point(container, 4);
      expect(container.querySelectorAll(".orz-chart-dot")).toHaveLength(0);
      expect(readout(container)?.textContent).toContain("1,030");
      point(container, 6);
      expect(container.querySelectorAll(".orz-chart-dot")).toHaveLength(2);
    });

    it("cuts nothing off where nothing lies under the foot", async () => {
      const { container } = await draw({
        data: days(LARGE),
        series: line(),
        min: 1000,
      });
      expect(container.querySelector("[clip-path]")).toBeNull();
    });

    it("stands the stub of the bar read on the foot, 0 being off the plot", async () => {
      const { container } = await draw({ data: days(LARGE), min: 900 });
      point(container, 6);
      const [grid] = container.querySelectorAll(".orz-chart-grid-line");
      expect(
        Number(
          container.querySelector(".orz-chart-band-stub")?.getAttribute("y"),
        ),
      ).toBeCloseTo(Number(grid?.getAttribute("y1")) + 0.5, 0);
    });
  });

  describe("a band", () => {
    const LINES: TimeChartSeries<Day>[] = [
      { key: "signIns", label: "Low", mark: "line", curve: "step" },
      { key: "other", label: "High", mark: "line", curve: "step" },
    ];
    const BAND: TimeChartBand<Day> = {
      key: "third",
      label: "Between",
      mark: "band",
      between: ["signIns", "other"],
    };
    const fills = (container: HTMLElement) => [
      ...container.querySelectorAll(".orz-chart-area"),
    ];
    const lines = (container: HTMLElement) => [
      ...container.querySelectorAll(".orz-chart-line"),
    ];
    const points = (path?: Element | null) =>
      (path?.getAttribute("d") ?? "")
        .replace(/^M|Z$/g, "")
        .split("L")
        .map((pair) => pair.split(",").map(Number));

    it.each(["step", "linear"] as const)(
      "lies on its lines' own points, %s as they are, with no line of its own",
      async (curve) => {
        const { container } = await draw({
          data: days().map((day) => ({ ...day, partial: false })),
          series: [...LINES.map((line) => ({ ...line, curve })), BAND],
        });
        expect(lines(container)).toHaveLength(2);
        const [fill, ...rest] = fills(container);
        expect(rest).toEqual([]);
        // Drawn first series last: the upper line, then the lower.
        const [upper, lower] = lines(container).map(points);
        expect(points(fill)).toEqual([
          ...(upper ?? []),
          ...(lower ?? []).reverse(),
        ]);
      },
    );

    it("breaks where either of its lines does, and is paler where they are dashed", async () => {
      const data = days().map((day, i) => ({
        ...day,
        signIns: i === 4 ? null : day.signIns,
        other: i === 9 ? null : (day.signIns ?? 0) + 1,
      }));
      const { container } = await draw({ data, series: [...LINES, BAND] });
      const drawnFills = fills(container);
      const width = bucketX(container, 1) - bucketX(container, 0);
      const left = bucketX(container, 0) - width / 2;
      const buckets = drawnFills.map((fill) => {
        const xs = points(fill).map(([x = 0]) => (x - left) / width);
        return [Math.min(...xs), Math.max(...xs)].map(Math.round);
      });
      expect(buckets).toEqual([
        [0, 4],
        [5, 9],
        [10, 13],
        [13, 14],
      ]);
      expect(
        drawnFills.map((fill) => Number(partCascaded(fill, "fill-opacity"))),
      ).toEqual([0.2, 0.2, 0.2, 0.1]);
    });

    it("lies under the lines and over the areas", async () => {
      const { container } = await draw({
        series: [
          ...LINES,
          BAND,
          { key: "third", label: "Area", mark: "area", color: 5 },
        ],
      });
      const layers = [
        ...container.querySelectorAll("[class*=recharts-zIndex-layer]"),
      ].filter((layer) =>
        layer.querySelector(".orz-chart-area, .orz-chart-line"),
      );
      expect(
        layers.map((layer) =>
          layer.querySelector(".orz-chart-area--mark-band")
            ? "band"
            : layer.querySelector(".orz-chart-area")
              ? "area"
              : "lines",
        ),
      ).toEqual(["area", "band", "lines"]);
    });

    it("is a series of its own in the legend, the readout and the table, with no dot", async () => {
      const { container } = await draw({ series: [...LINES, BAND] });
      expect(
        [...container.querySelectorAll(".orz-chart-legend-mark")].map(
          (mark) => readPart(mark, "chart-legend-mark")?.mark,
        ),
      ).toEqual(["line", "line", "band"]);
      point(container, 0);
      expect(readout(container)?.textContent).toBe("Nov 18Low9High10Between2");
      expect(live(container)).toBe("Nov 18: Low 9, High 10, Between 2");
      expect(container.querySelectorAll(".orz-chart-dot")).toHaveLength(2);
      const table = container.querySelector("[data-slot=chart-table]");
      expect(
        [...(table?.querySelectorAll("tr:first-child > *") ?? [])].map(
          (cell) => cell.textContent,
        ),
      ).toEqual(["Date", "Low", "High", "Between", "Nov 18", "9", "10", "2"]);
    });

    it("leaves min auto to the lines, its own value far below them", async () => {
      const { container } = await draw({
        data: days(COUNTS.map((count) => 1000 + count * 10)),
        series: [...LINES, BAND],
        min: "auto",
      });
      expect(
        [...container.querySelectorAll(".orz-chart-tick")].find(
          (text) => text.getAttribute("dy") === "0.35em",
        )?.textContent,
      ).toBe("1,000");
    });
  });

  it("names two series or more in a legend, a stack from the top", async () => {
    const one = await draw();
    expect(one.container.querySelector("[data-slot=chart-legend]")).toBeNull();
    one.unmount();
    const { container } = await draw({
      series: [
        { key: "signIns", label: "Sign-ins" },
        { key: "other", label: "Other" },
      ],
      stack: true,
    });
    expect(
      container.querySelector("[data-slot=chart-legend]")?.textContent,
    ).toBe("OtherSign-ins");
  });

  it("names a single series where asked, as one of an aligned pair", async () => {
    const { container } = await draw({ legend: true });
    expect(
      container.querySelector("[data-slot=chart-legend]")?.textContent,
    ).toBe("Sign-ins");
  });

  it("writes every value in a table, a bucket still counting so far and one not known as No data", async () => {
    const counts: (number | null)[] = [...COUNTS];
    counts[2] = null;
    const { container } = await draw({ data: days(counts) });
    const table = container.querySelector("[data-slot=chart-table]");
    expect(table?.querySelector("caption")?.textContent).toBe("Sign-ins a day");
    const head = [...(table?.querySelectorAll("thead th") ?? [])].map(
      (cell) => cell.textContent,
    );
    expect(head).toEqual(["Date", "Sign-ins"]);
    const rows = [...(table?.querySelectorAll("tbody tr") ?? [])].map((row) =>
      [...row.children].map((cell) => cell.textContent),
    );
    expect(rows[0]).toEqual(["Nov 18", "9"]);
    expect(rows[2]).toEqual(["Nov 20", "No data"]);
    expect(rows.at(-1)).toEqual(["Dec 1", "7 so far"]);
    expect(table?.querySelector("tbody th")?.getAttribute("scope")).toBe("row");
  });

  it("writes an hour's bucket as its times, and Time over them", async () => {
    const hours = Array.from({ length: 4 }, (_, i) => ({
      start: NOW - (NOW % HOUR) - (3 - i) * HOUR,
      end: NOW - (NOW % HOUR) - (2 - i) * HOUR,
      signIns: i,
    }));
    const { container } = await draw({ data: hours });
    const table = container.querySelector("[data-slot=chart-table]");
    expect(table?.querySelector("thead th")?.textContent).toBe("Time");
    expect(table?.querySelector("tbody th")?.textContent).toBe(
      "Dec 1, 10:00 – 11:00 AM",
    );
  });

  it("takes the app's words and its way of writing a value", async () => {
    const { container } = await draw({
      labels: { partial: (value) => `bisher ${value}`, date: "Tag" },
      formatValue: (value, series) =>
        series ? `${value} ${series.label}` : `${value}×`,
    });
    const table = container.querySelector("[data-slot=chart-table]");
    expect(table?.querySelector("thead th")?.textContent).toBe("Tag");
    expect(table?.querySelector("tbody tr:last-child td")?.textContent).toBe(
      "bisher 7 Sign-ins",
    );
    // The axis is written without a series.
    expect(
      container.querySelector("[data-slot=chart-plot] text")?.textContent,
    ).toMatch(/×$/);
  });

  it("labels the time axis with dates that fit, the ends always", async () => {
    const { container } = await draw();
    const labels = [
      ...container.querySelectorAll("[data-slot=chart-plot] text[text-anchor]"),
    ]
      .filter((text) => /[A-Z]/.test(text.textContent ?? ""))
      .map((text) => [text.textContent, text.getAttribute("text-anchor")]);
    expect(labels[0]).toEqual(["Nov 18", "start"]);
    expect(labels.at(-1)).toEqual(["Dec 1", "end"]);
  });

  describe("read by a pointer", () => {
    it("reads the bucket under it, with a lit band, the stub under 0, and the readout", async () => {
      const { container } = await draw();
      point(container, 6);
      expect(readout(container)?.textContent).toBe("Nov 24Sign-ins13");
      const fill = (selector: string) =>
        partCascaded(container.querySelector(selector) as Element, "fill");
      expect(fill(".orz-chart-band-cue")).toBe(
        drawn("chart-band-cue", "fill-card-hover", "fill"),
      );
      expect(fill(".orz-chart-band-stub")).toBe(
        drawn("chart-band-stub", "fill-foreground", "fill"),
      );
      expect(surface(container).dataset.reading).toBe("pointer");
      expect(live(container)).toBe("Nov 24: Sign-ins 13");
      // The band is drawn under the bars, in the chart's own layer.
      expect(
        container.querySelector(
          ".recharts-zIndex-layer_300 .orz-chart-band-cue",
        ),
      ).toBeNull();
    });

    it("writes so far for a bucket still counting", async () => {
      const { container } = await draw();
      point(container, 13);
      expect(readout(container)?.textContent).toBe("Dec 1Sign-ins7 so far");
      expect(live(container)).toBe("Dec 1: Sign-ins 7 so far");
    });

    it("stops reading off the plot, and when it leaves", async () => {
      const { container } = await draw();
      point(container, 6);
      fireEvent.pointerMove(plot(container), {
        pointerType: "mouse",
        clientX: 5,
        clientY: 70,
      });
      expect(readout(container)).toBeNull();
      point(container, 6);
      fireEvent.pointerLeave(plot(container), { pointerType: "mouse" });
      expect(readout(container)).toBeNull();
    });

    it("lists a stack's series from the top", async () => {
      const { container } = await draw({
        series: [
          { key: "signIns", label: "Sign-ins" },
          { key: "other", label: "Other" },
        ],
        stack: true,
      });
      point(container, 0);
      expect(readout(container)?.textContent).toBe("Nov 18Other10Sign-ins9");
    });

    it("draws a line and a dot a series over lines and areas, in the layers above them", async () => {
      const { container } = await draw({
        series: [
          { key: "signIns", label: "Sign-ins", mark: "line" },
          { key: "other", label: "Other", mark: "area" },
        ],
      });
      point(container, 4);
      expect(
        container.querySelector(".recharts-zIndex-layer_450 line"),
      ).not.toBeNull();
      expect(
        container.querySelectorAll(".recharts-zIndex-layer_500 circle"),
      ).toHaveLength(2);
    });
  });

  describe("read by keys", () => {
    it("steps with ← and →, goes to either end with Home and End, and stops on Escape", async () => {
      const { container } = await draw();
      const svg = surface(container);
      fireEvent.keyDown(svg, { key: "End" });
      expect(live(container)).toBe("Dec 1: Sign-ins 7 so far");
      expect(svg.dataset.reading).toBe("keys");
      fireEvent.keyDown(svg, { key: "ArrowLeft" });
      expect(live(container)).toBe("Nov 30: Sign-ins 12");
      fireEvent.keyDown(svg, { key: "Home" });
      expect(live(container)).toBe("Nov 18: Sign-ins 9");
      fireEvent.keyDown(svg, { key: "ArrowLeft" });
      expect(live(container)).toBe("Nov 18: Sign-ins 9");
      expect(fireEvent.keyDown(svg, { key: "Escape" })).toBe(false);
      expect(readout(container)).toBeNull();
      // Nothing read, Escape is the page's.
      expect(fireEvent.keyDown(svg, { key: "Escape" })).toBe(true);
    });

    it("reads the last bucket on a focus from the keyboard, and stops when the focus goes", async () => {
      const { container } = await draw();
      const svg = surface(container);
      vi.spyOn(svg, "matches").mockImplementation(
        (selector) => selector === ":focus-visible",
      );
      act(() => svg.focus());
      expect(live(container)).toBe("Dec 1: Sign-ins 7 so far");
      act(() => svg.blur());
      expect(readout(container)).toBeNull();
    });

    it("reads nothing on a focus from a click", async () => {
      const { container } = await draw();
      const svg = surface(container);
      vi.spyOn(svg, "matches").mockReturnValue(false);
      act(() => svg.focus());
      expect(readout(container)).toBeNull();
    });
  });

  describe("read by a finger", () => {
    it("reads the bucket pressed, keeps it once lifted, and lets it go on a second press", async () => {
      const { container } = await draw();
      lower(container, 400);
      tap(container, 4, 470);
      expect(readout(container)?.textContent).toBe("Nov 22Sign-ins3");
      expect(surface(container).dataset.reading).toBe("touch");
      // Floated over the chart's top edge, clear of the finger.
      expect((readout(container) as HTMLElement).style.bottom).toBe(
        "calc(100% + 8px)",
      );
      fireEvent.pointerLeave(plot(container), { pointerType: "touch" });
      expect(readout(container)).not.toBeNull();
      tap(container, 4, 470);
      expect(readout(container)).toBeNull();
    });

    it("holds the readout inside the card that would cut it off", async () => {
      const { container } = await draw();
      const card = container as HTMLElement;
      card.style.overflowY = "clip";
      vi.spyOn(card, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 100, 400, 300),
      );
      lower(container, 140);
      const height = vi
        .spyOn(HTMLElement.prototype, "offsetHeight", "get")
        .mockReturnValue(55);
      tap(container, 4, 210);
      const { style } = readout(container) as HTMLElement;
      // 40px over the plot are the card's, and the readout stops 4px short of its edge.
      expect(style.top).toBe("-36px");
      expect(style.bottom).toBe("");
      height.mockRestore();
    });

    it("follows a finger drawn across, and lets go on a press off the plot", async () => {
      const { container } = await draw();
      const target = plot(container);
      fireEvent.pointerDown(target, {
        pointerType: "touch",
        clientX: bucketX(container, 2),
        clientY: 70,
      });
      fireEvent.pointerMove(target, {
        pointerType: "touch",
        clientX: bucketX(container, 5),
        clientY: 70,
      });
      fireEvent.pointerUp(target, { pointerType: "touch" });
      expect(live(container)).toBe("Nov 23: Sign-ins 12");
      act(() => {
        document.body.dispatchEvent(
          new PointerEvent("pointerdown", { bubbles: true }),
        );
      });
      expect(readout(container)).toBeNull();
    });
  });

  describe("controlled", () => {
    it("draws what active says, and only asks to change it", async () => {
      const asked = vi.fn();
      const { container } = await draw({ active: 2, onActiveChange: asked });
      expect(live(container)).toBe("Nov 20: Sign-ins 10");
      point(container, 6);
      expect(asked).toHaveBeenLastCalledWith(6);
      expect(live(container)).toBe("Nov 20: Sign-ins 10");
    });

    it("reads one bucket in two charts that share it", async () => {
      function Pair() {
        const [active, setActive] = useState<number | null>(null);
        return (
          <>
            <TimeChart<Day>
              aria-label="Sign-ins"
              data={days()}
              series={SIGN_INS}
              active={active}
              onActiveChange={setActive}
            />
            <TimeChart<Day>
              aria-label="Others"
              data={days()}
              series={[{ key: "other", label: "Other" }]}
              active={active}
              onActiveChange={setActive}
            />
          </>
        );
      }
      const { container } = render(inUtc(<Pair />));
      await waitFor(() =>
        expect(
          container.querySelectorAll(".recharts-bar-rectangle"),
        ).toHaveLength(28),
      );
      point(container, 6);
      const readouts = [
        ...container.querySelectorAll("[data-slot=chart-readout]"),
      ].map((each) => each.textContent);
      expect(readouts).toEqual(["Nov 24Sign-ins13", "Nov 24Other14"]);
      // The other chart reads it as the app's, beside the column as a pointer's.
      expect(surface(container, 1).dataset.reading).toBeUndefined();
    });
  });

  describe("empty and loading", () => {
    it("writes the empty words over the 0 line where there are no rows, and takes no focus", async () => {
      const { container } = render(
        inUtc(
          <TimeChart<Day>
            aria-label="Sign-ins a day"
            data={[]}
            series={SIGN_INS}
            empty="No sign-ins"
          />,
        ),
      );
      await waitFor(() =>
        expect(container.querySelector(".recharts-surface")).not.toBeNull(),
      );
      expect(screen.getByText("No sign-ins")).not.toBeNull();
      expect(surface(container).getAttribute("tabindex")).toBeNull();
      await waitFor(() =>
        expect(
          [...container.querySelectorAll("[data-slot=chart-plot] text")].map(
            (text) => text.textContent,
          ),
        ).toEqual(["0"]),
      );
    });

    it("writes the empty words where no value is known, the times along the axis", async () => {
      const { container } = await draw({
        data: days(COUNTS.map(() => null)),
        empty: "No sign-ins",
      });
      expect(screen.getByText("No sign-ins")).not.toBeNull();
      expect(bars(container)).toHaveLength(0);
      expect(container.textContent).toContain("Nov 18");
    });

    it("fades the marks of rows on their way and none of the words, and holds the place with skeletons where there are none", async () => {
      const { container } = await draw({ loading: true });
      const root = container.querySelector("[data-slot=time-chart]");
      expect(root?.getAttribute("aria-busy")).toBe("true");
      expect(partCascaded(root as Element, "opacity")).toBeUndefined();
      expect(partCascaded(root as Element, "--orz-chart-strength")).toBe(".5");
      const strength = (el: Element | null | undefined) =>
        partCascaded(el as Element, "opacity");
      expect(strength(bars(container)[0])).toBe("var(--orz-chart-strength, 1)");
      expect(strength(container.querySelector(".orz-chart-tick"))).toBe(
        undefined,
      );
      const none = render(
        inUtc(
          <TimeChart<Day>
            aria-label="Sign-ins a day"
            data={[]}
            series={SIGN_INS}
            loading
          />,
        ),
      );
      const placeholder = none.container.querySelector(
        "[data-slot=delayed-skeleton]",
      );
      expect(
        placeholder?.querySelectorAll("[data-slot=skeleton]").length,
      ).toBeGreaterThan(0);
      expect(none.container.querySelector(".recharts-wrapper")).toBeNull();
    });
  });

  it("names a chart by the element its aria-labelledby gives, the table too", async () => {
    const { container } = render(
      inUtc(
        <>
          <h3 id="title">Sign-ins</h3>
          <TimeChart<Day>
            aria-labelledby="title"
            data={days()}
            series={SIGN_INS}
          />
        </>,
      ),
    );
    await waitFor(() =>
      expect(container.querySelector(".recharts-surface")).not.toBeNull(),
    );
    expect(surface(container).getAttribute("aria-labelledby")).toBe("title");
    const table = container.querySelector("[data-slot=chart-table] table");
    expect(table?.getAttribute("aria-labelledby")).toBe("title");
    expect(table?.querySelector("caption")).toBeNull();
  });

  it("says once in a development build that a sixth series with no colour repeats one", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await draw({
      series: [
        { key: "signIns", label: "A" },
        { key: "other", label: "B" },
        { key: "third", label: "C" },
        { key: "signIns", label: "D" },
        { key: "other", label: "E" },
        { key: "third", label: "Six in a chart" },
      ],
      stack: true,
    });
    expect(
      error.mock.calls.filter(([message]) =>
        String(message).includes("Six in a chart"),
      ),
    ).toHaveLength(1);
  });
});
