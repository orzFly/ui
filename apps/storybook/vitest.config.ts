import { defaultClientConditions, defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";
import { testDefaults } from "../../vitest.shared.ts";

export default defineConfig({
  // The codec's tests run on the workspace packages' source, as the stories do. A test in the
  // `node` environment resolves through Vite's `ssr` environment, which takes its conditions
  // from `ssr.resolve` and never reads the top-level ones.
  resolve: { conditions: ["@orz/source", ...defaultClientConditions] },
  ssr: { resolve: { conditions: ["@orz/source", ...defaultServerConditions] } },
  test: {
    ...testDefaults,
    // Its own module cache: the default one is shared at the workspace root, and
    // when the lockfile changes every parallel `pnpm -r test` run clears it at
    // once, failing one of them with ENOTEMPTY.
    fsModuleCachePath: "node_modules/.vitest-cache",
    environment: "node",
  },
});
