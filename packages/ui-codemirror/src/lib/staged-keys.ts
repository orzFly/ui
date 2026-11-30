import { Facet } from "@codemirror/state";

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
