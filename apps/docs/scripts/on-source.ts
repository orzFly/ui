// What a Vite config needs to run the packages' source: the site's, and the Drafting skin's
// (drafting/), which builds two of the site's demos over again.
import { defaultClientConditions, type UserConfig } from "vite";

export const onSource = {
  resolve: {
    // The site runs on the packages' source, as Storybook does, so it needs
    // no watch build of them.
    conditions: ["@orz/source", ...defaultClientConditions],
    // Source files resolve their peers from their own package's
    // node_modules; a second React or radix-ui would split module state.
    dedupe: [
      "react",
      "react-dom",
      "radix-ui",
      "sonner",
      "lucide-react",
      "@pierre/diffs",
      "@codemirror/state",
      "@codemirror/view",
      "@lezer/highlight",
      "@orz/ui-content",
    ],
  },
  // The dev server prebundles @codemirror/commands and its siblings, each with
  // its own copy of state and view unless those are prebundled beside them;
  // the editor then fails its instanceof checks.
  optimizeDeps: {
    include: [
      "@orz/ui-codemirror > @codemirror/state",
      "@orz/ui-codemirror > @codemirror/view",
    ],
  },
  // shiki's larger grammars (C++, Emacs Lisp) pass 500 kB; each is its own
  // chunk, fetched only for a block in that language.
  build: { chunkSizeWarningLimit: 1500 },
} satisfies UserConfig;
