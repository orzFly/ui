// @vitest-environment node
import { join } from "node:path";
import { expect, it } from "vitest";
import { slotReadsIn, utilitiesIn } from "../../ui/test/no-utilities.ts";

// Every element draws from its part's look. A string that is only a utility's name (a `variant`,
// an inline style's value) has a line in no-utilities.allowed.txt.
const PACKAGE = join(import.meta.dirname, "..");

const { found, stale, untraced, cn } = await utilitiesIn(PACKAGE);

it("writes no Tailwind class, and lists each word that only reads as one", () => {
  expect(found).toEqual([]);
  expect(stale).toEqual([]);
  expect(untraced).toEqual([]);
});

it("joins no class list with cn", () => {
  expect(cn).toEqual([]);
});

// A comparison measures the cell @orz/ui-content draws a side in, which carries no part class yet:
// once that is a part, `sel("orz-compare-cell")` from @orz/ui-content/names finds it.
it("finds no element by its data-slot but a comparison's cell", () => {
  expect(slotReadsIn(PACKAGE)).toEqual([
    expect.stringMatching(
      /^src\/mermaid-compare\.tsx:\d+: .*"\[data-slot=compare-cell\]"/,
    ),
  ]);
});
