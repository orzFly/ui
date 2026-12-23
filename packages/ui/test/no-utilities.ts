// What a package's test/no-utilities.test.ts reads: each word of its src/'s strings, and each key
// of an object a class list joins (`clsx({ hidden })`), that Tailwind compiles. A part draws from
// its look, and no app's Tailwind scans a package, so such a word on an element draws nothing.
// Comments, types and import paths are not read: none reaches an element.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import { parseSync } from "vite";
import { utilityRules } from "./compiled-selectors.ts";

const UI = join(import.meta.dirname, "..");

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
export type Words = Map<string, Map<string, number[]>>;

/** Adds the words of `source`'s string and template literals to `words`, and each use of `cn` to `cn`. */
export function readWords(
  file: string,
  source: string,
  words: Words,
  cn: string[],
) {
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

/** Each `.ts` and `.tsx` file of a package's src/, by its path from the package. */
function sourcesOf(packageDir: string): string[] {
  return readdirSync(join(packageDir, "src"), {
    recursive: true,
    encoding: "utf8",
  })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => `src/${file.replaceAll("\\", "/")}`)
    .sort();
}

/** A line of no-utilities.allowed.txt: `<class> <file>: <why>`. */
export type Allowed = { at: number; text: string; key: string; why: string };

/** The lines of a package's test/no-utilities.allowed.txt; none where it has no such file. */
export function allowedIn(packageDir: string): Allowed[] {
  const file = join(packageDir, "test/no-utilities.allowed.txt");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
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
}

export interface Utilities {
  /** `<class> <file>:<lines>  (<selector>)` for each word Tailwind draws that the allowed list does not name. */
  found: string[];
  /** Each allowed entry no string generates any more, or listed twice. */
  stale: string[];
  /** Each rule generated that no string was traced to: a hole in how the words are read. */
  untraced: string[];
  /** Each import or call of `cn`, `<file>:<line>`. */
  cn: string[];
}

/** Each class in `src` Tailwind draws that the allowed list does not name, and each entry nothing matches. */
export async function utilitiesIn(packageDir: string): Promise<Utilities> {
  const words: Words = new Map();
  const cn: string[] = [];
  for (const file of sourcesOf(packageDir))
    readWords(file, readFileSync(join(packageDir, file), "utf8"), words, cn);

  // Against the theme an app builds with: Tailwind's own, so a palette or step utility counts,
  // and theme.css's variants and utilities. `@tailwind utilities` unlayered, as utilityRules
  // reads no layer. build() adds to what it built before, so theme.css's own unlayered rules
  // come first, alone.
  const compiler = await compile(
    [
      '@import "tailwindcss/theme.css" layer(theme);',
      '@import "./theme.css";',
      "@tailwind utilities;",
    ].join("\n"),
    { base: UI, onDependency() {} },
  );
  const baseline = new Set(
    utilityRules(compiler.build([])).map((rule) => rule.selector),
  );

  /** Each word that generates a rule, with one of its selectors. */
  const made = new Map<string, string>();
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

  const listed = new Set<string>();
  const stale: string[] = [];
  for (const { at, key } of allowedIn(packageDir)) {
    if (listed.has(key)) stale.push(`listed twice, line ${at}: ${key}`);
    listed.add(key);
    const space = key.indexOf(" ");
    const name = key.slice(0, space);
    if (!made.has(name) || !words.get(name)?.has(key.slice(space + 1)))
      stale.push(`stale: ${key}`);
  }
  const found = [...made].flatMap(([name, selector]) =>
    [...(words.get(name) ?? [])].flatMap(([file, at]) =>
      listed.has(`${name} ${file}`)
        ? []
        : [`${name} ${file}:${at.join(",")}  (${selector})`],
    ),
  );
  return { found, stale, untraced, cn };
}

/** The module that writes the attribute for every other. */
const SLOT_WRITER = "src/names/readable.ts";

/**
 * Each line of a package's src/ that writes `data-slot` itself, which would stand in a production
 * build too: a part's goes through `slotOf`, and `setSlot` on an element made by hand. A caller's
 * own, handed on, is no literal.
 */
export function slotWritesIn(packageDir: string): string[] {
  const found: string[] = [];
  for (const file of sourcesOf(packageDir)) {
    if (file === SLOT_WRITER) continue;
    const source = readFileSync(join(packageDir, file), "utf8");
    if (!source.includes("data-slot")) continue;
    const { program, errors } = parseSync(file, source);
    if (errors.length > 0) throw new Error(`${file}: ${errors[0]?.message}`);
    const lines = source.split("\n");
    const say = (node: Node) => {
      const line = source.slice(0, node.start).split("\n").length;
      found.push(`${file}:${line}: ${lines[line - 1]?.trim()}`);
    };
    /** Whether a value holds a string outside `slotOf(…)`. */
    const spells = (node: Node): boolean => {
      if (node === null || typeof node !== "object") return false;
      if (Array.isArray(node)) return node.some(spells);
      if (node.type === "CallExpression" && node.callee.name === "slotOf")
        return false;
      // `props["data-slot"]`, a caller's own.
      if (node.type === "MemberExpression") return false;
      if (node.type === "Literal") return typeof node.value === "string";
      if (node.type === "TemplateLiteral") return true;
      return Object.entries(node).some(
        ([key, value]) => key !== "type" && spells(value),
      );
    };
    const visit = (node: Node, parent: Node) => {
      if (node === null || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const each of node) visit(each, parent);
        return;
      }
      if (
        (node.type === "JSXAttribute" &&
          node.name.name === "data-slot" &&
          spells(node.value)) ||
        (node.type === "Property" &&
          node.key.value === "data-slot" &&
          (parent.type === "ObjectExpression" ||
            node.value.type === "AssignmentPattern") &&
          spells(node.value)) ||
        (node.type === "CallExpression" &&
          node.callee.property?.name === "setAttribute" &&
          node.arguments[0]?.value === "data-slot")
      )
        say(node);
      for (const [key, value] of Object.entries(node))
        if (key !== "type") visit(value, node);
    };
    visit(program, null);
  }
  return found;
}

// `dataSlot` is the attribute's name in a hast tree, which a script reads a page's HTML into.
const SLOT_READ =
  /\[data-slot|getAttribute\(\s*["']data-slot|\bdataset\.slot\b|\bdataSlot\b/;

/**
 * Each line of a package's or an app's `dirs`, CSS included, and of the stylesheets at its root
 * that finds an element by `data-slot`, which a production build does not write.
 */
export function slotReadsIn(
  packageDir: string,
  dirs: readonly string[] = ["src"],
): string[] {
  const files = dirs.flatMap((dir) =>
    readdirSync(join(packageDir, dir), { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(tsx?|css)$/.test(file))
      .map((file) => `${dir}/${file.replaceAll("\\", "/")}`),
  );
  files.push(...readdirSync(packageDir).filter((file) => /\.css$/.test(file)));
  return files.sort().flatMap((file) =>
    readFileSync(join(packageDir, file), "utf8")
      .split("\n")
      .flatMap((line, i) =>
        SLOT_READ.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [],
      ),
  );
}
