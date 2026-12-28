import type { Lab } from "./rgb.ts";
import {
  MORE_SERIES,
  type MoreSeriesName,
  WRITTEN_SERIES,
  type WrittenSeriesName,
} from "./series.ts";
import { reads, settled } from "./settle.ts";
import { laidOn, type SurfaceTokens, surfacesOf } from "./surfaces.ts";
import { labOfValue } from "./tag.ts";
import type { ColorScheme, Tokens } from "./types.ts";

/** What a diagram writes in on a series laid thin: a name, an aside, and what a section comes to. */
export const TINT_INKS = [
  "chart-tint-ink",
  "chart-tint-quiet",
  "chart-tint-count",
] as const;
export type TintInkName = (typeof TINT_INKS)[number];

/**
 * How thin each is laid, by pele, the renderer `@orz/ui-mermaid` draws with; its
 * test/tints.test.ts holds these to the drawings.
 */
export const TINT_SHARE = {
  /** A mindmap's branch. One set of a venn diagram is laid thinner, at 0.2. */
  branch: 0.22,
  /** A gantt's task under way, on the card and on a section's band. */
  active: 0.25,
  /** A treemap's section, over each it is in. */
  section: 0.12,
  /** A cynefin domain, and the one in the middle. */
  domain: 0.14,
  confusion: 0.18,
} as const;

/**
 * How deep in one another a treemap's sections are reckoned with. Two read in every built-in theme and
 * the third in most; past it the ground meets the words.
 */
const SECTIONS_DEEP = 3;

type TintTokens = SurfaceTokens &
  Pick<Tokens, "muted-foreground" | "destructive" | MoreSeriesName>;

/** What each of `TINT_INKS` is written on, on a card, with a treemap's sections this deep. */
export function tintGroundsOf(
  tokens: TintTokens,
  scheme: ColorScheme,
  written: Readonly<Record<WrittenSeriesName, string>>,
  sectionsDeep = SECTIONS_DEEP,
): Record<TintInkName, Lab[]> {
  const card = surfacesOf(tokens, scheme).block;
  const five = WRITTEN_SERIES.map((name) => labOfValue(written[name]));
  const eight = [
    ...five,
    ...MORE_SERIES.map((name) => labOfValue(tokens[name])),
  ];
  const sections = eight.flatMap((series) => {
    const deep: Lab[] = [];
    for (let i = 0; i < sectionsDeep; i++)
      deep.push(laidOn(deep[i - 1] ?? card, series, TINT_SHARE.section));
    return deep;
  });
  const active = [five[0], labOfValue(tokens.destructive)].flatMap((task) =>
    [card, labOfValue(tokens.muted)].map((ground) =>
      laidOn(ground, task, TINT_SHARE.active),
    ),
  );
  return {
    "chart-tint-ink": [
      ...eight.map((series) => laidOn(card, series, TINT_SHARE.branch)),
      ...active,
      ...sections,
    ],
    "chart-tint-quiet": five.map((series, i) =>
      laidOn(card, series, i === 4 ? TINT_SHARE.confusion : TINT_SHARE.domain),
    ),
    "chart-tint-count": sections,
  };
}

/**
 * The page's ink and its quiet ink, stepped until they read on every tint a diagram writes them on, and
 * as they are where they do already. A tint over a tint may come to a middle grey that neither end
 * reads on: there they go as far as there is.
 */
export function tintInksOf(
  tokens: TintTokens,
  scheme: ColorScheme,
  written: Readonly<Record<WrittenSeriesName, string>>,
): Record<TintInkName, string> {
  const own = {
    "chart-tint-ink": tokens.foreground,
    "chart-tint-quiet": tokens["muted-foreground"],
    "chart-tint-count": tokens["muted-foreground"],
  };
  try {
    const grounds = tintGroundsOf(tokens, scheme, written);
    return Object.fromEntries(
      TINT_INKS.map((name) => [
        name,
        settled(own[name], scheme, reads(TEXT, grounds[name])),
      ]),
    ) as Record<TintInkName, string>;
  } catch {
    return own;
  }
}

/** WCAG AA for normal-size text, and a hair over: a browser may round a channel of a tint the other way. */
const TEXT = 4.55;
