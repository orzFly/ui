// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mayName, strayNames } from "../scripts/own-names.ts";

// Every custom property of the library's is named --orz-*, so a surface on someone else's page and
// its host never share one (UI-578). `build-css.ts` holds the compiled stylesheets to it; this holds
// what the components set and read from a script.

const PACKAGES = join(import.meta.dirname, "../..");

/** The names another library reads that start as none of its others do. */
const ALLOWED: Readonly<Record<string, string>> = {
  "ui/src/components/sonner.tsx --border-radius": "sonner's",
};

/** Each custom property a module's code names, its comments left out: in quotes, in `var()`, in a class. */
const inCode = (text: string) =>
  [
    ...text
      .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")
      .matchAll(/(?:["'`[(]|var\(\s*)(--[a-zA-Z][\w-]*)(?=["'`:),])/g),
  ].map(([, name = ""]) => name);

describe("a custom property a package names", () => {
  it("is the library's own or another library's, in every module", () => {
    const found: string[] = [];
    let read = 0;
    for (const dir of readdirSync(PACKAGES)) {
      const src = join(PACKAGES, dir, "src");
      if (!existsSync(src)) continue;
      for (const file of readdirSync(src, {
        recursive: true,
        encoding: "utf8",
      })) {
        // The command line's flags are named like one.
        if (!/\.tsx?$/.test(file) || file.startsWith("cli/")) continue;
        for (const name of inCode(readFileSync(join(src, file), "utf8"))) {
          read++;
          if (!mayName(name)) found.push(`${dir}/src/${file} ${name}`);
        }
      }
    }
    expect(read).toBeGreaterThan(100);
    expect([...new Set(found)].sort()).toEqual(Object.keys(ALLOWED));
  });

  it("is found wherever a stylesheet sets, reads or asks for it", () => {
    const css = `
      /* --in-a-comment */
      .orz-a { --orz-b: var(--host, var(--radix-c)); --own: 1px; color: var(--tw-d); }
      @container style(--asked: 1) { .orz-a--size-sm { color: red; } }
      @supports (backdrop-filter: var(--tw)) { .orz-a { color: var(--diffs-e); } }`;
    expect(strayNames(css)).toEqual(["--host", "--own", "--asked"]);
  });
});
