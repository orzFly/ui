// @vitest-environment node
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { rendererCost } from "../../../scripts/entry-size.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
// The entry points an app registers them from: `/content`, `/yaml/content`, `/toml/content`.
const entry = (file: string) =>
  JSON.stringify(fileURLToPath(new URL(`../src/${file}`, import.meta.url)));
// What the descriptions cost as measured (with the file-kind checks their `accepts` use, and
// the bundler's glue between the chunks), plus 1 KiB; a view slipping back in adds tens of KB.
const BUDGET = 4_600;

it("keeps the renderers' views out of an app's entry chunk", async () => {
  const { bytes, report } = await rendererCost(PACKAGE, {
    imports: [
      `import { jsonContent } from ${entry("content.tsx")};`,
      `import { yamlContent } from ${entry("yaml-content.tsx")};`,
      `import { tomlContent } from ${entry("toml-content.tsx")};`,
    ],
    renderers: "jsonContent, yamlContent, tomlContent",
  });
  expect(bytes, report).toBeLessThanOrEqual(BUDGET);
}, 60_000);
