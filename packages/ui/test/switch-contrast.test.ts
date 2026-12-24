import { afterEach, expect, it } from "vitest";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { partClass } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";
import { contrast, mix, oklab } from "./theme-colour.ts";

// A switch that is off is found by its groove alone, and it stands on any of the five layers: a
// setting in a sheet or a popover, on a card, in a bar. On dark one grey met the popover's own colour
// and left the knob floating, so it is held to every layer of every palette here.

/** The library's own floors: a 1px line needs more contrast to be seen than a fill as wide as the track. */
const FILL = 1.2;
const LINE = 1.4;

const LAYERS = ["shell", "paper", "groove", "block", "float"] as const;
const RIM = "--tw-inset-ring-shadow";

function bare(state: "checked" | "unchecked") {
  const el = document.createElement("button");
  el.className = partClass("switch");
  el.dataset.state = state;
  document.body.append(el);
  return el;
}
afterEach(() => {
  document.body.replaceChildren();
});

const flat = (value: string | undefined) =>
  (value ?? "").replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")");

it("a switch's off track parts from every layer it may stand on, in every palette", () => {
  const off = bare("unchecked");
  expect(partCascaded(off, "background-color")).toBe("var(--orz-switch-off)");
  expect(partCascaded(off, "background-color", { dark: true })).toBe(
    "var(--orz-switch-off)",
  );
  const share = Number(
    /^color-mix\(in oklab, var\(--orz-color-groove\), var\(--orz-input\) (\d+)%\)$/.exec(
      flat(partCascaded(off, "--orz-switch-off")),
    )?.[1],
  );
  expect(share).toBeGreaterThan(0);
  expect(partCascaded(off, "--orz-switch-off", { dark: true })).toBe(
    "var(--orz-color-field)",
  );
  expect(partCascaded(off, RIM)).toBeUndefined();
  expect(partCascaded(off, RIM, { dark: true })).toContain("inset 0 0 0 1px");
  expect(partCascaded(off, "--tw-inset-ring-color", { dark: true })).toBe(
    "var(--orz-input)",
  );

  const lost = PALETTES.flatMap(({ name, scheme, tokens }) => {
    const on = surfacesOf(tokens, scheme);
    const input = oklab(tokens.input);
    const fill =
      scheme === "dark" ? on.field : mix(input, on.groove, share / 100);
    return LAYERS.flatMap((layer) => {
      const filled = contrast(fill, on[layer]);
      const lined = scheme === "dark" ? contrast(input, on[layer]) : 1;
      return filled >= FILL || lined >= LINE
        ? []
        : [`${name} ${layer} ${filled.toFixed(2)} ${lined.toFixed(2)}`];
    });
  });
  expect(PALETTES.length).toBeGreaterThan(100);
  expect(lost).toEqual([]);
});

it("a switch that is on is its fill alone, with no rim round it", () => {
  const on = bare("checked");
  for (const dark of [false, true])
    expect(partCascaded(on, "background-color", { dark })).toBe(
      "var(--orz-switch-on)",
    );
  expect(partCascaded(on, RIM, { dark: true })).toContain("inset 0 0 0 0");
});
