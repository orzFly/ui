/*
 * The Prohibitorum theme's shape: each of Prohibitorum's colour schemes
 * (src/prohibitorum/) is one of its variants. Their colours come from
 * https://github.com/TundraWork/Prohibitorum,
 * dashboard/src/styles/theme.css and schemes.css at commit 6d3bc42, which are
 * Apache-2.0; see this package's NOTICE. They are modified: each token is read
 * as a browser reads it (Tailwind CSS 4.3.3's palette, then Graphite's base,
 * then the scheme) and stored as opaque hex, Graphite's translucent fills laid
 * over the surface they sit on; Prohibitorum's names are mapped onto these
 * tokens; the layers a page is built of are worked out from them, as every
 * theme's are (`layered`), in place of Prohibitorum's own sidebar, accent and
 * page; and the field edge, charts, diff colours, selected text, terminal and
 * syntax theme, which Prohibitorum does not define, are derived here.
 */
import { amoled } from "./amoled.ts";
import { contrastOf, mixOf } from "./color.ts";
import { layered } from "./layers.ts";
import { markerOf } from "./marker.ts";
import type { MoreSeries } from "./series.ts";
import { atLightness } from "./settle.ts";
import { settledSyntax, syntaxInk, textMateTheme } from "./syntax.ts";
import type {
  ColorScheme,
  Palette,
  SyntaxRoles,
  TerminalTokens,
  Theme,
  Tokens,
  Variant,
} from "./types.ts";

/**
 * One side of a scheme under Prohibitorum's own token names, without the
 * surfaces `layered` works out instead. Every `*-foreground` it leaves out is
 * `foreground` there, `sidebar-border` is `border`, and `sidebar-primary` and
 * its foreground are `primary`'s.
 */
export interface Published {
  background: string;
  foreground: string;
  card: string;
  popover: string;
  primary: string;
  "primary-foreground": string;
  muted: string;
  "muted-foreground": string;
  border: string;
  ring: string;
  "sidebar-ring": string;
  /** The status fills; the matching `*-foreground` is the status text. */
  destructive: string;
  "destructive-foreground": string;
  success: string;
  "success-foreground": string;
  warning: string;
  "warning-foreground": string;
  info: string;
}

/** The six chromatic ANSI colours of one side, normal and bright. */
export type AnsiHues = Record<
  "red" | "green" | "yellow" | "blue" | "magenta" | "cyan",
  { normal: string; bright: string }
>;

/** The colours a theme draws for one side's code and terminal. */
export interface ProSide {
  syntax: SyntaxRoles;
  ansi: AnsiHues;
}

/** The status colours a scheme's charts draw their series in, after its primary. */
type SeriesRole = "success" | "warning" | "destructive" | "info";

/**
 * A scheme's series after the first, in the order that keeps each apart from the ones beside it for a
 * reader who does not tell red from green, the last beside the primary again. Its primary decides it,
 * so each scheme has its own, the same on both sides. A side gives a lightness to a colour that no
 * order parts.
 */
export interface ProSeries {
  order: readonly [SeriesRole, SeriesRole, SeriesRole, SeriesRole];
  light?: Partial<Record<SeriesRole, number>>;
  dark?: Partial<Record<SeriesRole, number>>;
  /** A diagram's sixth to eighth series. */
  more: Record<ColorScheme, MoreSeries>;
}

/** WCAG 1.4.11's floor for the edge that identifies a field. */
const FIELD_EDGE = 3;

/**
 * Prohibitorum draws a field's edge with its border, which reads at well
 * under 3:1. The edge is the border mixed toward the foreground, in whole
 * percent, until it clears 3:1 on the page, a card and a popover.
 */
function fieldEdge(p: Published): string {
  for (let percent = 0; percent <= 100; percent++) {
    const edge = mixOf(p.border, p.foreground, percent / 100);
    if (
      [p.background, p.card, p.popover].every(
        (surface) => contrastOf(edge, surface) >= FIELD_EDGE,
      )
    )
      return edge;
  }
  return p.foreground;
}

/**
 * A chart series is a status fill, or, on a page too light for the fill to
 * clear 3:1, that status's text colour, a darker step of the same hue.
 */
function series(p: Published, role: SeriesRole, lightness?: number): string {
  const text = role === "info" ? p.info : p[`${role}-foreground`];
  const reads = contrastOf(p[role], p.background) >= FIELD_EDGE;
  const colour = reads ? p[role] : text;
  return lightness === undefined ? colour : atLightness(colour, lightness);
}

/**
 * The terminal has no Prohibitorum colours either. Each scheme draws its six
 * hues for its own page, or takes them from the family its page comes from,
 * normal ones at 4.5:1 and bright ones at 3:1. Black and white pair the page's
 * neutrals as Picotera's do, so the bright one of each pair is the lighter;
 * the cursor is the foreground and the selection the primary at 25%.
 */
function terminalOf(
  p: Published,
  scheme: ColorScheme,
  ansi: AnsiHues,
): TerminalTokens {
  const [black, brightBlack, white, brightWhite] =
    scheme === "light"
      ? [p.foreground, p["muted-foreground"], p.border, p.background]
      : [p.background, p.border, p["muted-foreground"], p.foreground];
  return {
    "terminal-background": p.background,
    "terminal-foreground": p.foreground,
    "terminal-cursor": p.foreground,
    "terminal-selection": `${p.primary}40`,
    "ansi-black": black,
    "ansi-red": ansi.red.normal,
    "ansi-green": ansi.green.normal,
    "ansi-yellow": ansi.yellow.normal,
    "ansi-blue": ansi.blue.normal,
    "ansi-magenta": ansi.magenta.normal,
    "ansi-cyan": ansi.cyan.normal,
    "ansi-white": white,
    "ansi-bright-black": brightBlack,
    "ansi-bright-red": ansi.red.bright,
    "ansi-bright-green": ansi.green.bright,
    "ansi-bright-yellow": ansi.yellow.bright,
    "ansi-bright-blue": ansi.blue.bright,
    "ansi-bright-magenta": ansi.magenta.bright,
    "ansi-bright-cyan": ansi.cyan.bright,
    "ansi-bright-white": brightWhite,
  };
}

function paletteOf(
  p: Published,
  scheme: ColorScheme,
  slug: string,
  side: ProSide,
  { order, more, ...lightness }: ProSeries,
): Palette {
  const [second, third, fourth, fifth] = order.map((role) =>
    series(p, role, lightness[scheme]?.[role]),
  ) as [string, string, string, string];
  // Status text is Prohibitorum's `*-foreground`, which is what clears AA on
  // the page; the 500-step fills draw the diff, and the charts where they
  // read on the page.
  const own = {
    "diff-addition": p.success,
    "diff-deletion": p.destructive,
    background: p.background,
    foreground: p.foreground,
    card: p.card,
    popover: p.popover,
    primary: p.primary,
    "primary-foreground": p["primary-foreground"],
    muted: p.muted,
    "muted-foreground": p["muted-foreground"],
    destructive: p["destructive-foreground"],
    success: p["success-foreground"],
    warning: p["warning-foreground"],
    border: p.border,
    input: fieldEdge(p),
    ring: p.ring,
    marker: markerOf(p),
    "chart-1": p.primary,
    "chart-2": second,
    "chart-3": third,
    "chart-4": fourth,
    "chart-5": fifth,
    "sidebar-primary": p.primary,
    "sidebar-primary-foreground": p["primary-foreground"],
    "sidebar-border": p.border,
    "sidebar-ring": p["sidebar-ring"],
  };
  const tokens: Tokens = layered(own, scheme, more[scheme]);
  return {
    tokens,
    terminal: terminalOf(p, scheme, side.ansi),
    syntax: settledSyntax(
      textMateTheme(`orz-${ID}-${slug}-${scheme}`, scheme, side.syntax, tokens),
      syntaxInk(tokens, scheme),
    ),
  };
}

/** One of Prohibitorum's colour schemes, both sides, with each side's code and terminal colours. */
export interface ProScheme {
  /** The variant's id; the first scheme is the theme's own palette instead. */
  id: string;
  label: string;
  light: Published;
  dark: Published;
  colours: { light: ProSide; dark: ProSide };
  series: ProSeries;
}

const ID = "prohibitorum";

/**
 * Prohibitorum as one theme: the first scheme is its own palette, which a
 * picker calls by the scheme's name, and each other scheme a variant that
 * repaints both sides whole. Only the first scheme's dark side declares its
 * AMOLED form, as only Catppuccin's Mocha does; the others derive theirs when
 * shown in AMOLED.
 */
export function prohibitorumTheme([
  first,
  ...rest
]: readonly ProScheme[]): Theme {
  const sideOf = (scheme: ProScheme, side: ColorScheme) =>
    paletteOf(
      scheme[side],
      side,
      scheme.id,
      scheme.colours[side],
      scheme.series,
    );
  const variants = (side: ColorScheme): Record<string, Variant> =>
    Object.fromEntries(
      rest.map((scheme) => {
        const { tokens, terminal, syntax } = sideOf(scheme, side);
        return [scheme.id, { label: scheme.label, tokens, terminal, syntax }];
      }),
    );
  const dark = sideOf(first, "dark");
  return {
    id: ID,
    label: "Prohibitorum",
    defaultVariantLabel: first.label,
    light: { ...sideOf(first, "light"), variants: variants("light") },
    dark: { ...dark, variants: { ...variants("dark"), amoled: amoled(dark) } },
  };
}
