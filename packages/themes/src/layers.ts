import { markerOf } from "./marker.ts";
import type { Lab } from "./rgb.ts";
import { srgb } from "./rgb.ts";
import { selectionOf } from "./selection.ts";
import {
  FIVE_SERIES,
  type MoreSeries,
  type MoreSeriesName,
  moreSeriesOf,
} from "./series.ts";
import { reads, settled } from "./settle.ts";
import { surfacesOf, tintedGroove } from "./surfaces.ts";
import {
  labOfValue,
  lchOf,
  mixOklab,
  onFill,
  TAG_COLORS,
  type TagTokenName,
  tagColorsOf,
} from "./tag.ts";
import type { ColorScheme, TokenName, Tokens } from "./types.ts";

/** The words that are the ink, on whatever surface. */
const FOLLOWS_INK = [
  "card-foreground",
  "popover-foreground",
  "secondary-foreground",
  "accent-foreground",
  "selection-foreground",
  "sidebar-foreground",
  "sidebar-accent-foreground",
] as const satisfies readonly TokenName[];

/** The statuses' colours, which fill a button as the theme names them and are left at that. */
const STATUSES = [
  "destructive",
  "success",
  "warning",
] as const satisfies readonly TokenName[];

/** The colours a side names whichever scheme it is, each stepped as far as it has to read. */
type Settled =
  | "foreground"
  | "muted-foreground"
  | (typeof STATUSES)[number]
  | "ring"
  | "sidebar-ring"
  | (typeof FIVE_SERIES)[number];

/** What `layered` gives on either side. */
type EitherLayer =
  | Settled
  | TagTokenName
  | MoreSeriesName
  | (typeof FOLLOWS_INK)[number]
  | "sidebar"
  | "background"
  | "secondary"
  | "accent"
  | "sidebar-accent"
  | "selection";

/** What it gives on a dark side besides. */
type DarkLayer =
  | EitherLayer
  | "muted"
  | "card"
  | "popover"
  | "border"
  | "sidebar-border"
  | "marker";

/** The colours a theme may leave to be worked out, or name to have stepped. */
type Optional = Partial<Pick<Tokens, "selection" | TagTokenName>>;

/** The colours a light side is built from. */
export type LightGrounds = Pick<
  Tokens,
  Settled | "primary" | "card" | "popover" | "muted" | "border"
> &
  Optional;

/**
 * The colours a dark side is built from. `background` is the darkest ground
 * the theme names, which `layered` gives to the shell.
 */
export type DarkGrounds = Pick<
  Tokens,
  Settled | "primary" | "background" | "border" | "input"
> &
  Optional;

/** The floors: WCAG AA for text, for a mark, and the library's own for the ink. */
const TEXT = 4.5;
const MARK = 3;
const INK = 6;

/** The share of the ring in the one round a current row, theme.css's `--orz-color-current-ring`. */
const CURRENT = 0.76;

const round = (v: number) => Number(v.toFixed(3));

/** At the tokens' three decimals, which the theme editor writes back as they are. */
function css(lab: Lab): string {
  const [l, c, h] = lchOf(lab);
  const chroma = round(c);
  // A grey's hue is rounding noise.
  return `oklch(${round(l)} ${chroma} ${chroma === 0 ? 0 : round(h)})`;
}

type Grounds = Pick<
  Tokens,
  | "sidebar"
  | "background"
  | "muted"
  | "card"
  | "popover"
  | "secondary"
  | "accent"
  | "sidebar-accent"
  | "border"
  | "sidebar-border"
>;

function lightGrounds(
  own: LightGrounds & Partial<Pick<Tokens, "sidebar-border">>,
  ink: Lab,
): Grounds {
  const block = labOfValue(own.card);
  const muted = labOfValue(own.muted);
  const shell = mixOklab(muted, labOfValue(own.border), 0.16);
  const fill = css(mixOklab(block, ink, 0.08));
  return {
    sidebar: css(shell),
    background: css(mixOklab(muted, block, 0.64)),
    muted: own.muted,
    card: own.card,
    popover: own.popover,
    secondary: fill,
    accent: fill,
    "sidebar-accent": css(mixOklab(shell, ink, 0.08)),
    border: own.border,
    "sidebar-border": own["sidebar-border"] ?? own.border,
  };
}

function darkGrounds(own: DarkGrounds, ink: Lab): Grounds {
  const shell = labOfValue(own.background);
  const lit = (share: number) => mixOklab(shell, ink, share);
  const block = lit(0.17);
  const fill = css(mixOklab(block, ink, 0.08));
  const border = css(
    mixOklab(labOfValue(own.border), labOfValue(own.input), 0.2),
  );
  return {
    sidebar: own.background,
    muted: css(lit(0.035)),
    background: css(lit(0.1)),
    card: css(block),
    popover: css(lit(0.245)),
    secondary: fill,
    accent: fill,
    "sidebar-accent": css(lit(0.08)),
    border,
    "sidebar-border": border,
  };
}

/** `own` with the layers over it, each layer named in `own` given its new value. */
type Layered<Own, Layer extends TokenName> = Omit<Own, Layer> &
  Record<Layer, string>;

/**
 * A side's colours with the five layers the default look is built of, each
 * worked out from what the theme names: the shell (`sidebar`), the paper that
 * is read (`background`), the groove cut into it (`muted`), the block standing
 * in a groove (`card`) and what floats over them all (`popover`). A light side
 * names its groove and its block, and the shell and the paper lie between and
 * beside them. A dark side names one ground, its darkest, as `background`: that
 * is the shell, and each layer over it takes a larger share of the ink, so a
 * palette whose card and page are one colour parts them all the same.
 *
 * The fills of a highlighted row (`accent`, `secondary`, `sidebar-accent`) are a
 * share of the ink too, never a colour of their own, and their words are the
 * ink. Every mix is in OKLab.
 *
 * What is drawn on the layers is then held to them: the ink, the quiet words,
 * the tags, the focus ring and the charts each step in lightness, their hue
 * kept, until they read on every layer they land on, and stay as the theme has
 * them where they do already. A tag's colour the theme does not name is worked
 * out from the layers (`tagColorsOf`). The selected-text fill steps off them
 * (`selectionOf`), from the theme's own where it names one. The sixth to eighth
 * series are three of the tags at the lightness `more` gives (`moreSeriesOf`).
 */
export function layered<Own extends LightGrounds>(
  own: Own,
  scheme: "light",
  more?: MoreSeries,
): Layered<Own, EitherLayer>;
export function layered<Own extends DarkGrounds>(
  own: Own,
  scheme: "dark",
  more?: MoreSeries,
): Layered<Own, DarkLayer>;
export function layered<Own extends LightGrounds & DarkGrounds>(
  own: Own,
  scheme: ColorScheme,
  more?: MoreSeries,
): Layered<Own, EitherLayer>;
export function layered(
  own: LightGrounds & DarkGrounds,
  scheme: ColorScheme,
  more?: MoreSeries,
): Partial<Tokens> {
  const dark = scheme === "dark";
  const groundsFor = (ink: string) =>
    (dark ? darkGrounds : lightGrounds)(own, labOfValue(ink));

  // A dark side's layers are shares of the ink, so an ink that steps lifts the
  // layers it is read on, by less each time.
  let foreground = own.foreground;
  let grounds = groundsFor(foreground);
  for (;;) {
    const { sidebar, background, card, popover } = grounds;
    const next = settled(
      foreground,
      scheme,
      reads(INK, [sidebar, background, card, popover].map(labOfValue)),
    );
    if (next === foreground) break;
    foreground = next;
    grounds = groundsFor(foreground);
  }

  // Before the words: a picked row on dark is mixed from it.
  const selection = selectionOf(
    { ...grounds, foreground, primary: own.primary },
    own.selection,
  );
  const on = surfacesOf({ ...grounds, foreground, selection }, scheme);
  const mark = (value: string, floors: readonly Lab[]) =>
    settled(value, scheme, reads(MARK, floors));
  const ground = dark ? on.groove : on.block;
  const derived = tagColorsOf({ ...grounds, foreground }, scheme);
  const tags = Object.fromEntries(
    TAG_COLORS.map((color) => {
      const name = `tag-${color}` as const;
      const value = own[name];
      const holds = (lab: Lab) => onFill(lab, ground, scheme) >= TEXT;
      return [
        name,
        value === undefined ? derived[name] : settled(value, scheme, holds),
      ];
    }),
  ) as Record<TagTokenName, string>;

  // A frame, a lane and an empty state in a status's or a tag's colour take it
  // into their floor, and hold quiet words on it.
  const tinted = [
    ...STATUSES.map((status) => own[status]),
    ...Object.values(tags),
  ].map((colour) =>
    tintedGroove(labOfValue(colour), labOfValue(grounds.muted), scheme),
  );

  // The marks on a block or the paper, and the swatches that name them in a
  // groove, the legend's, and on what floats, the readout's.
  const five = Object.fromEntries(
    FIVE_SERIES.map((name) => [
      name,
      mark(own[name], [on.paper, on.block, on.groove, on.float]),
    ]),
  ) as Record<(typeof FIVE_SERIES)[number], string>;

  return {
    ...own,
    ...grounds,
    foreground,
    ...Object.fromEntries(FOLLOWS_INK.map((name) => [name, foreground])),
    "muted-foreground": settled(
      own["muted-foreground"],
      scheme,
      reads(TEXT, [
        on.shell,
        on.paper,
        on.groove,
        on.block,
        on.raised,
        on.field,
        ...tinted,
      ]),
    ),
    selection: sameColour(selection, own.selection) ?? selection,
    ring: settled(
      own.ring,
      scheme,
      (lab) =>
        reads(MARK, [on.shell, on.paper, on.block, on.float])(lab) &&
        // Round a current row or card a dark side draws it thinner.
        (!dark || reads(MARK, [on.block])(mixOklab(on.block, lab, CURRENT))),
    ),
    "sidebar-ring": mark(own["sidebar-ring"], [on.shell]),
    ...five,
    ...moreSeriesOf(
      { ...grounds, foreground, selection, ...five, ...tags },
      scheme,
      more,
    ),
    ...tags,
    ...(dark && {
      marker: markerOf({
        primary: own.primary,
        muted: grounds.card,
        background: grounds.background,
      }),
    }),
  };
}

/** `named` where `value` is the same colour in hex, so a value that did not move stays as written. */
function sameColour(value: string, named: string | undefined) {
  if (named === undefined) return undefined;
  const [a, b] = [value, named].map((v) => srgb(labOfValue(v)).join());
  return a === b ? named : undefined;
}
