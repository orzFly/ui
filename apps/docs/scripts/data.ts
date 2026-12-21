// What the site's pages restate from the code, worked out from it at build time and handed to
// the pages as virtual modules (plugins.ts), so no page writes it by hand.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCsf } from "storybook/internal/csf-tools";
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
 * page: `cn`, a constant, a type's helper.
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
 * the parts sit inside a portal, behind a hook, or in no export at all.
 * Each is found in its file by one of: the `const` of that name; `slot:` and a `data-slot`,
 * whose element's first class list follows it; or a needle that exactly one string literal
 * holds. A refactor that moves one fails the build here rather than leaving a page with an
 * old number.
 */
const INTERNAL = {
  input: ["css", "input", ["orz-input"]],
  switch: ["css", "switch", ["orz-switch"]],
  checkbox: ["css", "checkbox", ["orz-checkbox"]],
  radioGroup: ["css", "radio-group", ["orz-radio-group"]],
  radioGroupItem: ["css", "radio-group", ["orz-radio-group-item"]],
  selectTrigger: ["select.tsx", "SELECT_TRIGGER"],
  selectItem: ["select.tsx", "slot:select-item"],
  tabsTrigger: ["tabs.tsx", "TAB"],
  dropdownMenuItem: ["dropdown-menu.tsx", "slot:dropdown-menu-item"],
  highlightedInput: ["css", "highlighted-input", ["orz-highlighted-input"]],
  filterBox: [
    "dropdown-menu/filter-box.tsx",
    "touch:h-field-touch touch:text-base",
  ],
  filterRow: ["filter-menu.tsx", "ROW_CLASS"],
  filterCell: ["filter-menu.tsx", "CELL_CLASS"],
  queryOption: ["query-box.tsx", "OPTION"],
  dialogContent: ["dialog.tsx", "slot:dialog-content"],
  dialogOverlay: ["dialog.tsx", "overlayClasses"],
  sheetContent: ["sheet.tsx", "slot:sheet-content"],
  modalPage: ["modal-page.tsx", "slot:modal-page"],
  modalPageScrim: ["modal-page.tsx", "slot:modal-page-scrim"],
  popoverContent: ["popover.tsx", "FLOATING_POPOVER"],
  tooltipContent: ["tooltip.tsx", "slot:tooltip-content"],
  hoverCardContent: ["hover-card.tsx", "slot:hover-card-content"],
  selectContent: ["select.tsx", "FLOATING_SELECT"],
  dropdownMenuContent: ["dropdown-menu.tsx", "FLOATING_MENU"],
  menuSheet: ["menu-sheet/classes.ts", "MENU_SHEET"],
  delayedSkeleton: ["css", "skeleton", ["orz-delayed-skeleton"]],
} as const;

export type InternalClasses = Record<keyof typeof INTERNAL, string>;

/**
 * Where an `INTERNAL` part's classes are read: a component file and a needle in it, as above;
 * `["css", look, classes]`, the classes that draw an element carrying those of a part that has
 * joined the contract (`partClasses`); or `["utility", name]`, a look shared by several parts
 * (`utilityClasses`).
 */
type InternalSource =
  | readonly [file: string, needle: string]
  | readonly ["css", look: string, classes: readonly string[]]
  | readonly ["utility", name: string];

/** A string literal of several words: a class list, not an id or a prop value. */
const CLASS_LIST = /"([^"\n]* [^"\n]*)"/;

function find(source: string, needle: string): string[] {
  const named = new RegExp(
    `^(?:export )?const ${needle} =\\s*"([^"]*)"`,
    "m",
  ).exec(source);
  if (named) return [named[1] ?? ""];
  if (needle.startsWith("slot:")) {
    const at = source.split(`data-slot="${needle.slice(5)}"`);
    if (at.length !== 2) return [];
    const list = CLASS_LIST.exec(at[1] ?? "");
    return list ? [list[1] ?? ""] : [];
  }
  return [...source.matchAll(/"([^"\n]*)"/g)]
    .map(([, text = ""]) => text)
    .filter((text) => text.includes(needle));
}

/** One class string of a component file in `packages/ui/src/components`, found as `INTERNAL`'s are. */
export function classOf(file: string, needle: string): string {
  const found = find(readFileSync(join(UI, file), "utf8"), needle);
  if (found.length !== 1) {
    throw new Error(
      `packages/ui/src/components/${file}: expected one class string for "${needle}", found ${found.length}`,
    );
  }
  return found[0] ?? "";
}

export function internalClasses(): InternalClasses {
  const out: Partial<InternalClasses> = {};
  for (const [key, source] of Object.entries(INTERNAL) as [
    keyof InternalClasses,
    InternalSource,
  ][]) {
    out[key] =
      source[0] === "css"
        ? partClasses(source[1], source[2] as readonly string[])
        : source[0] === "utility"
          ? utilityClasses(source[1])
          : classOf(source[0], source[1] as string);
  }
  return out as InternalClasses;
}

/** A CSS block: its prelude, its own declarations, and the blocks nested in it. */
interface Block {
  prelude: string;
  declarations: [property: string, value: string][];
  children: Block[];
}

/** `css` as nested blocks, comments dropped; enough for the part stylesheets of `@orz/ui`. */
function blocksOf(css: string): Block[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  const level = (): Omit<Block, "prelude"> => {
    const declarations: [string, string][] = [];
    const children: Block[] = [];
    let head = "";
    const declare = () => {
      const statement = head.trim();
      head = "";
      const colon = statement.indexOf(":");
      if (!statement.startsWith("@") && colon > 0) {
        declarations.push([
          statement.slice(0, colon).trim(),
          statement
            .slice(colon + 1)
            .trim()
            .replace(/\s+/g, " "),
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
        return { declarations, children };
      } else head += c;
    }
    return { declarations, children };
  };
  return level().children;
}

const LOOK_CSS = join(UI, "../css");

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
 * Whether one selector, made only of part and modifier classes and `:where()` or `:is()` lists
 * of them, matches an element that carries exactly `classes`. Null for a selector of any other
 * shape (a pseudo-class, an attribute, a combinator), which no class list alone decides.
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
    const list = /^:(?:where|is)\(/.exec(rest);
    if (!list) return null;
    let end = list[0].length;
    for (let depth = 1; depth > 0 && end < rest.length; end++) {
      if (rest[end] === "(") depth++;
      else if (rest[end] === ")") depth--;
    }
    const names = splitTop(rest.slice(list[0].length, end - 1), ",");
    if (!names.every((name) => /^\.[\w-]+$/.test(name))) return null;
    if (!names.some((name) => classes.has(name.slice(1)))) all = false;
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

/**
 * A length declaration of a base file as the step of the utility that writes it: `control-lg`
 * for `h-control-lg`, `4` for `size-4`, `full` for `w-full`, `0` for `min-w-0`.
 */
function lengthUtility(look: string, value: string): string {
  // The token read, its fallback (theme.css's value or its definition) aside.
  const token = /^var\(\s*--spacing-([\w-]+)\s*,.*\)$/s.exec(value)?.[1];
  if (token) return token;
  // No length of its own: what holds the part decides (`w-full`, `min-w-0`).
  if (value === "100%") return "full";
  if (value === "0") return "0";
  // A length on Tailwind's spacing scale, a step a quarter of a rem: `1rem` is `4`.
  const rem = /^(\d*\.?\d+)rem$/.exec(value)?.[1];
  if (rem) return String(Number(rem) * 4);
  throw new Error(
    `packages/ui/src/css/${look}.base.css: a length of no known shape, ${value}`,
  );
}

/** A width a part takes from what it holds rather than as a length. */
const CONTENT_WIDTH = /^(?:auto|fit-content|min-content|max-content)$/;

/**
 * The Tailwind classes that draw an element carrying exactly `classes`, read from the look's CSS
 * (with `within`, only the rules for it inside an element carrying those, `.orz-a .orz-b`),
 * for the readers in sizes.ts, which read Tailwind classes. Of the rules in `css/<look>.css` and
 * `css/<look>.base.css` whose selector is only part and modifier classes, and which match such an
 * element: the look's `@apply` lists, then the base's declarations as the utility each one is
 * (`height: var(--spacing-control-lg, …)` is `h-control-lg`, the touch ones under `touch:`).
 */
export function partClasses(
  look: string,
  classes: readonly string[],
  within?: readonly string[],
): string {
  const carried = new Set(classes);
  const around = within === undefined ? undefined : new Set(within);
  const out: string[] = [];
  const css = readFileSync(join(LOOK_CSS, `${look}.css`), "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
  for (const [, selector = "", list = ""] of css.matchAll(
    /^\s*([^{}@/][^{}]*?)\s*\{\s*@apply ([^;]+);/gm,
  )) {
    if (listMatches(selector.replace(/\s+/g, " "), carried, around))
      out.push(list);
  }
  const base = blocksOf(
    readFileSync(join(LOOK_CSS, `${look}.base.css`), "utf8"),
  );
  const visit = (blocks: Block[], matched: boolean, touch: boolean) => {
    for (const block of blocks) {
      if (block.prelude.startsWith("@layer")) {
        visit(block.children, matched, touch);
        continue;
      }
      // What a pseudo-element draws is not the element's.
      if (/^&::?[\w-]+$/.test(block.prelude)) continue;
      let inTouch = touch;
      let here = matched;
      if (block.prelude === "@variant touch") inTouch = true;
      else if (block.prelude.startsWith("@"))
        throw new Error(
          `packages/ui/src/css/${look}.base.css: an at-rule partClasses cannot read, ${block.prelude}`,
        );
      else here = listMatches(block.prelude, carried, around);
      if (here) {
        const props = new Map(block.declarations);
        const found: string[] = [];
        const height = props.get("height");
        const width = props.get("width");
        // A square only where the width is the height. A width that follows what the part
        // holds (a badge's `fit-content`) is no step, and no class.
        const tall = height === undefined ? null : lengthUtility(look, height);
        const wide =
          width === undefined || CONTENT_WIDTH.test(width)
            ? null
            : lengthUtility(look, width);
        if (tall !== null && tall === wide) found.push(`size-${tall}`);
        else {
          if (tall !== null) found.push(`h-${tall}`);
          if (wide !== null) found.push(`w-${wide}`);
        }
        const least = props.get("min-width");
        if (least !== undefined)
          found.push(`min-w-${lengthUtility(look, least)}`);
        if (props.get("contain") === "layout") found.push("hit-area");
        out.push(...found.map((c) => (inTouch ? `touch:${c}` : c)));
      }
      visit(block.children, here, inTouch);
    }
  };
  visit(base, false, false);
  return out.join(" ");
}

/** The `@apply` list of `@utility <name>` in `packages/ui/src/css/shared/*.css`. */
export function utilityClasses(name: string): string {
  const dir = join(LOOK_CSS, "shared");
  const found = (existsSync(dir) ? readdirSync(dir) : [])
    .filter((file) => file.endsWith(".css"))
    .flatMap((file) => {
      const css = readFileSync(join(dir, file), "utf8");
      const at = new RegExp(`@utility ${name}\\s*\\{\\s*@apply ([^;]+);`).exec(
        css,
      );
      return at ? [at[1] ?? ""] : [];
    });
  if (found.length !== 1)
    throw new Error(
      `packages/ui/src/css/shared: expected one @utility ${name} with an @apply, found ${found.length}`,
    );
  return found[0] ?? "";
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
  /** `--radius`, the default palette's corner, in rem. */
  radius: ["theme.css", /--radius: (\d*\.?\d+)rem;/],
  /** The auto-hiding header settling in or out, in ms. */
  headerSettle: ["styles.css", /transition: top (\d+)ms/],
  /** `revealBlock`'s tint, in s. */
  anchorFlash: ["styles.css", /animation: anchor-flash (\d+(?:\.\d+)?)s/],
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
 * The style tokens a class can name, from theme.css's `@theme static` block, by namespace and
 * name: `spacing.control` is `h-control`'s 32 (px), `text.ui-sm` `text-ui-sm`'s size, and
 * `duration.overlay` `duration-(--duration-overlay)`'s 100 (ms), the values every number a page
 * quotes is. `spacing.touch` is P, the touch
 * spacing; the touch tokens theme.css works out from it in `@theme inline` (`hit-xs`,
 * `field-touch`) are worked out here the same way.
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
   * `zoom-in-(--overlay-zoom)`'s.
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

export function styleTokens(): StyleTokens {
  const theme = readFileSync(join(UI, "../../theme.css"), "utf8");
  const start = theme.indexOf("@theme static {");
  if (start < 0)
    throw new Error("packages/ui/theme.css: no @theme static block");
  const block = theme.slice(start, theme.indexOf("\n}", start));
  const out: StyleTokens = {
    spacing: {},
    text: {},
    leading: {},
    duration: {},
    translate: {},
    zoom: {},
  };
  const declarations = [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)];
  for (const [, name = "", value = ""] of declarations) {
    const zoom = /^([\w-]+)-zoom$/.exec(name)?.[1];
    if (zoom !== undefined) {
      const scale = Number(value.trim());
      if (Number.isNaN(scale)) {
        throw new Error(`packages/ui/theme.css: --${name} is not a number`);
      }
      out.zoom[zoom] = scale;
      continue;
    }
    const [, namespace = "", key = ""] =
      /^(spacing|text|duration|translate)-(.+)$/.exec(name) ?? [];
    if (!namespace || key.endsWith("--line-height")) continue;
    const length = measure(value);
    if (length === null) {
      throw new Error(`packages/ui/theme.css: --${name} is not a length`);
    }
    out[namespace as "spacing" | "text" | "duration" | "translate"][key] =
      length;
  }
  for (const [, name = "", value = ""] of declarations) {
    const key = /^text-(.+)--line-height$/.exec(name)?.[1];
    if (key === undefined) continue;
    const line = measure(value, out.text[key]);
    if (line === null) {
      throw new Error(`packages/ui/theme.css: --${name} is not a length`);
    }
    out.leading[key] = line;
  }
  for (const inline of theme.matchAll(/@theme inline \{([^}]*)\}/g)) {
    const body = (inline[1] ?? "")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\s+/g, " ")
      .replace(/\( /g, "(")
      .replace(/ \)/g, ")");
    for (const [, key = "", value = ""] of body.matchAll(
      /--spacing-([\w-]+): ([^;]+);/g,
    )) {
      out.spacing[key] = derived(key, value.trim(), out.spacing);
    }
  }
  return out;
}

/** A spacing token theme.css derives from others, in one of the two shapes it writes them. */
function derived(
  key: string,
  value: string,
  spacing: Record<string, number>,
): number {
  const token = (name = "") => {
    const found = spacing[name];
    if (found === undefined) {
      throw new Error(
        `packages/ui/theme.css: --spacing-${key} reads no --spacing-${name}`,
      );
    }
    return found;
  };
  const half =
    /^calc\(\(var\(--spacing-([\w-]+)\) - var\(--spacing-([\w-]+)\)\) \/ 2\)$/.exec(
      value,
    );
  if (half) return (token(half[1]) - token(half[2])) / 2;
  const floor = /^max\(var\(--spacing-([\w-]+)\), (\d*\.?\d+)rem\)$/.exec(
    value,
  );
  if (floor) return Math.max(token(floor[1]), Number(floor[2]) * 16);
  throw new Error(
    `packages/ui/theme.css: --spacing-${key}: ${value} is no shape read here`,
  );
}
