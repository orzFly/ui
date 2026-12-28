// Compiles each part's CSS in a package's src/css/ (written with @apply in orz's Tailwind
// vocabulary) to the plain CSS its dist/css/ ships, then writes what goes with it:
// properties.css, the @property registrations the compiled rules read, once; all.css, every
// part's base and look for an app that imports them itself; and dist/contract.json.
//
//   node scripts/build-css.ts [<package dir>]     (run by a package's `build`, after tsc)
//
// For @orz/ui it writes two more, for a page without Tailwind, from the files a Tailwind app takes:
// tokens.css, theme.css's variables, and page.css, the layer order, those tokens, Tailwind's reset
// and tailwind.css's rules for the page. And embed.css, for a surface on someone else's page, which
// keeps the host's rules for tags out of it.
//
// Without a directory it builds @orz/ui. The contract comes from scripts/contracts.ts, by the
// name in the directory's package.json.
//
// A stylesheet names only the parts of its own package and of the @orz packages its
// package.json depends on, an optional peer not among them: an app may not have installed any
// other, and the Vite plugin would then reject the name. So a rule across packages is written
// downstream.
//
// An app's Tailwind writes a theme variable onto the page only when a utility in the app's own
// sources reads it, and the parts' classes no longer pass through it: so every var() a compiled
// rule reads without a fallback has to be one the page is sure to have (a contract token), one
// the same file declares, one the look's base file declares as the look's own token, or a --tw-*
// this build registers. Anything else fails the build, as does a variable that is not named
// `--orz-*` or after the library whose it is (own-names.ts).
//
// A look's own token, one no other look and nothing outside the look reads, is declared in its
// base file rather than theme.css, in `@layer orz.tokens` on `:root` and each theme root (the
// selector `OWN_TOKENS` names), and contract.json lists it under the look with its default. What a
// base file draws on a part's `::before` or `::after`, its hit area on touch above all, contract.json
// lists under the part, for `orzui skin lint` to keep a skin off. A part no rule of the compiled
// looks lands on is `undrawn` there, so the lint names it to no skin that leaves it out. What a look
// hands down to what its parts hold is listed under it (handed-down.ts), for the lint to remind a skin
// that fills the same part.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "@tailwindcss/node";
import postcss, { type AtRule, type Root } from "postcss";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { shortName } from "../src/names/hash.ts";
import { namesIn } from "../src/names/shape.ts";
import {
  type NameContract,
  nameContract,
  orzSelectors,
} from "../src/vite/check.ts";
import type { ContractInput } from "../src/vite/contracts.ts";
import { layerStatement, OVER_LAYER } from "../src/vite/index.ts";
import { basePseudos, type PartPseudos } from "../src/vite/pseudos.ts";
import { partsDrawn } from "../src/vite/selectors.ts";
import { contractData, themeTokens } from "./contract-data.ts";
import { BUILT_CSS, PAGE_CSS } from "./css-outputs.ts";
import { handedDown } from "./handed-down.ts";
import { optimized } from "./optimize-css.ts";
import { mayName, OTHERS, strayNames } from "./own-names.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const ROOT = join(PACKAGE, "../..");

/** orz's four layers, in their order. */
const ORZ = ["orz.tokens", "orz.base", "orz.default", "orz.context"];
/** What every file states first, whatever order the files load in. */
export const LAYERS = `@layer ${ORZ.join(", ")};`;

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

/**
 * Compiles one source file as `pnpm build` does, before it is written out. `flatten` is what is
 * done to what Tailwind makes of it, for a test that reads a step of that.
 */
export async function compileCss(
  file: string,
  flatten: (css: string) => string = optimized,
): Promise<Compiled> {
  const compiler = await compile(readFileSync(file, "utf8"), {
    base: dirname(file),
    onDependency() {},
  });
  const flat = flatten(compiler.build([]));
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
  assertPlain(css, file);
  return { css, properties, fallbacks };
}

/**
 * The layers `css` names that are not the library's. A layer takes its place among a page's where it
 * is first named, so a surface's stylesheet that names `base` or `utilities` ahead of the host's own
 * would set the host's `reset`, named after them, over both (UI-587).
 */
export function hostLayers(css: string): string[] {
  const named = new Set<string>();
  postcss.parse(css).walkAtRules("layer", ({ params }) => {
    for (const name of params.split(",")) named.add(name.trim());
  });
  return [...named].filter(
    (name) => !ORZ.includes(name) && name !== OVER_LAYER,
  );
}

/** Throws where one of Tailwind's own at-rules is left in what was compiled from `file`. */
function assertPlain(css: string, file: string) {
  for (const left of ["@apply", "@reference", "@variant", "@theme"]) {
    if (css.includes(left))
      throw new Error(`${file}: ${left} left in the compiled CSS`);
  }
}

/**
 * The faces Tailwind's reset sets a page and its `code` in, which theme.css says again on a root of
 * its own. A host on Tailwind brings that reset, and it reaches the surface: without these a
 * document's code there takes the host's monospace.
 */
export const RESET_FACES = [
  "--default-font-family",
  "--default-mono-font-family",
];

/** `source`, a stylesheet standing at @orz/ui's root, as plain CSS. */
async function plain(source: string): Promise<Root> {
  const compiler = await compile(source, {
    base: PACKAGE,
    onDependency() {},
  });
  return postcss.parse(optimized(compiler.build([])).trim());
}

/**
 * tokens.css: theme.css's variables and the rules that carry them, all in `orz.tokens`. In a
 * Tailwind app the palette stands in no layer, over the rest; here after them in one layer, which
 * comes to the same, as no rule outweighs a later one's that sets the same property. What only a
 * Tailwind class reads is left out: the keys a root takes afresh, but for
 * `RESET_FACES`, the registrations, whose readers are the looks (properties.css, which each one's
 * base imports), and the vendored `shimmer`.
 */
export async function tokensCss(): Promise<string> {
  const root = await plain(
    [
      '@import "tailwindcss/theme.css" theme(reference);',
      '@import "./theme.css";',
    ].join("\n"),
  );
  root.walkDecls(/^--/, (decl) => {
    if (!mayName(decl.prop) && !RESET_FACES.includes(decl.prop)) decl.remove();
  });
  root.walkRules((rule) => {
    if (rule.nodes.length === 0) rule.remove();
  });
  const rules: string[] = [];
  for (const node of root.nodes) {
    if (node.type === "comment") continue;
    if (node.type !== "atrule" || node.name !== "layer") {
      if (node.type === "atrule" && node.name === "property") continue;
      if (node.toString().includes(".shimmer")) continue;
      rules.push(node.toString());
    } else if (node.params !== "properties")
      for (const rule of node.nodes ?? []) rules.push(rule.toString());
  }
  const css = `${LAYERS}\n\n@layer orz.tokens {\n${rules.join("\n\n")}\n}\n`;
  assertPlain(css, "theme.css");
  return css;
}

/** The contract tokens a compiled tokens.css leaves off `:root`, as the build reports them. */
export function missingTokens(
  css: string,
  tokens: Iterable<string> = themeTokens(),
): string[] {
  const declared = new Set<string>();
  postcss.parse(css).walkRules((rule) => {
    if (!rule.selectors.includes(":root")) return;
    rule.walkDecls(/^--/, (decl) => {
      declared.add(decl.prop);
    });
  });
  return [...tokens]
    .filter((name) => !declared.has(name))
    .map(
      (name) =>
        `dist/css/tokens.css: ${name} is a contract token and is not declared on :root`,
    );
}

/** Tailwind's reset, compiled from the installed Tailwind's own, in `base`, in the library's faces. */
const preflight = () =>
  plain(
    [
      '@import "tailwindcss/theme.css" theme(reference inline);',
      '@reference "./theme.css";',
      '@import "tailwindcss/preflight.css" layer(base);',
    ].join("\n"),
  );

/** A root of the library's own, and everything in it. */
const OWN =
  ":where([data-orz-theme-root][data-theme], [data-orz-theme-root][data-theme] *)";

/** What an element draws beside itself, for the rule in embed.css that hands each back. */
const DRAWN_BESIDE = [
  "::before",
  "::after",
  "::marker",
  "::placeholder",
  "::selection",
  "::file-selector-button",
];

/** A rule's selectors from the reset, for a root of the library's own alone, at no weight. */
function inOwnRoot(selectors: readonly string[]): string[] {
  // The elements each pseudo-element is drawn beside, and those the rule draws themselves under "".
  const beside = new Map<string, string[]>();
  for (const selector of selectors) {
    if (/^(html|:host)$/.test(selector)) continue;
    const [, element = "", pseudo = ""] =
      /^(.*?)(::[\w-]+|:(?:before|after))?$/.exec(selector) ?? [];
    beside.set(pseudo, [...(beside.get(pseudo) ?? []), element || "*"]);
  }
  return [
    ...(selectors.includes("html")
      ? [":where([data-orz-theme-root][data-theme])"]
      : []),
    ...[...beside].map(([pseudo, elements]) =>
      elements.includes("*")
        ? `${OWN}${pseudo}`
        : `:where(${elements.join(", ")})${OWN}${pseudo}`,
    ),
  ];
}

/**
 * embed.css, for a surface on someone else's page, beside theme.css or tokens.css. A rule of the
 * host's in no layer (what Tailwind 3 compiles to, Bootstrap's) beats every one in a layer, and so
 * every look: `button { padding: 0 }` takes the padding of each Button. So the file holds one rule in
 * no layer as well, which hands every property back to the layers: over a rule by tag, `*` or a
 * pseudo-class of no weight, and under any by a class, the surface's own and what CodeMirror and
 * sonner write among them.
 *
 * What it hands back to is the reset every look is drawn on, which a surface has no other of:
 * Tailwind's, for the elements of a root of the library's own alone. It stands in `orz.tokens`, where
 * theme.css and tokens.css stand, and each of its rules weighs nothing, so theirs win whichever file
 * loads first.
 */
export async function embedCss(): Promise<string> {
  const reset = await preflight();
  reset.walkAtRules("layer", (layer) => {
    layer.params = "orz.tokens";
  });
  reset.walkRules((rule) => {
    rule.selectors = inOwnRoot(rule.selectors);
  });
  const each = ["", ...DRAWN_BESIDE].map(
    (pseudo) => `html body ${OWN}:not(orz-none)${pseudo}`,
  );
  const css = [
    LAYERS,
    "",
    reset.toString().trim(),
    "",
    `${each.join(",\n")} {\n  all: revert-layer;\n}`,
    "",
  ].join("\n");
  assertPlain(css, "preflight.css");
  return css;
}

/**
 * page.css: the layer order the Vite plugin injects, tokens.css, Tailwind's reset, which every
 * look counts on and a page without Tailwind has no other of, and tailwind.css's rules for the
 * page, each in the layer it is written in. The reset is the installed Tailwind's own, so a page
 * draws alike on either.
 */
export async function pageCss(): Promise<string> {
  const reset = await preflight();
  const rules = await plain(
    [
      '@import "tailwindcss/theme.css" theme(reference inline);',
      '@reference "./theme.css";',
      readFileSync(join(PACKAGE, "tailwind.css"), "utf8").replace(
        '@import "./theme.css";',
        "",
      ),
    ].join("\n"),
  );
  // The values for a browser without @property, which a look that reads one brings.
  rules.walkAtRules("layer", (rule) => {
    if (rule.params === "properties" || rule.nodes === undefined) rule.remove();
  });
  rules.walkComments((comment) => {
    if (comment.text.startsWith("! tailwindcss")) comment.remove();
  });
  const css = [
    layerStatement(),
    '@import "./tokens.css";',
    "",
    reset.toString().trim(),
    "",
    rules.toString().trim(),
    "",
  ].join("\n");
  assertPlain(css, "tailwind.css");
  return css;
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

let animations: Promise<Pick<Compiled, "properties" | "fallbacks">> | undefined;

/**
 * The registrations of tw-animate-css's variables, which theme.css imports and a look only
 * references, so compiling one leaves them out. Unregistered they inherit, and what is animated
 * inside an overlay would move as the overlay does.
 */
function animationProperties() {
  animations ??= (async () => {
    const properties = new Map<string, string>();
    const fallbacks = new Map<string, string>();
    const root = await plain('@import "tw-animate-css";');
    root.walkAtRules("property", (rule) => {
      properties.set(rule.params.trim(), rule.toString());
    });
    root.walkAtRules("layer", (rule) => {
      if (rule.params === "properties")
        rule.walkDecls(/^--tw-/, (decl) => {
          fallbacks.set(decl.prop, decl.value);
        });
    });
    return { properties, fallbacks };
  })();
  return animations;
}

/** The look a file in src/css/ belongs to, `button` for `button.css` and `button.base.css`. */
const lookOfFile = (file: string) => file.replace(/(\.base)?\.css$/, "");

export interface CompiledLooks {
  /** Each file's compiled CSS, by its name in `dir`. */
  compiled: Map<string, Compiled>;
  /** Each look's own tokens, by look, for every look with a base file. */
  tokens: Map<string, Record<string, string>>;
  /** What the base files draw on each part's pseudo-elements. */
  pseudos: Map<string, PartPseudos>;
  /** The parts a look's own file, not its base, has a rule for. */
  drawn: Set<string>;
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
  const animated = await animationProperties();
  for (const [name, rule] of animated.properties)
    if ([...compiled.values()].some(({ css }) => css.includes(name))) {
      properties.set(name, rule);
      const value = animated.fallbacks.get(name);
      if (value !== undefined) fallbacks.set(name, value);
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
  const roots = [...compiled].map(([file, { css }]) => ({
    base: file.endsWith(".base.css"),
    root: postcss.parse(css),
  }));
  const pseudos = basePseudos(
    roots.filter(({ base }) => base).map(({ root }) => root),
  );
  const drawn = new Set(
    roots.flatMap(({ base, root }) => (base ? [] : [...partsDrawn(root)])),
  );
  return {
    compiled,
    tokens: own,
    pseudos,
    drawn,
    problems,
    properties,
    fallbacks,
  };
}

/**
 * What the base files of the package in `dir`, from the repository's root, draw on its parts'
 * pseudo-elements, as its contract.json lists it, compiling only the files that draw one.
 */
export async function shippedPseudos(
  dir: string,
): Promise<Map<string, PartPseudos>> {
  const source = join(ROOT, dir, "src/css");
  const files = readdirSync(source).filter(
    (file) =>
      file.endsWith(".base.css") &&
      /::?(?:before|after)\b/.test(readFileSync(join(source, file), "utf8")),
  );
  const compiled = await Promise.all(
    files.map((file) => compileCss(join(source, file))),
  );
  return basePseudos(compiled.map(({ css }) => postcss.parse(css)));
}

/**
 * The parts `looks` of the package in `dir`, from the repository's root, draw, compiling their
 * files alone: a rule about a part is in its own look's file, so what these leave out of their own
 * parts is what its contract.json marks `undrawn`.
 */
export async function shippedDrawn(
  dir: string,
  looks: readonly string[],
): Promise<Set<string>> {
  const compiled = await Promise.all(
    looks.map((look) => compileCss(join(ROOT, dir, "src/css", `${look}.css`))),
  );
  return new Set(
    compiled.flatMap(({ css }) => [...partsDrawn(postcss.parse(css))]),
  );
}

/** Each `orz-` class a compiled file's selectors name that `contract` does not hold, once each. */
export function strangeNames(
  compiled: Compiled,
  contract: NameContract,
): string[] {
  const strange = new Set<string>();
  // The plugin's own walk, so what an app's build would reject is found in this one.
  const root = postcss.parse(compiled.css);
  for (const { ast } of orzSelectors(root, contract, false)) {
    ast.walkClasses(({ value }) => {
      if (value.startsWith("orz-") && !contract.names.has(value))
        strange.add(value);
    });
  }
  return [...strange];
}

/**
 * The @orz packages a package's own CSS may name parts of beside its own, as package.json lists
 * them: an optional peer only when it is @orz/ui, whose contract the plugin has in every app.
 */
function orzDependencies(manifest: {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
}): string[] {
  const { dependencies, peerDependencies, peerDependenciesMeta } = manifest;
  const peers = Object.keys(peerDependencies ?? {}).filter(
    (name) => name === "@orz/ui" || !peerDependenciesMeta?.[name]?.optional,
  );
  return [...new Set([...Object.keys(dependencies ?? {}), ...peers])]
    .filter((name) => name.startsWith("@orz/"))
    .sort();
}

/**
 * Compiles the looks of the package in `dir`, whose contract is the one of `contracts` its
 * package.json names, and writes its dist/css/ and dist/contract.json. Gives the files written
 * to dist/css/; throws, writing nothing, on any problem, each named by its path from `from`.
 */
export async function buildLooks(
  dir: string,
  contracts: readonly ContractInput[] = CONTRACTS,
  from = ROOT,
): Promise<string[]> {
  const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const contract = contracts.find((each) => each.package === manifest.name);
  if (contract === undefined)
    throw new Error(`${manifest.name} has no contract in scripts/contracts.ts`);
  const source = join(dir, "src/css");
  const looks = await compileLooks(source, new Set(themeTokens()), from);
  const { compiled, problems, properties, fallbacks } = looks;

  const dependencies = orzDependencies(manifest);
  const allowed = contracts.filter(
    (each) => each === contract || dependencies.includes(each.package),
  );
  const names = nameContract(
    new Map(
      allowed
        .flatMap((each) => namesIn(each.CONTRACT))
        .map((name) => [name, shortName(name)]),
    ),
    allowed.map((each) => each.package),
  );
  for (const [file, result] of compiled) {
    for (const name of strangeNames(result, names)) {
      problems.push(
        `${relative(from, join(source, file))}: .${name} is not a part of ${manifest.name}${dependencies.length > 0 ? ` or of a package it depends on (${dependencies.join(", ")})` : ""}`,
      );
    }
  }
  const own = resolve(dir) === resolve(PACKAGE);
  const pages = own
    ? {
        page: await pageCss(),
        tokens: await tokensCss(),
        embed: await embedCss(),
      }
    : null;
  const written: [name: string, css: string][] = [...compiled].map(
    ([file, { css }]) => [relative(from, join(source, file)), css],
  );
  if (pages) {
    problems.push(...missingTokens(pages.tokens));
    written.push(
      ["dist/css/tokens.css", pages.tokens],
      ["dist/css/page.css", pages.page],
      ["dist/css/embed.css", pages.embed],
    );
  }
  for (const [file, css] of written) {
    // page.css alone orders a whole page, and the reset in it is Tailwind's.
    if (file !== "dist/css/page.css")
      for (const name of hostLayers(css))
        problems.push(
          `${file}: @layer ${name} is not one of the library's (${[...ORZ, OVER_LAYER].join(", ")}): on someone else's page it is the host's, and naming it moves it among the host's others`,
        );
    for (const name of strayNames(css).filter(
      (each) => file !== "dist/css/tokens.css" || !RESET_FACES.includes(each),
    ))
      problems.push(
        `${file}: ${name} is neither the library's own, --orz-*, nor of ${Object.values(OTHERS).join(", ")}`,
      );
  }
  if (problems.length > 0) throw new Error(problems.join("\n"));

  const dist = join(dir, "dist/css");
  mkdirSync(dist, { recursive: true });
  for (const [file, result] of compiled) {
    // Each part's base file brings the registrations its look reads: the base stays when a look
    // is turned off, and an app's own skin may read them as well.
    const css = file.endsWith(".base.css")
      ? result.css.replace(LAYERS, `${LAYERS}\n@import "./properties.css";`)
      : result.css;
    writeFileSync(join(dist, file), css);
  }
  const [all, registrations] = BUILT_CSS;
  writeFileSync(
    join(dist, registrations),
    propertiesCss(properties, fallbacks),
  );
  writeFileSync(
    join(dist, all),
    [
      LAYERS,
      ...contract.LOOKS.flatMap((look) => [
        `@import "./${look}.base.css";`,
        `@import "./${look}.css";`,
      ]),
      "",
    ].join("\n"),
  );
  if (pages) {
    const [page, tokenFile, embed] = PAGE_CSS;
    writeFileSync(join(dist, page), pages.page);
    writeFileSync(join(dist, tokenFile), pages.tokens);
    writeFileSync(join(dist, embed), pages.embed);
  }
  const data = contractData(contract, {
    ...looks,
    handedDown: handedDown([{ ...contract, dir: resolve(dir) }], contracts),
  });
  writeFileSync(
    join(dir, "dist/contract.json"),
    `${JSON.stringify(data, null, 2)}\n`,
  );
  return [...compiled.keys(), ...BUILT_CSS, ...(own ? PAGE_CSS : [])];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await buildLooks(resolve(process.argv[2] ?? PACKAGE));
  console.log(
    `dist/css: ${files.map((f) => basename(f)).join(", ")}; dist/contract.json`,
  );
}
