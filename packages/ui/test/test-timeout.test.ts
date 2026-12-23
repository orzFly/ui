// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfigFromFile } from "vite";
import { expect, it } from "vitest";
import { testDefaults } from "../../../vitest.shared.ts";

// A package that leaves the shared limit out falls back to Vitest's five seconds without a word,
// until its tests fail on a busy machine.

const ROOT = join(import.meta.dirname, "../../..");

/** The packages with a limit of their own, in ms. */
const OWN: Readonly<Record<string, number>> = {
  // Its tests build and render the whole site.
  "apps/docs": 300_000,
};

const tested = ["packages", "apps"].flatMap((group) =>
  readdirSync(join(ROOT, group))
    .map((name) => `${group}/${name}`)
    .filter((dir) => {
      const manifest = join(ROOT, dir, "package.json");
      return (
        existsSync(join(ROOT, dir, "vitest.config.ts")) ||
        (existsSync(manifest) &&
          JSON.parse(readFileSync(manifest, "utf8")).scripts?.test)
      );
    }),
);

it.each(tested)("%s gives a test the workspace's time limit", async (dir) => {
  const loaded = await loadConfigFromFile(
    { command: "serve", mode: "test" },
    join(ROOT, dir, "vitest.config.ts"),
  );
  expect(loaded?.config.test?.testTimeout).toBe(
    OWN[dir] ?? testDefaults.testTimeout,
  );
});
