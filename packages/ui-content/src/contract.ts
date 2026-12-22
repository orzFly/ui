import type { ContractParts } from "@orz/ui/names";

/** Each part of the package's components, with the dimensions its look draws. */
export const CONTRACT = {
  // On DelayedSkeleton's and Skeleton's looks: the wait, its lines, and a picture's skeleton.
  "content-loading": {},
  "content-loading-line": {},
  "content-image-skeleton": {},
  "content-image-skeleton-fill": {},
  "content-failure": {
    placement: { values: ["document", "viewer"] },
  },

  "image-place": {},
  "image-place-spacer": {},
} as const satisfies ContractParts;

/** Every look, one per exported component, or for the pieces several of them share. */
export const LOOKS = ["content", "image-place"] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "content-loading": "content",
  "content-loading-line": "content",
  "content-image-skeleton": "content",
  "content-image-skeleton-fill": "content",
  "content-failure": "content",
  "image-place-spacer": "image-place",
};
