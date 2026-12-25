import mdx from "@mdx-js/rollup";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import remarkGfm from "remark-gfm";
import { defaultServerConditions, defineConfig } from "vite";
import { orz } from "../../packages/ui/src/vite/index.ts";
import { CONTRACTS } from "../../scripts/contracts.ts";
import { optimizedTailwind } from "../../scripts/optimized-tailwind.ts";
import { UNSTYLED } from "./drafting/unstyled.ts";
import { onSource } from "./scripts/on-source.ts";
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
    optimizedTailwind(tailwindcss),
    // By relative path, as Vite bundles the config: it runs on @orz/ui's source, with no build.
    // The contracts are given from source too: a package's own is in its dist/, which a fresh
    // clone has not built.
    orz({
      contracts: CONTRACTS,
      // Two of the demos in a look of an app's own (drafting/drafting-look.tsx).
      skins: {
        drafting: { unstyled: UNSTYLED, css: "drafting/skin/index.css" },
      },
    }),
  ],
  ...onSource,
  // The prerender renders the same source the browser runs.
  ssr: {
    resolve: { conditions: ["@orz/source", ...defaultServerConditions] },
  },
});
