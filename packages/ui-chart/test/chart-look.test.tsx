import { TimestampProvider } from "@orz/ui/components/timestamp";
import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { drawnInDocument } from "../../ui/test/in-document.ts";
import { partCascaded, partPx } from "../../ui/test/part-css.ts";
import { CalendarHeatmap } from "../src/calendar-heatmap.tsx";
import { readPart } from "../src/names.ts";
import { TimeChart } from "../src/time-chart.tsx";

const DAY = 86_400_000;
const FIRST = Date.parse("2026-12-01T00:00:00Z");

const rows = [3, 5, 4].map((n, i) => ({
  start: FIRST + i * DAY,
  end: FIRST + (i + 1) * DAY,
  n,
  m: n - 1,
}));

async function chart() {
  const { container } = render(
    <TimestampProvider locale="en-US" timeZone="UTC">
      <TimeChart
        aria-label="Both"
        data={rows}
        series={[
          { key: "n", label: "Bars" },
          { key: "m", label: "Line", mark: "line" },
        ]}
        active={1}
      />
    </TimestampProvider>,
  );
  await waitFor(() =>
    expect(container.querySelector(".orz-chart-readout")).not.toBeNull(),
  );
  return container;
}

describe("a series' mark", () => {
  it("is a line for a line and a square for any other, in the legend and the readout", async () => {
    const container = await chart();
    const marks = [...container.querySelectorAll(".orz-chart-legend-mark")];
    expect(
      marks.map((mark) => readPart(mark, "chart-legend-mark")?.mark),
    ).toEqual(["square", "line", "square", "line"]);
    const [square, line] = marks as [Element, Element];
    expect([partPx(square, "width"), partPx(square, "height")]).toEqual([8, 8]);
    expect([partPx(line, "width"), partPx(line, "height")]).toEqual([12, 2]);
  });
});

describe("in a document", () => {
  it("draws a chart, its legend, readout and table as it does outside one", async () => {
    const { outside, inside } = drawnInDocument(await chart());
    expect(Object.keys(outside).length).toBeGreaterThan(20);
    expect(inside).toEqual(outside);
  });

  it("draws a heatmap's legend as it does outside one", () => {
    const { container } = render(
      <CalendarHeatmap
        aria-label="Days"
        label="Count"
        data={[0, 1, 2].map((count, i) => ({
          date: `2026-12-0${i + 1}`,
          count,
        }))}
      />,
    );
    const { outside, inside } = drawnInDocument(container);
    expect(inside).toEqual(outside);
  });

  it("leaves the table of values a table, out of sight", async () => {
    const container = await chart();
    const { inside } = drawnInDocument(container);
    const key = Object.keys(inside).find((each) => each.includes(" table."));
    expect(inside[key ?? ""]?.display).toBe("table");
    const table = container.querySelector(".orz-chart-table") as Element;
    expect(partCascaded(table, "clip-path")).toBe("inset(50%)");
  });
});
