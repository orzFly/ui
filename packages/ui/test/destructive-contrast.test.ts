import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  builtinThemes,
  resolvePalette,
  schemesOf,
  variantsOf,
} from "@orz/themes";
import { afterEach, describe, expect, it } from "vitest";
import { partClass } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";

// Badge's look and a menu row's are their own CSS, written in the same classes.
const look = (name: string) =>
  readFileSync(join(import.meta.dirname, `../src/css/${name}.css`), "utf8");
const BADGE = look("badge");
const MENU = look("dropdown-menu");

/** WCAG AA for normal-size text, which every badge and menu label is. */
const AA = 4.5;
/** WCAG 1.4.11's floor for a graphical object such as a menu item's icon. */
const NON_TEXT = 3;

type Rgb = [number, number, number];
type Lab = [number, number, number];

// Every palette under every variant its theme offers; a variant a side lacks
// resolves to that side's default, which is what the page shows then. One
// that paints a side exactly as an earlier one does is listed once, under the
// earlier name.
const PALETTES = builtinThemes.flatMap((theme) =>
  schemesOf(theme).flatMap((scheme) => {
    const seen = new Set<string>();
    return variantsOf(theme).flatMap(({ id }) => {
      // biome-ignore lint/style/noNonNullAssertion: schemesOf lists only present sides
      const { tokens } = resolvePalette(theme, scheme, id)!;
      const key = JSON.stringify(tokens);
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ name: `${theme.id} ${scheme} ${id}`, scheme, tokens }];
    });
  }),
);

/** sRGB `#rrggbb` through CSS Color 4's matrices; Catppuccin's tokens are hex. */
function hexOklab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const long = Math.cbrt(
    0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b,
  );
  const medium = Math.cbrt(
    0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b,
  );
  const short = Math.cbrt(
    0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b,
  );
  return [
    0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
    1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
    0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
  ];
}

function oklab(spec: string): Lab {
  if (/^#[0-9a-f]{6}$/i.test(spec)) return hexOklab(spec);
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(spec);
  if (!m) throw new Error(`not a plain oklch() or hex colour: ${spec}`);
  const hue = (Number(m[3]) * Math.PI) / 180;
  return [
    Number(m[1]),
    Number(m[2]) * Math.cos(hue),
    Number(m[2]) * Math.sin(hue),
  ];
}

/** CSS Color 4's Oklab matrices, then the sRGB transfer function. */
function srgb([lightness, a, b]: Lab): Rgb {
  const long = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const encode = (v: number) => {
    const e = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.min(255, Math.max(0, Math.round(e * 255)));
  };
  return [
    encode(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    encode(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    encode(-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short),
  ];
}

/** `color-mix(in oklab, x, y t)`. */
const mix = (x: Lab, y: Lab, t: number): Lab =>
  x.map((v, i) => v * (1 - t) + y[i] * t) as Lab;

/** A `/NN` tint, which the browser composites in sRGB. */
const over = (fg: Rgb, bg: Rgb, alpha: number): Rgb =>
  fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha))) as Rgb;

/** WCAG 2.x relative luminance and the (L1+0.05)/(L2+0.05) ratio. */
function contrast(x: Rgb, y: Rgb): number {
  const luminance = (c: Rgb) => {
    const [r, g, b] = c.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = luminance(x);
  const b = luminance(y);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Read off the look rather than transcribed, so retuning it without
// re-measuring fails here instead of passing on a stale number.
const MIX =
  /^color-mix\(in oklab,\s*var\(--orz-item-intent\),\s*var\(--orz-foreground\) (\d+)%\)$/;

/**
 * Rows kept below a floor on purpose, by test and row name, each holding the
 * lowest ratio it may fall to: the palette's own, rounded down, so a change
 * that makes one worse still fails. Catppuccin paints its published colours
 * unadjusted (@orz/themes' src/themes/catppuccin.ts), and so does
 * Prohibitorum (src/prohibitorum.ts there), whose Matcha foreground
 * pulls the label toward the tint. On Catppuccin's light side "default" is
 * Latte and "mocha-gray" is Latte Gray. The destructive button is the
 * secondary in the danger intent, which test/intent-contrast.test.ts measures.
 */
const EXEMPT: Record<string, Record<string, number>> = {
  "menu warning": {
    "catppuccin light default focus": 4.27,
    "catppuccin light mocha-gray focus": 4.3,
  },
  "menu icon success": {
    "catppuccin light default rest": 2.95,
    "catppuccin light default focus": 2.67,
    "catppuccin light mocha-gray rest": 2.95,
    "catppuccin light mocha-gray focus": 2.67,
  },
  "menu icon warning": {
    "catppuccin light default rest": 2.3,
    "catppuccin light default focus": 2.12,
    "catppuccin light mocha-gray rest": 2.31,
    "catppuccin light mocha-gray focus": 2.13,
  },
  "badge success": {
    "catppuccin light default@0.2": 4.21,
    "catppuccin light mocha-gray@0.2": 4.19,
    "catppuccin dark frappe@0.3": 3.97,
    "catppuccin dark frappe-gray@0.3": 3.92,
    "prohibitorum light matcha@0.2": 4.45,
    "prohibitorum dark matcha@0.3": 4.16,
  },
  "badge warning": {
    "catppuccin light default@0.1": 4.27,
    "catppuccin light default@0.2": 3.94,
    "catppuccin light mocha-gray@0.1": 4.3,
    "catppuccin light mocha-gray@0.2": 3.95,
    "catppuccin dark frappe@0.3": 3.97,
    "catppuccin dark frappe-gray@0.3": 3.91,
    "prohibitorum light matcha@0.2": 4.38,
    "prohibitorum dark matcha@0.3": 4.09,
  },
};

/** The rows under their floor, and every exemption that no longer names a row under `floor`. */
function failures(
  test: string,
  rows: { name: string; ratio: number }[],
  floor: number,
): string[] {
  const exempt = EXEMPT[test] ?? {};
  const below = rows
    .filter((r) => r.ratio < (exempt[r.name] ?? floor))
    .map((r) => `${r.name} ${r.ratio.toFixed(2)}:1`);
  const stale = Object.keys(exempt)
    .filter((name) => !rows.some((r) => r.name === name && r.ratio < floor))
    .map((name) => `stale exemption: ${name}`);
  return [...below, ...stale];
}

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

  // Resting on the popover, and focused on the colour at /10 (dark: /20).
  const surfaces = (scheme: string, tokens: Record<string, string>) => {
    const popover = srgb(oklab(tokens.popover));
    const tint = scheme === "dark" ? 0.2 : 0.1;
    return [
      { state: "rest", bg: popover },
      { state: "focus", bg: over(srgb(oklab(tokens[colour])), popover, tint) },
    ];
  };

  it("draws in its colour, the label mixed with --orz-foreground at rest and on focus", () => {
    expect(partCascaded(row(intent, false), "--orz-item-intent")).toBe(
      `var(--orz-${colour})`,
    );
    expect(partCascaded(row(intent, true), "background-color")).toBe(
      "color-mix(in oklab, var(--orz-item-intent) 10%, transparent)",
    );
    // The dark scheme's tint, which part-css never holds, as the look writes it.
    expect(MENU).toContain("dark:data-highlighted:bg-(--orz-item-intent)/20");
    expect({ rest: share(false), focus: share(true) }).toEqual({
      rest: expect.any(Number),
      focus: expect.any(Number),
    });
  });

  it("clears AA in every palette and variant, at rest and on focus", () => {
    const rest = share(false);
    const focus = share(true);
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
      const own = oklab(tokens[colour]);
      const foreground = oklab(tokens.foreground);
      return surfaces(scheme, tokens).map(({ state, bg }) => ({
        name: `${name} ${state}`,
        ratio: contrast(
          srgb(mix(own, foreground, (state === "rest" ? rest : focus) ?? 0)),
          bg,
        ),
      }));
    });
    expect(failures(`menu ${intent}`, rows, AA)).toEqual([]);
  });

  it("keeps the icon in the bare colour above 3:1", () => {
    const icon = row(intent, true).querySelector("svg") as Element;
    expect(partCascaded(icon, "color")).toBe("var(--orz-item-intent)");
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      surfaces(scheme, tokens).map(({ state, bg }) => ({
        name: `${name} ${state}`,
        ratio: contrast(srgb(oklab(tokens[colour])), bg),
      })),
    );
    expect(failures(`menu icon ${intent}`, rows, NON_TEXT)).toEqual([]);
  });
});

// Badge's success and warning variants copy the destructive recipe on their
// own tokens, so each is measured on its own.
describe.each(["success", "warning"] as const)(
  "badge %s variant contrast",
  (status) => {
    const mixed = new RegExp(
      `text-\\[color-mix\\(in_oklab,var\\(--orz-${status}\\),var\\(--orz-foreground\\)_(\\d+)%\\)\\]`,
    ).exec(BADGE);

    it("mixes --orz-foreground into the label", () => {
      expect(mixed).not.toBeNull();
    });

    it("clears AA in every palette and variant, on its resting and hover tints", () => {
      const share = Number(mixed?.[1]) / 100;
      const rows = PALETTES.flatMap(({ name, scheme, tokens }) => {
        const colour = oklab(tokens[status]);
        const label = srgb(mix(colour, oklab(tokens.foreground), share));
        const page = srgb(oklab(tokens.background));
        const tints = scheme === "dark" ? [0.2, 0.3] : [0.1, 0.2];
        return tints.map((alpha) => ({
          name: `${name}@${alpha}`,
          ratio: contrast(label, over(srgb(colour), page, alpha)),
        }));
      });
      expect(failures(`badge ${status}`, rows, AA)).toEqual([]);
    });
  },
);
