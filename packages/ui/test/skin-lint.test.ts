// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { contractData } from "../scripts/contract-data.ts";
import type { ContractInput } from "../src/vite/contracts.ts";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const CLI = fileURLToPath(new URL("../src/cli/orzui.ts", import.meta.url));
const UI = CONTRACTS[0] as ContractInput;
const DIR = join(ROOT, ".tmp/ui533-vite-test/skin-lint");

beforeAll(() => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  writeFileSync(join(DIR, "contract.json"), JSON.stringify(contractData(UI)));
});
afterAll(() => {
  rmSync(DIR, { recursive: true, force: true });
});

/** Runs the command line from source in the fixture directory, as `node …/orzui.ts <args>`. */
function orzui(...args: string[]) {
  const run = spawnSync(process.execPath, [CLI, ...args], {
    cwd: DIR,
    encoding: "utf8",
  });
  return { code: run.status, out: run.stdout, err: run.stderr };
}

/** `orzui skin lint` against the contract of this source, on files written for the case. */
function lint(files: Record<string, string>) {
  for (const [file, text] of Object.entries(files))
    writeFileSync(join(DIR, file), text);
  return orzui(
    "skin",
    "lint",
    "--contract",
    "contract.json",
    ...Object.keys(files),
  );
}

describe("orzui skin lint", () => {
  it("passes a skin that keeps to the contract", () => {
    expect(contractData(UI).tokens).toContain("--primary");
    const run = lint({
      "good.css": [
        "@layer app {",
        "  .orz-button {",
        "    background: var(--primary);",
        "    color: var(--ink, black);",
        "    padding: var(--pad);",
        "  }",
        "  .orz-button--variant-ghost:hover { --ink: red; }",
        "  .orz-hex .orz-hex-cell { color: var(--ink, red); }",
        '  [class*=" orz-hex-"] { border-width: var(--edge); }',
        "}",
        "",
      ].join("\n"),
      // A skin may declare a variable in one file and read it in another.
      "tokens.css": [
        ":root { --pad: 4px; }",
        "@property --edge { syntax: '<length>'; inherits: true; initial-value: 1px; }",
        "",
      ].join("\n"),
    });
    expect(run).toEqual({ code: 0, out: "", err: "" });
  });

  it("reports a misspelt modifier where it stands, with the contract name it is nearest", () => {
    const run = lint({
      "typo.css":
        ".orz-button { color: red }\n\n  .orz-button--variant-gost:hover {\n    color: blue;\n  }\n",
    });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      "typo.css:3:3 orz: .orz-button--variant-gost is not in the @orz/ui contract (did you mean .orz-button--variant-ghost?)\n",
    );
  });

  it("counts columns past a comment in a selector, and in an @scope prelude", () => {
    const run = lint({
      "columns.css": [
        ".orz-button /* the label */ .orz-butn { color: red }",
        "@scope /* a group */ (.panel, :is(.orz-buton-group)) to (.orz-button--size-sx) {",
        "  :scope { color: red }",
        "}",
        "",
      ].join("\n"),
    });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      [
        "columns.css:1:29 orz: .orz-butn is not in the @orz/ui contract (did you mean .orz-button?)",
        "columns.css:2:35 orz: .orz-buton-group is not in the @orz/ui contract (did you mean .orz-button-group?)",
        "columns.css:2:58 orz: .orz-button--size-sx is not in the @orz/ui contract (did you mean .orz-button--size-sm?)",
        "",
      ].join("\n"),
    );
  });

  it("reports a class read by its text", () => {
    const run = lint({
      "attribute.css":
        ".orz-button,\n.panel :is([class*=orz-]) { color: red }\n",
    });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      "attribute.css:2:12 orz: [class*=orz-] reads a class by its text, which is renamed in production; use the class selector\n",
    );
  });

  it("reports a var() with no fallback that neither the contract nor the skin declares", () => {
    const run = lint({
      "vars.css": [
        ".orz-button {",
        "  color: var(--primary);",
        "  background: var(--fill, white);",
        "  border-color: var(--nope);",
        "  --mine: 1px;",
        "  padding: var(--mine) var( --also-nope );",
        "}",
        "",
      ].join("\n"),
    });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      [
        "vars.css:4:17 var(--nope) has no fallback and is neither a contract token nor declared in these files",
        "vars.css:6:24 var(--also-nope) has no fallback and is neither a contract token nor declared in these files",
        "",
      ].join("\n"),
    );
  });

  it("takes a look's own token for a contract token", () => {
    writeFileSync(
      join(DIR, "own-tokens.json"),
      JSON.stringify(contractData(UI, new Map([["button", { "--x": "3px" }]]))),
    );
    writeFileSync(
      join(DIR, "own.css"),
      ".orz-button { padding: var(--x); margin: var(--y); }\n",
    );
    const run = orzui(
      "skin",
      "lint",
      "--contract",
      "own-tokens.json",
      "own.css",
    );
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      "own.css:1:42 var(--y) has no fallback and is neither a contract token nor declared in these files\n",
    );
    writeFileSync(join(DIR, "own.css"), ".orz-button { padding: var(--x); }\n");
    expect(
      orzui("skin", "lint", "--contract", "own-tokens.json", "own.css"),
    ).toEqual({ code: 0, out: "", err: "" });
  });

  it("reports a class of the skin's own that a production build would collide with", () => {
    const run = lint({ "short.css": ".XXfZR { color: red }\n" });
    expect(run.code).toBe(1);
    expect(run.out).toBe(
      "short.css:1:1 orz: .XXfZR is a short name orz gives orz-button; rename this class\n",
    );
  });

  it("exits 2 on a stylesheet that does not parse", () => {
    const run = lint({ "broken.css": ".orz-button {\n  color: red;\n" });
    expect(run.code).toBe(2);
    expect(run.out).toBe("");
    expect(run.err).toBe("broken.css:1:1 Unclosed block\n");
  });

  it("exits 2 without a contract to read, saying how to get one", () => {
    writeFileSync(join(DIR, "plain.css"), ".orz-button { color: red }\n");
    const run = orzui("skin", "lint", "plain.css");
    expect(run.code).toBe(2);
    expect(run.err).toMatch(
      /^orzui: no contract at .*contract\.json; build @orz\/ui first, or pass --contract <path>\n$/,
    );
  });

  it("exits 2 with no file to check", () => {
    const run = orzui("skin", "lint", "--contract", "contract.json");
    expect(run.code).toBe(2);
    expect(run.err).toContain("Usage: orzui skin lint");
  });
});

describe("orzui", () => {
  it("lists its commands and exits 2 without one, or with one it does not know", () => {
    for (const args of [[], ["skin"], ["skin", "fmt"], ["paint"]]) {
      const run = orzui(...args);
      expect(run.code).toBe(2);
      expect(run.out).toBe("");
      expect(run.err).toContain("Usage: orzui <command>");
      expect(run.err).toContain("skin lint [--contract <path>] <file.css>");
    }
  });

  it("prints its usage and exits 0 for --help", () => {
    const run = orzui("--help");
    expect(run.code).toBe(0);
    expect(run.out).toContain("skin lint [--contract <path>] <file.css>");
    const lintHelp = orzui("skin", "lint", "--help");
    expect(lintHelp.code).toBe(0);
    expect(lintHelp.out).toContain("Usage: orzui skin lint");
  });
});
