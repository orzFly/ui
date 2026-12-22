// @vitest-environment node
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  LOOK_OF,
  LOOKS,
  type LookName,
  type PartName,
} from "../src/contract.ts";

// What every package's contract answers to is contracts.test.ts's.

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

describe("the looks", () => {
  it.each([...LOOKS])(
    "%s is a component module, or a directory of pieces without one",
    (look) => {
      expect(MODULES.has(look) || PIECES.has(look)).toBe(true);
    },
  );

  it("names a look only where it is not the part's own name", () => {
    for (const [part, look] of Object.entries(LOOK_OF) as [
      PartName,
      LookName,
    ][])
      expect(look).not.toBe(part);
  });
});
