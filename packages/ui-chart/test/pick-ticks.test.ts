import { describe, expect, it } from "vitest";
import { labelSpan, pickTicks } from "../src/lib/pick-ticks.ts";
import type { TimeTick } from "../src/lib/time-ticks.ts";

/** A tick of a row of `count` buckets, at bucket `i`. */
function bucket(i: number, count: number, dayStart = false): TimeTick {
  return {
    value: i,
    time: i,
    at: i === 0 ? 0 : i === count - 1 ? 1 : (i + 0.5) / count,
    edge: i === 0 ? "start" : i === count - 1 ? "end" : "middle",
    dayStart,
  };
}

/** Every label 40px wide. */
const forty = () => 40;
const values = (ticks: TimeTick[]) => ticks.map((tick) => tick.value);

describe("pickTicks", () => {
  // The candidates of 14 days, as bucketTicks gives them.
  const days = [0, 1, 4, 7, 10, 13].map((i) => bucket(i, 14));

  it("keeps the ends first, then from the middle out, each clear of the next by 12px", () => {
    // 330px: each bucket 23.6px, so the 19th crowds the 18th; the rest fit.
    expect(values(pickTicks(days, 330, forty))).toEqual([0, 4, 7, 10, 13]);
  });

  it("keeps more where the plot is wider", () => {
    expect(values(pickTicks(days, 800, forty))).toEqual([0, 1, 4, 7, 10, 13]);
  });

  it("keeps the ends alone where nothing else fits", () => {
    expect(values(pickTicks(days, 120, forty))).toEqual([0, 13]);
  });

  it("keeps the first end alone where the two would touch", () => {
    expect(values(pickTicks(days, 70, forty))).toEqual([0]);
  });

  it("keeps a midnight before a tick nearer the middle", () => {
    // The 23rd of 48 sits at the middle, too near the midnight before it for both.
    const hours = [
      bucket(0, 48),
      bucket(14, 48, true),
      bucket(22, 48),
      bucket(32, 48, true),
      bucket(47, 48),
    ];
    const wide = () => 70;
    expect(values(pickTicks(hours, 400, wide))).toEqual([0, 14, 32, 47]);
  });

  it("sets the first label from the left edge and the last up to the right", () => {
    expect(labelSpan(bucket(0, 14), 40, 330)).toEqual([0, 40]);
    expect(labelSpan(bucket(13, 14), 40, 330)).toEqual([290, 330]);
    expect(labelSpan(bucket(7, 14), 40, 280)).toEqual([130, 170]);
  });

  it("keeps a label inside the plot", () => {
    const near: TimeTick = {
      value: 1,
      time: 1,
      at: 0.02,
      edge: "middle",
      dayStart: false,
    };
    expect(pickTicks([near], 300, forty)).toEqual([]);
  });

  it("keeps nothing before the plot is measured", () => {
    expect(pickTicks(days, 0, forty)).toEqual([]);
  });
});
