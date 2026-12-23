// The Drafting skin's own build: the Releases and Tasks demos over again, with the looks the
// skin draws turned off. Its own because `unstyled` is for a whole build, and the site draws the
// default looks. `pnpm build` runs it into the site's drafting/; `dev:drafting` serves it.
import { join } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { themePaintGuardScript } from "../../../packages/ui/src/theme/paint-guard.ts";
import { orz } from "../../../packages/ui/src/vite/index.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { onSource } from "../scripts/on-source.ts";
import { sizesPaintScript } from "../src/site-sizes.ts";
import { THEME_STORAGE_KEY } from "../src/theme-key.ts";
import { coverage } from "./coverage.ts";
import { UNSTYLED } from "./unstyled.ts";

const ROOT = import.meta.dirname;
const DIR = "drafting/";

/** The site's icon, and what keeps its first frame in the reader's own theme and sizes. */
function siteHead(): Plugin {
  let site = "/";
  return {
    name: "orz-docs:drafting-head",
    configResolved({ base }) {
      site = base.endsWith(DIR) ? base.slice(0, -DIR.length) : base;
    },
    transformIndexHtml: {
      // After Vite has put its base on the page's own links: the icon is the site's.
      order: "post",
      handler: () => [
        {
          tag: "link",
          injectTo: "head",
          attrs: {
            rel: "icon",
            href: `${site}favicon.ico`,
            sizes: "16x16 32x32 48x48",
          },
        },
        {
          tag: "script",
          injectTo: "head",
          children: themePaintGuardScript({ storageKey: THEME_STORAGE_KEY }),
        },
        { tag: "script", injectTo: "head", children: sizesPaintScript() },
      ],
    },
  };
}

export default defineConfig({
  root: ROOT,
  base: `${process.env.DOCS_BASE ?? "/"}${DIR}`,
  publicDir: false,
  // The site's dev server keeps its prebundled dependencies in the default one.
  cacheDir: join(ROOT, "../node_modules/.vite-drafting"),
  plugins: [
    react(),
    tailwindcss(),
    orz({ contracts: CONTRACTS, unstyled: UNSTYLED }),
    coverage({
      skin: join(ROOT, "skin"),
      unstyled: UNSTYLED,
      contracts: CONTRACTS,
    }),
    siteHead(),
  ],
  resolve: onSource.resolve,
  optimizeDeps: onSource.optimizeDeps,
  build: {
    ...onSource.build,
    outDir: join(ROOT, "../dist/drafting"),
    emptyOutDir: true,
    rollupOptions: {
      input: ["releases", "tasks"].map((demo) =>
        join(ROOT, `demos/${demo}/index.html`),
      ),
    },
  },
});
