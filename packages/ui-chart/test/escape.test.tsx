import { Dialog, DialogContent, DialogTitle } from "@orz/ui/components/dialog";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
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

const CHARTS: Record<string, ReactNode> = {
  TimeChart: (
    <TimeChart
      aria-label="Sign-ins"
      data={days}
      series={[{ key: "count", label: "Sign-ins" }]}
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
};

/** The chart in an open dialog, with the focus on it, as a reader has come to it. */
async function inDialog(chart: ReactNode) {
  render(
    <TimestampProvider locale="en-US" timeZone="UTC" now={FIRST + 7 * DAY}>
      <Dialog defaultOpen>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Sign-ins</DialogTitle>
          {chart}
        </DialogContent>
      </Dialog>
    </TimestampProvider>,
  );
  const image = await waitFor(() => {
    const found = document.querySelector<SVGElement>("[role=img][tabindex]");
    expect(found).not.toBeNull();
    return found as SVGElement;
  });
  act(() => image.focus());
  return image;
}
const open = () => document.querySelector("[role=dialog]") !== null;
const said = () => document.querySelector("[aria-live=polite]")?.textContent;

describe.each(Object.entries(CHARTS))(
  "Escape on a %s in a dialog",
  (_, chart) => {
    it("stops the reading, and closes the dialog the next time", async () => {
      const image = await inDialog(chart);
      fireEvent.keyDown(image, { key: "ArrowLeft" });
      expect(said()).not.toBe("");
      fireEvent.keyDown(image, { key: "Escape" });
      expect(said()).toBe("");
      expect(open()).toBe(true);
      fireEvent.keyDown(image, { key: "Escape" });
      await waitFor(() => expect(open()).toBe(false));
    });

    it("closes the dialog at once where nothing is read", async () => {
      const image = await inDialog(chart);
      if (said() !== "") act(() => image.blur());
      expect(said()).toBe("");
      fireEvent.keyDown(image, { key: "Escape" });
      await waitFor(() => expect(open()).toBe(false));
    });
  },
);
