import { defaultClientConditions, defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";
import { testDefaults } from "../../vitest.shared.ts";

export default defineConfig({
  // Tests run on @orz/ui's source, so a fresh clone needs no build first.
  resolve: {
    conditions: ["@orz/source", ...defaultClientConditions],
    dedupe: ["react", "react-dom"],
  },
  // The server-render tests run in the `node` environment, which resolves
  // through Vite's `ssr` environment: it takes its conditions from here and
  // never reads the ones above.
  ssr: { resolve: { conditions: ["@orz/source", ...defaultServerConditions] } },
  test: {
    ...testDefaults,
    // Its own module cache: the default one is shared at the workspace root, and
    // when the lockfile changes every parallel `pnpm -r test` run clears it at
    // once, failing one of them with ENOTEMPTY.
    fsModuleCachePath: "node_modules/.vitest-cache",
    environment: "happy-dom",
    // Exposes afterEach globally so testing-library auto-cleans between
    // tests (otherwise renders leak across cases).
    globals: true,
    // happy-dom lays nothing out, and recharts draws only once it has a size.
    setupFiles: ["./test/size-stub.ts"],
  },
});
