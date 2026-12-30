// What the built-in themes' colours are held to, as the default look draws them: each word and mark
// on every surface it lands on, by WCAG 2's ratio. The themes' tests, the docs site's Accessibility
// page and scripts/contrast-probe.ts read this one table.
import { inksOf } from "../packages/themes/src/inks.ts";
import { reversedOn } from "../packages/themes/src/reversed.ts";
import { contrast, type Lab, srgb } from "../packages/themes/src/rgb.ts";
import {
  MORE_SERIES,
  WRITTEN_IN,
  WRITTEN_SERIES,
} from "../packages/themes/src/series.ts";
import {
  CHANGES,
  type ChangeGrounds,
  changeGroundsOf,
  furthestLanes,
  HOLE_EDGE,
  LANE_EDGE,
  LINK_LAYERS,
  type LINK_TONES,
  linkGround,
  type SurfaceName,
  surfacesOf,
} from "../packages/themes/src/surfaces.ts";
import {
  LANE_TARGET,
  labOfLch,
  labOfValue,
  lchOf,
  mixOklab,
  onFill,
  TAG_COLORS,
} from "../packages/themes/src/tag.ts";
import { TINT_INKS, tintGroundsOf } from "../packages/themes/src/tints.ts";
import type { ColorScheme, Tokens } from "../packages/themes/src/types.ts";

/** WCAG 2's floors: text (SC 1.4.3), and an edge or a mark (SC 1.4.11, 2.4.13). */
export const WCAG_TEXT = 4.5;
export const WCAG_MARK = 3;

/** The floor each kind is held to. A kind whose floor is the library's own says why. */
export const FLOORS = {
  // The library's own: at 4.5 alone Catppuccin's light ink and its quiet one read as one, and at
  // WCAG's stricter 7 three dark themes cannot hold it.
  ink: 6,
  quiet: WCAG_TEXT,
  status: WCAG_TEXT,
  link: WCAG_TEXT,
  tag: WCAG_TEXT,
  marker: WCAG_TEXT,
  selected: WCAG_TEXT,
  primary: WCAG_TEXT,
  // The library's own: white or near black, whichever our own comparison found clearer on the fill
  // (reversed.ts), which on some fills is not the one with WCAG's higher ratio.
  filled: 3,
  // A diff: its counts, and the words on a changed line and on a word changed inside one.
  diff: WCAG_TEXT,
  // The bar beside a changed line.
  changed: WCAG_MARK,
  ring: WCAG_MARK,
  chart: WCAG_MARK,
  // What a diagram writes on a series, a share on a slice, a name on a period, a branch or a task, and
  // on one laid thin.
  written: WCAG_TEXT,
  // The rim of a box to tick, a radio and a switch, on light and dark alike, what one is found by
  // until it is on: a light switch's grey groove holds 1.3:1 to 2:1 inside it. A
  // field's is held to nothing: it has a label over it, and is drawn thin on purpose.
  edge: WCAG_MARK,
} as const;
export type ContrastKind = keyof typeof FLOORS;

export interface ContrastRow {
  kind: ContrastKind;
  /** What is drawn, by its token, or by its variable where no token names it. */
  drawn: string;
  /** What it is drawn on. */
  on: SurfaceName | "its own fill" | "marker" | "selection" | string;
  ratio: number;
  /** The library's floor for the kind. */
  floor: number;
  /** WCAG 2's own, where the library's is lower. */
  wcag: number;
}

const STATUSES = ["destructive", "success", "warning"] as const;
const READ: readonly SurfaceName[] = [
  "shell",
  "paper",
  "groove",
  "block",
  "raised",
  "field",
];

/** Every word and mark of a palette on what it is drawn on. */
export function contrastRows(
  tokens: Tokens,
  scheme: ColorScheme,
): ContrastRow[] {
  const surfaces = surfacesOf(tokens, scheme);
  const inks = inksOf(tokens, scheme);
  const lab = (name: keyof Tokens) => labOfValue(tokens[name]);
  const ratio = (x: string, y: string) =>
    contrast(srgb(labOfValue(x)), srgb(labOfValue(y)));
  const rows: ContrastRow[] = [];
  const row = (kind: ContrastKind, drawn: string, on: string, r: number) => {
    const mark = ["ring", "chart", "changed", "edge"].includes(kind);
    rows.push({
      kind,
      drawn,
      on,
      ratio: r,
      floor: FLOORS[kind],
      wcag: mark ? WCAG_MARK : WCAG_TEXT,
    });
  };
  const over = (
    kind: ContrastKind,
    drawn: string,
    value: string,
    names: readonly SurfaceName[],
  ) => {
    for (const name of names)
      row(
        kind,
        drawn,
        name,
        contrast(srgb(labOfValue(value)), srgb(surfaces[name])),
      );
  };

  over("ink", "foreground", tokens.foreground, ["shell", "paper", "block"]);
  over("ink", "card-foreground", tokens["card-foreground"], ["block"]);
  over("ink", "popover-foreground", tokens["popover-foreground"], ["float"]);
  over("quiet", "muted-foreground", tokens["muted-foreground"], READ);
  over("quiet", "muted-foreground-raised", inks["muted-foreground-raised"], [
    "float",
    "hover",
    "chosen",
    "lit",
  ]);
  over("link", "primary-ink", inks["primary-ink"], [
    "shell",
    "paper",
    "groove",
    "block",
    "float",
    "hover",
    "chosen",
    "lit",
  ]);
  for (const tone of [
    "pointed",
    "held",
  ] as const satisfies readonly (keyof typeof LINK_TONES)[])
    for (const layer of LINK_LAYERS)
      row(
        "link",
        "primary-ink-raised",
        `${layer}, a link ${tone === "pointed" ? "pointed at" : "held"}`,
        contrast(
          srgb(labOfValue(inks["primary-ink-raised"])),
          srgb(linkGround(surfaces, layer, tokens, tone)),
        ),
      );
  for (const status of STATUSES) {
    const ink = inks[`${status}-ink`];
    over("status", `${status}-ink`, ink, [
      "shell",
      "paper",
      "groove",
      "block",
      "float",
    ]);
    const tint = mixOklab(surfaces.block, lab(status), 0.13);
    row(
      "status",
      `${status}-ink`,
      "its own tint",
      contrast(srgb(labOfValue(ink)), srgb(tint)),
    );
    row(
      "filled",
      `words on ${status}`,
      status,
      contrast(srgb(reversedOn(lab(status))), srgb(lab(status))),
    );
  }
  for (const color of TAG_COLORS)
    row(
      "tag",
      `tag-${color}`,
      "its own fill",
      onFill(
        lab(`tag-${color}`),
        scheme === "dark" ? surfaces.groove : surfaces.block,
        scheme,
      ),
    );
  row("marker", "primary", "marker", ratio(tokens.primary, tokens.marker));
  row(
    "selected",
    "selection-foreground",
    "selection",
    ratio(tokens["selection-foreground"], tokens.selection),
  );
  row(
    "primary",
    "primary-foreground",
    "primary",
    ratio(tokens["primary-foreground"], tokens.primary),
  );
  const changed = changeGroundsOf(tokens, scheme);
  for (const change of CHANGES) {
    const ink = `${change}-ink` as const;
    over("diff", ink, inks[ink], ["paper", "groove", "block", "float"]);
    const at = (
      kind: ContrastKind,
      drawn: string,
      value: string,
      on: keyof ChangeGrounds,
    ) =>
      row(
        kind,
        drawn,
        `${on} of ${change}`,
        contrast(srgb(labOfValue(value)), srgb(changed[change][on])),
      );
    for (const on of ["line", "word"] as const)
      at("diff", "foreground", tokens.foreground, on);
    for (const on of ["number", "line"] as const)
      at("changed", ink, inks[ink], on);
  }
  // On the box's own fill too, `field`, but not on a light switch's groove, which it only has to be
  // told from what is outside. In a menu's lit row the rim is the ink.
  over("edge", "control-edge", inks["control-edge"], [
    "shell",
    "paper",
    "groove",
    "block",
    "field",
    "hover",
    "float",
  ]);
  // In a board's coloured lane the edge is the lane's own, and in a strip a drag would drop in the
  // ink, whichever colour an app gives the lane.
  const lane = (on: string, edge: Lab, share?: number) =>
    row(
      "edge",
      "control-edge",
      on,
      Math.min(
        ...furthestLanes(lab("muted"), scheme, share).map((floor) =>
          contrast(srgb(edge), srgb(floor)),
        ),
      ),
    );
  const [lightness, chroma, hue] = lchOf(labOfValue(inks["control-edge"]));
  lane(
    "a lane of any colour",
    labOfLch([lightness * LANE_EDGE[scheme], chroma, hue]),
  );
  lane(
    "a strip of any colour, a card over it",
    lab("foreground"),
    LANE_TARGET[scheme],
  );
  // The open row's box is a hole in it, its line told from the row outside, picked or not, and from
  // the floor inside: the groove's, or the paper's for a list on none.
  const hole = mixOklab(
    labOfValue(inks["control-edge"]),
    lab("foreground"),
    HOLE_EDGE,
  );
  const open = scheme === "dark" ? surfaces.float : surfaces.block;
  for (const [on, ground] of [
    ["the open row", open],
    [
      "the open row, picked",
      scheme === "dark"
        ? mixOklab(surfaces.float, lab("selection"), 0.5)
        : surfaces.chosen,
    ],
    ["the floor in the open row's hole", surfaces.groove],
    ["the paper in the open row's hole", surfaces.paper],
  ] as const)
    row("edge", "control-edge", on, contrast(srgb(hole), srgb(ground)));
  over("ring", "ring", tokens.ring, ["shell", "paper", "block", "float"]);
  over("ring", "sidebar-ring", tokens["sidebar-ring"], ["shell"]);
  if (scheme === "dark")
    // The ring round the current row or card: `--orz-color-current-ring`.
    row(
      "ring",
      "ring",
      "the block it goes round",
      contrast(
        srgb(mixOklab(surfaces.block, lab("ring"), 0.76)),
        srgb(surfaces.block),
      ),
    );
  for (const [series, value] of [
    ...WRITTEN_SERIES.map((name) => [name, inks[name]] as const),
    ...MORE_SERIES.map((name) => [name, tokens[name]] as const),
  ])
    row("written", "reversed", series, ratio(WRITTEN_IN[scheme], value));
  // Two of a treemap's sections in one another: in a few palettes no ink reads on three.
  const tints = tintGroundsOf(tokens, scheme, inks, 2);
  for (const ink of TINT_INKS)
    row(
      "written",
      ink,
      "a series laid thin",
      Math.min(
        ...tints[ink].map((ground) =>
          contrast(srgb(labOfValue(inks[ink])), srgb(ground)),
        ),
      ),
    );
  for (const chart of [1, 2, 3, 4, 5, 6, 7, 8] as const)
    over("chart", `chart-${chart}`, tokens[`chart-${chart}`], [
      "paper",
      "block",
      // Behind the bucket read.
      "hover",
      // A legend's swatches, and a readout's.
      "groove",
      "float",
    ]);
  for (const chart of [1, 2, 3, 4, 5] as const)
    row(
      "chart",
      `chart-${chart}`,
      "a stretch selected",
      ratio(tokens[`chart-${chart}`], inks["chart-selection"]),
    );
  return rows;
}
