import { describe, expectTypeOf, it } from "vitest";
import {
  CalendarHeatmap,
  type CalendarHeatmapProps,
} from "../src/calendar-heatmap.tsx";
import type { Named, NumericKeys, StringKeys } from "../src/lib/types.ts";
import type { ChartLink, LinkedChartsOptions } from "../src/linked-charts.ts";
import {
  TimeChart,
  type TimeChartProps,
  type TimeChartSeries,
  type TimeSpan,
} from "../src/time-chart.tsx";

type Row = {
  start: string;
  end?: string;
  partial?: boolean;
  signIns: number;
  remaining: number | null;
  completed?: number;
  label: string;
};

describe("NumericKeys", () => {
  it("takes the fields that hold numbers, null or nothing", () => {
    expectTypeOf<NumericKeys<Row>>().toEqualTypeOf<
      "signIns" | "remaining" | "completed"
    >();
  });

  it("leaves out the times and the partial flag", () => {
    expectTypeOf<"start">().not.toExtend<NumericKeys<Row>>();
    expectTypeOf<"partial">().not.toExtend<NumericKeys<Row>>();
  });
});

describe("a chart's series", () => {
  type Series = TimeChartProps<Row>["series"][number];
  const band = {
    key: "remaining",
    label: "Remaining",
    mark: "band",
    between: ["completed", "signIns"],
  } as const;

  it("takes a band between two of the row's fields", () => {
    expectTypeOf(band).toExtend<Series>();
  });

  it("refuses a band between nothing, or a field the row lacks or holds no number in", () => {
    const { between: _, ...alone } = band;
    expectTypeOf(alone).not.toExtend<Series>();
    expectTypeOf({
      ...band,
      between: ["completed"] as const,
    }).not.toExtend<Series>();
    expectTypeOf({
      ...band,
      between: ["completed", "scope"] as const,
    }).not.toExtend<Series>();
    expectTypeOf({
      ...band,
      between: ["completed", "label"] as const,
    }).not.toExtend<Series>();
    const { between } = band;
    // @ts-expect-error A line lies between nothing.
    const line: Series = { key: "signIns", label: "A", mark: "line", between };
    expectTypeOf(line).toExtend<Series>();
  });

  it("still takes what was written before there were bands", () => {
    const list: TimeChartSeries<Row>[] = [
      { key: "signIns", label: "Sign-ins" },
    ];
    expectTypeOf(list).toExtend<TimeChartProps<Row>["series"]>();
    const write = (value: number, series?: TimeChartSeries<Row>) =>
      series?.curve === "step" ? `${value} held` : `${value}`;
    expectTypeOf(write).toExtend<
      NonNullable<TimeChartProps<Row>["formatValue"]>
    >();
  });
});

describe("a chart's props", () => {
  const onSelectedChange = (_: TimeSpan<number> | null) => {};
  const common = { "aria-label": "A", data: [], series: [] };

  // Each a way an app wraps a chart, which a union of shapes more than its name's two would break.
  it("are wrapped by a component that names the chart itself", () => {
    type Time = Omit<TimeChartProps<Row>, "aria-label" | "aria-labelledby">;
    const time = (props: Time) =>
      TimeChart<Row>({ "aria-label": "A", ...props });
    expectTypeOf(time).parameter(0).toEqualTypeOf<Time>();
    type Days = Omit<CalendarHeatmapProps, "aria-label" | "aria-labelledby">;
    const days = (props: Days) =>
      CalendarHeatmap({ "aria-label": "A", ...props });
    expectTypeOf(days).parameter(0).toEqualTypeOf<Days>();
  });

  it("are taken by their name, and wrapped by a component with a prop fewer or more", () => {
    type Time = Extract<TimeChartProps<Row>, { "aria-label": string }>;
    const time = (props: Omit<Time, "series">) =>
      TimeChart<Row>({ ...props, series: [] });
    expectTypeOf(time).returns.toEqualTypeOf<
      ReturnType<typeof TimeChart<Row>>
    >();
    interface NotedTime extends Time {
      note: string;
    }
    const noted = ({ note: _, ...props }: NotedTime) => TimeChart<Row>(props);
    expectTypeOf(noted).parameter(0).toExtend<Time>();
    type Days = Extract<CalendarHeatmapProps, { "aria-label": string }>;
    const days = (props: Omit<Days, "label">) =>
      CalendarHeatmap({ ...props, label: "A" });
    expectTypeOf(days).returns.toEqualTypeOf<
      ReturnType<typeof CalendarHeatmap>
    >();
    interface NotedDays extends Days {
      note: string;
    }
    const notedDays = ({ note: _, ...props }: NotedDays) =>
      CalendarHeatmap(props);
    expectTypeOf(notedDays).parameter(0).toExtend<Days>();
  });

  it("take what is selected in any form of time, and each of the rest by itself", () => {
    type Props = TimeChartProps<Row>;
    expectTypeOf(common).toExtend<Props>();
    expectTypeOf({ ...common, active: 2 }).toExtend<Props>();
    expectTypeOf({
      ...common,
      selected: { start: new Date(), end: "2026-12-01" },
    }).toExtend<Props>();
    expectTypeOf({
      ...common,
      selected: null,
      onSelectedChange,
    }).toExtend<Props>();
    expectTypeOf({ ...common, onSelectedChange }).toExtend<Props>();
    expectTypeOf({
      ...common,
      link: {} as ChartLink,
      selected: null,
    }).toExtend<Props>();
  });
});

describe("what useLinkedCharts takes and gives", () => {
  it("is what is selected with what hears of it", () => {
    const onSelectedChange = (_: TimeSpan<number> | null) => {};
    expectTypeOf({}).toExtend<LinkedChartsOptions>();
    expectTypeOf({
      selected: null,
      onSelectedChange,
    }).toExtend<LinkedChartsOptions>();
    expectTypeOf({ onSelectedChange }).not.toExtend<LinkedChartsOptions>();
  });

  it("is a link, and no object of an app's own", () => {
    expectTypeOf({}).not.toExtend<ChartLink>();
  });
});

describe("StringKeys", () => {
  it("takes the fields that hold strings", () => {
    expectTypeOf<StringKeys<Row>>().toEqualTypeOf<"start" | "label">();
  });
});

describe("Named", () => {
  it("takes a label or a labelledby", () => {
    expectTypeOf({ "aria-label": "Sign-ins" }).toExtend<Named>();
    expectTypeOf({ "aria-labelledby": "title" }).toExtend<Named>();
  });

  it("refuses both, and neither", () => {
    expectTypeOf({
      "aria-label": "Sign-ins",
      "aria-labelledby": "title",
    }).not.toExtend<Named>();
    expectTypeOf({}).not.toExtend<Named>();
  });
});
