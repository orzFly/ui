import type { ContractParts } from "@orz/ui/names";

// The parts a recording is drawn from: an app styles them by class, `.orz-cast-screen`, and turns
// the look off by its name, `orz({ unstyled: ["asciinema-player"] })`. What asciinema-player draws
// inside (`.ap-*`) is its own and in no contract. Only data and a type: the workspace's scripts
// load it in Node without a build.

/** Every part, with the values its dimensions take. */
export const CONTRACT = {
  // On Frame's look.
  "asciinema-player": {
    fit: { values: ["width", "both"], default: "width" },
  },
  // The root as well, in a viewer.
  "asciinema-player-pane": {},
  "asciinema-player-font": {},
  "cast-screen": {},
  "cast-host": {},
  "asciinema-player-placeholder": {},
  // On LoadFailure's look.
  "asciinema-player-failure": {},
  "asciinema-player-play": {},
  "asciinema-player-play-disc": {},
  "asciinema-player-play-icon": {},
  "asciinema-player-error": {},
  "asciinema-player-note": {},
} as const satisfies ContractParts;

/** Every look. */
export const LOOKS = ["asciinema-player"] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "asciinema-player-pane": "asciinema-player",
  "asciinema-player-font": "asciinema-player",
  "cast-screen": "asciinema-player",
  "cast-host": "asciinema-player",
  "asciinema-player-placeholder": "asciinema-player",
  "asciinema-player-failure": "asciinema-player",
  "asciinema-player-play": "asciinema-player",
  "asciinema-player-play-disc": "asciinema-player",
  "asciinema-player-play-icon": "asciinema-player",
  "asciinema-player-error": "asciinema-player",
  "asciinema-player-note": "asciinema-player",
};
