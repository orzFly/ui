import { afterEach, describe, expect, it } from "vitest";
import { arrowAlong, isRtl } from "../src/lib/direction.ts";

afterEach(() => {
  document.body.innerHTML = "";
});

/** A box laid out in `direction`, in another that is not: the test DOM works no `dir` out. */
function box(direction: "ltr" | "rtl"): HTMLElement {
  const page = document.createElement("div");
  page.style.direction = direction === "ltr" ? "rtl" : "ltr";
  const el = document.createElement("div");
  el.style.direction = direction;
  page.append(el);
  document.body.append(page);
  return el;
}

describe("isRtl", () => {
  it("reads the element's own direction, not the one around it", () => {
    expect(isRtl(box("rtl"))).toBe(true);
    expect(isRtl(box("ltr"))).toBe(false);
  });

  it("is false for no element", () => {
    expect(isRtl(null)).toBe(false);
    expect(isRtl(undefined)).toBe(false);
  });
});

describe("arrowAlong", () => {
  it.each([
    ["ltr", "ArrowRight", "on"],
    ["ltr", "ArrowLeft", "back"],
    ["rtl", "ArrowLeft", "on"],
    ["rtl", "ArrowRight", "back"],
  ] as const)("%s: %s goes %s", (direction, key, way) => {
    expect(arrowAlong(key, box(direction))).toBe(way);
  });

  it("is undefined for any other key", () => {
    for (const key of ["ArrowUp", "ArrowDown", "Home", "a"])
      expect(arrowAlong(key, box("rtl"))).toBeUndefined();
  });
});
