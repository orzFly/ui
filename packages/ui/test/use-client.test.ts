// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "../src");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => join(SRC, file));

// A directive is a module's first statement, as written: below an import, or in parentheses
// (which a formatter writes for one it finds there), it is a string that marks no boundary.
describe('"use client"', () => {
  it("opens every module that says it, before any import", () => {
    const misplaced = files.filter((file) => {
      const text = readFileSync(file, "utf8");
      return (
        /^\s*\(\s*["']use client["']\s*\)/m.test(text) ||
        (/^["']use client["'];?\s*$/m.test(text) &&
          !/^["']use client["']/.test(text.trimStart()))
      );
    });
    expect(misplaced.map((file) => relative(SRC, file))).toEqual([]);
  });
});
