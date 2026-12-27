import type { ContractParts } from "@orz/ui/names";

// The parts a terminal view is drawn from: an app styles them by class, `.orz-ansi-view-row`, and
// turns the look off by its name, `orz({ unstyled: ["ansi-view"] })`. Only data and a type: the
// workspace's scripts load it in Node without a build.

/** Every part, with the values its dimensions take. */
export const CONTRACT = {
  // On Frame's look where the view draws its own header.
  "ansi-view": {},
  "ansi-lid": {},
  // On FrameBar's look.
  "ansi-view-header": {},
  "ansi-view-head": {},
  // On Toolbar's look, as its root.
  "ansi-view-strip": {},
  "ansi-view-count": {},
  // On Button's look.
  "ansi-view-chip": {},
  // In a chip, or in the ⋯ menu's row for one.
  "ansi-view-chip-dot": {},
  "ansi-view-chip-count": {},
  "ansi-view-scroller": {},
  "ansi-view-rows": {},
  "ansi-view-window": {},
  // Drawn once a line, or more, so none carries a data-slot.
  "ansi-view-row": {},
  "ansi-view-gutter": {},
  "ansi-view-run": {},
  // A run that is a link, as well.
  "ansi-link": {},
  "ansi-search": {},
  "ansi-view-search-glass": {},
  "ansi-view-search-field": {},
  "ansi-view-search-input": {},
  "ansi-view-search-count": {},
  // On Button's look, the first on each of them, and on Badge's.
  "ansi-view-search-button": {},
  "ansi-view-search-clear": {},
  "ansi-view-search-mode": {},
  "ansi-view-search-options": {},
  "ansi-view-search-options-count": {},
  // The view's own root as well, or a box around it, in a viewer.
  "ansi-view-pane": {},
  // On ContentCollapse's look.
  "ansi-view-fence": {},
} as const satisfies ContractParts;

/** Every look. */
export const LOOKS = ["ansi-view"] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "ansi-lid": "ansi-view",
  "ansi-view-header": "ansi-view",
  "ansi-view-head": "ansi-view",
  "ansi-view-strip": "ansi-view",
  "ansi-view-count": "ansi-view",
  "ansi-view-chip": "ansi-view",
  "ansi-view-chip-dot": "ansi-view",
  "ansi-view-chip-count": "ansi-view",
  "ansi-view-scroller": "ansi-view",
  "ansi-view-rows": "ansi-view",
  "ansi-view-window": "ansi-view",
  "ansi-view-row": "ansi-view",
  "ansi-view-gutter": "ansi-view",
  "ansi-view-run": "ansi-view",
  "ansi-link": "ansi-view",
  "ansi-search": "ansi-view",
  "ansi-view-search-glass": "ansi-view",
  "ansi-view-search-field": "ansi-view",
  "ansi-view-search-input": "ansi-view",
  "ansi-view-search-count": "ansi-view",
  "ansi-view-search-button": "ansi-view",
  "ansi-view-search-clear": "ansi-view",
  "ansi-view-search-mode": "ansi-view",
  "ansi-view-search-options": "ansi-view",
  "ansi-view-search-options-count": "ansi-view",
  "ansi-view-pane": "ansi-view",
  "ansi-view-fence": "ansi-view",
};
