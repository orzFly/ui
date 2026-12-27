// @vitest-environment node
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { rendererCost } from "../../../scripts/entry-size.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const ENTRY = fileURLToPath(new URL("../src/index.ts", import.meta.url));
// What the descriptions cost as measured (with the file-kind checks their `accepts` use, and
// the bundler's glue between the chunks), plus 1 KiB; a view slipping back in adds tens of KB.
const BUDGET = 6_900;

it("keeps the renderer's mail reader out of an app's entry chunk", async () => {
  const { bytes, report } = await rendererCost(PACKAGE, {
    imports: [`import { emlContent } from ${JSON.stringify(ENTRY)};`],
    renderers: "emlContent()",
  });
  expect(bytes, report).toBeLessThanOrEqual(BUDGET);
}, 60_000);

// As measured, plus 1 KiB: the addresses and the file kinds, and none of what reads a message or
// draws one.
const PART_FILE_BUDGET = 10_900;

it("gives an app a part as a file without the mail reader or the parser", async () => {
  const { bytes, report } = await rendererCost(PACKAGE, {
    imports: [`import { useMailPartFile } from ${JSON.stringify(ENTRY)};`],
    renderers: "useMailPartFile",
  });
  expect(report).toContain("ui-mail/part-file.ts");
  expect(report).not.toMatch(/postal-mime|parse\.ts|mail-message/);
  expect(bytes, report).toBeLessThanOrEqual(PART_FILE_BUDGET);
}, 60_000);
