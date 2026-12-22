// @vitest-environment node
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { slotReadsIn, utilitiesIn } from "../../ui/test/no-utilities.ts";

// The package draws from its look alone: a utility written in src/ would reach an app only while
// its Tailwind scanned this package's dist/, which it never has.
const PACKAGE = join(import.meta.dirname, "..");
const { found, stale, untraced, cn } = await utilitiesIn(PACKAGE);

describe("@orz/ui-markdown's source", () => {
  it("writes no Tailwind utility", () => {
    expect(found).toEqual([]);
    expect(stale).toEqual([]);
    expect(untraced).toEqual([]);
  });

  it("joins no class list with cn", () => {
    expect(cn).toEqual([]);
  });

  // A picture's place is @orz/ui-content's, which has no contract yet to name it from: with one,
  // the arrow's rule names its class and this list is empty.
  it("finds no element by its slot but a picture's place", () => {
    expect(
      slotReadsIn(PACKAGE).map((line) => line.replace(/:\d+: /, ": ")),
    ).toEqual([
      'src/css/markdown.css: [target="_blank"]:not(:has(img, [data-slot="image-place"])):not(',
    ]);
  });
});
