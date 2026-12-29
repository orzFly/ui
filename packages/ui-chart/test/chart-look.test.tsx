import { TimestampProvider } from "@orz/ui/components/timestamp";
import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { drawnInDocument } from "../../ui/test/in-document.ts";
import {
  partCascaded,
  partDeclaration,
  partPx,
} from "../../ui/test/part-css.ts";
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
          { key: "n", label: "Band", mark: "band", between: ["n", "m"] },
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

describe("with the look off", () => {
  it("runs the legend on in lines, so it leaves the plot its height", async () => {
    const legend = (await chart()).querySelector(
      ".orz-chart-legend",
    ) as Element;
    for (const [property, value] of [
      ["display", "flex"],
      ["flex-wrap", "wrap"],
    ] as const)
      expect(partDeclaration(legend, property), property).toMatchObject({
        value,
        layer: "orz.base",
      });
  });
});

describe("a chart's ground", () => {
  const edge = (el: Element) => ({
    floor: partCascaded(el, "background-color"),
    room: partCascaded(el, "padding-top"),
  });
  const block = (el: Element) =>
    partCascaded(el, "content", { pseudo: "::before" });

  it("is a groove with the plot a block in it on a page, and the card's own on a card", async () => {
    const container = await chart();
    const root = container.querySelector(".orz-time-chart") as Element;
    const plot = container.querySelector(".orz-chart-plot") as Element;
    expect(edge(root)).toEqual({
      floor: "var(--orz-color-groove)",
      room: "var(--orz-spacing-lip)",
    });
    expect(block(plot)).toBe('""');
    // A box in a box would double the card's edge, and take its room from the plot.
    for (const [part, set] of [
      ["orz-card", false],
      ["orz-frame", false],
      ["orz-frame", true],
    ] as const) {
      container.className = part;
      container.toggleAttribute("data-inset", set);
      const bare = !set;
      expect(edge(root), part).toEqual({
        floor: bare ? "#0000" : "var(--orz-color-groove)",
        room: bare ? "0" : "var(--orz-spacing-lip)",
      });
      expect(block(plot), part).toBe(bare ? "none" : '""');
      expect(partCascaded(plot, "margin-left"), part).toBe(
        bare ? "0" : "var(--orz-chart-block-x)",
      );
    }
  });
});

describe("a series' mark", () => {
  it("is a line for a line, a band's own for a band and a square for any other, in the legend and the readout", async () => {
    const container = await chart();
    const marks = [...container.querySelectorAll(".orz-chart-legend-mark")];
    expect(
      marks.map((mark) => readPart(mark, "chart-legend-mark")?.mark),
    ).toEqual(["square", "line", "band", "square", "line", "band"]);
    const [square, line, band] = marks as [Element, Element, Element];
    for (const each of [square, band])
      expect([partPx(each, "width"), partPx(each, "height")]).toEqual([8, 8]);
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
    const box = container.querySelector(".orz-chart-table") as Element;
    expect(partCascaded(box, "clip-path")).toBe("inset(50%)");
    // The box holds the rows to its own size, which a table never would.
    expect([partPx(box, "height"), partCascaded(box, "overflow")]).toEqual([
      1,
      "hidden",
    ]);
    const document = globalThis.document.createElement("div");
    document.className = "orz-markdown";
    container.replaceWith(document);
    document.append(container);
    const table = box.firstElementChild as Element;
    expect(table.localName).toBe("table");
    expect(partCascaded(table, "display")).toBe("table");
  });
});
