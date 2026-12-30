import { TimestampProvider } from "@orz/ui/components/timestamp";
import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { type ReactNode, StrictMode, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type CalendarDay, CalendarHeatmap } from "../src/calendar-heatmap.tsx";
import {
  type ActiveSpan,
  type ChartLink,
  type LinkedChartsOptions,
  type TimeSpan,
  useLinkedCharts,
} from "../src/linked-charts.ts";
import { TimeChart, type TimeChartRow } from "../src/time-chart.tsx";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Monday, Nov 16, 2026. */
const FIRST = Date.UTC(2026, 10, 16);
const NOW = Date.UTC(2026, 11, 1, 13);
/** Three weeks of days, and the same three weeks in buckets of `every`. */
const DAYS: CalendarDay[] = Array.from({ length: 21 }, (_, i) => ({
  date: new Date(FIRST + i * DAY).toISOString().slice(0, 10),
  count: i,
}));
type Row = TimeChartRow & { n: number };
const buckets = (every: number): Row[] =>
  Array.from({ length: (21 * DAY) / every }, (_, i) => ({
    start: FIRST + i * every,
    end: FIRST + (i + 1) * every,
    n: i,
  }));

afterEach(() => {
  vi.restoreAllMocks();
});

const inUtc = (children: ReactNode) => (
  <TimestampProvider locale="en-US" timeZone="UTC" now={NOW}>
    {children}
  </TimestampProvider>
);

/** A chart of bars and one of lines, over buckets of their own, and a heatmap, all on one link. */
function Three({
  link,
  bars = 6 * HOUR,
  lines = DAY,
}: {
  link: ChartLink;
  bars?: number;
  lines?: number;
}) {
  return (
    <>
      <div data-testid="bars">
        <TimeChart<Row>
          aria-label="Bars"
          data={buckets(bars)}
          series={[{ key: "n", label: "Bars" }]}
          link={link}
        />
      </div>
      <div data-testid="lines">
        <TimeChart<Row>
          aria-label="Lines"
          data={buckets(lines)}
          series={[{ key: "n", label: "Lines", mark: "line" }]}
          link={link}
        />
      </div>
      <div data-testid="days">
        <CalendarHeatmap
          aria-label="Days"
          data={DAYS}
          label="Days"
          weekStart={1}
          link={link}
        />
      </div>
    </>
  );
}

/** The three as an app joins them, `options` what it gives the link beside what is selected. */
async function linked({
  options = {},
  grains,
  first = null,
  selectable = true,
}: {
  options?: Omit<LinkedChartsOptions, "selected" | "onSelectedChange">;
  grains?: { bars?: number; lines?: number };
  first?: TimeSpan | null;
  selectable?: boolean;
} = {}) {
  const told: (TimeSpan<number> | null)[] = [];
  let draws = 0;
  let set: (selected: TimeSpan | null) => void = () => {};
  function App() {
    draws++;
    const [selected, setSelected] = useState<TimeSpan | null>(first);
    set = setSelected;
    const link = useLinkedCharts({
      ...options,
      ...(selectable
        ? {
            selected,
            onSelectedChange: (next) => {
              told.push(next);
              setSelected(next);
            },
          }
        : { selected }),
    });
    return <Three link={link} {...grains} />;
  }
  const { container, unmount } = render(inUtc(<App />));
  const part = (name: "bars" | "lines" | "days") =>
    container.querySelector<HTMLElement>(
      `[data-testid=${name}]`,
    ) as HTMLElement;
  await waitFor(() => {
    for (const name of ["bars", "lines"] as const)
      expect(
        part(name).querySelectorAll(".orz-chart-tick").length,
      ).toBeGreaterThan(0);
  });
  return {
    part,
    told,
    unmount,
    draws: () => draws,
    select: (selected: TimeSpan | null) => act(() => set(selected)),
  };
}
type Part = Awaited<ReturnType<typeof linked>>["part"];

const plot = (el: HTMLElement) =>
  el.querySelector("[data-slot=chart-plot]") as HTMLElement;
/** A mouse over an instant on a chart. */
function on(el: HTMLElement, time: number) {
  const line = el.querySelector("[data-slot=chart-grid-line]");
  const left = Number(line?.getAttribute("x1"));
  const width = Number(line?.getAttribute("x2")) - left;
  return {
    isPrimary: true,
    pointerId: 1,
    button: 0,
    pointerType: "mouse",
    clientX: left + ((time - FIRST) / (21 * DAY)) * width,
    clientY: 70,
  };
}
const pointAt = (el: HTMLElement, time: number) =>
  fireEvent.pointerMove(plot(el), on(el, time));
const day = (el: HTMLElement, i: number) =>
  el.querySelector(`[data-index="${i}"]`) as HTMLElement;
const pointDay = (el: HTMLElement, i: number) =>
  fireEvent.pointerMove(day(el, i), { pointerType: "mouse" });

const readout = (el: HTMLElement) =>
  el.querySelector("[data-slot=chart-readout]")?.textContent;
/** The day a heatmap reads, by its place in the data. */
const read = (el: HTMLElement) =>
  el.querySelector<HTMLElement>("[data-active]")?.dataset.index;
const has = (el: HTMLElement, name: string) =>
  el.querySelector(`.orz-${name}`) !== null;
/** Where a rect lies across a plot, in days from its left. */
function across(el: HTMLElement, name: string) {
  const rect = el.querySelector(`.orz-${name}`);
  if (!rect) return null;
  const line = el.querySelector("[data-slot=chart-grid-line]");
  const left = Number(line?.getAttribute("x1"));
  const width = Number(line?.getAttribute("x2")) - left;
  const x = Number(rect.getAttribute("x"));
  return [x, x + Number(rect.getAttribute("width"))].map(
    (px) => Math.round(((px - left) / width) * 21 * 5) / 5,
  );
}
const lines = (part: Part) =>
  (["bars", "lines", "days"] as const).map(
    (name) =>
      part(name).querySelector("[aria-live=polite]")?.textContent as string,
  );

describe("what is read on one chart", () => {
  it("is read on the others where its middle is: a bucket's cue, a line and dots, a day ringed", async () => {
    const { part } = await linked();
    // Nov 18, from 6 to 12: its middle is at 9.
    pointAt(part("bars"), FIRST + 2 * DAY + 9 * HOUR);
    expect(readout(part("bars"))).toBe("Nov 18, 6:00 AM – 12:00 PMBars9");
    expect(has(part("lines"), "chart-line-cue")).toBe(true);
    expect(has(part("lines"), "chart-dot")).toBe(true);
    expect(readout(part("lines"))).toBe("Nov 18Lines2");
    expect(read(part("days"))).toBe("2");
    expect(readout(part("days"))).toBe("Nov 18 2");
    fireEvent.pointerLeave(plot(part("bars")), { pointerType: "mouse" });
    for (const name of ["bars", "lines", "days"] as const)
      expect(readout(part(name))).toBeUndefined();
  });

  it("rings every day a bucket longer than one runs over, and reads none of them", async () => {
    const { part } = await linked({ grains: { bars: 7 * DAY } });
    pointAt(part("bars"), FIRST + 10 * DAY);
    expect(readout(part("bars"))).toBe("Nov 23 – 29Bars1");
    // The second week, from its Monday to its Sunday.
    expect(
      part("days")
        .querySelector(".orz-calendar-heatmap-days-cue")
        ?.getAttribute("d"),
    ).toBe("M1,0L2,0L2,7L1,7Z");
    expect(read(part("days"))).toBeUndefined();
    expect(readout(part("days"))).toBeUndefined();
  });

  it("is a band over a day read on the heatmap, and no reading in buckets shorter than it", async () => {
    const { part } = await linked();
    pointDay(part("days"), 4);
    expect(across(part("bars"), "chart-day-cue")).toEqual([4, 5]);
    expect(across(part("bars"), "chart-band-stub")).toEqual([4, 5]);
    expect(has(part("bars"), "chart-band-cue")).toBe(false);
    expect(readout(part("bars"))).toBeUndefined();
  });

  it("is a band and the bucket's own dots and readout where the day lies whole in one", async () => {
    const { part } = await linked({ grains: { bars: 7 * DAY } });
    pointDay(part("days"), 4);
    // A day's bucket, and a week's.
    expect(across(part("lines"), "chart-day-cue")).toEqual([4, 5]);
    expect(has(part("lines"), "chart-dot")).toBe(true);
    expect(has(part("lines"), "chart-line-cue")).toBe(false);
    expect(readout(part("lines"))).toBe("Nov 20Lines4");
    expect(across(part("bars"), "chart-day-cue")).toEqual([4, 5]);
    expect(readout(part("bars"))).toBe("Nov 16 – 22Bars0");
    expect(has(part("bars"), "chart-band-cue")).toBe(false);
  });

  it("washes the band over a stack of areas, which would hide it, and nothing else", async () => {
    function App() {
      const link = useLinkedCharts({
        active: { start: FIRST + DAY, end: FIRST + 2 * DAY },
      });
      return inUtc(
        <TimeChart<Row>
          aria-label="Areas"
          data={buckets(6 * HOUR)}
          series={[{ key: "n", label: "Areas", mark: "area" }]}
          stack
          link={link}
        />,
      );
    }
    const { container } = render(<App />);
    await waitFor(() =>
      expect(container.querySelectorAll(".orz-chart-day-cue")).toHaveLength(2),
    );
    expect(
      container.querySelector(
        ".recharts-zIndex-layer_160 .orz-chart-day-cue[data-over]",
      ),
    ).not.toBeNull();
    const { part } = await linked();
    pointDay(part("days"), 4);
    expect(part("bars").querySelectorAll(".orz-chart-day-cue")).toHaveLength(1);
  });

  it("is nothing on a chart whose time it lies out of", async () => {
    const { part } = await linked({
      options: {
        active: { start: FIRST - DAY, end: FIRST, at: FIRST - DAY / 2 },
      },
    });
    for (const name of ["bars", "lines", "days"] as const)
      expect(readout(part(name))).toBeUndefined();
    const after = await linked({
      options: { active: { start: FIRST + 30 * DAY, end: FIRST + 31 * DAY } },
    });
    expect(has(after.part("bars"), "chart-day-cue")).toBe(false);
    expect(read(after.part("days"))).toBeUndefined();
  });

  it("goes with the chart it is read on", async () => {
    function App({ whole }: { whole: boolean }) {
      const link = useLinkedCharts();
      return inUtc(
        <>
          {whole && (
            <CalendarHeatmap
              aria-label="First"
              data={DAYS}
              label="Days"
              link={link}
            />
          )}
          <CalendarHeatmap
            aria-label="Second"
            data={DAYS}
            label="Days"
            link={link}
          />
        </>,
      );
    }
    const { container, rerender } = render(<App whole />);
    pointDay(container, 4);
    expect(container.querySelectorAll("[data-active]")).toHaveLength(2);
    rerender(<App whole={false} />);
    expect(container.querySelectorAll("[data-active]")).toHaveLength(0);
  });

  it("is told to the app in instants, and to each chart in its own rows", async () => {
    const told: (ActiveSpan<number> | null)[] = [];
    const { part } = await linked({
      options: { onActiveChange: (active) => told.push(active) },
    });
    pointAt(part("bars"), FIRST + HOUR);
    pointAt(part("bars"), FIRST + 2 * HOUR);
    pointDay(part("days"), 4);
    expect(told).toEqual([
      { start: FIRST, end: FIRST + 6 * HOUR, at: FIRST + 3 * HOUR },
      { start: FIRST + 4 * DAY, end: FIRST + 5 * DAY },
    ]);
  });

  it("is the app's where it gives active: the charts only ask", async () => {
    const asked = vi.fn();
    const { part } = await linked({
      options: {
        active: { start: FIRST + DAY, end: FIRST + 2 * DAY },
        onActiveChange: asked,
      },
    });
    expect(read(part("days"))).toBe("1");
    expect(across(part("bars"), "chart-day-cue")).toEqual([1, 2]);
    pointDay(part("days"), 4);
    expect(asked).toHaveBeenLastCalledWith({
      start: FIRST + 4 * DAY,
      end: FIRST + 5 * DAY,
    });
    expect(read(part("days"))).toBe("1");
  });

  it("is said by the chart the reader is on, and by no other", async () => {
    const { part } = await linked({ selectable: false });
    const svg = part("lines").querySelector(
      ".recharts-surface",
    ) as SVGSVGElement;
    fireEvent.keyDown(svg, { key: "Home" });
    expect(lines(part)).toEqual(["", "Nov 16: Lines 0", ""]);
    pointDay(part("days"), 4);
    expect(lines(part)).toEqual(["", "", "Nov 20: Days 4"]);
  });

  it("keeps the reader's place in a day the clocks jumped over", () => {
    function App() {
      const link = useLinkedCharts();
      return (
        <TimestampProvider locale="en-US" timeZone="Pacific/Apia" now={NOW}>
          <CalendarHeatmap
            aria-label="Days"
            data={["2011-12-29", "2011-12-30", "2011-12-31"].map((date) => ({
              date,
              count: 1,
            }))}
            label="Days"
            link={link}
          />
        </TimestampProvider>
      );
    }
    const { container } = render(<App />);
    const image = container.querySelector("[role=img]") as HTMLElement;
    fireEvent.keyDown(image, { key: "End" });
    fireEvent.keyDown(image, { key: "ArrowUp" });
    expect(read(container)).toBe("1");
    fireEvent.keyDown(image, { key: "ArrowUp" });
    expect(read(container)).toBe("0");
  });
});

describe("what is selected on one chart", () => {
  const frame = (part: Part) =>
    part("days")
      .querySelector(".orz-calendar-heatmap-selection-edge:not([data-halo])")
      ?.getAttribute("d");

  it("is drawn on them all as it is dragged, and told to the app once it is let go", async () => {
    const { part, told } = await linked();
    const bars = part("bars");
    const at = (hours: number) => on(bars, FIRST + hours * HOUR);
    // From 6 on the first day to 18 on the second.
    fireEvent.pointerDown(plot(bars), at(9));
    fireEvent.pointerMove(window, at(39));
    expect(told).toEqual([]);
    expect(across(bars, "chart-selection")).toEqual([0.2, 1.8]);
    expect(across(part("lines"), "chart-selection")).toEqual([0.2, 1.8]);
    expect(frame(part)).toBe("M0,0.25L1,0.25L1,1.75L0,1.75Z");
    // Each says it in rows of its own.
    expect(readout(bars)).toBe("Nov 16, 6:00 AM – Nov 17, 6:00 PM");
    expect(readout(part("lines"))).toBe("Nov 16 – 17");
    expect(readout(part("days"))).toBe("Nov 16 – 17");
    fireEvent.pointerUp(plot(bars), at(39));
    expect(told).toEqual([{ start: FIRST + 6 * HOUR, end: FIRST + 42 * HOUR }]);
    expect(frame(part)).toBe("M0,0.25L1,0.25L1,1.75L0,1.75Z");
    expect(lines(part)).toEqual([
      "Selected Nov 16, 6:00 AM – Nov 17, 6:00 PM",
      "",
      "",
    ]);
  });

  it("goes on from another chart's with Shift, and is cleared from any of them", async () => {
    const { part, told, select } = await linked();
    const days = part("days");
    const click = (el: HTMLElement, more: object) => {
      fireEvent.pointerDown(el, { ...more, isPrimary: true, button: 0 });
      fireEvent.pointerUp(el, more);
    };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        if (this.matches("[data-weekdays]")) return new DOMRect(0, 0, 38, 16);
        if (!this.matches("[data-index]")) return new DOMRect(0, 0, 400, 160);
        const [column, row] = [this.style.gridColumn, this.style.gridRow].map(
          Number,
        ) as [number, number];
        return new DOMRect(12 + column * 14, row * 14, 12, 12);
      },
    );
    const at = (i: number) => {
      const { x, y } = day(days, i).getBoundingClientRect();
      return { pointerId: 1, clientX: x + 6, clientY: y + 6 };
    };
    click(day(days, 2), at(2));
    expect(told.at(-1)).toEqual({
      start: FIRST + 2 * DAY,
      end: FIRST + 3 * DAY,
    });
    const { clientX, clientY } = on(part("lines"), FIRST + 5.5 * DAY);
    click(plot(part("lines")), {
      pointerId: 1,
      clientX,
      clientY,
      shiftKey: true,
    });
    expect(told.at(-1)).toEqual({
      start: FIRST + 2 * DAY,
      end: FIRST + 6 * DAY,
    });
    fireEvent.keyDown(part("days").querySelector("[role=slider]") as Element, {
      key: "Escape",
    });
    expect(told.at(-1)).toBeNull();
    expect(lines(part)).toEqual(["", "", "Selection cleared"]);
    // The app's own word on it is no chart's to say.
    select({ start: FIRST, end: FIRST + DAY });
    expect(frame(part)).toBe("M0,0L1,0L1,1L0,1Z");
    select(null);
    expect(frame(part)).toBeUndefined();
    expect(told).toHaveLength(3);
  });

  it("is drawn and not the reader's to change where the app does not hear of it", async () => {
    const { part } = await linked({
      first: { start: FIRST, end: FIRST + DAY },
      selectable: false,
    });
    expect(across(part("bars"), "chart-selection")).toEqual([0, 1]);
    expect(frame(part)).toBe("M0,0L1,0L1,1L0,1Z");
    expect(document.querySelector("[role=slider]")).toBeNull();
  });

  it("draws the charts at a step of the pointer or of a drag, and not the app", async () => {
    const { part, draws } = await linked();
    const before = draws();
    const bars = part("bars");
    pointAt(bars, FIRST + HOUR);
    pointAt(bars, FIRST + 3 * DAY);
    pointDay(part("days"), 4);
    fireEvent.pointerDown(plot(bars), on(bars, FIRST + HOUR));
    fireEvent.pointerMove(window, on(bars, FIRST + 3 * DAY));
    fireEvent.pointerMove(window, on(bars, FIRST + 5 * DAY));
    expect(draws()).toBe(before);
    fireEvent.pointerUp(plot(bars), on(bars, FIRST + 5 * DAY));
    expect(draws()).toBe(before + 1);
  });

  it("is called off with the chart it is dragged on", async () => {
    let show: (bars: boolean) => void = () => {};
    const told = vi.fn();
    function App() {
      const [bars, setBars] = useState(true);
      show = setBars;
      const link = useLinkedCharts({ selected: null, onSelectedChange: told });
      return inUtc(
        <>
          {bars && (
            <TimeChart<Row>
              aria-label="Bars"
              data={buckets(DAY)}
              series={[{ key: "n", label: "Bars" }]}
              link={link}
            />
          )}
          <CalendarHeatmap
            aria-label="Days"
            data={DAYS}
            label="Days"
            link={link}
          />
        </>,
      );
    }
    const { container } = render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    await waitFor(() =>
      expect(
        container.querySelectorAll(".orz-chart-tick").length,
      ).toBeGreaterThan(0),
    );
    fireEvent.pointerDown(plot(container), on(container, FIRST + HOUR));
    fireEvent.pointerMove(window, on(container, FIRST + 5 * DAY));
    expect(has(container, "calendar-heatmap-selection")).toBe(true);
    act(() => show(false));
    expect(has(container, "calendar-heatmap-selection")).toBe(false);
    fireEvent.pointerUp(window, { pointerId: 1 });
    expect(told).not.toHaveBeenCalled();
  });
});

describe("a chart with a link and props of its own", () => {
  it("goes by the link", () => {
    const own = vi.fn();
    const told = vi.fn();
    function App() {
      const link = useLinkedCharts({
        selected: { start: FIRST, end: FIRST + DAY },
        onSelectedChange: told,
      });
      return inUtc(
        <CalendarHeatmap
          aria-label="Days"
          data={DAYS}
          label="Days"
          weekStart={1}
          link={link}
          active={9}
          selected={{ start: FIRST + 8 * DAY, end: FIRST + 9 * DAY }}
          onSelectedChange={own}
        />,
      );
    }
    const { container } = render(<App />);
    expect(read(container)).toBeUndefined();
    expect(
      container
        .querySelector(".orz-calendar-heatmap-selection-edge")
        ?.getAttribute("d"),
    ).toBe("M0,0L1,0L1,1L0,1Z");
    const slider = container.querySelector("[role=slider]") as HTMLElement;
    fireEvent.keyDown(slider, { key: "End" });
    expect(read(container)).toBe("20");
    fireEvent.keyDown(slider, { key: "Enter" });
    expect(told).toHaveBeenCalledWith({
      start: FIRST + 20 * DAY,
      end: FIRST + 21 * DAY,
    });
    expect(own).not.toHaveBeenCalled();
  });
});

describe("a link on the server", () => {
  function App() {
    const link = useLinkedCharts({
      selected: { start: FIRST + DAY, end: FIRST + 3 * DAY },
      onSelectedChange: () => {},
    });
    return inUtc(<Three link={link} />);
  }

  it("draws what is selected from the first, and hydrates to the same", async () => {
    const html = renderToString(<App />);
    expect(html).toContain("orz-calendar-heatmap-selection-edge");
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const wrong: unknown[] = [];
    const root = await act(async () =>
      hydrateRoot(container, <App />, {
        onRecoverableError: (error) => wrong.push(error),
      }),
    );
    expect(wrong).toEqual([]);
    act(() => root.unmount());
    container.remove();
  });
});
