// Tailwind's Vite plugin as the workspace's own apps build with it: what it compiled is optimized by
// `optimized`, which keeps every rule, and not by the plugin, whose lightningcss now and then loses
// one (packages/ui/scripts/optimize-css.ts says how). A deployed docs site once drew a button kept on
// as one at rest for it.
import type { Plugin } from "vite";
import { optimized } from "../packages/ui/scripts/optimize-css.ts";

/** `@tailwindcss/vite`, which each app brings: it is no dependency of the repository's root. */
type Tailwind = (options: { optimize: false }) => Plugin[];

/** Goes where `tailwindcss()` would, ahead of `orz()`. The dev server optimizes nothing either way. */
export function optimizedTailwind(tailwindcss: Tailwind): Plugin[] {
  return [
    ...tailwindcss({ optimize: false }),
    {
      // No `enforce`: after vite:css has put in what a stylesheet `@import`s. So one without a word of
      // Tailwind in it comes through here too, and Vite's own minifier, lightningcss again, is left
      // no rules to merge twice over, which is where it loses one.
      name: "orz-workspace:optimize-css",
      apply: "build",
      transform: {
        filter: {
          id: {
            include: /\.css(?:$|\?)/,
            exclude: [
              /[?&]commonjs-proxy/,
              /[?&](?:worker|sharedworker|raw|url)\b/,
            ],
          },
        },
        handler: (code) => ({ code: optimized(code), map: null }),
      },
    },
  ];
}
