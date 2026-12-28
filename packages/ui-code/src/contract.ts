import type { ContractParts } from "@orz/ui/names";

/**
 * How a view's box is capped: scrolling in a document (`flow`) or in the viewer's pane (`pane`), or
 * cut at a screen, for the collapse around that shows the rest (`clipped`).
 */
const FIT = { values: ["flow", "pane", "clipped"] } as const;

/** What a row of a diff is, or for "No newline at end of file" the row above it. */
const KIND = { values: ["context", "addition", "deletion"] } as const;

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
  // The ↳ of a wrapped line, in what stands in for pierre's.
  "code-block-wrap-marker": {},
  // A diff as it stands until pierre draws it, a patch's rows as well.
  "code-block-diff": {},
  "code-block-diff-header": {},
  "code-block-diff-previous": {},
  "code-block-diff-name": {},
  "code-block-diff-sides": {},
  "code-block-diff-rows": { overflow: { values: ["wrap", "scroll"] } },
  "code-block-diff-number": { kind: KIND },
  "code-block-diff-line": { kind: KIND },
  "code-block-diff-end": { kind: KIND },
  // Beside it, where the numbers are.
  "code-block-diff-end-gutter": { kind: KIND },
  "code-block-diff-gap": {},
  "code-block-diff-gap-text": {},

  // On Frame's look.
  "fence-frame": {},
  "fence-tools": {},
  "fence-lang": {},

  // A class alone, on pierre's own root and on what stands in for it; the second is beside it on
  // the text as written.
  "patch-view": { fit: FIT },
  "patch-view-source": {},
  "patch-view-header": {},
  "patch-view-commit-icon": {},
  "patch-view-series": {},
  "patch-view-subject": {},
  "patch-view-byline": {},
  "patch-view-hash": {},
  // On Button's look.
  "patch-view-fold": {},
  "patch-view-file-name": {},
  "patch-view-file-end": {},
  // On DropdownMenuContent's and DropdownMenuSubContent's looks, and on DropdownMenuItem's.
  "patch-view-menu": {},
  "patch-view-menu-item": {},
  "patch-view-menu-path": {},
  "patch-view-menu-directory": {},
  "patch-view-menu-name": {},
  "patch-view-counts": {},
  "patch-view-added": {},
  "patch-view-deleted": {},
  "patch-view-note": {},
  // What stands in for it until pierre draws, around its files' rows.
  "patch-view-stand-in-list": {},
  "patch-view-stand-in-item": {},
  "patch-view-stand-in-header": {},
  "patch-view-stand-in-message": {},
} as const satisfies ContractParts;

/** Every look, one per exported component, or for the pieces several of them share. */
export const LOOKS = ["code-block", "fence-frame", "patch-view"] as const;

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
  "code-block-wrap-marker": "code-block",
  "code-block-diff": "code-block",
  "code-block-diff-header": "code-block",
  "code-block-diff-previous": "code-block",
  "code-block-diff-name": "code-block",
  "code-block-diff-sides": "code-block",
  "code-block-diff-rows": "code-block",
  "code-block-diff-number": "code-block",
  "code-block-diff-line": "code-block",
  "code-block-diff-end": "code-block",
  "code-block-diff-end-gutter": "code-block",
  "code-block-diff-gap": "code-block",
  "code-block-diff-gap-text": "code-block",
  "fence-tools": "fence-frame",
  "fence-lang": "fence-frame",
  "patch-view-source": "patch-view",
  "patch-view-header": "patch-view",
  "patch-view-commit-icon": "patch-view",
  "patch-view-series": "patch-view",
  "patch-view-subject": "patch-view",
  "patch-view-byline": "patch-view",
  "patch-view-hash": "patch-view",
  "patch-view-fold": "patch-view",
  "patch-view-file-name": "patch-view",
  "patch-view-file-end": "patch-view",
  "patch-view-menu": "patch-view",
  "patch-view-menu-item": "patch-view",
  "patch-view-menu-path": "patch-view",
  "patch-view-menu-directory": "patch-view",
  "patch-view-menu-name": "patch-view",
  "patch-view-counts": "patch-view",
  "patch-view-added": "patch-view",
  "patch-view-deleted": "patch-view",
  "patch-view-note": "patch-view",
  "patch-view-stand-in-list": "patch-view",
  "patch-view-stand-in-item": "patch-view",
  "patch-view-stand-in-header": "patch-view",
  "patch-view-stand-in-message": "patch-view",
};
