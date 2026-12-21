// @vitest-environment node
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compileLooks } from "../scripts/build-css.ts";
import { contractData } from "../scripts/contract-data.ts";

const LOOKS = join(import.meta.dirname, "fixtures/looks");
const TOKENS = new Set(contractData().tokens);

describe("a look's own tokens", async () => {
  const built = await compileLooks(LOOKS, TOKENS, LOOKS);

  it("are read from its base file, and its look reads them without a fallback", () => {
    expect(built.tokens.get("fake")).toEqual({ "--x": "3px" });
    expect(built.compiled.get("fake.css")?.css).toContain("var(--x)");
    expect(built.problems.filter((p) => p.startsWith("fake"))).toEqual([]);
  });

  it("answer no var() of another look, and nothing answers one no file declares", () => {
    expect(built.tokens.get("stray")).toEqual({});
    expect(built.problems).toEqual([
      "stray.css: var(--x) has no fallback and is neither a contract token, declared in the file, nor a registered --tw-* property",
      "stray.css: var(--y) has no fallback and is neither a contract token, declared in the file, nor a registered --tw-* property",
    ]);
  });
});

describe("contract.json's looks", () => {
  it("list each look's parts, files and own tokens", () => {
    const looks = contractData(new Map([["button", { "--x": "3px" }]])).looks;
    expect(looks.button).toEqual({
      parts: ["button", "field-button"],
      files: { base: "css/button.base.css", look: "css/button.css" },
      tokens: { "--x": "3px" },
    });
    // A split button's root is its own look's, though a button in it is drawn by Button's.
    expect(looks["split-button"]?.parts).toEqual([
      "button-group",
      "split-button-action",
      "split-button-trigger",
    ]);
  });
});
