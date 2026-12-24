import { inksOf } from "@orz/themes";
import { afterEach, describe, expect, it } from "vitest";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { partClass } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";
import { contrast, mix, oklab, over, read, THEME } from "./theme-colour.ts";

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

// A badge in the success or danger intent is filled with its status's colour, mixed into the card on
// light and into the groove on dark, so what holds the badge changes nothing, its words the
// status's ink. The warning is filled whole, its words reversed out of it, as a primary button in
// the intent is (test/intent-contrast.test.ts).
describe("badge contrast in the success and the danger intent", () => {
  const css = BADGE.replace(/\s+/g, " ");
  const share = (ground: string) =>
    Number(
      new RegExp(
        `--orz-badge-fill: color-mix\\( in oklab, var\\(--orz-primary\\) (\\d+)%, var\\(--orz-${ground}\\) \\);`,
      ).exec(css)?.[1],
    ) / 100;
  const shares = { light: share("card"), dark: share("color-groove") };
  // On a link under the pointer.
  const [, deeper, step] =
    /\[a\]:hover:bg-\[color-mix\(in_oklab,var\(--orz-badge-fill\),var\(--orz-badge-ink\)_(\d+)%\)\] \[a\]:hover:text-\[color-mix\(in_oklab,var\(--orz-badge-ink\),var\(--orz-foreground\)_(\d+)%\)\]/.exec(
      css,
    ) ?? [];

  it("draws what this test measures", () => {
    expect([shares.light, shares.dark, Number(deeper), Number(step)]).toEqual(
      Array(4).fill(expect.any(Number)),
    );
    expect(
      [shares.light, shares.dark, Number(deeper), Number(step)].some(
        Number.isNaN,
      ),
    ).toBe(false);
  });

  it("clears AA in every palette, at rest and as a link under the pointer", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      (["success", "destructive"] as const).flatMap((status) => {
        const ink = oklab(inksOf(tokens, scheme)[`${status}-ink`]);
        const ground =
          scheme === "dark"
            ? surfacesOf(tokens, scheme).groove
            : oklab(tokens.card);
        const fill = mix(oklab(tokens[status]), ground, shares[scheme]);
        const lit = mix(ink, fill, Number(deeper) / 100);
        const words = mix(oklab(tokens.foreground), ink, Number(step) / 100);
        return [
          { name: `${name} ${status}`, ratio: contrast(ink, fill) },
          { name: `${name} ${status} hover`, ratio: contrast(words, lit) },
        ];
      }),
    );
    expect(under(rows, AA)).toEqual([]);
  });
});

// A secondary badge's fill is the page's ink laid thin, so it adds to whatever the badge stands on: a
// lit row, a picked one.
it("a secondary badge's words clear AA on every surface, in every palette", () => {
  const css = BADGE.replace(/\s+/g, " ");
  const theme = THEME.replace(/\s+/g, " ");
  const drawn = [
    ...css.matchAll(
      /--orz-badge-fill: var\(--orz-color-(tone-\d)\); --orz-badge-ink: color-mix\( in oklab, var\(--orz-muted-foreground\), var\(--orz-foreground\) (\d+)% \);/g,
    ),
  ].map(([, tone, step]) => ({
    fill:
      Number(
        new RegExp(
          `--orz-color-${tone}: color-mix\\( in oklab, var\\(--orz-foreground\\) ([\\d.]+)%`,
        ).exec(theme)?.[1],
      ) / 100,
    step: Number(step) / 100,
  }));
  expect(drawn).toHaveLength(2);
  const [light, dark] = drawn;
  const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
    const { fill, step } = scheme === "dark" ? dark : light;
    const ink = oklab(tokens.foreground);
    const on = surfacesOf(tokens, scheme);
    const quiet = oklab(tokens["muted-foreground"]);
    const raised = oklab(inksOf(tokens, scheme)["muted-foreground-raised"]);
    return (
      [
        ["shell", quiet],
        ["paper", quiet],
        ["groove", quiet],
        ["block", quiet],
        ["float", raised],
        ["hover", raised],
        ["chosen", raised],
        ["lit", raised],
      ] as const
    ).map(([where, words]) => ({
      name: `${name} ${where}`,
      ratio: contrast(mix(ink, words, step), over(ink, fill, on[where])),
    }));
  });
  expect(under(rows, AA)).toEqual([]);
});
