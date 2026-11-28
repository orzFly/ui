// @vitest-environment node
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { rendererCost } from "../../../scripts/entry-size.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const ENTRY = fileURLToPath(new URL("../src/index.ts", import.meta.url));
// What the descriptions cost as measured (with the file-kind checks their `accepts` use, and
// the bundler's glue between the chunks), plus 1 KiB; a view slipping back in adds tens of KB.
const BUDGET = 3_200;

it("keeps the renderer's player out of an app's entry chunk", async () => {
  const { bytes, report } = await rendererCost(PACKAGE, {
    imports: [`import { asciinemaContent } from ${JSON.stringify(ENTRY)};`],
    renderers: "asciinemaContent",
  });
  expect(bytes, report).toBeLessThanOrEqual(BUDGET);
}, 60_000);
