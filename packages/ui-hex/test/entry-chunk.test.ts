// @vitest-environment node
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { rendererCost } from "../../../scripts/entry-size.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
// `@orz/ui-hex/content`, the entry point an app registers it from.
const ENTRY = fileURLToPath(new URL("../src/content.tsx", import.meta.url));
// What the descriptions cost as measured (with the file-kind checks their `accepts` use, and
// the bundler's glue between the chunks), plus 1 KiB; a view slipping back in adds tens of KB.
const BUDGET = 4_000;

it("keeps the renderer's view out of an app's entry chunk", async () => {
  const { bytes, report } = await rendererCost(PACKAGE, {
    imports: [`import { hexContent } from ${JSON.stringify(ENTRY)};`],
    renderers: "hexContent",
  });
  expect(bytes, report).toBeLessThanOrEqual(BUDGET);
}, 60_000);
