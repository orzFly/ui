import type { ContractParts } from "@orz/ui/names";

// The parts a JsonView is drawn from, its menus and its Inspect dialog among them: an app styles
// them by class, `.orz-json-row`, and turns the look off by its name,
// `orz({ unstyled: ["json-view"] })`. Only data and a type: the workspace's scripts load it in
// Node without a build.

/** What a value is, which colours it (`JsonKind`). */
const KIND = {
  values: ["string", "number", "boolean", "null", "object", "array"],
} as const;

/** Every part, with the values its dimensions take. */
export const CONTRACT = {
  "json-view": {},
  "json-view-tree": {},
  "json-view-probe": {},
  "json-view-rows": {},
  "json-view-matches": {},

  "json-row": {},
  // What stands inside a row, so many a row that none carries a data-slot.
  "json-view-content": {},
  "json-view-gutter": {},
  "json-view-chevron": {},
  "json-view-chevron-icon": {},
  "json-view-key": {},
  "json-view-key-text": {},
  "json-view-colon": {},
  "json-view-index": {},
  "json-view-value-box": {},
  "json-view-value": { kind: KIND },
  "json-view-range": {},
  "json-view-mark": {},
  "json-view-trailing": {},
  "json-view-comment": {},
  "json-view-match": {},
  "json-view-tag": {},
  "json-view-name": {},
  "json-view-arg": { kind: { values: ["name", "key", "value", "punct"] } },
  "json-view-snippet": {},
  "json-view-menu-room": {},

  // The ⋯, a Button with a data-slot of its own; the box a selection's stands in; what each menu
  // is placed against.
  "json-row-menu": {},
  "json-selection-menu": {},
  "json-view-menu-anchor": {},
  "json-point-menu-anchor": {},

  "json-warning": {},
  "json-view-warning-text": {},
  "json-view-as-text": {},

  "json-inspect": {},
  "json-view-inspect-head": {},
  "json-view-inspect-size": {},
  "json-view-inspect-tools": {},
  "json-view-inspect-error": {},
  "json-view-inspect-tree": {},
  "json-inspect-text": {},
  "json-view-inspect-lines": {},
  "json-view-inspect-line": {},
  "json-view-inspect-value": { kind: KIND },

  // Attached to @orz/ui's parts, whose data-slot stays: a cut string's badge, the menu and its
  // label, the strip's dismiss button, and the dialog's title, kind, path and frames.
  "json-view-cut": {},
  "json-view-menu": {},
  "json-view-menu-label": {},
  "json-view-warning-dismiss": {},
  "json-view-inspect-title": {},
  "json-view-inspect-kind": {},
  "json-view-inspect-path": {},
  "json-view-inspect-plate": {},
  "json-view-inspect-scalar": {},
  // On the root of whichever renderer draws the text under a reason it is no tree.
  "json-view-rest": {},
} as const satisfies ContractParts;

/** Every look: JsonView's, which every part here is drawn by. */
export const LOOKS = ["json-view"] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "json-view-tree": "json-view",
  "json-view-probe": "json-view",
  "json-view-rows": "json-view",
  "json-view-matches": "json-view",
  "json-row": "json-view",
  "json-view-content": "json-view",
  "json-view-gutter": "json-view",
  "json-view-chevron": "json-view",
  "json-view-chevron-icon": "json-view",
  "json-view-key": "json-view",
  "json-view-key-text": "json-view",
  "json-view-colon": "json-view",
  "json-view-index": "json-view",
  "json-view-value-box": "json-view",
  "json-view-value": "json-view",
  "json-view-range": "json-view",
  "json-view-mark": "json-view",
  "json-view-trailing": "json-view",
  "json-view-comment": "json-view",
  "json-view-match": "json-view",
  "json-view-tag": "json-view",
  "json-view-name": "json-view",
  "json-view-arg": "json-view",
  "json-view-snippet": "json-view",
  "json-view-menu-room": "json-view",
  "json-row-menu": "json-view",
  "json-selection-menu": "json-view",
  "json-view-menu-anchor": "json-view",
  "json-point-menu-anchor": "json-view",
  "json-warning": "json-view",
  "json-view-warning-text": "json-view",
  "json-view-as-text": "json-view",
  "json-inspect": "json-view",
  "json-view-inspect-head": "json-view",
  "json-view-inspect-size": "json-view",
  "json-view-inspect-tools": "json-view",
  "json-view-inspect-error": "json-view",
  "json-view-inspect-tree": "json-view",
  "json-inspect-text": "json-view",
  "json-view-inspect-lines": "json-view",
  "json-view-inspect-line": "json-view",
  "json-view-inspect-value": "json-view",
  "json-view-cut": "json-view",
  "json-view-menu": "json-view",
  "json-view-menu-label": "json-view",
  "json-view-warning-dismiss": "json-view",
  "json-view-inspect-title": "json-view",
  "json-view-inspect-kind": "json-view",
  "json-view-inspect-path": "json-view",
  "json-view-inspect-plate": "json-view",
  "json-view-inspect-scalar": "json-view",
  "json-view-rest": "json-view",
};
