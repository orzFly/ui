import mdx from "@mdx-js/rollup";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import remarkGfm from "remark-gfm";
import {
  defaultClientConditions,
  defaultServerConditions,
  defineConfig,
} from "vite";
import { orz } from "../../packages/ui/src/vite/index.ts";
import { CONTRACTS } from "../../scripts/contracts.ts";
import { docsPlugins } from "./scripts/plugins.ts";
import { remarkFenceMeta } from "./scripts/remark-fence-meta.ts";
import { remarkHeadings } from "./scripts/remark-headings.ts";

export default defineConfig({
  // GitHub Pages serves the site under /ui/; everywhere else it sits at /.
  base: process.env.DOCS_BASE ?? "/",
  plugins: [
    ...docsPlugins(),
    {
      enforce: "pre",
      // Pages are .mdx only: a fixture's .md is sample text, imported `?raw`.
      ...mdx({
        mdExtensions: [],
        remarkPlugins: [remarkGfm, remarkHeadings, remarkFenceMeta],
      }),
    },
    react({ include: /\.(mdx|tsx?)$/ }),
    tailwindcss(),
    // By relative path, as Vite bundles the config: it runs on @orz/ui's source, with no build.
    // The contracts are given from source too: a package's own is in its dist/, which a fresh
    // clone has not built.
    orz({ contracts: CONTRACTS }),
  ],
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
  // The prerender renders the same source the browser runs.
  ssr: {
    resolve: { conditions: ["@orz/source", ...defaultServerConditions] },
  },
});
