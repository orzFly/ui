// @vitest-environment node
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { rendererCost } from "../../../scripts/entry-size.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const ENTRY = fileURLToPath(new URL("../src/index.ts", import.meta.url));
// What the descriptions cost as measured (with the bundler's glue between the chunks), plus
// 1 KiB; a view slipping back in adds tens of KB. Most of it is file-kind: the lazy view marks
// a block by its kind (`iconFor`), so the bundler keeps every check in the entry beside the one
// `accepts` uses, where an app with a viewer or an attachment list has them already. codeContent
// stays in the entry on purpose, and is not measured here.
const BUDGET = 6_500;

it("keeps patchContent's view out of an app's entry chunk", async () => {
  const { bytes, report } = await rendererCost(PACKAGE, {
    imports: [`import { patchContent } from ${JSON.stringify(ENTRY)};`],
    renderers: "patchContent",
  });
  expect(bytes, report).toBeLessThanOrEqual(BUDGET);
}, 60_000);
