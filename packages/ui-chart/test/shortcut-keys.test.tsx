import { Dialog, DialogContent, DialogTitle } from "@orz/ui/components/dialog";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { fireEvent, render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { CalendarHeatmap } from "../src/calendar-heatmap.tsx";
import { CategoryChart } from "../src/category-chart.tsx";
import { TimeChart } from "../src/time-chart.tsx";

const DAY = 86_400_000;
const FIRST = Date.parse("2026-11-24T00:00:00Z");
const days = [3, 5, 2, 8, 6, 4, 7].map((count, i) => ({
  start: FIRST + i * DAY,
  end: FIRST + (i + 1) * DAY,
  date: new Date(FIRST + i * DAY).toISOString().slice(0, 10),
  role: `Role ${i}`,
  count,
}));
const SERIES = [{ key: "count" as const, label: "Sign-ins" }];

const told = vi.fn();
const selecting = { selected: null, onSelectedChange: told };
const CHARTS: Record<string, ReactNode> = {
  TimeChart: <TimeChart aria-label="Sign-ins" data={days} series={SERIES} />,
  "TimeChart a reader selects on": (
    <TimeChart
      aria-label="Sign-ins"
      data={days}
      series={SERIES}
      {...selecting}
    />
  ),
  CategoryChart: (
    <CategoryChart
      aria-label="Sign-ins"
      data={days}
      category="role"
      value="count"
      label="Sign-ins"
    />
  ),
  CalendarHeatmap: (
    <CalendarHeatmap aria-label="Sign-ins" data={days} label="Sign-ins" />
  ),
  "CalendarHeatmap a reader selects on": (
    <CalendarHeatmap
      aria-label="Sign-ins"
      data={days}
      label="Sign-ins"
      {...selecting}
    />
  ),
};

const HELD = [{ altKey: true }, { ctrlKey: true }, { metaKey: true }];
const KEYS = [
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Home",
  "End",
  "Enter",
  " ",
];

/** The chart, with what takes its focus. */
async function draw(chart: ReactNode) {
  render(
    <TimestampProvider locale="en-US" timeZone="UTC" now={FIRST + 7 * DAY}>
      {chart}
    </TimestampProvider>,
  );
  return waitFor(() => {
    const found = document.querySelector<Element>(
      "[role=img][tabindex], [role=slider][tabindex]",
    );
    expect(found).not.toBeNull();
    return found as Element;
  });
}
const read = () => document.querySelector("[data-reading]") !== null;
/** What is read, as a slider says it or the live region. */
const said = (el: Element) =>
  el.getAttribute("aria-valuetext") ??
  document.querySelector("[aria-live=polite]")?.textContent;

describe.each(Object.entries(CHARTS))("on a %s", (_, chart) => {
  it("a key with Alt, Ctrl or ⌘ is the browser's: it moves, selects and holds up nothing", async () => {
    told.mockClear();
    const el = await draw(chart);
    // The second, so there is a way to go in each direction.
    fireEvent.keyDown(el, { key: "Home" });
    fireEvent.keyDown(el, { key: "ArrowRight" });
    const before = said(el);
    expect(before).toBeTruthy();
    const taken = HELD.flatMap((held) =>
      [{}, { shiftKey: true }].flatMap((shift) =>
        KEYS.filter(
          (key) =>
            !fireEvent.keyDown(el, { key, ...held, ...shift }) ||
            said(el) !== before,
        ).map((key) => [...Object.keys(held), ...Object.keys(shift), key]),
      ),
    );
    expect(taken).toEqual([]);
    expect(told).not.toHaveBeenCalled();
  });

  it("a key by itself is the chart's still", async () => {
    const el = await draw(chart);
    expect(fireEvent.keyDown(el, { key: "End" })).toBe(false);
    const last = said(el);
    expect(fireEvent.keyDown(el, { key: "ArrowLeft" })).toBe(false);
    expect(said(el)).not.toBe(last);
  });

  it("Escape stops the reading whatever is held with it, where a dialog around it would close", async () => {
    const el = await draw(
      <Dialog defaultOpen>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Sign-ins</DialogTitle>
          {chart}
        </DialogContent>
      </Dialog>,
    );
    for (const held of HELD) {
      fireEvent.keyDown(el, { key: "End" });
      expect(read()).toBe(true);
      expect(fireEvent.keyDown(el, { key: "Escape", ...held })).toBe(false);
      expect(read()).toBe(false);
      expect(document.querySelector("[role=dialog]")).not.toBeNull();
    }
    // Nothing read, it closes the dialog, whatever is held.
    fireEvent.keyDown(el, { key: "Escape", ctrlKey: true });
    await waitFor(() =>
      expect(document.querySelector("[role=dialog]")).toBeNull(),
    );
  });
});
