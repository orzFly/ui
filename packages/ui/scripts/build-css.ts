// Compiles each part's CSS in src/css/ (written with @apply in orz's Tailwind vocabulary) to the
// plain CSS dist/css/ ships, then writes what goes with it: properties.css, the @property
// registrations the compiled rules read, once; all.css, every part's base and look for an app
// that imports them itself; and dist/contract.json.
//
//   node scripts/build-css.ts     (run by `pnpm build`, after tsc)
//
// An app's Tailwind writes a theme variable onto the page only when a utility in the app's own
// sources reads it, and the parts' classes no longer pass through it: so every var() a compiled
// rule reads without a fallback has to be one the page is sure to have (a contract token), one
// the same file declares, one the look's base file declares as the look's own token, or a --tw-*
// this build registers. Anything else fails the build.
//
// A look's own token, one no other look and nothing outside the look reads, is declared in its
// base file rather than theme.css, in `@layer orz.tokens` on `:root` and each theme root (the
// selector `OWN_TOKENS` names), and contract.json lists it under the look with its default.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { compile, optimize } from "@tailwindcss/node";
import postcss, { type AtRule, type Root } from "postcss";
import { LOOKS } from "../src/contract.ts";
import { contractData } from "./contract-data.ts";
import { BUILT_CSS } from "./css-outputs.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const SOURCE = join(PACKAGE, "src/css");
const DIST = join(PACKAGE, "dist/css");

/** The order of orz's layers, which every file states first, whatever order the files load in. */
export const LAYERS = "@layer orz.tokens, orz.base, orz.default, orz.context;";

/** The rule in a base file's `@layer orz.tokens` that declares its look's own tokens. */
export const OWN_TOKENS = ":root, [data-orz-theme-root]:where([data-theme])";

export interface Compiled {
  /** The file's rules, plain CSS, nesting flattened, without the registrations below. */
  css: string;
  /** Each `@property` rule the rules read, by the property it registers. */
  properties: Map<string, string>;
  /** Each registered property's value for a browser without @property, by property. */
  fallbacks: Map<string, string>;
}

/** Compiles one source file as `pnpm build` does, before it is written out. */
export async function compileCss(file: string): Promise<Compiled> {
  const compiler = await compile(readFileSync(file, "utf8"), {
    base: dirname(file),
    onDependency() {},
  });
  const flat = optimize(compiler.build([]), { minify: false }).code;
  const root = postcss.parse(flat, { from: file });
  const properties = new Map<string, string>();
  const fallbacks = new Map<string, string>();
  root.walkComments((comment) => {
    if (comment.text.startsWith("! tailwindcss")) comment.remove();
  });
  root.walkAtRules((rule) => {
    if (rule.name === "property") {
      properties.set(rule.params.trim(), rule.toString());
      rule.remove();
    } else if (rule.name === "layer" && rule.nodes === undefined) {
      // The optimizer drops the names a file does not use from the order it states, which would
      // leave a file loaded first to order the layers on its own.
      rule.remove();
    } else if (rule.name === "layer" && rule.params === "properties") {
      rule.walkDecls(/^--tw-/, (decl) => {
        fallbacks.set(decl.prop, decl.value);
      });
      rule.remove();
    }
  });
  const css = `${LAYERS}\n${root.toString().trim()}\n`;
  for (const left of ["@apply", "@reference", "@variant", "@theme"]) {
    if (css.includes(left))
      throw new Error(`${file}: ${left} left in the compiled CSS`);
  }
  return { css, properties, fallbacks };
}

/** Each `var(--x)` in `root` read without a fallback, and where. */
function bareVars(root: Root): { name: string; line: number }[] {
  const found: { name: string; line: number }[] = [];
  root.walkDecls((decl) => {
    const value = decl.value;
    for (
      let at = value.indexOf("var(");
      at !== -1;
      at = value.indexOf("var(", at + 4)
    ) {
      let depth = 0;
      let end = at + 4;
      let comma = false;
      for (; end < value.length; end++) {
        const c = value[end];
        if (c === "(") depth++;
        else if (c === ")") {
          if (depth === 0) break;
          depth--;
        } else if (c === "," && depth === 0) comma = true;
      }
      if (!comma) {
        found.push({
          name: value.slice(at + 4, end).trim(),
          line: decl.source?.start?.line ?? 0,
        });
      }
    }
  });
  return found;
}

/**
 * The look's own tokens a compiled base file declares, with their defaults: the custom properties
 * of its `@layer orz.tokens` rule on `OWN_TOKENS`.
 */
export function ownTokens(base: Compiled): Record<string, string> {
  const tokens: Record<string, string> = {};
  const wanted = OWN_TOKENS.replace(/\s+/g, "");
  postcss.parse(base.css).walkRules((rule) => {
    const layer = rule.parent;
    if (
      layer?.type !== "atrule" ||
      (layer as AtRule).name !== "layer" ||
      (layer as AtRule).params.trim() !== "orz.tokens" ||
      rule.selector.replace(/\s+/g, "") !== wanted
    ) {
      return;
    }
    rule.walkDecls(/^--/, (decl) => {
      tokens[decl.prop] = decl.value;
    });
  });
  return tokens;
}

/**
 * The var() reads in `compiled` that nothing is sure to answer: neither a contract token, nor a
 * custom property the file declares, nor one of its look's own tokens, nor a registered --tw-*.
 */
export function unansweredVars(
  compiled: Compiled,
  tokens: ReadonlySet<string>,
  registered: ReadonlySet<string>,
  own: ReadonlySet<string> = new Set(),
): string[] {
  const root = postcss.parse(compiled.css);
  const declared = new Set<string>();
  root.walkDecls(/^--/, (decl) => {
    declared.add(decl.prop);
  });
  return [
    ...new Set(
      bareVars(root)
        .map((read) => read.name)
        .filter(
          (name) =>
            !tokens.has(name) &&
            !declared.has(name) &&
            !own.has(name) &&
            !registered.has(name),
        ),
    ),
  ];
}

function propertiesCss(
  properties: Map<string, string>,
  fallbacks: Map<string, string>,
): string {
  const names = [...properties.keys()].sort();
  const rules = names.map((name) => properties.get(name)).join("\n\n");
  // Tailwind's own guard: a browser that has no @property takes the registrations' initial
  // values from here instead.
  const fallback = names
    .filter((name) => fallbacks.has(name))
    .map((name) => `        ${name}: ${fallbacks.get(name)};`)
    .join("\n");
  return `${LAYERS}
${rules}

@layer orz.base {
  @supports (((-webkit-hyphens: none)) and (not (margin-trim: inline))) or ((-moz-orient: inline) and (not (color: rgb(from red r g b)))) {
    *, :before, :after, ::backdrop {
${fallback}
    }
  }
}
`;
}

/** The look a file in src/css/ belongs to, `button` for `button.css` and `button.base.css`. */
const lookOfFile = (file: string) => file.replace(/(\.base)?\.css$/, "");

export interface CompiledLooks {
  /** Each file's compiled CSS, by its name in `dir`. */
  compiled: Map<string, Compiled>;
  /** Each look's own tokens, by look, for every look with a base file. */
  tokens: Map<string, Record<string, string>>;
  /** Each var() that nothing answers, as the build reports it. */
  problems: string[];
  properties: Map<string, string>;
  fallbacks: Map<string, string>;
}

/**
 * Compiles every `*.css` directly in `dir` (not its subdirectories, which hold what the looks
 * `@reference`), reads each look's own tokens from its base file, and checks each var() read
 * without a fallback against `tokens`, the file's own declarations, its look's own tokens and the
 * registered properties. Problems name a file by its path from `from`.
 */
export async function compileLooks(
  dir: string,
  tokens: ReadonlySet<string>,
  from = PACKAGE,
): Promise<CompiledLooks> {
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".css"))
    .map((entry) => entry.name)
    .sort();
  const compiled = new Map<string, Compiled>();
  const properties = new Map<string, string>();
  const fallbacks = new Map<string, string>();
  for (const file of files) {
    const result = await compileCss(join(dir, file));
    compiled.set(file, result);
    for (const [name, rule] of result.properties) properties.set(name, rule);
    for (const [name, value] of result.fallbacks) fallbacks.set(name, value);
  }
  const own = new Map<string, Record<string, string>>();
  for (const [file, result] of compiled) {
    if (file.endsWith(".base.css"))
      own.set(lookOfFile(file), ownTokens(result));
  }
  const registered = new Set(properties.keys());
  const problems: string[] = [];
  for (const [file, result] of compiled) {
    const mine = new Set(Object.keys(own.get(lookOfFile(file)) ?? {}));
    for (const name of unansweredVars(result, tokens, registered, mine)) {
      problems.push(
        `${relative(from, join(dir, file))}: var(${name}) has no fallback and is neither a contract token, declared in the file, nor a registered --tw-* property`,
      );
    }
  }
  return { compiled, tokens: own, problems, properties, fallbacks };
}

async function main() {
  const { compiled, tokens, problems, properties, fallbacks } =
    await compileLooks(SOURCE, new Set(contractData().tokens));
  if (problems.length > 0) throw new Error(problems.join("\n"));
  const contract = contractData(tokens);

  mkdirSync(DIST, { recursive: true });
  for (const [file, result] of compiled) {
    // Each part's base file brings the registrations its look reads: the base stays when a look
    // is turned off, and an app's own skin may read them as well.
    const css = file.endsWith(".base.css")
      ? result.css.replace(LAYERS, `${LAYERS}\n@import "./properties.css";`)
      : result.css;
    writeFileSync(join(DIST, file), css);
  }
  const [all, registrations] = BUILT_CSS;
  writeFileSync(
    join(DIST, registrations),
    propertiesCss(properties, fallbacks),
  );
  writeFileSync(
    join(DIST, all),
    [
      LAYERS,
      ...LOOKS.flatMap((look) => [
        `@import "./${look}.base.css";`,
        `@import "./${look}.css";`,
      ]),
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(PACKAGE, "dist/contract.json"),
    `${JSON.stringify(contract, null, 2)}\n`,
  );
  console.log(
    `dist/css: ${[...compiled.keys(), ...BUILT_CSS].map((f) => basename(f)).join(", ")}; dist/contract.json`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
