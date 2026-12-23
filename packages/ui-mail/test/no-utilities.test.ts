// @vitest-environment node
import { join } from "node:path";
import { expect, it } from "vitest";
import {
  slotReadsIn,
  slotWritesIn,
  utilitiesIn,
} from "../../ui/test/no-utilities.ts";

// Every element draws from its part's look. A string that is only a utility's name (a `variant`,
// an inline style's value) has a line in no-utilities.allowed.txt.
const PACKAGE = join(import.meta.dirname, "..");

const { found, stale, untraced, merges } = await utilitiesIn(PACKAGE);

it("writes no Tailwind class, and lists each word that only reads as one", () => {
  expect(found).toEqual([]);
  expect(stale).toEqual([]);
  expect(untraced).toEqual([]);
});

it("merges no class list", () => {
  expect(merges).toEqual([]);
});

it("finds no element by its data-slot", () => {
  expect(slotReadsIn(PACKAGE)).toEqual([]);
});

it("writes a data-slot through slotOf, which a production build leaves out", () => {
  expect(slotWritesIn(PACKAGE)).toEqual([]);
});
