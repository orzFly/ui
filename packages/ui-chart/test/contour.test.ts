import { describe, expect, it } from "vitest";
import { edgeOf, outline, pathOf } from "../src/lib/contour.ts";

describe("outline", () => {
  it("is a box in one week, a part of a day at its share of the row", () => {
    // From 8 to 20 on the first week's Wednesday.
    expect(outline(2 + 8 / 24, 2 + 20 / 24)).toEqual([
      [
        [0, 2 + 8 / 24],
        [1, 2 + 8 / 24],
        [1, 2 + 20 / 24],
        [0, 2 + 20 / 24],
      ],
    ]);
  });

  it("ends at a week's foot, not the next one's top", () => {
    expect(outline(5, 7)).toEqual([
      [
        [0, 5],
        [1, 5],
        [1, 7],
        [0, 7],
      ],
    ]);
  });

  it("is two boxes over two weeks that do not meet", () => {
    expect(outline(5, 9)).toEqual([
      [
        [0, 5],
        [1, 5],
        [1, 7],
        [0, 7],
      ],
      [
        [1, 0],
        [2, 0],
        [2, 2],
        [1, 2],
      ],
    ]);
  });

  it("is one shape over two weeks that meet", () => {
    expect(outline(3, 12)).toEqual([
      [
        [0, 3],
        [1, 3],
        [1, 0],
        [2, 0],
        [2, 5],
        [1, 5],
        [1, 7],
        [0, 7],
      ],
    ]);
  });

  it("is one shape over many, with no corner where a week is whole", () => {
    expect(outline(0, 26)).toEqual([
      [
        [0, 0],
        [1, 0],
        [4, 0],
        [4, 5],
        [3, 5],
        [3, 7],
        [0, 7],
      ],
    ]);
  });
});

describe("pathOf", () => {
  it("closes each shape", () => {
    expect(pathOf(outline(5, 9))).toBe("M0,5L1,5L1,7L0,7ZM1,0L2,0L2,2L1,2Z");
  });
});

describe("edgeOf", () => {
  it("is the whole outline of a run with both ends in the grid", () => {
    expect(edgeOf(outline(3, 12), true, true)).toBe(pathOf(outline(3, 12)));
  });

  it("leaves the first day's top open where the run begins before it", () => {
    expect(edgeOf(outline(2, 5), false, true)).toBe("M1,2L1,5L0,5L0,2");
    expect(edgeOf(outline(3, 12), false, true)).toBe(
      "M1,3L1,0L2,0L2,5L1,5L1,7L0,7L0,3",
    );
  });

  it("leaves the last day's foot open where the run goes on after it", () => {
    expect(edgeOf(outline(5, 9), true, false)).toBe(
      "M0,5L1,5L1,7L0,7ZM1,2L1,0L2,0L2,2",
    );
    expect(edgeOf(outline(3, 14), true, false)).toBe(
      "M1,7L0,7L0,3L1,3L1,0L2,0L2,7",
    );
  });

  it("leaves two lines of a run that goes on both ways", () => {
    expect(edgeOf(outline(2, 5), false, false)).toBe("M0,5L0,2M1,2L1,5");
  });
});
