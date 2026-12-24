import { inksOf } from "@orz/themes";
import { afterEach, describe, expect, it } from "vitest";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { partClass } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";
import { contrast, mix, oklab, over, read, THEME } from "./theme-colour.ts";

// Badge's look is its own CSS, written in the same classes.
const BADGE = read("../src/css/badge.css");

/** WCAG AA for normal-size text, which every badge and menu label is, and an icon in its ink. */
const AA = 4.5;

/** The rows under their floor. */
const under = (rows: { name: string; ratio: number }[], floor: number) =>
  rows
    .filter((r) => r.ratio < floor)
    .map((r) => `${r.name} ${r.ratio.toFixed(2)}:1`);

const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
});

/** A bare menu row in `intent`, holding an icon; read from its look. */
function row(intent: "danger" | "success" | "warning") {
  const el = document.createElement("div");
  el.className = partClass("dropdown-menu-item", { intent });
  el.setAttribute("data-highlighted", "");
  el.append(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  document.body.append(el);
  made.push(el);
  return el;
}

/** The share and the ground of a `color-mix(in oklab, <colour> N%, <ground>)`, as the look has it. */
function mixed(value: string | undefined, colour: string) {
  const [, share, ground] =
    new RegExp(
      `^color-mix\\(\\s*in oklab, ${colour.replace(/[()]/g, "\\$&")} (\\d+)%, (.+?)\\s*\\)$`,
    ).exec((value ?? "").replace(/\s+/g, " ")) ?? [];
  if (!share || !ground) throw new Error(`no mix: ${value}`);
  return { share: Number(share) / 100, ground };
}

// A menu item in an intent draws its words and its icon in its status's ink, destructive's for
// danger, by one recipe: on the menu at rest; lit and held, on more of the colour, laid thin over
// the menu on light, and on dark mixed into a ground below it, where the ink reads on a red.
describe.each([
  ["danger", "destructive"],
  ["success", "success"],
  ["warning", "warning"],
] as const)("menu item contrast in the %s intent", (intent, colour) => {
  const read = (name: string, dark: boolean) =>
    partCascaded(row(intent), name, { dark });

  it("draws its words and its icon in its ink", () => {
    const el = row(intent);
    expect(partCascaded(el, "--orz-item-ink")).toBe(`var(--orz-${colour}-ink)`);
    expect(partCascaded(el, "--orz-item-intent")).toBe(`var(--orz-${colour})`);
    expect(partCascaded(el, "color")).toBe("var(--orz-item-ink)");
    expect(partCascaded(el.querySelector("svg") as Element, "color")).toBe(
      "inherit",
    );
    expect(partCascaded(el, "color", { active: true })).toBe(
      "var(--orz-item-ink-held)",
    );
  });

  it("clears AA in every palette, at rest, picked, highlighted and held", () => {
    const fills = {
      light: {
        lit: mixed(read("--orz-menu-row-lit", false), "var(--orz-item-intent)"),
        held: mixed(
          read("--orz-menu-row-held", false),
          "var(--orz-item-intent)",
        ),
      },
      dark: {
        lit: mixed(read("--orz-menu-row-lit", true), "var(--orz-item-intent)"),
        held: mixed(
          read("--orz-menu-row-held", true),
          "var(--orz-item-intent)",
        ),
      },
    };
    expect([
      fills.light.lit.ground,
      fills.light.held.ground,
      fills.dark.lit.ground,
      fills.dark.held.ground,
    ]).toEqual([
      "transparent",
      "transparent",
      "var(--orz-ground)",
      "var(--orz-color-groove)",
    ]);
    // Part of the way to the page's ink: held on light, and picked on dark.
    const step = (name: string, dark: boolean) => {
      const value = (read(name, dark) ?? "").replace(/\s+/g, " ");
      if (value === "var(--orz-item-ink)") return 0;
      const share =
        /^color-mix\(\s*in oklab, var\(--orz-item-ink\), var\(--orz-foreground\) (\d+)%\s*\)$/.exec(
          value,
        )?.[1];
      if (share === undefined) throw new Error(`no step: ${value}`);
      return Number(share) / 100;
    };
    const held = {
      light: step("--orz-item-ink-held", false),
      dark: step("--orz-item-ink-held", true),
    };
    const picked = {
      light: step("--orz-item-ink-chosen", false),
      dark: step("--orz-item-ink-chosen", true),
    };
    expect([held.light, held.dark, picked.light]).toEqual([
      expect.any(Number),
      0,
      0,
    ]);

    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const status = oklab(tokens[colour]);
      const ink = oklab(inksOf(tokens, scheme)[`${colour}-ink`]);
      const float = oklab(tokens.popover);
      const fill = fills[scheme];
      const { groove, chosen } = surfacesOf(tokens, scheme);
      const on = (state: { share: number }, ground: typeof float) =>
        scheme === "dark"
          ? mix(status, ground, state.share)
          : over(status, state.share, float);
      const words = (share: number) =>
        mix(oklab(tokens.foreground), ink, share);
      return [
        { name: `${name} rest`, ratio: contrast(ink, float) },
        {
          name: `${name} highlight`,
          ratio: contrast(ink, on(fill.lit, oklab(tokens.background))),
        },
        {
          name: `${name} held`,
          ratio: contrast(words(held[scheme]), on(fill.held, groove)),
        },
        {
          name: `${name} picked`,
          ratio: contrast(words(picked[scheme]), chosen),
        },
      ];
    });
    expect(under(rows, AA)).toEqual([]);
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
