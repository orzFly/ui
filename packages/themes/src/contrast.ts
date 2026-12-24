import { contrast, painted, rgbOf } from "./rgb.ts";
import { TAG_COLORS, tagFill } from "./tag.ts";
import type { ColorScheme, TokenName, Tokens } from "./types.ts";

/** A token, or a tag's own fill, worked out from the tag colour drawn on it. */
export type ContrastSurface = TokenName | "tag-fill";

/** A set of token pairs held to one WCAG floor. */
export interface ContrastCheck {
  id:
    | "primary"
    | "text"
    | "selection"
    | "field"
    | "focus"
    | "state"
    | "chart"
    | "marker"
    | "tag";
  /** The lowest ratio the pairs may have. */
  floor: number;
  /** Each pair as [drawn, what it is drawn on]. */
  pairs: readonly (readonly [TokenName, ContrastSurface])[];
}

/** WCAG AA for normal-size text (SC 1.4.3). */
const TEXT = 4.5;
/** The edge that identifies a component, and a focus indicator (SC 1.4.11, 2.4.13). */
const NON_TEXT = 3;

/**
 * The pairs the built-in themes are held to. Secondary and status text sits on
 * the page, on muted (an inactive tab) and in popovers (a destructive menu
 * item), and a file tree's row keeps its status colour, or an ignored file's
 * muted one, on the accent of a hovered or current row, and on a sidebar and
 * its accent; selected text sits on its fill; a field's edge on the surfaces a
 * field sits on; a focus ring, drawn 2px off the control, on what lies behind
 * it, never the control's own fill. A highlighted or selected row is marked by
 * a tick in its accent-foreground text on its accent fill, in a menu, on the
 * page or in a sidebar, a list box's picked row by a primary bar on the page
 * or a card, or on the accent of the row under the pointer, and the current
 * tab by a primary edge on the page. A chart's series sits on the page; a
 * marker badge's text, drawn in primary, on the marker fill; a tag's name, in
 * its colour, on its own fill, that colour mixed into the page.
 */
export const CONTRAST_CHECKS: readonly ContrastCheck[] = [
  {
    id: "primary",
    floor: TEXT,
    pairs: [
      ["primary-foreground", "primary"],
      ["primary", "background"],
    ],
  },
  {
    id: "text",
    floor: TEXT,
    pairs: [
      ["muted-foreground", "background"],
      ["muted-foreground", "muted"],
      ...(["destructive", "success", "warning"] as const).flatMap(
        (status) =>
          [
            [status, "background"],
            [status, "popover"],
          ] as const,
      ),
      ...(
        ["destructive", "success", "warning", "muted-foreground"] as const
      ).flatMap(
        (status) =>
          [
            [status, "accent"],
            [status, "sidebar"],
            [status, "sidebar-accent"],
          ] as const,
      ),
    ],
  },
  {
    id: "selection",
    floor: TEXT,
    pairs: [["selection-foreground", "selection"]],
  },
  {
    id: "field",
    floor: NON_TEXT,
    pairs: [
      ["input", "background"],
      ["input", "card"],
      ["input", "popover"],
    ],
  },
  {
    id: "focus",
    floor: NON_TEXT,
    pairs: [
      ["ring", "background"],
      ["ring", "card"],
      ["ring", "popover"],
      ["ring", "muted"],
      ["sidebar-ring", "sidebar"],
    ],
  },
  {
    id: "state",
    floor: NON_TEXT,
    pairs: [
      ["accent-foreground", "accent"],
      ["sidebar-accent-foreground", "sidebar-accent"],
      ["primary", "background"],
      ["primary", "card"],
      ["primary", "accent"],
    ],
  },
  {
    id: "chart",
    floor: NON_TEXT,
    pairs: (
      ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"] as const
    ).map((chart) => [chart, "background"] as const),
  },
  {
    id: "marker",
    floor: TEXT,
    pairs: [["primary", "marker"]],
  },
  {
    id: "tag",
    floor: TEXT,
    pairs: TAG_COLORS.map((color) => [`tag-${color}`, "tag-fill"] as const),
  },
];

export interface ContrastRow {
  check: ContrastCheck["id"];
  floor: number;
  foreground: TokenName;
  surface: ContrastSurface;
  ratio: number;
}

/**
 * Every pair of `CONTRAST_CHECKS`, measured in the palette's tokens. `scheme`
 * picks the share of a tag's colour in its fill.
 */
export function contrastRows(
  tokens: Tokens,
  scheme: ColorScheme,
): ContrastRow[] {
  return CONTRAST_CHECKS.flatMap(({ id, floor, pairs }) =>
    pairs.map(([foreground, surface]) => {
      const under = rgbOf(
        surface === "tag-fill"
          ? tagFill(
              tokens[foreground],
              scheme === "dark" ? tokens.muted : tokens.background,
              scheme,
            )
          : tokens[surface],
      );
      return {
        check: id,
        floor,
        foreground,
        surface,
        ratio: contrast(painted(tokens[foreground], under), under),
      };
    }),
  );
}
