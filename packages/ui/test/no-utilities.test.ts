// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import { parseSync } from "vite";
import { describe, expect, it } from "vitest";
import { utilityRules } from "./compiled-selectors.ts";

// A part draws from its look. A utility written in src/ reaches an app only while the app's
// Tailwind scans @orz/ui's dist/ (styles.css's `@source "./dist"`), which UI-538 drops. So each
// word of src/'s strings, and each key of an object a class list joins (`clsx({ hidden })`), that
// Tailwind compiles is listed in no-utilities.allowed.txt: a class an
// element still takes from the app's build (`held`, each given a home before the scan goes), or
// a word that only happens to be a utility's name (`word`: an event's "resize", a computed
// "absolute"). Comments, types and import paths are not read: none reaches an element.

const PACKAGE = join(import.meta.dirname, "..");
const SRC = join(PACKAGE, "src");
const ALLOWED = join(import.meta.dirname, "no-utilities.allowed.txt");
/** Defines `cn`, which sibling packages and apps still merge their own class lists with. */
const UTILS = "src/lib/utils.ts";

// ESTree from oxc, walked generically as scripts/state-shadow.ts walks it.
// biome-ignore lint/suspicious/noExplicitAny: see above
type Node = any;

/**
 * The TypeScript nodes that hold a value: every other `TS…` node is a type, whose strings
 * (`Omit<Props, "container">`) never reach an element. Within these, the type is a `TS…` child
 * of its own and is skipped in turn.
 */
const VALUES = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
  "TSParameterProperty",
  "TSEnumDeclaration",
  "TSEnumBody",
  "TSEnumMember",
  "TSExportAssignment",
  "TSModuleDeclaration",
  "TSModuleBlock",
]);

/** Each word of the strings, by file, with the lines it is written on. */
type Words = Map<string, Map<string, number[]>>;

/** Adds the words of `source`'s string and template literals to `words`, and each use of `cn` to `cn`. */
function read(file: string, source: string, words: Words, cn: string[]) {
  const { program, errors } = parseSync(file, source);
  if (errors.length > 0) throw new Error(`${file}: ${errors[0]?.message}`);
  const starts = [0];
  for (let i = 0; i < source.length; i++)
    if (source[i] === "\n") starts.push(i + 1);
  const lineOf = (node: Node) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if ((starts[mid] as number) <= node.start) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const add = (text: string, node: Node) => {
    for (const word of text.split(/\s+/)) {
      if (!word) continue;
      let files = words.get(word);
      if (!files) {
        files = new Map();
        words.set(word, files);
      }
      files.set(file, [...(files.get(file) ?? []), lineOf(node)]);
    }
  };
  const nameOf = (node: Node) =>
    node?.type === "Identifier" ? node.name : node?.value;
  /**
   * The keys of the objects a class list is joined from, which name a class without a string:
   * `clsx({ hidden: !open })`. Only there: any other object's keys are no class.
   */
  const keysOf = (node: Node) => {
    if (node?.type === "ObjectExpression") {
      for (const each of node.properties)
        if (
          each.type === "Property" &&
          !each.computed &&
          each.key.type === "Identifier"
        )
          add(each.key.name, each.key);
    } else if (node?.type === "ArrayExpression")
      for (const each of node.elements) keysOf(each);
    else if (node?.type === "ConditionalExpression") {
      keysOf(node.consequent);
      keysOf(node.alternate);
    } else if (node?.type === "LogicalExpression") keysOf(node.right);
  };
  const visit = (node: Node) => {
    if (node.type.startsWith("TS") && !VALUES.has(node.type)) return;
    if (node.type === "ImportDeclaration") {
      for (const each of node.specifiers)
        if (each.type === "ImportSpecifier" && nameOf(each.imported) === "cn")
          cn.push(`${file}:${lineOf(each)}`);
      return;
    }
    if (
      node.type === "ImportExpression" ||
      node.type === "ExportAllDeclaration"
    )
      return;
    if (
      node.type === "CallExpression" &&
      (nameOf(node.callee) === "cn" ||
        (node.callee.type === "MemberExpression" &&
          !node.callee.computed &&
          nameOf(node.callee.property) === "cn"))
    )
      cn.push(`${file}:${lineOf(node)}`);
    if (
      node.type === "CallExpression" &&
      ["clsx", "cn"].includes(nameOf(node.callee))
    )
      for (const each of node.arguments) keysOf(each);
    if (node.type === "Literal" && typeof node.value === "string")
      add(node.value, node);
    else if (node.type === "TemplateElement")
      add(node.value.cooked ?? node.value.raw, node);
    for (const [key, value] of Object.entries(node)) {
      if (
        node.type === "ExportNamedDeclaration" &&
        (key === "source" || key === "attributes")
      )
        continue;
      for (const child of Array.isArray(value) ? value : [value])
        if (child && typeof child.type === "string") visit(child);
    }
  };
  visit(program);
}

/**
 * The markers a `group-*:` or `peer-*:` utility names in its selector (field's `group`, the
 * checkbox's `peer`), which generate no rule of their own.
 */
const MARKER = /^(group|peer)(\/[\w-]+)?$/;

/** The classes a selector names, unescaped, outside its attribute selectors. */
function classesOf(selector: string): string[] {
  const out: string[] = [];
  let depth = 0;
  for (let i = 0; i < selector.length; i++) {
    const char = selector[i] as string;
    if (char === "\\") i++;
    else if (char === "[") depth++;
    else if (char === "]") depth--;
    else if (char === "." && depth === 0) {
      let name = "";
      for (i++; i < selector.length; i++) {
        const each = selector[i] as string;
        if (each === "\\") {
          const hex = /^[0-9a-f]{1,6} ?/i.exec(selector.slice(i + 1))?.[0];
          name += hex
            ? String.fromCodePoint(Number.parseInt(hex, 16))
            : selector[i + 1];
          i += hex ? hex.length : 1;
        } else if (/[\w-]/.test(each) || each.charCodeAt(0) >= 0x80)
          name += each;
        else break;
      }
      i--;
      out.push(name);
    }
  }
  return out;
}

const words: Words = new Map();
const cnUses: string[] = [];
for (const file of readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => `src/${file.replaceAll("\\", "/")}`)
  .sort())
  read(file, readFileSync(join(PACKAGE, file), "utf8"), words, cnUses);

// Against the theme an app builds with: Tailwind's own, so a palette or step utility counts, and
// theme.css's variants and utilities. `@tailwind utilities` unlayered, as utilityRules reads no
// layer. build() adds to what it built before, so theme.css's own unlayered rules come first,
// alone.
const compiler = await compile(
  [
    '@import "tailwindcss/theme.css" layer(theme);',
    '@import "./theme.css";',
    "@tailwind utilities;",
  ].join("\n"),
  { base: PACKAGE, onDependency() {} },
);
const baseline = new Set(
  utilityRules(compiler.build([])).map((rule) => rule.selector),
);

/** Each word that generates a rule, with one of its selectors. */
const made = new Map<string, string>();
/** The selectors traced to no word. */
const untraced: string[] = [];
for (const { selector } of utilityRules(compiler.build([...words.keys()]))) {
  if (baseline.has(selector)) continue;
  const named = classesOf(selector).filter(
    (name) => words.has(name) && !MARKER.test(name),
  );
  // A class an arbitrary variant names (`not-[.orz-checkbox-mark]:`) is in the selector too,
  // and is written inside the utility's own name.
  const own = named.filter(
    (name) => !named.some((other) => other !== name && other.includes(name)),
  );
  if (own.length === 0) untraced.push(selector);
  for (const name of own) if (!made.has(name)) made.set(name, selector);
}

type Line = { at: number; text: string; key: string; why: string };
const lines: Line[] = readFileSync(ALLOWED, "utf8")
  .split("\n")
  .flatMap((text, i) => {
    const line = text.trim();
    if (!line || line.startsWith("#")) return [];
    // A class may hold `:` but never a space; a file never holds `: `.
    const space = line.indexOf(" ");
    const colon = line.indexOf(": ", space);
    return [
      {
        at: i + 1,
        text: line,
        key: space < 0 || colon < 0 ? line : line.slice(0, colon),
        why: colon < 0 ? "" : line.slice(colon + 2),
      },
    ];
  });
const listed = new Set(lines.map((line) => line.key));
const held = lines.filter((line) => line.why.startsWith("held: ")).length;

describe("Tailwind utilities in @orz/ui's source", () => {
  it("are read from values and from the keys a class list is joined from, never from a comment, a type or an import path", () => {
    const found: Words = new Map();
    const cn: string[] = [];
    read(
      "fixture.tsx",
      [
        'import "./look.css";',
        'import { cn } from "../lib/utils.ts";',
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
        '  return <div className={cn("px-2", `gap-${kind} flex`)} title="hello">text-xs</div>;',
        "}",
        'export const on = (open: boolean) => clsx({ hidden: !open, "px-3": open }, [open && { block: open }]);',
        "export const keys = { inline: 1 };",
      ].join("\n"),
      found,
      cn,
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
    expect(cn).toEqual(["fixture.tsx:2", "fixture.tsx:12"]);
  });

  it("are traced from every rule they generate to a string", () => {
    expect(untraced).toEqual([]);
  });

  it("are listed, each string with its file", () => {
    const missing = [...made].flatMap(([name, selector]) =>
      [...(words.get(name) ?? [])].flatMap(([file, at]) =>
        listed.has(`${name} ${file}`)
          ? []
          : [`${name} ${file}:${at.join(",")}  (${selector})`],
      ),
    );
    expect(
      missing,
      "Draw a class an element needs from its part's look. A word that is only a utility's name (an event, a computed value) gets a line `<class> <file>: word: <what it is>` in test/no-utilities.allowed.txt.",
    ).toEqual([]);
  });

  it("are listed only while a string generates them", () => {
    const stale = lines.flatMap((line) => {
      const space = line.key.indexOf(" ");
      const name = line.key.slice(0, space);
      const file = line.key.slice(space + 1);
      return made.has(name) && words.get(name)?.has(file)
        ? []
        : [`stale: ${line.key}`];
    });
    expect(stale).toEqual([]);
  });

  it("are listed once each", () => {
    const seen = new Set<string>();
    const twice = lines.flatMap((line) => {
      if (!seen.has(line.key)) {
        seen.add(line.key);
        return [];
      }
      return [`${line.at}: ${line.key}`];
    });
    expect(twice).toEqual([]);
  });

  it(`are each held or a word, the ${held} held classes first: UI-538 gives each a home`, () => {
    let pastHeld = false;
    const wrong = lines.flatMap((line) => {
      const kind = /^(held|word): \S/.exec(line.why)?.[1];
      if (kind === "word") pastHeld = true;
      return kind && !(kind === "held" && pastHeld)
        ? []
        : [`${line.at}: ${line.text}`];
    });
    expect(wrong).toEqual([]);
  });
});

describe("cn", () => {
  it("is neither imported nor called in src but where it is defined", () => {
    expect(cnUses.filter((use) => !use.startsWith(`${UTILS}:`))).toEqual([]);
  });
});
