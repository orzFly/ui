import { readFileSync } from "node:fs";
import { join } from "node:path";

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's
// class, which node:fs refuses as a file URL.
export const read = (file: string) =>
  readFileSync(join(import.meta.dirname, file), "utf8");
export const THEME = read("../theme.css");

export type Rgb = [number, number, number];
export type Lab = [number, number, number];

/**
 * One scalar an `@layer orz.tokens` block of theme.css sets under `selector`, one of the selectors its
 * rule lists (`:root, [data-orz-theme-root]…`).
 */
export function scalar(selector: ":root" | ".dark", name: string): number {
  for (const head of THEME.matchAll(
    /\n {2}((?:[^{}\n]+,\n {2})*[^{}\n]+) \{/g,
  )) {
    const selectors = head[1].split(",").map((s) => s.trim());
    if (!selectors.includes(selector)) continue;
    const start = head.index + head[0].length;
    const body = THEME.slice(start, THEME.indexOf("\n  }", start));
    const m = new RegExp(`--orz-${name}:\\s*(-?[\\d.]+)(%?);`).exec(body);
    if (m) return Number(m[1]) / (m[2] ? 100 : 1);
  }
  throw new Error(`theme.css sets no --orz-${name} under ${selector}`);
}

/** A `--color-*` token's value as theme.css's `@theme inline` block writes it, its wrapping undone. */
export function token(name: string): string {
  const m = new RegExp(`\\n {2}--color-${name}: ([^;]+);`).exec(THEME);
  if (!m) throw new Error(`theme.css declares no --color-${name}`);
  return m[1].replace(/\s+/g, " ").replace(/\( /g, "(").replace(/ \)/g, ")");
}

/** sRGB `#rrggbb` through CSS Color 4's matrices. */
export function hexOklab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return linearOklab([r, g, b]);
}

/** Linear-light sRGB (0–1) through CSS Color 4's matrices. */
function linearOklab([r, g, b]: Rgb): Lab {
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

export function oklab(spec: string): Lab {
  if (/^#[0-9a-f]{6}$/i.test(spec)) return hexOklab(spec);
  const m = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(spec);
  if (!m) throw new Error(`not a plain oklch() or hex colour: ${spec}`);
  return lab(Number(m[1]), Number(m[2]), Number(m[3]));
}

export const lab = (l: number, c: number, h: number): Lab => [
  l,
  c * Math.cos((h * Math.PI) / 180),
  c * Math.sin((h * Math.PI) / 180),
];
export const lch = ([l, a, b]: Lab) => ({
  l,
  c: Math.hypot(a, b),
  h: (Math.atan2(b, a) * 180) / Math.PI,
});

/** CSS Color 4's Oklab matrices: linear-light sRGB, unclamped. */
function oklabLinear([lightness, a, b]: Lab): Rgb {
  const long = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
}

/** CSS Color 4's Oklab matrices, then the sRGB transfer function. */
export function srgb(colour: Lab): Rgb {
  const encode = (v: number) => {
    const e = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.min(255, Math.max(0, Math.round(e * 255)));
  };
  return oklabLinear(colour).map(encode) as Rgb;
}

/** `color-mix(in oklab, x t, y)`. */
export const mix = (x: Lab, y: Lab, t: number): Lab =>
  x.map((v, i) => v * t + y[i] * (1 - t)) as Lab;

/**
 * `top` at `alpha` over an opaque `under`, as a browser paints a translucent fill: blended in
 * gamma-encoded sRGB (0–1, clamped to the gamut, not rounded).
 */
export function over(top: Lab, alpha: number, under: Lab): Lab {
  const encode = (v: number) => {
    const c = Math.min(1, Math.max(0, v));
    return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  };
  const decode = (s: number) =>
    s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  const [t, u] = [top, under].map((c) => oklabLinear(c).map(encode));
  return linearOklab(
    t.map((v, i) => decode(v * alpha + u[i] * (1 - alpha))) as Rgb,
  );
}

/** WCAG 2.x relative luminance and the (L1+0.05)/(L2+0.05) ratio. */
export function contrast(x: Lab, y: Lab): number {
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
