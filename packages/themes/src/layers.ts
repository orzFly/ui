import type { Lab } from "./rgb.ts";
import { labOfValue, lchOf, mixOklab } from "./tag.ts";
import type { ColorScheme, TokenName, Tokens } from "./types.ts";

/** What `layered` works out of a light side's own colours. */
type LightLayer =
  | "sidebar"
  | "background"
  | "secondary"
  | "accent"
  | "sidebar-accent"
  | FollowsInk;

/** What `layered` works out of a dark side's own colours. */
type DarkLayer =
  | "sidebar"
  | "muted"
  | "card"
  | "popover"
  | "secondary"
  | "accent"
  | "sidebar-accent"
  | "border"
  | "sidebar-border"
  | "marker"
  | FollowsInk;

/** The words on a fill that is itself only a shade of the ink. */
type FollowsInk =
  | "secondary-foreground"
  | "accent-foreground"
  | "sidebar-foreground"
  | "sidebar-accent-foreground";

/** The colours a light side's layers are mixed from. */
export type LightGrounds = Pick<
  Tokens,
  "foreground" | "card" | "muted" | "border"
>;

/**
 * The colours a dark side's layers are mixed from. `background` is the darkest
 * ground the theme names, which `layered` gives to the shell.
 */
export type DarkGrounds = Pick<
  Tokens,
  "background" | "foreground" | "primary" | "border" | "input"
>;

const round = (v: number) => Number(v.toFixed(3));

/** At the tokens' three decimals, which the theme editor writes back as they are. */
function css(lab: Lab): string {
  const [l, c, h] = lchOf(lab);
  const chroma = round(c);
  // A grey's hue is rounding noise.
  return `oklch(${round(l)} ${chroma} ${chroma === 0 ? 0 : round(h)})`;
}

function lightLayers(own: LightGrounds): Record<LightLayer, string> {
  const ink = labOfValue(own.foreground);
  const block = labOfValue(own.card);
  const muted = labOfValue(own.muted);
  const shell = mixOklab(muted, labOfValue(own.border), 0.16);
  const fill = css(mixOklab(block, ink, 0.08));
  return {
    sidebar: css(shell),
    background: css(mixOklab(muted, block, 0.64)),
    secondary: fill,
    accent: fill,
    "sidebar-accent": css(mixOklab(shell, ink, 0.08)),
    ...followingInk(own),
  };
}

function darkLayers(
  own: DarkGrounds,
): Record<DarkLayer | "background", string> {
  const ink = labOfValue(own.foreground);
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
    marker: css(mixOklab(block, labOfValue(own.primary), 0.12)),
    ...followingInk(own),
  };
}

function followingInk(
  own: Pick<Tokens, "foreground">,
): Record<FollowsInk, string> {
  return {
    "secondary-foreground": own.foreground,
    "accent-foreground": own.foreground,
    "sidebar-foreground": own.foreground,
    "sidebar-accent-foreground": own.foreground,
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
 */
export function layered<Own extends LightGrounds>(
  own: Own,
  scheme: "light",
): Layered<Own, LightLayer>;
export function layered<Own extends DarkGrounds>(
  own: Own,
  scheme: "dark",
): Layered<Own, DarkLayer | "background">;
export function layered<Own extends LightGrounds & DarkGrounds>(
  own: Own,
  scheme: ColorScheme,
): Layered<Own, LightLayer>;
export function layered(
  own: LightGrounds & DarkGrounds,
  scheme: ColorScheme,
): Partial<Tokens> {
  return {
    ...own,
    ...(scheme === "light" ? lightLayers(own) : darkLayers(own)),
  };
}
