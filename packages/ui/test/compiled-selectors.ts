import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { compile } from "tailwindcss";

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class.
const PACKAGE = join(import.meta.dirname, "..");

let parts: ReadonlyMap<string, string> | undefined;

/**
 * Each part's own CSS in src/css/, by file name, compiled to the plain CSS `pnpm build` ships:
 * its classes are in no source for `compiledCss` to compile.
 */
export function compiledParts(): ReadonlyMap<string, string> {
  if (parts) return parts;
  const dir = join(PACKAGE, "src/css");
  const files = readdirSync(dir)
    .filter((file) => file.endsWith(".css"))
    .sort();
  // build-css.ts finds its files with `new URL(…, import.meta.url)`, which Vite rewrites for the
  // browser-like environment these tests run in, and fileURLToPath then throws: so Node runs its
  // compileCss, as `pnpm build` does. It is passed no arguments: given its own path first, it
  // would build dist/.
  const css = JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `const { compileCss } = await import(${JSON.stringify(join(PACKAGE, "scripts/build-css.ts"))});
        const css = [];
        for (const file of ${JSON.stringify(files.map((file) => join(dir, file)))})
          css.push((await compileCss(file)).css);
        process.stdout.write(JSON.stringify(css));`,
      ],
      { encoding: "utf8" },
    ),
  ) as string[];
  parts = new Map(files.map((file, i) => [file, css[i] ?? ""]));
  return parts;
}

/** A stylesheet an `@import` names: a relative path, a package's `style`, or a file in one. */
async function loadStylesheet(id: string, base: string) {
  let path: string;
  if (id.startsWith(".")) path = join(base, id);
  else {
    const name = id.startsWith("@")
      ? id.split("/").slice(0, 2).join("/")
      : (id.split("/")[0] ?? id);
    // From the importing package's own dependencies, nearest first: not every one exports its
    // package.json, and another package's stylesheet imports its own.
    let manifest = join(PACKAGE, "node_modules", name, "package.json");
    for (let dir = base; dirname(dir) !== dir; dir = dirname(dir)) {
      const nearer = join(dir, "node_modules", name, "package.json");
      if (existsSync(nearer)) {
        manifest = nearer;
        break;
      }
    }
    const file = id.slice(name.length).replace(/^\//, "");
    const pkg = JSON.parse(readFileSync(manifest, "utf8")) as {
      style?: string;
      exports?: Record<string, { style?: string } | string>;
    };
    const root = pkg.exports?.["."];
    const style =
      (typeof root === "object" ? root.style : undefined) ??
      pkg.style ??
      "index.css";
    path = join(dirname(manifest), file || style);
  }
  return { path, base: dirname(path), content: readFileSync(path, "utf8") };
}

/**
 * The CSS an app's build writes for `classes`: the package's whole stylesheet over Tailwind's
 * theme, so every class compiles, a theme colour's as well; and `sheets`, paths from this
 * package's root, as an app imports a package's own stylesheet.
 */
export async function compiledCss(
  classes: readonly string[],
  sheets: readonly string[] = [],
): Promise<string> {
  const source = [
    '@import "tailwindcss/theme.css" layer(theme);',
    '@import "./theme.css";',
    ...sheets.map((sheet) => `@import "${sheet}";`),
    "@tailwind utilities;",
  ].join("\n");
  const compiler = await compile(source, { base: PACKAGE, loadStylesheet });
  return compiler.build([...classes]);
}

/** Every class token in each double-quoted string of a source file. */
export function classesIn(source: string): string[] {
  return [
    ...new Set(
      [...source.matchAll(/"([^"\n]*)"/g)].flatMap((m) =>
        (m[1] ?? "").split(/\s+/).filter(Boolean),
      ),
    ),
  ];
}

/**
 * `classesIn`, template strings' text too (a look built as `… ${ROW_ICONS}`), with the
 * comments left out first: their code spans name classes the source no longer writes.
 */
export function sourceClasses(source: string): string[] {
  const code = source
    .replace(/(^|[{\s])\/\*[\s\S]*?\*\//gm, "$1")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\s\/\/\s.*$/gm, "");
  const templates = [...code.matchAll(/`([^`]*)`/g)].map((m) =>
    (m[1] ?? "").replace(/\$\{[^}]*\}/g, " "),
  );
  return [
    ...new Set([
      ...classesIn(code),
      ...templates.flatMap((each) => each.split(/\s+/).filter(Boolean)),
    ]),
  ];
}

export type CompiledRule = {
  /** The rule's selector, nesting resolved. */
  selector: string;
  /** The at-rules around it, outermost first. */
  at: string[];
  declarations: string[];
};

/**
 * The style rules of the utilities in `css`, each selector of a list its own; with `layers`,
 * those a stylesheet writes in its own base and components layers too.
 */
export function utilityRules(
  css: string,
  { layers = false }: { layers?: boolean } = {},
): CompiledRule[] {
  const skipped = layers
    ? /^@(layer (theme|properties)|property|keyframes)\b/
    : /^@(layer|property|keyframes)\b/;
  const out: CompiledRule[] = [];
  type Frame = { at?: string; selector?: string; declarations: string[] };
  const stack: Frame[] = [];
  let buffer = "";
  for (const char of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (char === "{") {
      const head = buffer.trim();
      buffer = "";
      if (head.startsWith("@")) {
        stack.push({ at: head, declarations: [] });
        continue;
      }
      const parent = stack.findLast((frame) => frame.selector !== undefined);
      const selector =
        parent?.selector === undefined
          ? head
          : head.includes("&")
            ? head.replaceAll("&", parent.selector)
            : `${parent.selector} ${head}`;
      stack.push({ selector, declarations: [] });
    } else if (char === "}") {
      const frame = stack.pop();
      if (buffer.trim()) frame?.declarations.push(buffer.trim());
      buffer = "";
      if (!frame || frame.declarations.length === 0) continue;
      // An at-rule nested in a style rule (`@supports` around a colour's fallback) holds
      // declarations of that rule's selector.
      const selector =
        frame.selector ??
        stack.findLast((each) => each.selector !== undefined)?.selector;
      if (selector === undefined) continue;
      const at = [...stack, ...(frame.at ? [frame] : [])].flatMap((each) =>
        each.at ? [each.at] : [],
      );
      // The theme's own layers and the properties Tailwind registers are no utility's.
      if (at.some((each) => skipped.test(each))) continue;
      for (const each of selectorList(selector))
        out.push({ selector: each, at, declarations: frame.declarations });
    } else if (char === ";") {
      if (buffer.trim()) stack.at(-1)?.declarations.push(buffer.trim());
      buffer = "";
    } else buffer += char;
  }
  return out;
}

/** A selector list split at its top-level commas. */
export function selectorList(selector: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < selector.length; i++) {
    const char = selector[i];
    if (char === "\\") i++;
    else if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (char === "," && depth === 0) {
      out.push(selector.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(selector.slice(from).trim());
  return out;
}

/** The arguments of each `:is()`, `:where()` and `:not()` in `selector`, a list split. */
export function pseudoArguments(selector: string): string[] {
  const out: string[] = [];
  for (const m of selector.matchAll(/:(is|not|where)\(/g)) {
    let end = m.index + m[0].length;
    for (let depth = 1; depth > 0; end++) {
      if (selector[end] === "\\") end++;
      else if (selector[end] === "(") depth++;
      else if (selector[end] === ")") depth--;
    }
    out.push(...selectorList(selector.slice(m.index + m[0].length, end - 1)));
  }
  return out;
}

/** The last compound of a complex selector, past its last combinator outside brackets. */
export function subjectOf(selector: string): string {
  let depth = 0;
  for (let i = selector.length - 1; i >= 0; i--) {
    const char = selector[i];
    if (selector[i - 1] === "\\") continue;
    if (char === ")" || char === "]") depth++;
    else if (char === "(" || char === "[") depth--;
    else if (depth === 0 && /[\s>+~]/.test(char)) return selector.slice(i + 1);
  }
  return selector;
}

/**
 * What a compound names for Chromium to key a restyle on, outside any pseudo-class's
 * parentheses: a class, an id or an attribute, which reach the elements that carry it; a type,
 * which reaches every element of its kind; or nothing, as `:first-child:not([x])`.
 */
export function keyOf(compound: string): "named" | "type" | undefined {
  let outside = "";
  let depth = 0;
  for (let i = 0; i < compound.length; i++) {
    const char = compound[i];
    if (char === "\\") {
      if (depth === 0) outside += compound.slice(i, i + 2);
      i++;
    } else if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (depth === 0) outside += char;
  }
  outside = outside.replace(/::[\w-]+/g, "");
  if (/\.(?:\\.|[\w-])|#|\[/.test(outside)) return "named";
  return /^[a-z]/i.test(outside) ? "type" : undefined;
}

/** The variants' own scaffolding, keyed on the root and set once a page, not a part's state. */
const SCAFFOLDING = /^(:root|\[data-pointer\]) \*$/;

/** The attributes a selector reads, and the pseudo-classes a reader moves. */
export function statesIn(selector: string): string[] {
  const text = selector.replace(/\.(?:\\.|[\w-])+/g, ".class");
  const out = new Set<string>();
  for (const m of text.matchAll(/\[([\w-]+)/g)) out.add(m[1] as string);
  for (const m of text.matchAll(
    /:(hover|focus-visible|focus-within|focus|active|checked|disabled|enabled|open|placeholder-shown|user-invalid|invalid|indeterminate|target|popover-open)\b/g,
  ))
    out.add(`:${m[1]}`);
  if (/:dir\(/.test(text)) out.add("dir");
  return [...out];
}

/**
 * The states `selector` reads where Chromium cannot tell from its subject which elements they
 * style, so a toggle anywhere restyles more than that: inside an `:is()`, `:not()` or
 * `:where()` whose subject is `*` (Tailwind's `group-*:`, `peer-*:`, `*:` and `**:`), which
 * reaches the whole subtree under whatever toggled; or above a subject that names nothing but
 * a type, which reaches every element of that type under it. A state on the subject itself
 * restyles only the element it changed on, whatever the subject names.
 */
export function unkeyedStates(selector: string): string[] {
  const starred = pseudoArguments(selector).filter((inside) => {
    const each = inside.trim();
    return !SCAFFOLDING.test(each) && /\s/.test(each) && /(^|\s)\*$/.test(each);
  });
  const subject = subjectOf(selector);
  const above =
    keyOf(subject) === "named"
      ? ""
      : selector
          .slice(0, selector.length - subject.length)
          .replace(/\.(?:\\.|[\w-])+/g, ".class")
          .replace(/:(is|not|where)\((:root|\[data-pointer\]) \*\)/g, "")
          .replace(/:(first|last|only|nth)-child(\([^)]*\))?/g, "");
  return [...new Set([...starred.flatMap(statesIn), ...statesIn(above)])];
}
