// @vitest-environment node
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { slotReadsIn, utilitiesIn } from "../../ui/test/no-utilities.ts";

// The package draws from its looks and CodeMirror's themes alone: a utility written in src/ would
// reach an app only while its Tailwind scans this package's dist/.
const PACKAGE = join(import.meta.dirname, "..");
const { found, stale, untraced, cn } = await utilitiesIn(PACKAGE);

describe("@orz/ui-codemirror's source", () => {
  it("writes no Tailwind utility", () => {
    expect(found).toEqual([]);
    expect(stale).toEqual([]);
    expect(untraced).toEqual([]);
  });

  it("joins no class list with cn", () => {
    expect(cn).toEqual([]);
  });

  it("finds no element by its slot", () => {
    expect(slotReadsIn(PACKAGE)).toEqual([]);
  });
});
