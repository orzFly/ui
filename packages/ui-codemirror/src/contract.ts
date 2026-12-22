import type { ContractParts } from "@orz/ui/names";

/** Each part of the package's components, with the dimensions its look draws. */
export const CONTRACT = {
  "code-editor": {
    variant: { values: ["field", "document"], default: "field" },
  },
  "code-editor-stand-in": {},

  "markdown-editor": {
    variant: { values: ["field", "document"], default: "field" },
  },

  "editor-shortcuts-help": {},
  "editor-shortcuts-help-content": {},
  "editor-shortcuts-help-table": {},
  "editor-shortcuts-help-keys": {},
  "editor-shortcuts-help-caps": {},
  "editor-shortcuts-help-text": {},

  "editor-toolbar": {},
  "editor-toolbar-button": {},
} as const satisfies ContractParts;

/** Every look, one per exported component, or for the pieces several of them share. */
export const LOOKS = [
  "code-editor",
  "markdown-editor",
  "editor-shortcuts-help",
  "editor-toolbar",
] as const;

/** The look that draws a part, where it is not the part's own name. */
export const LOOK_OF: {
  readonly [P in keyof typeof CONTRACT]?: (typeof LOOKS)[number];
} = {
  "code-editor-stand-in": "code-editor",
  "editor-shortcuts-help-content": "editor-shortcuts-help",
  "editor-shortcuts-help-table": "editor-shortcuts-help",
  "editor-shortcuts-help-keys": "editor-shortcuts-help",
  "editor-shortcuts-help-caps": "editor-shortcuts-help",
  "editor-shortcuts-help-text": "editor-shortcuts-help",
  "editor-toolbar-button": "editor-toolbar",
};
