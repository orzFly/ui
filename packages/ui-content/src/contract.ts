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

  // As a card it is on Card's look, its header and title on CardHeader's and CardTitle's, its bar
  // on Toolbar's, and SelectionBar's while it selects.
  "attachment-list": {
    variant: { values: ["frame", "card"], default: "frame" },
  },
  "attachment-list-lid": {},
  // On SelectionBar's look, a frame's header while its files can be selected.
  "attachment-list-bar": {},
  "attachment-list-clip": {},
  // On ToolbarItem's and ToolbarItemText's looks.
  "attachment-list-heading": {},
  "attachment-list-names": {},
  "attachment-list-title": {},
  "attachment-list-count": {},
  "attachment-list-actions": {},
  "attachment-list-fold": {},
  "attachment-list-rows": {},
  "attachment-list-row": {},
  "attachment-list-select": {},
  "attachment-list-link": {},
  "attachment-list-icon": {},
  "attachment-list-name": {},
  "attachment-list-size": {},
  "attachment-list-time": {},
  // On Button's look.
  "attachment-list-download": {},
  "attachment-list-pictures": {},
  "attachment-list-thumbnail": {},
  "attachment-list-thumbnail-link": {},
  "attachment-list-picture": {},
  "attachment-list-image": {},
  "attachment-list-thumbnail-name": {},
  "attachment-list-thumbnail-details": {},
  // On Checkbox's look.
  "attachment-list-thumbnail-select": {},
  "attachment-list-thumbnail-download": {},
  "attachment-list-card-header": {},
  "attachment-list-card-title": {},
  "attachment-list-card-bar": {},
  "attachment-list-toggle": {},
  "attachment-list-chevron": {},
  "attachment-list-toggle-label": {},

  // Each player is on Frame's look.
  "video-player": {},
  "audio-player": {},
  "media-screen": {},
  "media-error": {},
  "media-player-video": {},
  "media-player-start": {},
  "media-player-start-disc": {},
  "media-player-start-icon": {},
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
  "attachment-list",
  "media-player",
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
  "attachment-list-lid": "attachment-list",
  "attachment-list-bar": "attachment-list",
  "attachment-list-clip": "attachment-list",
  "attachment-list-heading": "attachment-list",
  "attachment-list-names": "attachment-list",
  "attachment-list-title": "attachment-list",
  "attachment-list-count": "attachment-list",
  "attachment-list-actions": "attachment-list",
  "attachment-list-fold": "attachment-list",
  "attachment-list-rows": "attachment-list",
  "attachment-list-row": "attachment-list",
  "attachment-list-select": "attachment-list",
  "attachment-list-link": "attachment-list",
  "attachment-list-icon": "attachment-list",
  "attachment-list-name": "attachment-list",
  "attachment-list-size": "attachment-list",
  "attachment-list-time": "attachment-list",
  "attachment-list-download": "attachment-list",
  "attachment-list-pictures": "attachment-list",
  "attachment-list-thumbnail": "attachment-list",
  "attachment-list-thumbnail-link": "attachment-list",
  "attachment-list-picture": "attachment-list",
  "attachment-list-image": "attachment-list",
  "attachment-list-thumbnail-name": "attachment-list",
  "attachment-list-thumbnail-details": "attachment-list",
  "attachment-list-thumbnail-select": "attachment-list",
  "attachment-list-thumbnail-download": "attachment-list",
  "attachment-list-card-header": "attachment-list",
  "attachment-list-card-title": "attachment-list",
  "attachment-list-card-bar": "attachment-list",
  "attachment-list-toggle": "attachment-list",
  "attachment-list-chevron": "attachment-list",
  "attachment-list-toggle-label": "attachment-list",
  "video-player": "media-player",
  "audio-player": "media-player",
  "media-screen": "media-player",
  "media-error": "media-player",
  "media-player-video": "media-player",
  "media-player-start": "media-player",
  "media-player-start-disc": "media-player",
  "media-player-start-icon": "media-player",
};
