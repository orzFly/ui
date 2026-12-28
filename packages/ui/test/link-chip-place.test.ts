import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type Box,
  place,
  samePlacement,
  visibleEnds,
} from "../src/components/link-chip/place.ts";

const box = (left: number, top: number, width: number, height = 20): Box => ({
  left,
  top,
  width,
  height,
  right: left + width,
});
const WITHIN = { left: 0, right: 300 };
const ACTION = 22;

describe("place", () => {
  const at = (given: Partial<Parameters<typeof place>[0]>) =>
    place({
      pieces: [box(40, 0, 100)],
      mark: box(137, 1, 0),
      action: ACTION,
      within: WITHIN,
      rtl: false,
      ...given,
    });

  it("counts from the mark after the chip", () => {
    expect(at({})).toEqual({
      pieces: [{ start: -97, top: -1, width: 100, height: 20 }],
      tucked: false,
    });
  });

  it("has a piece for each line, the last one's last", () => {
    const placed = at({
      pieces: [box(200, 0, 90), box(0, 22, 60)],
      mark: box(57, 23, 0),
    });
    expect(placed?.pieces).toEqual([
      { start: 143, top: -23, width: 90, height: 20 },
      { start: -57, top: -1, width: 60, height: 20 },
    ]);
  });

  it("goes by the chip where the mark was put on the next line", () => {
    const placed = at({ pieces: [box(180, 0, 90)], mark: box(0, 22, 0) });
    expect(placed?.pieces).toEqual([
      { start: 180, top: -22, width: 90, height: 20 },
    ]);
  });

  it("is tucked in where the action and the ground past it do not fit", () => {
    const ends = (right: number) =>
      at({ pieces: [box(right - 80, 0, 80)], mark: box(right, 0, 0) })?.tucked;
    expect(ends(300 - ACTION - 4)).toBe(false);
    expect(ends(300 - ACTION - 3)).toBe(true);
    // What fits is asked of the last line alone.
    expect(
      at({ pieces: [box(200, 0, 100), box(0, 22, 60)], mark: box(57, 22, 0) })
        ?.tucked,
    ).toBe(false);
  });

  it("read from the right, counts from the mark's right and ends at the left", () => {
    const placed = at({
      pieces: [box(100, 0, 80)],
      mark: box(103, 0, 0),
      rtl: true,
    });
    expect(placed).toEqual({
      pieces: [{ start: -77, top: 0, width: 80, height: 20 }],
      tucked: false,
    });
    expect(at({ pieces: [box(25, 0, 80)], rtl: true })?.tucked).toBe(true);
    expect(at({ pieces: [box(26, 0, 80)], rtl: true })?.tucked).toBe(false);
  });

  it("is nowhere for a chip that is not drawn", () => {
    expect(at({ pieces: [] })).toBeNull();
    expect(at({ pieces: [box(0, 0, 0, 0)] })).toBeNull();
  });

  it("knows a placement that draws the same", () => {
    expect(samePlacement(at({}), at({}))).toBe(true);
    expect(samePlacement(at({}), at({ mark: box(138, 1, 0) }))).toBe(false);
    expect(samePlacement(at({}), at({ within: { left: 0, right: 150 } }))).toBe(
      false,
    );
    expect(samePlacement(null, null)).toBe(true);
    expect(samePlacement(at({}), null)).toBe(false);
  });
});

describe("visibleEnds", () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  function stand(outer: string, left: number, width: number) {
    document.body.innerHTML = `<div id="outer" style="${outer}"><p><span id="line" style="overflow: hidden"><b id="el">x</b></span></p></div>`;
    const el = document.getElementById("outer") as HTMLElement;
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue(
      new DOMRect(left, 0, width, 50),
    );
    vi.spyOn(el, "clientWidth", "get").mockReturnValue(width);
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(
      800,
    );
    return document.getElementById("el") as HTMLElement;
  }

  it("are the window's where nothing on the way clips", () => {
    expect(visibleEnds(stand("", 100, 200))).toEqual({ left: 0, right: 800 });
  });

  it("are the nearest box's that clips or scrolls sideways, not a span's", () => {
    for (const overflow of ["auto", "hidden", "clip"])
      expect(
        visibleEnds(stand(`overflow-x: ${overflow}`, 100, 200)),
        overflow,
      ).toEqual({ left: 100, right: 300 });
  });

  it("never lie past the window", () => {
    expect(visibleEnds(stand("overflow-x: auto", -50, 1000))).toEqual({
      left: 0,
      right: 800,
    });
  });
});
