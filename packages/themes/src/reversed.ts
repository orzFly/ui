import { type Lab, labOf, luminanceOf, type Rgb, srgb } from "./rgb.ts";

/**
 * The relative luminance at which the words on a filled button turn from white
 * to near black. It comes from a comparison of our own that four people took:
 * white and black words on the same colour, the clearer one picked. By WCAG's
 * ratio the words turn at 0.2, sooner than any of the four turned them.
 */
export const REVERSED_AT = 0.3;

const WHITE: Rgb = [255, 255, 255];
/** Luminance 0.008, what theme.css draws beside the white. */
const NEAR_BLACK: Rgb = [22, 22, 22];

/** The words reversed out of `fill`, as theme.css's `--color-reversed` works them out. */
export function reversedOn(fill: Lab): Lab {
  return labOf(luminanceOf(srgb(fill)) < REVERSED_AT ? WHITE : NEAR_BLACK);
}
