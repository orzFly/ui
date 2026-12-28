import type { ContractParts } from "@orz/ui/names";

/** Each part of the package's components, with the dimensions its look draws. */
export const CONTRACT = {
  // What a diagram, or its source, stands in: as wide as it is given.
  "mermaid-column": {},
  "mermaid-diagram": {},
  "mermaid-drawing": {},
  "mermaid-error": {},
  "mermaid-source": {},
  "mermaid-canvas": {},
  "mermaid-failed": {},
  "mermaid-failed-source": {},
  "mermaid-side-failed": {},
  // A class alone, written into the drawing's own markup.
  "mermaid-image-place": {},
} as const satisfies ContractParts;

/** Every look, one per exported component, or for the pieces several of them share. */
export const LOOKS = ["mermaid"] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "mermaid-column": "mermaid",
  "mermaid-diagram": "mermaid",
  "mermaid-drawing": "mermaid",
  "mermaid-error": "mermaid",
  "mermaid-source": "mermaid",
  "mermaid-canvas": "mermaid",
  "mermaid-failed": "mermaid",
  "mermaid-failed-source": "mermaid",
  "mermaid-side-failed": "mermaid",
  "mermaid-image-place": "mermaid",
};
