// @vitest-environment node
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CONTRACT,
  LOOK_OF,
  LOOKS,
  type LookName,
  lookOf,
  type PartName,
  partsOf,
} from "../src/contract.ts";

const SRC = join(import.meta.dirname, "../src");
const COMPONENTS = join(SRC, "components");
const entries = readdirSync(COMPONENTS, { withFileTypes: true });
const MODULES = new Set(
  entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".tsx"))
    .map((entry) => entry.name.slice(0, -".tsx".length)),
);
/** Directories of pieces with no module of their own (`menu-sheet/`). */
const PIECES = new Set(
  entries
    .filter((entry) => entry.isDirectory() && !MODULES.has(entry.name))
    .map((entry) => entry.name),
);
const PARTS = Object.keys(CONTRACT) as PartName[];

describe("the looks", () => {
  it.each([...LOOKS])(
    "%s is a component module, or a directory of pieces without one",
    (look) => {
      expect(MODULES.has(look) || PIECES.has(look)).toBe(true);
    },
  );

  it.each([...LOOKS])("%s has its look and its base file", (look) => {
    expect(existsSync(join(SRC, "css", `${look}.css`))).toBe(true);
    expect(existsSync(join(SRC, "css", `${look}.base.css`))).toBe(true);
  });

  it.each([...LOOKS])("%s draws a part", (look) => {
    expect(partsOf(look)).not.toEqual([]);
  });

  it.each(PARTS)("%s is drawn by a look", (part) => {
    expect(LOOKS as readonly string[]).toContain(lookOf(part));
  });

  it("names a look only where it is not the part's own name", () => {
    for (const [part, look] of Object.entries(LOOK_OF) as [
      PartName,
      LookName,
    ][])
      expect(look).not.toBe(part);
  });
});
