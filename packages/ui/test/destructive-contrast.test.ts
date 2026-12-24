import { inksOf } from "@orz/themes";
import { afterEach, describe, expect, it } from "vitest";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { partClass } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";
import { contrast, mix, oklab, over, read } from "./theme-colour.ts";

// Badge's look and a menu row's are their own CSS, written in the same classes.
const BADGE = read("../src/css/badge.css");
const MENU = read("../src/css/dropdown-menu.css");

/** WCAG AA for normal-size text, which every badge and menu label is. */
const AA = 4.5;
/** WCAG 1.4.11's floor for a graphical object such as a menu item's icon. */
const NON_TEXT = 3;

// Read off the look rather than transcribed, so retuning it without
// re-measuring fails here instead of passing on a stale number.
const MIX =
  /^color-mix\(in oklab,\s*var\(--orz-item-ink\),\s*var\(--orz-foreground\) (\d+)%\)$/;

/** The rows under their floor. */
const under = (rows: { name: string; ratio: number }[], floor: number) =>
  rows
    .filter((r) => r.ratio < floor)
    .map((r) => `${r.name} ${r.ratio.toFixed(2)}:1`);

const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
});

/** A bare menu row in `intent`, highlighted or not, holding an icon; read from its look. */
function row(intent: "danger" | "success" | "warning", highlighted: boolean) {
  const el = document.createElement("div");
  el.className = partClass("dropdown-menu-item", { intent });
  if (highlighted) el.setAttribute("data-highlighted", "");
  el.append(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  document.body.append(el);
  made.push(el);
  return el;
}

// A menu item in an intent draws its status colour, destructive for danger,
// by one recipe, so each colour is measured on its own.
describe.each([
  ["danger", "destructive"],
  ["success", "success"],
  ["warning", "warning"],
] as const)("menu item contrast in the %s intent", (intent, colour) => {
  const share = (highlighted: boolean) => {
    const m = MIX.exec(partCascaded(row(intent, highlighted), "color") ?? "");
    return m ? Number(m[1]) / 100 : null;
  };

  // Resting on the popover, and highlighted on the colour at /10 over it.
  const surfaces = (tokens: Record<string, string>) => {
    const popover = oklab(tokens.popover);
    return [
      { state: "rest", bg: popover },
      { state: "highlight", bg: over(oklab(tokens[colour]), 0.1, popover) },
    ] as const;
  };

  it("draws in its ink, the label mixed with --orz-foreground at rest and highlighted", () => {
    expect(partCascaded(row(intent, false), "--orz-item-ink")).toBe(
      `var(--orz-${colour}-ink)`,
    );
    expect(partCascaded(row(intent, false), "--orz-item-intent")).toBe(
      `var(--orz-${colour})`,
    );
    expect(partCascaded(row(intent, true), "background-color")).toBe(
      "color-mix(in oklab, var(--orz-item-intent) 10%, transparent)",
    );
    // part-css never holds the dark scheme, so a tint of its own is looked for by its text.
    expect(MENU).not.toContain("dark:data-highlighted:bg-(--orz-item-intent)");
    expect({ rest: share(false), highlight: share(true) }).toEqual({
      rest: expect.any(Number),
      highlight: expect.any(Number),
    });
  });

  it("clears AA in every palette, at rest and highlighted", () => {
    const shares = { rest: share(false), highlight: share(true) };
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const ink = oklab(inksOf(tokens, scheme)[`${colour}-ink`]);
      const foreground = oklab(tokens.foreground);
      return surfaces(tokens).map(({ state, bg }) => ({
        name: `${name} ${state}`,
        ratio: contrast(mix(foreground, ink, shares[state] ?? 0), bg),
      }));
    });
    expect(under(rows, AA)).toEqual([]);
  });

  it("keeps the icon in the ink above 3:1", () => {
    const icon = row(intent, true).querySelector("svg") as Element;
    expect(partCascaded(icon, "color")).toBe("var(--orz-item-ink)");
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      surfaces(tokens).map(({ state, bg }) => ({
        name: `${name} ${state}`,
        ratio: contrast(oklab(inksOf(tokens, scheme)[`${colour}-ink`]), bg),
      })),
    );
    expect(under(rows, NON_TEXT)).toEqual([]);
  });
});

// A badge's success and danger are tints of the status colour, their words its ink. The warning is
// filled whole, its words reversed out of it, as a primary button in the intent is
// (test/intent-contrast.test.ts).
describe.each([
  ["success", "success"],
  ["danger", "destructive"],
] as const)("badge contrast in the %s intent", (intent, status) => {
  const drawn = new RegExp(
    `badge--intent-${intent} \\{\\s*@apply bg-${status}/(\\d+) text-${status}-ink \\[a\\]:hover:bg-${status}/(\\d+);`,
  ).exec(BADGE);

  it("draws what this test measures", () => {
    expect(drawn).not.toBeNull();
  });

  it("clears AA in every palette, on its resting and hover tints", () => {
    const [rest, hover] = [Number(drawn?.[1]) / 100, Number(drawn?.[2]) / 100];
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const ink = oklab(inksOf(tokens, scheme)[`${status}-ink`]);
      return (["background", "card", "popover"] as const).flatMap((ground) =>
        // A badge in a menu, a popover's, is no link.
        (ground === "popover" ? [rest] : [rest, hover]).map((alpha) => ({
          name: `${name} ${ground}@${alpha}`,
          ratio: contrast(
            ink,
            over(oklab(tokens[status]), alpha, oklab(tokens[ground])),
          ),
        })),
      );
    });
    expect(under(rows, AA)).toEqual([]);
  });
});
