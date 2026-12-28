// What the site's pages restate from the code, worked out from it at build time and handed to
// the pages as virtual modules (plugins.ts), so no page writes it by hand.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCsf } from "storybook/internal/csf-tools";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { workspaces } from "../../../scripts/install.ts";
import { sharedImports } from "../src/demos/demo-imports.ts";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const STORIES = join(ROOT, "apps/storybook/src");
export const DEMOS = join(ROOT, "apps/docs/src/demos");
const UI = join(ROOT, "packages/ui/src/components");

export interface PackageSummary {
  name: string;
  description: string;
}

/** Every published package with its package.json description: `@orz/ui` first, then by name. */
export function packageSummaries(): PackageSummary[] {
  return [...workspaces().values()]
    .map(({ manifest }) => {
      if (!manifest.description) {
        throw new Error(`${manifest.name}: package.json has no description`);
      }
      return { name: manifest.name, description: manifest.description };
    })
    .sort((a, b) =>
      a.name === "@orz/ui"
        ? -1
        : b.name === "@orz/ui"
          ? 1
          : a.name.localeCompare(b.name),
    );
}

export interface PackageLooks {
  package: string;
  looks: string[];
}

/** The looks of every package with a contract, as `orz({ unstyled })` takes them: `@orz/ui`'s first, each package's by name. */
export function packageLooks(): PackageLooks[] {
  return CONTRACTS.map((contract) => ({
    package: contract.package,
    looks: [...contract.LOOKS].sort(),
  }));
}

const filesIn = (dir: string, test: (file: string) => boolean) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter(test)
    .map((file) => join(dir, file));

const IMPORT = /^import\s+(type\s+)?\{([^}]*)\}\s+from\s+"([^".][^"]*)";?$/gm;

/** The values a file imports from packages, by specifier; type-only imports left out. */
function packageImports(source: string): { spec: string; names: string[] }[] {
  return [...source.matchAll(IMPORT)].flatMap(
    ([, typeOnly, names = "", spec = ""]) =>
      typeOnly
        ? []
        : [
            {
              spec,
              names: names
                .split(",")
                .map((name) => name.trim())
                .filter((name) => name && !name.startsWith("type "))
                .map((name) => name.split(/\s+as\s+/)[0] ?? name),
            },
          ],
  );
}

/** `@orz/ui-hex/content` is `ui-hex`, the first segment of its Storybook titles. */
const pkgDir = (spec: string) => spec.split("/")[1] ?? "";

export interface StoryPage {
  title: string;
  /** Where the page's main export, its title's last segment, is imported from. */
  spec?: string;
}

export function storyPages(): StoryPage[] {
  return filesIn(STORIES, (file) => file.endsWith(".stories.tsx")).map(
    (file) => {
      const text = readFileSync(file, "utf8");
      const csf = loadCsf(text, { fileName: file, makeTitle: (t) => t });
      const title = csf.parse().meta?.title ?? "";
      const main = title.split("/").at(-1);
      const spec = packageImports(text).find(({ names }) =>
        names.includes(main ?? ""),
      )?.spec;
      return { title, spec };
    },
  );
}

/**
 * The Storybook page that documents an import: the page named after it, else for a
 * renderer (`ansiContent`) its package's `Content` page, else the one page whose main
 * export comes from the same module (`toast` beside `Toaster`, `RefreshFailure` beside
 * `LoadFailure`). A peer's export goes to the page of the module named after the peer
 * (sonner's `toast` to `Toaster`, from `@orz/ui/components/sonner`). Null for what has no
 * page: a constant, a type's helper.
 */
export function pageFor(
  spec: string,
  name: string,
  pages: StoryPage[],
): string | null {
  if (!spec.startsWith("@orz/")) {
    const named = pages.filter((page) => page.spec?.endsWith(`/${spec}`));
    return named.length === 1 ? (named[0]?.title ?? null) : null;
  }
  const pkg = pkgDir(spec);
  const titled = (last: string) =>
    pages.find(
      ({ title }) =>
        title.startsWith(`${pkg}/`) && title.split("/").at(-1) === last,
    )?.title;
  const byName =
    titled(name) ?? (name.endsWith("Content") ? titled("Content") : undefined);
  if (byName) return byName;
  const bySpec = pages.filter((page) => page.spec === spec);
  return bySpec.length === 1 ? (bySpec[0]?.title ?? null) : null;
}

/** `ui` first, as its pages are the ones a visitor looks for, then each package by name. */
const byPackage = (a: string, b: string) => {
  const key = (title: string) =>
    title.startsWith("ui/") ? `0${title}` : `1${title}`;
  return key(a).localeCompare(key(b));
};

/**
 * The Storybook pages each demo uses, by the demo's directory: what its own files import, and
 * what the files they import from beside it in `src/demos/` do.
 */
export function demoApis(pages = storyPages()): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const entries = readdirSync(DEMOS, { withFileTypes: true });
  const shared = Object.fromEntries(
    entries
      .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
      .map((entry) => [
        entry.name,
        readFileSync(join(DEMOS, entry.name), "utf8"),
      ]),
  );
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const titles = new Set<string>();
    const own = filesIn(join(DEMOS, entry.name), (file) =>
      /\.tsx?$/.test(file),
    ).map((file) => readFileSync(file, "utf8"));
    const sources = [
      ...own,
      ...sharedImports(own, shared).map((name) => shared[name] ?? ""),
    ];
    for (const source of sources) {
      for (const { spec, names } of packageImports(source)) {
        for (const name of names) {
          const title = pageFor(spec, name, pages);
          if (title) titles.add(title);
        }
      }
    }
    out[entry.name] = [...titles].sort(byPackage);
  }
  return out;
}

/**
 * The class strings of `@orz/ui`'s components, for the pages that quote the sizes and
 * durations they draw. They are read from the source rather than from a render: most of
 * the parts sit inside a portal, behind a hook, or in no export at all. A refactor that
 * moves one fails the build here rather than leaving a page with an old number.
 */
const INTERNAL = {
  input: ["css", "input", ["orz-input"]],
  switch: ["css", "switch", ["orz-switch"]],
  checkbox: ["css", "checkbox", ["orz-checkbox"]],
  radioGroup: ["css", "radio-group", ["orz-radio-group"]],
  radioGroupItem: ["css", "radio-group", ["orz-radio-group-item"]],
  selectTrigger: [
    "css",
    "select",
    ["orz-select-trigger", "orz-select-trigger--size-default"],
  ],
  selectTriggerSm: [
    "css",
    "select",
    ["orz-select-trigger", "orz-select-trigger--size-sm"],
  ],
  selectItem: ["css", "select", ["orz-select-item"]],
  tabsTrigger: ["css", "tabs", ["orz-tabs-trigger"]],
  dropdownMenuItem: [
    "css",
    "dropdown-menu",
    ["orz-dropdown-menu-item", "orz-dropdown-menu-item--variant-default"],
  ],
  highlightedInput: ["css", "highlighted-input", ["orz-highlighted-input"]],
  filterBox: ["css", "dropdown-menu", ["orz-dropdown-menu-filter-input"]],
  filterOption: ["css", "filter-menu", ["orz-filter-menu-row"]],
  queryOption: ["css", "query-box", ["orz-query-box-option"]],
  dialogContent: ["css", "dialog", ["orz-dialog-content"]],
  dialogOverlay: ["css", "dialog", ["orz-dialog-overlay"]],
  // Every side at once: each comes in from its own edge, and they have to come the one
  // distance (sizes.ts, `slide`).
  sheetContent: [
    "css",
    "sheet",
    [
      "orz-sheet-content",
      "orz-sheet-content--side-top",
      "orz-sheet-content--side-right",
      "orz-sheet-content--side-bottom",
      "orz-sheet-content--side-left",
    ],
  ],
  modalPage: ["css", "modal-page", ["orz-modal-page"]],
  modalPageScrim: ["css", "modal-page", ["orz-modal-page-scrim"]],
  popoverContent: ["css", "popover", ["orz-popover-content"]],
  tooltipContent: ["css", "tooltip", ["orz-tooltip-content"]],
  hoverCardContent: ["css", "hover-card", ["orz-hover-card-content"]],
  // Placed by the popper, as a list on a phone always is: aligned to the item, the list opens
  // over the field and plays no motion.
  selectContent: [
    "css",
    "select",
    ["orz-select-content", "orz-select-content--position-popper"],
  ],
  dropdownMenuContent: ["css", "dropdown-menu", ["orz-dropdown-menu-content"]],
  menuSheet: ["utility", "menu-sheet"],
  delayedSkeleton: ["css", "skeleton", ["orz-delayed-skeleton"]],
} as const;

export type InternalClasses = Record<keyof typeof INTERNAL, string>;

/**
 * Where an `INTERNAL` part's classes are read: `["css", look, classes]`, the classes that draw an
 * element carrying those of a part (`partClasses`); or `["utility", name]`, a look shared by
 * several parts (`utilityClasses`).
 */
type InternalSource =
  | readonly ["css", look: string, classes: readonly string[]]
  | readonly ["utility", name: string];

export function internalClasses(): InternalClasses {
  const out: Partial<InternalClasses> = {};
  for (const [key, source] of Object.entries(INTERNAL) as [
    keyof InternalClasses,
    InternalSource,
  ][]) {
    out[key] =
      source[0] === "css"
        ? partClasses(source[1], source[2])
        : utilityClasses(source[1]);
  }
  return out as InternalClasses;
}

/** A CSS block: its prelude, its own declarations and `@apply` lists, and the blocks nested in it. */
interface Block {
  prelude: string;
  declarations: [property: string, value: string][];
  applies: string[];
  children: Block[];
}

/** `css` as nested blocks, comments dropped; enough for the part stylesheets of `@orz/ui`. */
function blocksOf(css: string): Block[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  const level = (): Omit<Block, "prelude"> => {
    const declarations: [string, string][] = [];
    const applies: string[] = [];
    const children: Block[] = [];
    let head = "";
    const declare = () => {
      const statement = head.trim().replace(/\s+/g, " ");
      head = "";
      const colon = statement.indexOf(":");
      if (statement.startsWith("@apply "))
        applies.push(statement.slice("@apply ".length));
      else if (!statement.startsWith("@") && colon > 0) {
        declarations.push([
          statement.slice(0, colon).trim(),
          statement.slice(colon + 1).trim(),
        ]);
      }
    };
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === "(") {
        // A value's or a selector's parentheses hold commas, colons and semicolons of their own.
        for (let depth = 0; i < text.length; i++) {
          head += text[i];
          if (text[i] === "(") depth++;
          else if (text[i] === ")" && --depth === 0) break;
        }
      } else if (c === ";") declare();
      else if (c === "{") {
        const prelude = head.trim().replace(/\s+/g, " ");
        head = "";
        i++;
        children.push({ prelude, ...level() });
      } else if (c === "}") {
        declare();
        return { declarations, applies, children };
      } else head += c;
    }
    return { declarations, applies, children };
  };
  return level().children;
}

const LOOK_CSS = join(UI, "../css");
/** What `sharedUtilities` has read, by name. */
const SHARED = new Map<string, string[]>();

/** A selector's top-level parts split at `separator`, outside parentheses and brackets. */
function splitTop(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/**
 * The scope of what an overlay draws only floating, not as a phone's sheet: the one surface is
 * both (`data-form="sheet"`), and the sizes and motion the pages quote are the floating form's.
 */
const FLOATING =
  /^:not\(\s*\[\s*data-form\s*=\s*(?:"sheet"|'sheet'|sheet)\s*\]\s*\)/;

/**
 * Whether one selector, made only of part and modifier classes, `:where()` or `:is()` lists of
 * them and the floating form's scope, matches an element that carries exactly `classes` and is
 * no sheet. Null for a selector of any other shape (a pseudo-class, an attribute, a combinator),
 * which no class list alone decides.
 */
function matchesClasses(
  selector: string,
  classes: ReadonlySet<string>,
): boolean | null {
  let rest = selector.trim();
  let all = true;
  while (rest !== "") {
    const one = /^\.([\w-]+)/.exec(rest);
    if (one) {
      if (!classes.has(one[1] ?? "")) all = false;
      rest = rest.slice(one[0].length);
      continue;
    }
    const floating = FLOATING.exec(rest);
    if (floating) {
      rest = rest.slice(floating[0].length);
      continue;
    }
    const list = /^:(?:where|is)\(/.exec(rest);
    if (!list) return null;
    let end = list[0].length;
    for (let depth = 1; depth > 0 && end < rest.length; end++) {
      if (rest[end] === "(") depth++;
      else if (rest[end] === ")") depth--;
    }
    const names = splitTop(rest.slice(list[0].length, end - 1), ",");
    const scope = (name: string) => FLOATING.exec(name)?.[0] === name;
    if (!names.every((name) => /^\.[\w-]+$/.test(name) || scope(name)))
      return null;
    if (!names.some((name) => scope(name) || classes.has(name.slice(1))))
      all = false;
    rest = rest.slice(end).trim();
  }
  return all;
}

/**
 * Whether any selector of a list matches as `matchesClasses` reads it: alone, on an element that
 * carries `classes`, or, given `within`, as the descendant of an element that carries those, two
 * compounds apart by a space. False for another shape.
 */
const listMatches = (
  prelude: string,
  classes: ReadonlySet<string>,
  within?: ReadonlySet<string>,
) =>
  splitTop(prelude, ",").some((one) => {
    const compounds = splitTop(one, " ");
    if (within === undefined)
      return compounds.length === 1 && matchesClasses(one, classes) === true;
    return (
      compounds.length === 2 &&
      matchesClasses(compounds[0] ?? "", within) === true &&
      matchesClasses(compounds[1] ?? "", classes) === true
    );
  });

/** A length a part takes from what it holds rather than as a length: no step, and no class. */
const CONTENT_LENGTH = /^(?:auto|fit-content|min-content|max-content)$/;

/** A length a variable, a sum or a unit off the spacing scale gives: an arbitrary value. */
const ARBITRARY_LENGTH =
  /^(?:var|calc|min|max|clamp)\(.*\)$|^\d*\.?\d+(?:%|px|d?v[hw])$/s;

/**
 * A length declaration of a base file as the step of the utility that writes it: `control-lg`
 * for `h-control-lg`, `4` for `size-4`, `full` for `w-full`, `0` for `min-w-0`; a length no step
 * names (`var(--orz-dropdown-menu-width)`, `75%`) as an arbitrary value, which sizes.ts reads only
 * as whole pixels and otherwise refuses for a height. Null for a length the content decides.
 */
function lengthUtility(look: string, value: string): string | null {
  if (CONTENT_LENGTH.test(value)) return null;
  // The token read, its fallback (theme.css's value or its definition) aside; a look's own token
  // (`--orz-spacing-row-head`, table.base.css) is read with none.
  const token = /^var\(\s*--orz-spacing-([\w-]+)\s*(?:,.*)?\)$/s.exec(
    value,
  )?.[1];
  if (token) return token;
  // No length of its own: what holds the part decides (`w-full`, `min-w-0`).
  if (value === "100%") return "full";
  if (value === "0") return "0";
  // A length on Tailwind's spacing scale, a step a quarter of a rem: `1rem` is `4`.
  const rem = /^(\d*\.?\d+)rem$/.exec(value)?.[1];
  if (rem) return String(Number(rem) * 4);
  if (ARBITRARY_LENGTH.test(value)) return `[${value.replace(/\s+/g, "_")}]`;
  throw new Error(
    `packages/ui/src/css/${look}.base.css: a length of no known shape, ${value}`,
  );
}

/** What a matched base rule's declarations draw, as the utilities that write them. */
function baseUtilities(look: string, block: Block): string[] {
  const props = new Map(block.declarations);
  const found: string[] = [];
  const length = (property: string) => {
    const value = props.get(property);
    return value === undefined ? null : lengthUtility(look, value);
  };
  const tall = length("height");
  const wide = length("width");
  // A square only where the width is the height.
  if (tall !== null && tall === wide) found.push(`size-${tall}`);
  else {
    if (tall !== null) found.push(`h-${tall}`);
    if (wide !== null) found.push(`w-${wide}`);
  }
  const leastWide = length("min-width");
  if (leastWide !== null) found.push(`min-w-${leastWide}`);
  const leastTall = length("min-height");
  if (leastTall !== null) found.push(`min-h-${leastTall}`);
  if (props.get("contain") === "layout") found.push("hit-area");
  return found;
}

/**
 * The Tailwind classes that draw an element carrying exactly `classes`, read from the look's CSS
 * (with `within`, only the rules for it inside an element carrying those, `.orz-a .orz-b`),
 * for the readers in sizes.ts, which read Tailwind classes. Of the rules in `css/<look>.css` and
 * `css/<look>.base.css` whose selector is only part and modifier classes, and which match such an
 * element as it floats (not as a phone's sheet, `:not([data-form="sheet"])`): the look's `@apply`
 * lists, a look it shares (`css/shared/`) with what that applies after its name, then the base's declarations as the utility each one is (`height: var(--orz-spacing-control-lg,
 * …)` is `h-control-lg`). A rule nested as `&…` matches where its parent does and its own classes
 * hold; one under `@variant <name>` gives its classes as `<name>:…`, so `touch:` for the touch
 * sizes. A rule that matches under any other at-rule, which no variant names, throws: the reader
 * could not say when it holds.
 */
export function partClasses(
  look: string,
  classes: readonly string[],
  within?: readonly string[],
): string {
  const carried = new Set(classes);
  const around = within === undefined ? undefined : new Set(within);
  const read = (file: string, drawn: (block: Block) => string[]): string[] => {
    const out: string[] = [];
    const visit = (
      blocks: Block[],
      matched: boolean,
      variants: string,
      unread: string | null,
    ) => {
      for (const block of blocks) {
        const { prelude } = block;
        let here = matched;
        let under = variants;
        let condition = unread;
        // What a look writes over an app's utilities colours what stands inside a part.
        if (prelude === "@layer orz-over") continue;
        if (prelude.startsWith("@layer")) {
          // A layer holds rules, whatever it is named.
        } else if (prelude.startsWith("@variant "))
          under = `${variants}${prelude.slice("@variant ".length).trim()}:`;
        else if (prelude.startsWith("@")) condition = prelude;
        // What a pseudo-element draws is not the element's.
        else if (/^&::?[\w-]+$/.test(prelude)) continue;
        else if (prelude.startsWith("&"))
          here =
            matched &&
            splitTop(prelude, ",").some(
              (one) =>
                one.startsWith("&") &&
                matchesClasses(one.slice(1), carried) === true,
            );
        else here = listMatches(prelude, carried, around);
        const found = here ? drawn(block) : [];
        if (found.length > 0 && condition !== null)
          throw new Error(
            `packages/ui/src/css/${file}: a rule partClasses cannot read under ${condition}`,
          );
        out.push(...found.map((utility) => `${under}${utility}`));
        visit(block.children, here, under, condition);
      }
    };
    visit(
      blocksOf(readFileSync(join(LOOK_CSS, file), "utf8")),
      false,
      "",
      null,
    );
    return out;
  };
  return [
    ...read(`${look}.css`, (block) =>
      block.applies.flatMap((list) =>
        list.split(" ").flatMap((word) => {
          const [shared] = sharedUtilities(word);
          return shared === undefined ? word : [word, ...shared.split(" ")];
        }),
      ),
    ),
    ...read(`${look}.base.css`, (block) => baseUtilities(look, block)),
  ].join(" ");
}

/**
 * The `@apply` lists of `@utility <name>` in `packages/ui/src/css/shared/*.css`, a look several
 * parts share (`menu-sheet`), in their order.
 */
export function utilityClasses(name: string): string {
  const found = sharedUtilities(name);
  if (found.length !== 1)
    throw new Error(
      `packages/ui/src/css/shared: expected one @utility ${name} with an @apply, found ${found.length}`,
    );
  return found[0] ?? "";
}

/** What each `@utility` of `css/shared/` named `name` applies, but for one that applies nothing. */
function sharedUtilities(name: string): string[] {
  let shared = SHARED.get(name);
  if (shared === undefined) {
    const dir = join(LOOK_CSS, "shared");
    shared = (existsSync(dir) ? readdirSync(dir) : [])
      .filter((file) => file.endsWith(".css"))
      .flatMap((file) =>
        blocksOf(readFileSync(join(dir, file), "utf8")).filter(
          (block) =>
            block.prelude === `@utility ${name}` && block.applies.length > 0,
        ),
      )
      .map((block) => block.applies.join(" "));
    SHARED.set(name, shared);
  }
  return shared;
}

/**
 * The classes that draw a default `Button` at each size: `partClasses` for the button's class,
 * its `default` look and the size, each size its base file names.
 */
export function buttonClasses(): Record<string, string> {
  const sizes = [
    ...new Set(
      [
        ...readFileSync(join(LOOK_CSS, "button.base.css"), "utf8").matchAll(
          /orz-button--size-([\w-]+)/g,
        ),
      ].map((m) => m[1] ?? ""),
    ),
  ];
  return Object.fromEntries(
    sizes.map((size) => [
      size,
      partClasses("button", [
        "orz-button",
        "orz-button--variant-default",
        `orz-button--size-${size}`,
      ]),
    ]),
  );
}

/** Lengths `@orz/ui`'s stylesheets set that no class carries, each the one match of its pattern. */
const LENGTHS = {
  /** `--orz-radius`, the default palette's corner, in rem. */
  radius: ["theme.css", /--orz-radius: (\d*\.?\d+)rem;/],
  /** The auto-hiding header settling in or out, in ms. */
  headerSettle: ["tailwind.css", /transition: top (\d+)ms/],
  /** How far a block held down sinks, in px. */
  pressSink: ["theme.css", /--orz-translate-press: (\d+)px/],
  /** How fast it does, in ms. */
  pressTime: ["theme.css", /--orz-duration-press: (\d+)ms/],
  /** The page fading over to another theme, in ms. */
  themeFade: ["src/theme/fade.ts", /const FADE_MS = (\d+);/],
  /** `revealBlock`'s tint, in s. */
  anchorFlash: ["tailwind.css", /animation: anchor-flash (\d+(?:\.\d+)?)s/],
  /** tw-animate-css's `animate-in` and `animate-out` without a `duration-*`, in s. */
  animateDefault: [
    "node_modules/tw-animate-css/dist/tw-animate.css",
    /enter var\(--tw-animation-duration,var\(--tw-duration,(\d*\.?\d+)s\)\)/,
  ],
} as const;

export type CssLengths = Record<keyof typeof LENGTHS, number>;

export function cssLengths(): CssLengths {
  const out: Partial<CssLengths> = {};
  for (const [key, [file, pattern]] of Object.entries(LENGTHS)) {
    const found = pattern.exec(readFileSync(join(UI, "../..", file), "utf8"));
    if (!found?.[1]) {
      throw new Error(`packages/ui/${file}: no match for ${pattern}`);
    }
    out[key as keyof CssLengths] = Number(found[1]);
  }
  return out as CssLengths;
}

/**
 * The style tokens a class can name, as theme.css declares them (`--orz-spacing-control`), by
 * namespace and name: `spacing.control` is `h-control`'s 32 (px), `text.ui-sm` `text-ui-sm`'s size,
 * and `duration.overlay` `duration-(--orz-duration-overlay)`'s 100 (ms), the values every number a
 * page quotes is. `spacing.touch` is P, the touch spacing; the touch tokens theme.css works out
 * from it (`hit-xs`, `field-touch`) are worked out here the same way. A look's own token, declared
 * in its base file rather than theme.css as nothing but that look reads it (`spacing.row-head`, a
 * table's header row), is read with them, as a part's classes name it as they name theme.css's
 * (`h-row-head`).
 */
export interface StyleTokens {
  spacing: Record<string, number>;
  text: Record<string, number>;
  /** A text token's own line height in px, where it sets one. */
  leading: Record<string, number>;
  duration: Record<string, number>;
  /** How far a part slides in, in px: `translate.sheet` is `slide-in-from-left-sheet`'s. */
  translate: Record<string, number>;
  /**
   * The scale a part zooms in from, by the token's name less `-zoom`: `zoom.overlay` is
   * `zoom-in-(--orz-overlay-zoom)`'s.
   */
  zoom: Record<string, number>;
}

/** A token's value in px or ms; null for one that is no plain length, such as a radius's calc(). */
function measure(value: string, size?: number): number | null {
  const found = /^(-?\d*\.?\d+)(rem|px|ms|s)?$/.exec(value.trim());
  if (!found) return null;
  const number = Number(found[1]);
  switch (found[2]) {
    case "rem":
      return number * 16;
    case "s":
      return number * 1000;
    case undefined:
      // CSS writes a zero length without a unit; a bare line height is a multiple of the font size.
      if (number === 0) return 0;
      return size === undefined ? null : number * size;
    default:
      return number;
  }
}

/** A token's declaration: the file, the name less its `--orz-`, and the value. */
type Declared = [file: string, name: string, value: string];

/**
 * The tokens the rules on `:root` and each theme root declare (packages/ui/scripts/build-css.ts,
 * `OWN_TOKENS`) in the `@layer orz.tokens` blocks of a stylesheet of `@orz/ui`'s.
 */
const tokensIn = (file: string): Declared[] =>
  blocksOf(readFileSync(join(UI, "../..", file), "utf8"))
    .filter((block) => block.prelude === "@layer orz.tokens")
    .flatMap((block) => block.children)
    .filter(
      (rule) =>
        rule.prelude === ":root, [data-orz-theme-root]:where([data-theme])",
    )
    .flatMap((rule) => rule.declarations)
    .filter(([property]) => property.startsWith("--orz-"))
    .map(([property, value]) => [
      `packages/ui/${file}`,
      property.slice("--orz-".length),
      value,
    ]);

/** The looks' own tokens, from their base files. */
function lookTokens(): Declared[] {
  return readdirSync(LOOK_CSS)
    .filter((file) => file.endsWith(".base.css"))
    .sort()
    .flatMap((file) => tokensIn(`src/css/${file}`));
}

export function styleTokens(): StyleTokens {
  const out: StyleTokens = {
    spacing: {},
    text: {},
    leading: {},
    duration: {},
    translate: {},
    zoom: {},
  };
  const declarations = [...tokensIn("theme.css"), ...lookTokens()];
  // Those worked out from others, once every plain one is read.
  const later: Declared[] = [];
  for (const [file, name, value] of declarations) {
    const zoom = /^([\w-]+)-zoom$/.exec(name)?.[1];
    if (zoom !== undefined) {
      const scale = Number(value.trim());
      if (Number.isNaN(scale)) {
        throw new Error(`${file}: --orz-${name} is not a number`);
      }
      out.zoom[zoom] = scale;
      continue;
    }
    const [, namespace = "", key = ""] =
      /^(spacing|text|duration|translate)-(.+)$/.exec(name) ?? [];
    if (!namespace || key.endsWith("--line-height")) continue;
    const length = measure(value);
    if (length === null) {
      if (namespace === "spacing") {
        later.push([file, key, value]);
        continue;
      }
      throw new Error(`${file}: --orz-${name} is not a length`);
    }
    out[namespace as "spacing" | "text" | "duration" | "translate"][key] =
      length;
  }
  for (const [file, name, value] of declarations) {
    const key = /^text-(.+)--line-height$/.exec(name)?.[1];
    if (key === undefined) continue;
    const line = measure(value, out.text[key]);
    if (line === null) {
      throw new Error(`${file}: --orz-${name} is not a length`);
    }
    out.leading[key] = line;
  }
  for (const [file, key, value] of later)
    out.spacing[key] = derived(file, key, value, out.spacing);
  return out;
}

/** A spacing token theme.css derives from others, in one of the two shapes it writes them. */
function derived(
  file: string,
  key: string,
  value: string,
  spacing: Record<string, number>,
): number {
  const token = (name = "") => {
    const found = spacing[name];
    if (found === undefined) {
      throw new Error(
        `${file}: --orz-spacing-${key} reads no --orz-spacing-${name}`,
      );
    }
    return found;
  };
  const half =
    /^calc\( ?\(var\(--orz-spacing-([\w-]+)\) - var\(--orz-spacing-([\w-]+)\)\) \/ 2 ?\)$/.exec(
      value,
    );
  if (half) return (token(half[1]) - token(half[2])) / 2;
  const floor = /^max\(var\(--orz-spacing-([\w-]+)\), (\d*\.?\d+)rem\)$/.exec(
    value,
  );
  if (floor) return Math.max(token(floor[1]), Number(floor[2]) * 16);
  throw new Error(
    `${file}: --orz-spacing-${key}: ${value} is no shape read here`,
  );
}
