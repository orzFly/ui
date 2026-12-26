import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { sharedImports } from "../src/demos/demo-imports.ts";
import {
  demoFileNames,
  fixtureImports,
  loadDemoFiles,
} from "../src/demos/demo-source.ts";

const pages = readdirSync(join(import.meta.dirname, "../src/content/demos"))
  .filter((file) => file.endsWith(".mdx") && file !== "index.mdx")
  .map((file) => file.replace(/\.mdx$/, ""));

describe("demo source", () => {
  it.each(pages)("finds %s's files, its own component first", (page) => {
    expect(demoFileNames(page)[0]).toBe(`${page}.tsx`);
  });

  it("lists a demo's files, then the fixtures they import", async () => {
    const files = await loadDemoFiles("mail");
    expect(files.map(({ name, group }) => `${group} ${name}`)).toEqual([
      "demo mail.tsx",
      "demo bar.tsx",
      "demo compose.tsx",
      "demo keys.tsx",
      "demo location.ts",
      "demo mailbox.ts",
      "demo people.tsx",
      "demo sidebar.tsx",
      "demo thread-list.tsx",
      "demo thread.tsx",
      "fixtures @orz/fixtures/agents.ts",
      "fixtures @orz/fixtures/inbox.ts",
    ]);
    expect(files[0]?.contents).toContain("export function Mail");
  });

  it("lists the files beside a demo's directory that it imports, after its own", async () => {
    const files = await loadDemoFiles("pull-request");
    const groups = files.map(({ group }) => group);
    expect(groups.indexOf("shared")).toBeGreaterThan(
      groups.lastIndexOf("demo"),
    );
    expect(
      files.filter(({ group }) => group === "shared").map(({ name }) => name),
    ).toEqual(["../demo-state.ts", "../viewer-history.ts"]);
  });

  it("puts the skin's files first where it draws the demo, the looks it turns off on top", async () => {
    const files = await loadDemoFiles("releases", "drafting");
    const names = files
      .filter(({ group }) => group === "skin")
      .map(({ name }) => name);
    expect(names.slice(0, 3)).toEqual([
      "drafting/unstyled.ts",
      "drafting/drafting-look.tsx",
      "vite.config.ts",
    ]);
    expect(names).toContain("drafting/skin/tokens.css");
    expect(files.slice(0, names.length).map(({ name }) => name)).toEqual(names);
    expect(files[names.length]?.name).toBe("releases.tsx");
    const plain = await loadDemoFiles("releases");
    expect(plain.some(({ group }) => group === "skin")).toBe(false);
  });

  // A reader who meets `import … from "../x.ts"` in the Code view finds x.ts there too; only
  // what lies outside src/demos/ (the site's `ClientOnly`, `hrefOf`) is left out.
  it.each(pages)(
    "lists every file in src/demos/ that %s's files reach",
    async (page) => {
      const files = await loadDemoFiles(page);
      const listed = new Set(
        files
          .filter(({ group }) => group !== "fixtures")
          .map(({ name }) => join("demos", page, name)),
      );
      for (const file of files.filter(({ group }) => group !== "fixtures")) {
        const at = dirname(join("demos", page, file.name));
        for (const [, spec = ""] of file.contents.matchAll(
          /\bfrom\s+["'](\.\.?\/[^"'?]+)["']/g,
        )) {
          const target = join(at, spec);
          if (target.startsWith("demos/")) {
            expect(listed, `${file.name} imports ${spec}`).toContain(target);
          }
        }
      }
    },
  );

  it("follows a shared file's imports of the files beside it", () => {
    expect(
      sharedImports(['import { a } from "../one.ts";'], {
        "one.ts":
          'import { b } from "./two.ts";\nimport x from "../../site.ts";',
        "two.ts": 'import { a } from "./one.ts";',
        "three.ts": "",
      }),
    ).toEqual(["one.ts", "two.ts"]);
  });

  it("reads fixture imports across lines and past a query", () => {
    expect(
      fixtureImports([
        'import {\n  a,\n} from "@orz/fixtures/inbox.ts";',
        'import text from "@orz/fixtures/patch/series.patch?raw";',
        'import { b } from "@orz/fixtures/inbox.ts";',
      ]),
    ).toEqual(["inbox.ts", "patch/series.patch"]);
  });

  it("leaves out a fixture that is not text", () => {
    expect(
      fixtureImports([
        'import url from "@orz/fixtures/attachment/tone.ogg?url";',
      ]),
    ).toEqual([]);
  });
});
