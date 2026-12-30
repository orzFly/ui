import { TimestampProvider } from "@orz/ui/components/timestamp";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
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
