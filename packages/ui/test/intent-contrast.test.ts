import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  builtinThemes,
  DEFAULT_STYLE,
  groundOf,
  resolvePalette,
  schemesOf,
  stylesOf,
  type Tokens,
  variantsOf,
} from "@orz/themes";
import { describe, expect, it } from "vitest";

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's
// class, which node:fs refuses as a file URL.
const read = (file: string) =>
  readFileSync(join(import.meta.dirname, file), "utf8");
const THEME = read("../theme.css");
const BUTTON = read("../src/components/button.tsx");
const SEGMENT = read("../src/components/segmented-control.tsx");
const INTENT = read("../src/components/intent.ts");
const FRAME = read("../src/components/frame.tsx");
const CARD = read("../src/components/card.tsx");

/** WCAG AA for normal-size text, which every button and segment label is. */
const AA = 4.5;
/** WCAG 1.4.11's floor for a graphical object such as a button's icon. */
const NON_TEXT = 3;

const STATUSES = ["success", "warning", "destructive"] as const;

type Rgb = [number, number, number];
type Lab = [number, number, number];

// Every palette of a theme the default style draws, under every variant it
// offers; raymond draws a button as a push button on its face, which none of
// these looks reach. One that paints a side exactly as an earlier one does
// is listed once, under the earlier name.
const PALETTES = builtinThemes
  .filter((theme) => stylesOf(theme).includes(DEFAULT_STYLE))
  .flatMap((theme) =>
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

/**
 * One scalar an `@layer theme` block of theme.css sets under `selector`, one of the selectors its
 * rule lists (`:root, [data-orz-theme-root]…`).
 */
function scalar(selector: ":root" | ".dark", name: string): number {
  for (const head of THEME.matchAll(
    /\n {2}((?:[^{}\n]+,\n {2})*[^{}\n]+) \{/g,
  )) {
    const selectors = head[1].split(",").map((s) => s.trim());
    if (!selectors.includes(selector)) continue;
    const start = head.index + head[0].length;
    const body = THEME.slice(start, THEME.indexOf("\n  }", start));
    const m = new RegExp(`--${name}:\\s*(-?[\\d.]+)(%?);`).exec(body);
    if (m) return Number(m[1]) / (m[2] ? 100 : 1);
  }
  throw new Error(`theme.css sets no --${name} under ${selector}`);
}

/** The scalars of a side: light's in :root, dark's where .dark sets its own. */
function scalars(scheme: string) {
  const get = (name: string) => {
    if (scheme === "dark") {
      try {
        return scalar(".dark", name);
      } catch {
        // :root's holds
      }
    }
    return scalar(":root", name);
  };
  return {
    tint: get("share-tint"),
    tintHover: get("share-tint-hover"),
    tintHeld: get("share-tint-held"),
    tintChosen: get("share-tint-chosen"),
    wash: get("share-wash"),
    inkLeast: get("tint-ink-least"),
    inkMost: get("tint-ink-most"),
    key: get("step-key"),
    keyHover: get("step-key-hover"),
  };
}

// The reversed words' two lightnesses and where they part, read off the
// token rather than transcribed, so retuning it without re-measuring fails
// here instead of passing on a stale number.
const REVERSED =
  /--color-reversed: oklch\(\s*from var\(--primary\) clamp\(([\d.]+), \(([\d.]+) - l\) \* 1000, 1\) 0 0\s*\);/.exec(
    THEME,
  );

/** A `--color-*` token's value as theme.css's `@theme inline` block writes it, its wrapping undone. */
function token(name: string): string {
  const m = new RegExp(`\\n {2}--color-${name}: ([^;]+);`).exec(THEME);
  if (!m) throw new Error(`theme.css declares no --color-${name}`);
  return m[1].replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")");
}

/** sRGB `#rrggbb` through CSS Color 4's matrices. */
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
  return lab(Number(m[1]), Number(m[2]), Number(m[3]));
}

const lab = (l: number, c: number, h: number): Lab => [
  l,
  c * Math.cos((h * Math.PI) / 180),
  c * Math.sin((h * Math.PI) / 180),
];
const lch = ([l, a, b]: Lab) => ({
  l,
  c: Math.hypot(a, b),
  h: (Math.atan2(b, a) * 180) / Math.PI,
});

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

/** `color-mix(in oklab, x t, y)`. */
const mix = (x: Lab, y: Lab, t: number): Lab =>
  x.map((v, i) => v * t + y[i] * (1 - t)) as Lab;

/** WCAG 2.x relative luminance and the (L1+0.05)/(L2+0.05) ratio. */
function contrast(x: Lab, y: Lab): number {
  const luminance = (c: Rgb) => {
    const [r, g, b] = c.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = luminance(srgb(x));
  const b = luminance(srgb(y));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** The colours theme.css works out of a palette for one colour in the primary's place. */
function looks(tokens: Tokens, scheme: string, colour: string) {
  const s = scalars(scheme);
  const card = oklab(tokens.card);
  const own = oklab(colour);
  const { c: cardC, h: cardH } = lch(card);
  const ground = groundOf(tokens);
  const keyC =
    ground["ground-c"] === "initial" ? cardC : Number(ground["ground-c"]);
  const keyH =
    ground["ground-h"] === "initial" ? cardH : Number(ground["ground-h"]);
  const ink = lch(mix(own, oklab(tokens.foreground), 0.65));
  const tint = (share: number) => mix(own, card, share);
  const key = (step: number) => lab(card[0] + step, keyC, keyH);
  const [dark, threshold] = [Number(REVERSED?.[1]), Number(REVERSED?.[2])];
  return {
    colour: own,
    card,
    ink: lab(Math.min(s.inkMost, Math.max(s.inkLeast, ink.l)), ink.c, ink.h),
    reversed: lab(own[0] < threshold ? 1 : dark, 0, 0),
    tints: {
      rest: tint(s.tint),
      hover: tint(s.tintHover),
      held: tint(s.tintHeld),
      chosen: tint(s.tintChosen),
    },
    wash: tint(s.wash),
    keys: { rest: key(s.key), hover: key(s.keyHover) },
  };
}

/**
 * Rows kept below a floor on purpose, by test and row name, each holding the
 * lowest ratio it may fall to: the palette's own, rounded down, so a change
 * that makes one worse still fails. Catppuccin paints its published colours
 * unadjusted (@orz/themes' src/themes/catppuccin.ts): Latte's green and
 * yellow are too light to read as text on its page, and on a key fall under
 * 3:1 as a glyph too. On its light side "default" is Latte and the Gray
 * variants are Latte Gray. Latte's quiet ink, which only just holds 4.5:1,
 * falls under it on the wash of a frame or a card in an intent.
 */
const EXEMPT: Record<string, Record<string, number>> = {
  surface: {
    "catppuccin light default success body quiet": 4.16,
    "catppuccin light default warning body quiet": 4.2,
    "catppuccin light default destructive body quiet": 4.1,
    "catppuccin light mocha-gray success body quiet": 4.12,
    "catppuccin light mocha-gray warning body quiet": 4.16,
    "catppuccin light mocha-gray destructive body quiet": 4.06,
  },
  icon: {
    "catppuccin light default success key": 2.62,
    "catppuccin light default success hover": 2.38,
    "catppuccin light default success card": 2.95,
    "catppuccin light default warning key": 2.05,
    "catppuccin light default warning hover": 1.86,
    "catppuccin light default warning card": 2.31,
    "catppuccin light mocha-gray success key": 2.62,
    "catppuccin light mocha-gray success hover": 2.39,
    "catppuccin light mocha-gray success card": 2.96,
    "catppuccin light mocha-gray warning key": 2.05,
    "catppuccin light mocha-gray warning hover": 1.87,
    "catppuccin light mocha-gray warning card": 2.31,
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

describe("intent and tint looks", () => {
  it("draw what this test measures", () => {
    expect(REVERSED).not.toBeNull();
    for (const status of STATUSES) {
      expect(BUTTON).toContain(`[--primary:var(--${status})]`);
      expect(SEGMENT).toContain(`[--primary:var(--${status})]`);
    }
    expect(BUTTON).toContain(
      "border-tint-edge bg-tint text-tint-ink shadow-raised hover:bg-tint-hover",
    );
    expect(BUTTON).toContain("active:bg-tint-held");
    expect(BUTTON).toContain('className: "text-reversed"');
    expect(BUTTON).toContain(
      "text-tint-ink hover:text-tint-ink aria-expanded:text-tint-ink [&_svg]:text-primary",
    );
    expect(SEGMENT).toContain(
      "not-aria-pressed:[&_svg]:text-primary aria-pressed:border-tint-held-edge aria-pressed:bg-tint-chosen aria-pressed:text-tint-ink",
    );
  });

  // A frame's and a card's intent draw from `--intent`, which they set
  // themselves, by the primary's own mixes: what the tint rows measure
  // measures them too, and the wash is the tint at its own share.
  it("draw a frame's and a card's intent by the tint's mixes, in the status colour", () => {
    const own = (name: string) =>
      token(name).replaceAll("--primary", "--intent");
    expect(token("intent-tint")).toBe(own("tint"));
    expect(token("intent-edge")).toBe(own("tint-edge"));
    expect(token("intent-ink")).toBe(own("tint-ink"));
    expect(token("intent-reversed")).toBe(own("reversed"));
    expect(token("intent-wash")).toBe(
      own("tint").replace("--share-tint", "--share-wash"),
    );
    for (const status of STATUSES) {
      expect(INTENT).toContain(`[--intent:var(--${status})]`);
    }
    for (const source of [FRAME, CARD]) {
      expect(source).toContain("bg-intent-wash");
      expect(source).toContain("bg-intent-tint");
      // Words a caller writes in quiet ink on a lid or a header read in the
      // ink instead, which these rows measure on the tint.
      expect(source).toContain(
        "[--muted-foreground:oklch(from_color-mix(in_oklab,var(--intent),var(--foreground)_35%)_clamp(var(--tint-ink-least),l,var(--tint-ink-most))_c_h)]",
      );
    }
    expect(FRAME).toContain(
      "raymond:bg-[linear-gradient(to_right,var(--intent),color-mix(in_oklab,var(--intent),#fff_10%)_60%,color-mix(in_oklab,var(--intent),#fff_20%))]",
    );
    expect(FRAME).toContain("raymond:text-intent-reversed");
    expect(CARD).toContain("raymond:**:data-[slot=card-title]:text-(--intent)");
  });

  it("hold a tint's words to AA at rest, under the pointer, held and chosen", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      (["primary", ...STATUSES] as const).flatMap((colour) => {
        const look = looks(tokens, scheme, tokens[colour]);
        return Object.entries(look.tints).map(([state, tint]) => ({
          name: `${name} ${colour} ${state}`,
          ratio: contrast(look.ink, tint),
        }));
      }),
    );
    expect(failures("tint", rows, AA)).toEqual([]);
  });

  it("hold the words reversed out of a status colour to AA", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.map((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        return {
          name: `${name} ${status}`,
          ratio: contrast(look.reversed, look.colour),
        };
      }),
    );
    expect(failures("solid", rows, AA)).toEqual([]);
  });

  it("hold a key's words in a status colour's ink to AA, on the card and on a key", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        return [
          ["card", look.card],
          ["key", look.keys.rest],
          ["hover", look.keys.hover],
        ].map(([where, under]) => ({
          name: `${name} ${status} ${where}`,
          ratio: contrast(look.ink, under as Lab),
        }));
      }),
    );
    expect(failures("words", rows, AA)).toEqual([]);
  });

  it("keep a key's icon in the bare status colour above 3:1", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        return [
          ["card", look.card],
          ["key", look.keys.rest],
          ["hover", look.keys.hover],
        ].map(([where, under]) => ({
          name: `${name} ${status} ${where}`,
          ratio: contrast(look.colour, under as Lab),
        }));
      }),
    );
    expect(failures("icon", rows, NON_TEXT)).toEqual([]);
  });
});

// The palettes raymond draws, where a frame's lid in an intent is a caption
// and a card's legend is written in the status colour.
const RAYMOND_PALETTES = builtinThemes
  .filter((theme) => stylesOf(theme).includes("raymond"))
  .flatMap((theme) =>
    schemesOf(theme).flatMap((scheme) =>
      variantsOf(theme).map(({ id }) => {
        // biome-ignore lint/style/noNonNullAssertion: schemesOf lists only present sides
        const { tokens } = resolvePalette(theme, scheme, id)!;
        return { name: `${theme.id} ${scheme} ${id}`, scheme, tokens };
      }),
    ),
  );

const WHITE = hexOklab("#ffffff");

describe("frame and card intents", () => {
  it("hold the words on a lid, a header and a foot, and on what they hold, to AA", () => {
    const rows = PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        const foreground = oklab(tokens.foreground);
        const quiet = oklab(tokens["muted-foreground"]);
        return (
          [
            // The lid's or the header's words, and any quiet ink there.
            ["lid words", look.ink, look.tints.rest],
            // A flat command on the lid at rest.
            ["lid command", foreground, look.tints.rest],
            ["body words", foreground, look.wash],
            ["body quiet", quiet, look.wash],
          ] as const
        ).map(([what, x, y]) => ({
          name: `${name} ${status} ${what}`,
          ratio: contrast(x, y),
        }));
      }),
    );
    expect(failures("surface", rows, AA)).toEqual([]);
  });

  // The caption runs from the colour, lightening all the way, to the colour
  // mixed with 20% white, so its words hold wherever a narrow lid runs them
  // to: at 40%, a window's caption's light end, they fell to 3:1.
  it("hold a raymond caption's words to AA from its start to its end", () => {
    expect(RAYMOND_PALETTES.length).toBeGreaterThan(0);
    const rows = RAYMOND_PALETTES.flatMap(({ name, scheme, tokens }) =>
      STATUSES.flatMap((status) => {
        const look = looks(tokens, scheme, tokens[status]);
        return [
          ["start", look.colour],
          ["end", mix(look.colour, WHITE, 0.8)],
        ].map(([where, under]) => ({
          name: `${name} ${status} ${where}`,
          ratio: contrast(look.reversed, under as Lab),
        }));
      }),
    );
    expect(failures("caption", rows, AA)).toEqual([]);
  });

  it("hold a raymond legend in a status colour to AA on the card", () => {
    const rows = RAYMOND_PALETTES.flatMap(({ name, tokens }) =>
      STATUSES.map((status) => ({
        name: `${name} ${status}`,
        ratio: contrast(oklab(tokens[status]), oklab(tokens.card)),
      })),
    );
    expect(failures("legend", rows, AA)).toEqual([]);
  });
});
