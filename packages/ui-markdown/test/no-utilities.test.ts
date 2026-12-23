// @vitest-environment node
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  slotReadsIn,
  slotWritesIn,
  utilitiesIn,
} from "../../ui/test/no-utilities.ts";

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

  it("finds no element by its slot", () => {
    expect(slotReadsIn(PACKAGE)).toEqual([]);
  });
});

it("writes a data-slot through slotOf, which a production build leaves out", () => {
  expect(slotWritesIn(PACKAGE)).toEqual([]);
});
