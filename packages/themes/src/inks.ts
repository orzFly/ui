import type { Lab } from "./rgb.ts";
import { reads, settled } from "./settle.ts";
import { type SurfaceTokens, surfacesOf } from "./surfaces.ts";
import { labOfValue, mixOklab } from "./tag.ts";
import type { ColorScheme, Tokens } from "./types.ts";

/** The custom properties `inksOf` writes, in the order it writes them. */
export const INK_NAMES = [
  "muted-foreground-raised",
  "destructive-ink",
  "success-ink",
  "warning-ink",
] as const;

export type InkName = (typeof INK_NAMES)[number];

/** WCAG AA for normal-size text. */
const TEXT = 4.5;

/** The share of a status colour in the tint its own words may sit on. */
const TINT = 0.13;

/**
 * The words a side draws where a token's own colour falls short of 4.5:1. A
 * status's colour fills a button as the theme publishes it, and written on a
 * card or a popover it is `destructive-ink` and the like, the same colour
 * stepped until it reads there. The quiet words of a popover, of a row under
 * the pointer and of a picked one are `muted-foreground-raised`, as those lie
 * higher than the page. Each is as the theme has it where that reads already.
 *
 * They are worked out here, beside the tokens, as CSS cannot measure a ratio.
 * Where a token is written in a form this cannot read (a custom theme's
 * `rgb()`), each is the token itself.
 */
export function inksOf(
  tokens: SurfaceTokens &
    Pick<
      Tokens,
      "muted-foreground" | "destructive" | "success" | "warning"
    >,
  scheme: ColorScheme,
): Record<InkName, string> {
  try {
    const on = surfacesOf(tokens, scheme);
    const written = (
      name: "destructive" | "success" | "warning",
      ...more: Lab[]
    ) =>
      settled(
        tokens[name],
        scheme,
        reads(TEXT, [on.shell, on.paper, on.block, on.float, ...more]),
      );
    const status = (name: "destructive" | "success" | "warning") =>
      written(name, mixOklab(on.block, labOfValue(tokens[name]), TINT));
    return {
      "muted-foreground-raised": settled(
        tokens["muted-foreground"],
        scheme,
        reads(TEXT, [on.float, on.hover, on.chosen, on.lit]),
      ),
      "destructive-ink": status("destructive"),
      "success-ink": status("success"),
      "warning-ink": status("warning"),
    };
  } catch {
    return {
      "muted-foreground-raised": tokens["muted-foreground"],
      "destructive-ink": tokens.destructive,
      "success-ink": tokens.success,
      "warning-ink": tokens.warning,
    };
  }
}
