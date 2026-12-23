import { defaultClientConditions, defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";
import { testDefaults } from "../../vitest.shared.ts";

export default defineConfig({
  // Tests run on the workspace peers' source, so a fresh clone needs no build first.
  resolve: { conditions: ["@orz/source", ...defaultClientConditions] },
  // A test in the `node` environment resolves through Vite's `ssr` environment, which takes its
  // conditions from here: without `@orz/source`, a `#look/…` import resolves to dist/, which a
  // fresh clone has not built.
  ssr: { resolve: { conditions: ["@orz/source", ...defaultServerConditions] } },
  test: {
    ...testDefaults,
    // Its own module cache: the default one is shared at the workspace root, and
    // when the lockfile changes every parallel `pnpm -r test` run clears it at
    // once, failing one of them with ENOTEMPTY.
    fsModuleCachePath: "node_modules/.vitest-cache",
    environment: "happy-dom",
    setupFiles: "./test/draw-at-once.ts",
    // Exposes afterEach globally so testing-library auto-cleans between
    // tests (otherwise renders leak across cases).
    globals: true,
  },
});
