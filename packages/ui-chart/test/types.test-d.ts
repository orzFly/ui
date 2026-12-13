import { describe, expectTypeOf, it } from "vitest";
import type { Named, NumericKeys, StringKeys } from "../src/lib/types.ts";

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
