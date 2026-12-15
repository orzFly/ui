import type { Completion } from "@codemirror/autocomplete";

/**
 * Each whole command line's row a slash panel offers from a word, and the
 * command it starts with (`/label`), which `completionWith` draws ahead of
 * the value. The row is the one `argumentOption` returned.
 */
export const commandLineRows = new WeakMap<Completion, string>();
