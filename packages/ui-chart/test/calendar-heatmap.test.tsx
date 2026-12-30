import { TimestampProvider } from "@orz/ui/components/timestamp";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FakeResizeObserver } from "../../ui/test/fake-resize-observer.ts";
import { partCascaded } from "../../ui/test/part-css.ts";
import {
  type CalendarDay,
  CalendarHeatmap,
  type CalendarHeatmapProps,
} from "../src/calendar-heatmap.tsx";
import { SHADES } from "../src/lib/levels.ts";

/** A share of the series' colour in the ground, as the look writes it. */
const mixed = (share: number) =>
  share === 100
    ? "var(--orz-series, var(--orz-chart-1))"
    : `color-mix(in oklab, var(--orz-series, var(--orz-chart-1)) ${share}%, var(--orz-chart-surface))`;

const NOW = "2026-12-01T13:50:00Z";

/** `count` days to Tuesday Dec 1, 2026, the counts given, the last still counting. */
function days(counts: (number | null)[]): CalendarDay[] {
  const last = Date.parse("2026-12-01T00:00:00Z");
  return counts.map((count, i) => ({
    date: new Date(last - (counts.length - 1 - i) * 86_400_000)
      .toISOString()
      .slice(0, 10),
    count,
    ...(i === counts.length - 1 && { partial: true }),
  }));
}

const TWO_WEEKS = days([1, 1, 1, 1, 2, 3, 10, 40, 0, 0, null, 2, 5, 4]);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const inEnglish = (children: ReactNode) => (
  <TimestampProvider locale="en-US" timeZone="UTC" now={NOW}>
    {children}
  </TimestampProvider>
);

function draw(props: Partial<CalendarHeatmapProps> = {}) {
  return render(
    inEnglish(
      <CalendarHeatmap
        aria-label="Sign-ins a day"
        data={TWO_WEEKS}
        label="Sign-ins"
        weekStart={1}
        {...(props as object)}
      />,
    ),
  );
}

const cell = (container: HTMLElement, i: number) =>
  container.querySelector<HTMLElement>(`[data-index="${i}"]`) as HTMLElement;
const image = (container: HTMLElement) =>
  container.querySelector<HTMLElement>("[role=img]") as HTMLElement;
const live = (container: HTMLElement) =>
  container.querySelector("[aria-live=polite]")?.textContent;

describe("CalendarHeatmap", () => {
  it("lays a day a cell, a column a week and a row a day of the week", () => {
    const { container } = draw();
    // Wednesday Nov 18 is the first day: from Monday, the third row of the first column.
    expect(cell(container, 0).style.gridColumn).toBe("2");
    expect(cell(container, 0).style.gridRow).toBe("4");
    // Monday Nov 23 starts the second column.
    expect(cell(container, 5).style.gridColumn).toBe("3");
    expect(cell(container, 5).style.gridRow).toBe("2");
    // Sunday from Sunday: the top row.
    const sunday = draw({ weekStart: 0 }).container;
    expect(cell(sunday, 4).style.gridRow).toBe("2");
  });

  it("draws each day at its level, a day of none as a pit and one not known as nothing", () => {
    const { container } = draw();
    const drawnAs = (i: number) => [
      cell(container, i).dataset.shade,
      partCascaded(cell(container, i), "background-color"),
      partCascaded(cell(container, i), "--tw-shadow") !== undefined,
    ];
    expect(drawnAs(0)).toEqual(["30", mixed(30), false]);
    expect(drawnAs(6)).toEqual(["100", mixed(100), false]);
    expect(drawnAs(8)).toEqual(["0", "var(--orz-color-groove)", true]);
    expect(drawnAs(10)).toEqual([undefined, undefined, false]);
  });

  it("draws each of the shares a level can take, in a cell as in the legend", () => {
    const { container } = draw();
    const mark = container.querySelector<HTMLElement>(
      ".orz-calendar-heatmap-legend-mark",
    );
    for (const el of [cell(container, 0), mark as HTMLElement])
      for (const share of SHADES) {
        el.dataset.shade = String(share);
        expect(partCascaded(el, "background-color"), `${share}`).toBe(
          mixed(share),
        );
      }
  });

  it("writes each level's range in the legend, under the cells", () => {
    const { container } = draw();
    const legend = [
      ...container.querySelectorAll("[data-slot=chart-legend] li"),
    ].map((item) => item.textContent);
    expect(legend).toEqual(["0", "1", "2", "3–5", "6–40"]);
  });

  it("names Monday, Wednesday and Friday, and the months over their first weeks", () => {
    const { container } = draw({ data: days(Array(70).fill(2)) });
    const weekdays = [
      ...container.querySelectorAll<HTMLElement>(
        ".orz-calendar-heatmap-weekday",
      ),
    ]
      .map((span) => span.textContent)
      .filter(Boolean);
    expect(weekdays).toEqual(["Mon", "Wed", "Fri"]);
    const months = [...container.querySelectorAll("[data-month]")].map(
      (month) => month.textContent,
    );
    // September starts a column before October, too near for both names.
    expect(months).toEqual(["Oct", "Nov"]);
  });

  it("names again, once widened, the months the weekdays' column hid", () => {
    FakeResizeObserver.instances = [];
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    // Scrolled to its end, a heatmap 200px narrower than its weeks has them that far to the left.
    let hidden = 200;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        if (this.matches("[data-weekdays]")) return new DOMRect(0, 0, 40, 16);
        const column = Number.parseInt(this.style.gridColumn, 10);
        return new DOMRect(40 + (column - 2) * 14 - hidden, 0, 42, 16);
      },
    );
    const { container } = draw({ data: days(Array(200).fill(2)) });
    const named = () =>
      [...container.querySelectorAll<HTMLElement>("[data-month]")]
        .filter((month) => month.style.visibility !== "hidden")
        .map((month) => month.textContent);
    expect(named()).toEqual(["Sep", "Oct", "Nov"]);
    hidden = 0;
    for (const observer of FakeResizeObserver.instances) observer.fire();
    expect(named()).toEqual(["May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]);
  });

  it("writes every day in a table, in UTC with no day moved", () => {
    const { container } = render(
      <TimestampProvider locale="en-US" timeZone="Pacific/Honolulu" now={NOW}>
        <CalendarHeatmap
          aria-label="Sign-ins a day"
          data={TWO_WEEKS}
          label="Sign-ins"
        />
      </TimestampProvider>,
    );
    const table = container.querySelector("[data-slot=chart-table]");
    expect(
      [...(table?.querySelectorAll("thead th") ?? [])].map(
        (th) => th.textContent,
      ),
    ).toEqual(["Date", "Sign-ins"]);
    const rows = [...(table?.querySelectorAll("tbody tr") ?? [])].map((row) =>
      [...row.children].map((each) => each.textContent),
    );
    expect(rows[0]).toEqual(["Nov 18", "1"]);
    expect(rows[10]).toEqual(["Nov 28", "No data"]);
    expect(rows.at(-1)).toEqual(["Dec 1", "4 so far"]);
  });

  it("reads a day under a pointer in a readout above it, and stops when it leaves", () => {
    const { container } = draw();
    fireEvent.pointerMove(cell(container, 7), { pointerType: "mouse" });
    const readout = container.querySelector("[data-slot=chart-readout]");
    expect(readout?.textContent).toBe("Nov 25 40");
    expect(cell(container, 7).dataset.active).toBe("pointer");
    expect(live(container)).toBe("Nov 25: Sign-ins 40");
    fireEvent.pointerLeave(cell(container, 7).parentElement as Element, {
      pointerType: "mouse",
    });
    expect(container.querySelector("[data-slot=chart-readout]")).toBeNull();
  });

  it("keeps the readout inside a card that would cut it off: under the day, and at the edge for a finger", () => {
    const height = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockReturnValue(34);
    const { container } = draw();
    // happy-dom lays everything out at the window's top, so the card leaves no room over any day.
    container.style.overflowY = "clip";
    const top = () =>
      container.querySelector<HTMLElement>("[data-slot=chart-readout]")?.style
        .top;
    fireEvent.pointerMove(cell(container, 7), { pointerType: "mouse" });
    const { bottom } = cell(container, 7).getBoundingClientRect();
    expect(top()).toBe(`${bottom + 6}px`);
    fireEvent.pointerUp(cell(container, 8), { pointerType: "touch" });
    expect(top()).toBe("4px");
    height.mockRestore();
  });

  it("steps a week with ← and →, a day with ↑ and ↓, and goes to either end with Home and End", () => {
    const { container } = draw();
    const target = image(container);
    fireEvent.keyDown(target, { key: "End" });
    expect(live(container)).toBe("Dec 1: Sign-ins 4 so far");
    fireEvent.keyDown(target, { key: "ArrowLeft" });
    expect(live(container)).toBe("Nov 24: Sign-ins 10");
    fireEvent.keyDown(target, { key: "ArrowUp" });
    expect(live(container)).toBe("Nov 23: Sign-ins 3");
    fireEvent.keyDown(target, { key: "ArrowDown" });
    fireEvent.keyDown(target, { key: "ArrowRight" });
    expect(live(container)).toBe("Dec 1: Sign-ins 4 so far");
    fireEvent.keyDown(target, { key: "Home" });
    expect(live(container)).toBe("Nov 18: Sign-ins 1");
    expect(cell(container, 0).dataset.active).toBe("keys");
    expect(target.dataset.reading).toBe("keys");
    fireEvent.keyDown(target, { key: "Escape" });
    expect(live(container)).toBe("");
  });

  it("reads the last day on a focus from the keyboard, and stops when the focus goes", () => {
    const { container } = draw();
    const target = image(container);
    vi.spyOn(target, "matches").mockImplementation(
      (selector) => selector === ":focus-visible",
    );
    act(() => target.focus());
    expect(live(container)).toBe("Dec 1: Sign-ins 4 so far");
    act(() => target.blur());
    expect(live(container)).toBe("");
  });

  it("reads a day a finger taps, and lets it go on a second tap", () => {
    const { container } = draw();
    fireEvent.pointerUp(cell(container, 3), { pointerType: "touch" });
    expect(live(container)).toBe("Nov 21: Sign-ins 1");
    fireEvent.pointerUp(cell(container, 3), { pointerType: "touch" });
    expect(live(container)).toBe("");
  });

  it("draws what active says, and only asks to change it", () => {
    const asked = vi.fn();
    const { container } = draw({ active: 2, onActiveChange: asked });
    expect(live(container)).toBe("Nov 20: Sign-ins 1");
    fireEvent.pointerMove(cell(container, 9), { pointerType: "mouse" });
    expect(asked).toHaveBeenLastCalledWith(9);
    expect(live(container)).toBe("Nov 20: Sign-ins 1");
  });

  it("is an image named as the heatmap, described by what is read", () => {
    const { container } = draw();
    const target = image(container);
    expect(target.getAttribute("aria-label")).toBe("Sign-ins a day");
    expect(target.getAttribute("tabindex")).toBe("0");
    expect(
      container.querySelector(`#${target.getAttribute("aria-describedby")}`),
    ).not.toBeNull();
  });

  describe("selecting", () => {
    const D = (i: number) =>
      Date.parse(`${TWO_WEEKS[i]?.date ?? "2026-12-02"}T00:00:00Z`);
    /** From day `i`'s midnight to the one after day `j`. */
    const from = (i: number, j = i) => ({ start: D(i), end: D(j + 1) });

    /**
     * Lays the grid out as a browser does: days of 12px with 2px between, from 40px across and 20px
     * down, in a scroller `width` px wide.
     */
    function laidOut(width = 400) {
      vi.spyOn(
        HTMLElement.prototype,
        "getBoundingClientRect",
      ).mockImplementation(function (this: HTMLElement) {
        if (this.matches("[data-weekdays]")) return new DOMRect(0, 0, 38, 16);
        if (this.matches(".orz-calendar-heatmap-scroller"))
          return new DOMRect(0, 0, width, 118);
        const scrolled = this.closest(".orz-calendar-heatmap-scroller");
        const [column, row] = [this.style.gridColumn, this.style.gridRow].map(
          (line) => Number.parseInt(line, 10),
        ) as [number, number];
        return new DOMRect(
          40 + (column - 2) * 14 - (scrolled?.scrollLeft ?? 0),
          20 + (row - 2) * 14,
          12,
          12,
        );
      });
    }

    /** A heatmap that keeps what is selected on it, as an app does, and each time it was told. */
    function selectable(
      first: CalendarHeatmapProps["selected"] = null,
      props: Partial<CalendarHeatmapProps> = {},
    ) {
      laidOut();
      const told: unknown[] = [];
      function App() {
        const [selected, setSelected] = useState(first);
        return inEnglish(
          <CalendarHeatmap
            aria-label="Sign-ins a day"
            data={TWO_WEEKS}
            label="Sign-ins"
            weekStart={1}
            {...(props as object)}
            selected={selected}
            onSelectedChange={(next) => {
              told.push(next);
              setSelected(next);
            }}
          />,
        );
      }
      return { ...render(<App />), told };
    }

    const at = (container: HTMLElement, i: number, more: object = {}) => {
      const { x, y } = cell(container, i).getBoundingClientRect();
      return {
        isPrimary: true,
        pointerId: 1,
        button: 0,
        pointerType: "mouse",
        clientX: x + 6,
        clientY: y + 6,
        ...more,
      };
    };
    const press = (container: HTMLElement, i: number, more?: object) =>
      fireEvent.pointerDown(cell(container, i), at(container, i, more));
    const go = (container: HTMLElement, i: number, more?: object) =>
      fireEvent.pointerMove(cell(container, i), at(container, i, more));
    const lift = (container: HTMLElement, i: number, more?: object) =>
      fireEvent.pointerUp(cell(container, i), at(container, i, more));
    function click(container: HTMLElement, i: number, more?: object) {
      press(container, i, more);
      lift(container, i, more);
    }
    const line = (container: HTMLElement) =>
      container
        .querySelector(".orz-calendar-heatmap-selection-edge:not([data-halo])")
        ?.getAttribute("d");
    const slider = (container: HTMLElement) =>
      container.querySelector("[role=slider]") as HTMLElement;

    it("selects the day clicked, and clears it on the same click again", () => {
      const { container, told } = selectable();
      click(container, 5);
      expect(told).toEqual([from(5)]);
      // Monday, the top of the second week.
      expect(line(container)).toBe("M1,0L2,0L2,1L1,1Z");
      expect(live(container)).toBe("Selected Nov 23");
      click(container, 5);
      expect(told).toEqual([from(5), null]);
      expect(line(container)).toBeUndefined();
      expect(live(container)).toBe("Selection cleared");
    });

    it("selects the days a drag goes over, one shape over the weeks, telling the app once let go", () => {
      const { container, told } = selectable();
      press(container, 3);
      go(container, 7);
      expect(told).toEqual([]);
      // Saturday to the next Wednesday: two weeks that do not meet.
      expect(line(container)).toBe("M0,5L1,5L1,7L0,7ZM1,0L2,0L2,3L1,3Z");
      expect(
        container.querySelector("[data-slot=chart-readout]")?.textContent,
      ).toBe("Nov 21 – 25");
      lift(container, 7);
      expect(told).toEqual([from(3, 7)]);
      expect(
        container.querySelector("[data-slot=chart-readout]")?.textContent,
      ).toBe("Nov 25 40");
    });

    it("stops at the days in sight where the drag leaves them", () => {
      const { container, told } = selectable();
      press(container, 6);
      fireEvent.pointerMove(window, {
        ...at(container, 6),
        clientX: 900,
        clientY: 900,
      });
      fireEvent.pointerUp(window, { pointerId: 1, clientX: 900, clientY: 900 });
      expect(told).toEqual([from(6, 13)]);
      expect(container.querySelector("[data-slot=chart-readout]")).toBeNull();
    });

    it("begins a drag from the gap between two days, where a click selects and clears nothing", () => {
      const { container, told } = selectable(from(2));
      const grid = cell(container, 0).parentElement as HTMLElement;
      const gap = at(container, 5, { clientX: 40 + 14 + 12.5 });
      fireEvent.pointerDown(grid, gap);
      fireEvent.pointerUp(grid, gap);
      expect(told).toEqual([]);
      fireEvent.pointerDown(grid, gap);
      go(container, 7);
      lift(container, 7);
      expect(told).toEqual([from(5, 7)]);
      // Above the days, and before the first of them, no drag begins.
      for (const off of [{ clientY: 8 }, { clientX: 44, clientY: 26 }]) {
        fireEvent.pointerDown(grid, { ...gap, ...off });
        go(container, 7);
        lift(container, 7);
      }
      expect(told).toHaveLength(1);
    });

    it("scrolls the weeks once a drag has rested 250ms by either end", () => {
      laidOut();
      const frames: FrameRequestCallback[] = [];
      vi.spyOn(window, "requestAnimationFrame").mockImplementation((step) =>
        frames.push(step),
      );
      const frame = (time: number) =>
        act(() => {
          for (const step of frames.splice(0)) step(time);
        });
      const { container, told } = selectable(null, {
        data: days(Array(200).fill(2)),
      });
      const scroller = slider(container);
      // Read from its end, a browser counts it down from 0, which happy-dom does not.
      Object.defineProperty(scroller, "scrollLeft", {
        value: 0,
        writable: true,
      });
      press(container, 150);
      const by = { clientX: 45 };
      go(container, 150, by);
      frame(1000);
      frame(1240);
      expect(scroller.scrollLeft).toBe(0);
      frame(1250);
      expect(scroller.scrollLeft).toBeLessThan(0);
      const before = scroller.scrollLeft;
      frame(1266);
      expect(scroller.scrollLeft).toBeLessThan(before);
      // Away from the end it stops, and lets go of the day under it by now.
      go(container, 150, { clientX: 200 });
      frame(1282);
      expect(frames).toHaveLength(0);
      lift(container, 150, { clientX: 200 });
      frame(1300);
      expect(told).toHaveLength(1);
    });

    it("selects by a tap, reading the day as well, and lets go of both on the same tap again", () => {
      const { container, told } = selectable();
      const finger = { pointerType: "touch" };
      click(container, 3, finger);
      expect(told).toEqual([from(3)]);
      expect(cell(container, 3).dataset.active).toBe("touch");
      click(container, 3, finger);
      expect(told).toEqual([from(3), null]);
      expect(cell(container, 3).dataset.active).toBeUndefined();
      // A finger drawn across scrolls the weeks, whatever it is let go over.
      press(container, 3, finger);
      lift(container, 9, finger);
      expect(told).toHaveLength(2);
    });

    it("selects by the keys with Shift, a week or a day at a time", () => {
      const { container, told } = selectable();
      const target = slider(container);
      fireEvent.keyDown(target, { key: "End" });
      fireEvent.keyDown(target, { key: "ArrowLeft", shiftKey: true });
      fireEvent.keyDown(target, { key: "ArrowUp", shiftKey: true });
      fireEvent.keyUp(target, { key: "ArrowUp", shiftKey: true });
      expect(told).toEqual([from(5, 13)]);
      fireEvent.keyDown(target, { key: "Escape" });
      expect(told).toEqual([from(5, 13), null]);
      fireEvent.keyDown(target, { key: "Enter" });
      expect(told.at(-1)).toEqual(from(5));
    });

    it("cuts a day it takes a part of at its hours, from the top down, and thins the rest", () => {
      const HOUR = 3_600_000;
      const { container } = draw({
        selected: { start: D(6) + 8 * HOUR, end: D(6) + 20 * HOUR },
      });
      // Tuesday, from a third of it to five sixths.
      expect(line(container)).toBe("M1,1.3333L2,1.3333L2,1.8333L1,1.8333Z");
      const rests = [
        ...container.querySelectorAll<HTMLElement>(
          ".orz-calendar-heatmap-rest",
        ),
      ].map(({ style }) => [
        style.gridColumn,
        style.gridRow,
        Number.parseFloat(style.top).toFixed(1),
        Number.parseFloat(style.height).toFixed(1),
      ]);
      expect(rests).toEqual([
        ["3 / 4", "3 / 4", "0.0", "33.3"],
        ["3 / 4", "3 / 4", "83.3", "16.7"],
      ]);
    });

    it("leaves the line open where what is selected goes on out of its days", () => {
      const { container } = draw({
        selected: { start: D(12), end: D(0) + 40 * 86_400_000 },
      });
      expect(line(container)).toBe("M2,2L2,0L3,0L3,2");
    });

    it("draws nothing where none of its days is selected", () => {
      const { container } = draw({
        selected: {
          start: D(0) + 40 * 86_400_000,
          end: D(0) + 41 * 86_400_000,
        },
      });
      expect(line(container)).toBeUndefined();
      expect(image(container)).not.toBeNull();
    });

    it("counts a day from the reader's own midnights, or from those the app gives", () => {
      laidOut();
      const told: unknown[] = [];
      const inTokyo = (data: CalendarDay[]) =>
        render(
          <TimestampProvider locale="en-US" timeZone="Asia/Tokyo" now={NOW}>
            <CalendarHeatmap
              aria-label="Sign-ins a day"
              data={data}
              label="Sign-ins"
              weekStart={1}
              selected={null}
              onSelectedChange={(next) => told.push(next)}
            />
          </TimestampProvider>,
        ).container;
      click(inTokyo(TWO_WEEKS), 5);
      const nine = 9 * 3_600_000;
      expect(told).toEqual([{ start: D(5) - nine, end: D(6) - nine }]);
      click(
        inTokyo(
          TWO_WEEKS.map((day, i) => ({ ...day, start: D(i), end: D(i + 1) })),
        ),
        5,
      );
      expect(told.at(-1)).toEqual(from(5));
      // One of the two says nothing.
      click(inTokyo(TWO_WEEKS.map((day, i) => ({ ...day, start: D(i) }))), 5);
      expect(told.at(-1)).toEqual({ start: D(5) - nine, end: D(6) - nine });
    });

    it("is a slider on the day read, or on the last where none is", () => {
      const { container } = selectable();
      const target = slider(container);
      expect(target.getAttribute("aria-valuenow")).toBe("13");
      expect(target.getAttribute("aria-valuetext")).toBe(
        "Dec 1: Sign-ins 4 so far",
      );
      fireEvent.keyDown(target, { key: "Home" });
      expect(target.getAttribute("aria-valuenow")).toBe("0");
      expect(target.getAttribute("aria-valuetext")).toBe("Nov 18: Sign-ins 1");
      expect(live(container)).toBe("");
    });

    it("frames the days over them, on a ground under them", () => {
      const { container } = draw({ selected: from(2, 3) });
      const part = (selector: string, property: string) =>
        partCascaded(container.querySelector(selector) as Element, property);
      expect(part(".orz-calendar-heatmap-selection", "fill")).toBe(
        "var(--orz-chart-selection)",
      );
      expect(part(".orz-calendar-heatmap-marks[data-under]", "z-index")).toBe(
        "-1",
      );
      expect(
        part(
          ".orz-calendar-heatmap-selection-edge:not([data-halo])",
          "stroke-width",
        ),
      ).toBe("2px");
      expect(
        part(".orz-calendar-heatmap-selection-edge[data-halo]", "stroke-width"),
      ).toBe("4px");
    });
  });

  it("writes the empty words where there are no days, and holds the place while they load", () => {
    draw({ data: [], empty: "No sign-ins this year" });
    expect(screen.getByText("No sign-ins this year")).not.toBeNull();
    const loading = draw({ data: [], loading: true }).container;
    expect(
      loading.querySelector(
        "[data-slot=delayed-skeleton] [data-slot=skeleton]",
      ),
    ).not.toBeNull();
    expect(
      loading.querySelector("[role=img]")?.getAttribute("tabindex"),
    ).toBeNull();
  });
});
