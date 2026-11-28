import { defineConfig } from "vitest/config";

// The whole workspace in one run, each package under its own config, sharing one pool of
// workers sized to the machine. `pnpm -r test` gave every package a pool of its own, four
// packages at a time, which oversubscribed the CPUs until tests ran past their timeouts, and
// waited out each level of the dependency graph before starting the next.
export default defineConfig({
  test: {
    projects: ["packages/*/vitest.config.ts", "apps/*/vitest.config.ts"],
  },
});
