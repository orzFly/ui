import { contrast, type Lab, srgb } from "./rgb.ts";
import { gamutChroma, labOfLch, labOfValue, lchOf, mixOklab } from "./tag.ts";
import type { ColorScheme } from "./types.ts";

const STEP = 0.005;
const round = (v: number) => Math.round(v * 1e3) / 1e3;

/**
 * `value`, stepped in OKLCH lightness away from its grounds (darker on a light
 * side, lighter on a dark one) until `holds`: its hue kept, its chroma no more
 * than sRGB has there. As it was written where it holds already, and as far as
 * lightness goes where it never does, as a custom theme's may not.
 */
export function settled(
  value: string,
  scheme: ColorScheme,
  holds: (lab: Lab) => boolean,
): string {
  if (holds(labOfValue(value))) return value;
  const away = scheme === "dark" ? STEP : -STEP;
  const [from, chroma, hue] = lchOf(labOfValue(value));
  for (let step = 1; ; step++) {
    const l = Math.min(1, Math.max(0, round(from + away * step)));
    const lch: Lab = [l, gamutChroma(l, hue, chroma), round(hue)];
    if (holds(labOfLch(lch)) || l === 0 || l === 1)
      return `oklch(${lch[0]} ${lch[1]} ${lch[1] === 0 ? 0 : lch[2]})`;
  }
}

/**
 * `value` laid into `ground` as thick as `holds` lets it, to a hundredth: as it was written where it
 * holds whole, and `ground` itself where a hundredth of it is too much.
 */
export function thinned(
  value: string,
  ground: string,
  holds: (lab: Lab) => boolean,
): string {
  const whole = labOfValue(value);
  if (holds(whole)) return value;
  const under = labOfValue(ground);
  const at = (share: number): Lab => {
    const [l, c, h] = lchOf(mixOklab(under, whole, share / 100)).map(round);
    return [l, c, c === 0 ? 0 : h];
  };
  let low = 0;
  let high = 100;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (holds(labOfLch(at(middle)))) low = middle;
    else high = middle;
  }
  return low === 0 ? ground : `oklch(${at(low).join(" ")})`;
}

/**
 * `value` at another OKLCH lightness, its hue kept, its chroma no more than sRGB has there: a chart's
 * series that has to stand off the one beside it (vision.ts).
 */
export function atLightness(value: string, lightness: number): string {
  const [, chroma, hue] = lchOf(labOfValue(value));
  return `oklch(${lightness} ${gamutChroma(lightness, hue, chroma)} ${round(hue)})`;
}

/** Holds a colour to a WCAG ratio on each of `grounds`, as a browser draws them. */
export function reads(
  floor: number,
  grounds: readonly Lab[],
): (lab: Lab) => boolean {
  const drawn = grounds.map(srgb);
  return (lab) => {
    const ink = srgb(lab);
    return drawn.every((ground) => contrast(ink, ground) >= floor);
  };
}
