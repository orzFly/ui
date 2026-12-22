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

  // The heading, the name and the tag are on ToolbarItem's and ToolbarItemText's looks.
  "content-frame-heading": {},
  "content-frame-name": {},
  "content-frame-tag": {},
  "content-frame-meta": {},
  "content-frame-link": {},

  "content-collapse": {},
  "content-collapse-box": {},
  "content-collapse-fade": {},
  // On the band Frame draws along its foot.
  "content-collapse-bar": {},

  "document-card-body": {},

  "image-place": {},
  "image-place-spacer": {},

  // On LinkChip's look, as the pending mark is.
  "attachment-link": {},
  "attachment-mark": {},
  "attachment-mark-icon": {},
  "attachment-mark-name": {},
  "attachment-mark-pending": {},

  "content-text-gate": {
    placement: { values: ["document", "viewer"] },
  },
  "content-text-gate-icon": {},
  "content-text-gate-message": {},

  "zoom-canvas": {
    // None for a picture with its own ground. The checkerboard is a part of its own.
    background: { values: ["black", "checker"] },
  },
  "zoom-canvas-checker": {},
  "zoom-canvas-picture": {},
  "zoom-canvas-still": {},
  // On Button's, DropdownMenuContent's and DropdownMenuSubContent's, and DropdownMenuShortcut's
  // looks.
  "zoom-canvas-readout": {},
  "zoom-canvas-menu": {},
  "zoom-canvas-menu-name": {},
  "zoom-canvas-menu-value": {},
  "zoom-canvas-menu-key": {},
} as const satisfies ContractParts;

/** Every look, one per exported component, or for the pieces several of them share. */
export const LOOKS = [
  "content",
  "content-frame",
  "content-collapse",
  "document-card",
  "image-place",
  "attachment-link",
  "attachment-mark",
  "content-text-gate",
  "zoom-canvas",
] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "content-loading": "content",
  "content-loading-line": "content",
  "content-image-skeleton": "content",
  "content-image-skeleton-fill": "content",
  "content-failure": "content",
  "content-frame-heading": "content-frame",
  "content-frame-name": "content-frame",
  "content-frame-tag": "content-frame",
  "content-frame-meta": "content-frame",
  "content-frame-link": "content-frame",
  "content-collapse-box": "content-collapse",
  "content-collapse-fade": "content-collapse",
  "content-collapse-bar": "content-collapse",
  "document-card-body": "document-card",
  "image-place-spacer": "image-place",
  "attachment-mark-icon": "attachment-mark",
  "attachment-mark-name": "attachment-mark",
  "attachment-mark-pending": "attachment-mark",
  "content-text-gate-icon": "content-text-gate",
  "content-text-gate-message": "content-text-gate",
  "zoom-canvas-checker": "zoom-canvas",
  "zoom-canvas-picture": "zoom-canvas",
  "zoom-canvas-still": "zoom-canvas",
  "zoom-canvas-readout": "zoom-canvas",
  "zoom-canvas-menu": "zoom-canvas",
  "zoom-canvas-menu-name": "zoom-canvas",
  "zoom-canvas-menu-value": "zoom-canvas",
  "zoom-canvas-menu-key": "zoom-canvas",
};
