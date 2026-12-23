import { Facet } from "@codemirror/state";

import type { StagedFile } from "../hooks/use-staged-files.ts";

/**
 * The keys an editor staged, as `stagedTokenAtoms` is told them, for the
 * other extensions that have to tell a file's placeholder from text that only
 * reads like one. Kept out of the package's entry points: `stagedTokenAtoms`
 * is how an editor says which keys it staged.
 */
export const stagedKeys = Facet.define<
  (key: string) => boolean,
  (key: string) => boolean
>({
  combine: (all) => (key) => all.some((knows) => knows(key)),
});

type Entry = (key: string) => StagedFile | undefined;

/** The file behind each key, as `stagedTokenAtoms` is told it. */
export const stagedEntry = Facet.define<Entry, Entry>({
  combine: (all) => all[0] ?? (() => undefined),
});
