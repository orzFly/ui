import type { ContractParts } from "@orz/ui/names";

/**
 * How a view's box is capped: scrolling in a document (`flow`) or in the viewer's pane (`pane`), or
 * cut at a screen, for the collapse around that shows the rest (`clipped`).
 */
const FIT = { values: ["flow", "pane", "clipped"] } as const;

/** Each part of the package's components, with the dimensions its look draws. */
export const CONTRACT = {
  "code-block": {},
  "code-block-body": {},
  // On Button's look.
  "code-block-copy": {},
  "code-block-view": {},
  // A class alone, on pierre's own root and on what stands in for it.
  "code-block-box": { fit: FIT },
  "code-block-plain": {},
  "code-block-plain-numbers": {},
  "code-block-plain-text": {},
  "code-block-plain-code": {},
  "code-block-note": {},

  // On Frame's look.
  "fence-frame": {},
  "fence-tools": {},
  "fence-lang": {},
} as const satisfies ContractParts;

/** Every look, one per exported component, or for the pieces several of them share. */
export const LOOKS = ["code-block", "fence-frame"] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "code-block-body": "code-block",
  "code-block-copy": "code-block",
  "code-block-view": "code-block",
  "code-block-box": "code-block",
  "code-block-plain": "code-block",
  "code-block-plain-numbers": "code-block",
  "code-block-plain-text": "code-block",
  "code-block-plain-code": "code-block",
  "code-block-note": "code-block",
  "fence-tools": "fence-frame",
  "fence-lang": "fence-frame",
};
