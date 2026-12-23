// @vitest-environment node
import { join } from "node:path";
import postcss from "postcss";
import parser from "postcss-selector-parser";
import { describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { OVER_LAYER } from "../src/vite/index.ts";
import { compiledLooks } from "./compile-looks.ts";
import {
  allowedIn,
  readWords,
  SLOT_READ,
  slotReadsIn,
  slotWritesIn,
  utilitiesIn,
  type Words,
} from "./no-utilities.ts";

// A part draws from its look, and no app's Tailwind scans @orz/ui, so a utility written in src/
// draws nothing. Each word of src/'s strings that Tailwind compiles is therefore listed in
// no-utilities.allowed.txt as one that only happens to be a utility's name (an event's "resize",
// a computed "absolute").

const PACKAGE = join(import.meta.dirname, "..");

const { found, stale, untraced, merges } = await utilitiesIn(PACKAGE);
const lines = allowedIn(PACKAGE);

describe("Tailwind utilities in @orz/ui's source", () => {
  it("are read from values and from the keys a class list is joined from, never from a comment, a type or an import path", () => {
    const found: Words = new Map();
    readWords(
      "fixture.tsx",
      [
        'import "./look.css";',
        'import { clsx } from "clsx";',
        'export { a } from "./a.ts";',
        'export * from "./b.ts";',
        "// px-1, /* px-1 */",
        'type Kind = "type-word";',
        'interface Props { kind?: Kind; tone?: "interface-word" }',
        'const SIZE = { xs: "size-3 touch:size-4" } as const;',
        'const TONE = { a: "text-red-500" } satisfies Record<string, string>;',
        'const lazy = () => import("./lazy.ts");',
        "export function Box({ kind }: Props) {",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: the fixture's own template literal
        '  return <div className={clsx("px-2", `gap-${kind} flex`)} title="hello">text-xs</div>;',
        "}",
        'export const on = (open: boolean) => clsx({ hidden: !open, "px-3": open }, [open && { block: open }]);',
        "export const keys = { inline: 1 };",
      ].join("\n"),
      found,
    );
    expect([...found.keys()].sort()).toEqual([
      "block",
      "flex",
      "gap-",
      "hello",
      "hidden",
      "px-2",
      "px-3",
      "size-3",
      "text-red-500",
      "touch:size-4",
    ]);
    expect(found.get("size-3")).toEqual(new Map([["fixture.tsx", [8]]]));
  });

  it("are traced from every rule they generate to a string", () => {
    expect(untraced).toEqual([]);
  });

  it("are listed, each string with its file", () => {
    expect(
      found,
      "Draw a class an element needs from its part's look. A word that is only a utility's name (an event, a computed value) gets a line `<class> <file>: word: <what it is>` in test/no-utilities.allowed.txt.",
    ).toEqual([]);
  });

  it("are listed only while a string generates them, once each", () => {
    expect(stale).toEqual([]);
  });

  it("are each a word that only happens to be a utility's name", () => {
    expect(
      lines
        .filter((line) => !/^word: \S/.test(line.why))
        .map((line) => `${line.at}: ${line.text}`),
    ).toEqual([]);
  });
});

/** The looks that colour what a caller put inside a part, over the caller's own colour there. */
const OVER_A_CALLER = [
  "dropdown-menu.css",
  "highlighted-input.css",
  "segmented-control.css",
  "select.css",
];

describe("A look's rule over the app's utilities", () => {
  const looks = compiledLooks(CONTRACTS.map((contract) => contract.package));
  const rules = [...looks].flatMap(([look, css]) => {
    const found: { file: string; selector: string; sets: string[] }[] = [];
    postcss.parse(css).walkAtRules("layer", (layer) => {
      if (layer.params !== OVER_LAYER) return;
      layer.walkRules((rule) => {
        const sets: string[] = [];
        rule.walkDecls((decl) => {
          sets.push(decl.prop);
        });
        for (const selector of rule.selectors)
          found.push({ file: look.file, selector, sets });
      });
    });
    return found;
  });

  it("is only of the four that colour what a caller put inside a part", () => {
    expect([...new Set(rules.map((rule) => rule.file))].sort()).toEqual(
      OVER_A_CALLER,
    );
  });

  it("sets a colour, and never on a part itself", () => {
    for (const { file, selector, sets } of rules) {
      expect(sets, `${file}: ${selector}`).toEqual(["color"]);
      // Any class the last compound names, but in a `:not()`.
      let part = "";
      parser((root) => {
        const nodes = root.first.nodes;
        const last = nodes.findLastIndex((node) => node.type === "combinator");
        const read = (node: parser.Node) => {
          if (node.type === "class" && node.value.startsWith("orz-"))
            part = node.value;
          if (node.type === "pseudo" && node.value === ":not") return;
          if ("nodes" in node) for (const each of node.nodes) read(each);
        };
        for (const node of nodes.slice(last + 1)) read(node);
      }).processSync(selector);
      expect(part, `${file}: ${selector}`).toBe("");
    }
  });
});

describe("data-slot", () => {
  it.each([
    'el.querySelector("[data-slot=button]")',
    'el.getAttribute("data-slot") === "button"',
    'el.hasAttribute("data-slot")',
    "el.dataset.slot",
    'el.dataset["slot"]',
    'props["data-slot"]',
    'attributeFilter: ["data-slot"]',
    "child.properties.dataSlot",
    '"has-data-[slot=button]:p-0"',
    '"*:data-[slot=button]:p-0"',
  ])("is known as read in %s", (line) => {
    expect(line).toMatch(SLOT_READ);
  });

  it("is not known as read where it is written", () => {
    expect('<p data-slot={slotOf("button")} />').not.toMatch(SLOT_READ);
    expect('{ "data-slot": slotOf("button") }').not.toMatch(SLOT_READ);
  });

  it("finds no element, in src or in a stylesheet at the package's root", () => {
    expect(slotReadsIn(PACKAGE)).toEqual([]);
  });

  it("is written through slotOf and setSlot, which a production build leaves out", () => {
    expect(slotWritesIn(PACKAGE)).toEqual([]);
  });
});

it("no source merges class lists: a caller's class wins over a part's by layer", () => {
  expect(merges).toEqual([]);
});
