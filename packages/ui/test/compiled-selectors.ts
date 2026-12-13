import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { compile } from "tailwindcss";

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class.
const PACKAGE = join(import.meta.dirname, "..");

/** A stylesheet an `@import` names: a relative path, a package's `style`, or a file in one. */
async function loadStylesheet(id: string, base: string) {
  let path: string;
  if (id.startsWith(".")) path = join(base, id);
  else {
    const name = id.startsWith("@")
      ? id.split("/").slice(0, 2).join("/")
      : (id.split("/")[0] ?? id);
    // From the package's own dependencies: not every one exports its package.json.
    const manifest = join(PACKAGE, "node_modules", name, "package.json");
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
 * The CSS an app's build writes for `classes`: the package's whole stylesheet and raymond's
 * over Tailwind's theme, so every class compiles, a theme colour's as well.
 */
export async function compiledCss(classes: readonly string[]): Promise<string> {
  const source = [
    '@import "tailwindcss/theme.css" layer(theme);',
    '@import "./theme.css";',
    '@import "./styles/raymond.css";',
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

export type CompiledRule = {
  /** The rule's selector, nesting resolved. */
  selector: string;
  /** The at-rules around it, outermost first. */
  at: string[];
  declarations: string[];
};

/** The style rules of the utilities in `css`, each selector of a list its own. */
export function utilityRules(css: string): CompiledRule[] {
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
      if (frame?.selector === undefined || frame.declarations.length === 0)
        continue;
      const at = stack.flatMap((each) => (each.at ? [each.at] : []));
      // The theme's own layers and the properties Tailwind registers are no utility's.
      if (at.some((each) => /^@(layer|property|keyframes)\b/.test(each)))
        continue;
      for (const selector of selectorList(frame.selector))
        out.push({ selector, at, declarations: frame.declarations });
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
