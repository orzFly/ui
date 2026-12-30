import { describe, expectTypeOf, it } from "vitest";
import type { Named, NumericKeys, StringKeys } from "../src/lib/types.ts";
import type { ChartLink, LinkedChartsOptions } from "../src/linked-charts.ts";
import type {
  TimeChartProps,
  TimeChartSeries,
  TimeSpan,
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

describe("a chart's selection", () => {
  type Common = Pick<
    TimeChartProps<Row> & { "aria-label": string },
    "aria-label" | "data" | "series"
  >;
  const common: Common = { "aria-label": "A", data: [], series: [] };
  const onSelectedChange = (_: TimeSpan<number> | null) => {};

  it("goes with what hears of its changes, `null` for none", () => {
    const both = { ...common, selected: null, onSelectedChange };
    expectTypeOf(both).toExtend<TimeChartProps<Row>>();
    expectTypeOf({
      ...common,
      selected: { start: new Date(), end: "2026-12-01" },
    }).toExtend<TimeChartProps<Row>>();
    expectTypeOf(common).toExtend<TimeChartProps<Row>>();
  });

  it("is asked for where the reader may change it", () => {
    expectTypeOf({ ...common, onSelectedChange }).not.toExtend<
      TimeChartProps<Row>
    >();
    expectTypeOf({
      ...common,
      selected: undefined,
      onSelectedChange,
    }).not.toExtend<TimeChartProps<Row>>();
  });
});

describe("a chart's link", () => {
  const common = { "aria-label": "A", data: [], series: [] };
  const link = {} as ChartLink;

  it("takes the place of what the chart would hold itself", () => {
    expectTypeOf({ ...common, link }).toExtend<TimeChartProps<Row>>();
    expectTypeOf({ ...common, active: 2 }).toExtend<TimeChartProps<Row>>();
    expectTypeOf({ ...common, link, selected: null }).not.toExtend<
      TimeChartProps<Row>
    >();
    expectTypeOf({ ...common, link, active: 2 }).not.toExtend<
      TimeChartProps<Row>
    >();
  });

  it("is no object of an app's own", () => {
    expectTypeOf({}).not.toExtend<ChartLink>();
  });

  it("takes what is selected with what hears of it", () => {
    const onSelectedChange = (_: TimeSpan<number> | null) => {};
    expectTypeOf({}).toExtend<LinkedChartsOptions>();
    expectTypeOf({
      selected: null,
      onSelectedChange,
    }).toExtend<LinkedChartsOptions>();
    expectTypeOf({ onSelectedChange }).not.toExtend<LinkedChartsOptions>();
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
