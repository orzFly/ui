import type { ContractParts } from "@orz/ui/names";

// The parts a hex view, an editor and an inspector are drawn from: an app styles them by class,
// `.orz-hex-cell`, and turns a look off by its name, `orz({ unstyled: ["hex"] })`. Only data and
// a type: the workspace's scripts load it in Node without a build.

/** Every part, with the values its dimensions take. */
export const CONTRACT = {
  hex: {
    // No default: a view without a handle carries no class for it.
    resizable: { values: ["both", "horizontal", "vertical"] },
  },
  "hex-probe": {},
  "hex-header-probe": {},
  "hex-measure": {},
  "hex-scroller": {},
  "hex-header": {},
  "hex-header-labels": {},
  "hex-addr": {},
  "hex-pane-gap": {},
  "hex-text-label": {},
  "hex-spacer": {},
  "hex-layer": {},
  "hex-row": {},
  // Drawn once a byte and pane, or more, so none carries a data-slot.
  "hex-cell": {},
  "hex-text-cell": {},
  "hex-cell-content": {},
  "hex-control": {},
  "hex-nibble": {},
  "hex-glyph": {},
  "hex-status": {},
  "hex-status-end": {},
  "hex-live": {},
  // Attached to @orz/ui's parts, whose data-slot stays: the encoding picker's trigger and its
  // menu, and the typing mode's switch, which has no rule of its own.
  "hex-encoding": {},
  "hex-encoding-menu": {},
  "hex-mode": {},
  "hex-encoding-value": {},
  "hex-encoding-icon": {},
  "hex-encoding-label": {},
  "hex-encoding-alias": {},

  "hex-inspector": {},
  "hex-inspector-heading": {},
  "hex-inspector-list": {},
  "hex-inspector-label": {},
  "hex-inspector-value": {},
  "hex-inspector-endian": {},
} as const satisfies ContractParts;

/** Every look: `hex`, which HexView and HexEditor share, and HexInspector's. */
export const LOOKS = ["hex", "hex-inspector"] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "hex-probe": "hex",
  "hex-header-probe": "hex",
  "hex-measure": "hex",
  "hex-scroller": "hex",
  "hex-header": "hex",
  "hex-header-labels": "hex",
  "hex-addr": "hex",
  "hex-pane-gap": "hex",
  "hex-text-label": "hex",
  "hex-spacer": "hex",
  "hex-layer": "hex",
  "hex-row": "hex",
  "hex-cell": "hex",
  "hex-text-cell": "hex",
  "hex-cell-content": "hex",
  "hex-control": "hex",
  "hex-nibble": "hex",
  "hex-glyph": "hex",
  "hex-status": "hex",
  "hex-status-end": "hex",
  "hex-live": "hex",
  "hex-encoding": "hex",
  "hex-encoding-menu": "hex",
  "hex-mode": "hex",
  "hex-encoding-value": "hex",
  "hex-encoding-icon": "hex",
  "hex-encoding-label": "hex",
  "hex-encoding-alias": "hex",
  "hex-inspector-heading": "hex-inspector",
  "hex-inspector-list": "hex-inspector",
  "hex-inspector-label": "hex-inspector",
  "hex-inspector-value": "hex-inspector",
  "hex-inspector-endian": "hex-inspector",
};
