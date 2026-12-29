import { describe, expectTypeOf, it } from "vitest";
import type { Named, NumericKeys, StringKeys } from "../src/lib/types.ts";
import type { TimeChartProps, TimeChartSeries } from "../src/time-chart.tsx";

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
