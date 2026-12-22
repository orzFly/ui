import type { ContractParts } from "@orz/ui/names";

/** Each part of the package's components, with the dimensions its look draws. */
export const CONTRACT = {
  markdown: {},
  "markdown-paragraph": {},
  "markdown-fence": {},
  "markdown-embed": {},
  "markdown-frontmatter": {},
  "markdown-image-pair": {},
  "markdown-source": {},
  "markdown-source-note": {},
  "markdown-source-code": {},
} as const satisfies ContractParts;

/** Every look, one per exported component, or for the pieces several of them share. */
export const LOOKS = ["markdown"] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "markdown-paragraph": "markdown",
  "markdown-fence": "markdown",
  "markdown-embed": "markdown",
  "markdown-frontmatter": "markdown",
  "markdown-image-pair": "markdown",
  "markdown-source": "markdown",
  "markdown-source-note": "markdown",
  "markdown-source-code": "markdown",
};
