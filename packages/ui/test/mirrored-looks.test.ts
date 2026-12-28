import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { LOOK_FILES, ROOT } from "./compile-looks.ts";
import { compiledFile, partCascaded } from "./part-css.ts";

// A look is drawn the other way round in a layout read from the right: what is before a row's words
// is at the right there and what follows them at the left. So it names a start and an end, never a
// left or a right, and turns what those cannot under `from-right:`. Every look is held to it, and
// what does mean a side of the screen is listed here, with why.

const SOURCE = "in source text and data, read from the left on any page";

/** Rules that do mean a side: in every file, or in one, by what the selector holds. */
const SIDED: [file: string, held: string, why: string][] = [
  ["*", "[data-side=", "the side Radix has placed a surface on"],
  ["*", "--side-", "the side of the window the app put a sheet on"],
  ["board.base.css", ".orz-board-ghost", "moved from the window's left"],
  ["tree.base.css", ".orz-tree-drag-image", "off the window's top"],
  [
    "color-picker.base.css",
    ".orz-color-picker-area-thumb",
    "on a map of colours, placed from its left",
  ],
  [
    "attachment-viewer.base.css",
    "[data-maximized]",
    "takes back the `left` a Dialog stands in the middle by",
  ],
  [
    "zoom-canvas.base.css",
    ".orz-zoom-canvas-picture",
    "moved from the canvas's top left corner",
  ],
  [
    "media-compare.base.css",
    ".orz-compare-image",
    "moved from the canvas's top left corner",
  ],
  [
    "media-compare.base.css",
    ".orz-compare-layer--side-",
    "either side of the cut, counted from the left as the pointer is",
  ],
  [
    "media-compare.base.css",
    ".orz-compare-swipe-handle",
    "at the cut, counted from the left as the pointer is",
  ],
  [
    "media-compare.css",
    ".orz-compare-crosshair",
    "a cross, drawn round the pointer's place",
  ],
  [
    "media-player.css",
    ".orz-media-player-start-icon",
    "a play mark, which points right on any page",
  ],
  [
    "asciinema-player.css",
    ".orz-asciinema-player-play-icon",
    "a play mark, which points right on any page",
  ],
  ["json-view.css", ".orz-json-view-chevron", SOURCE],
  [
    "fence-frame.css",
    ".orz-fence-tools",
    "over code, which is read from the left on any page: at the end of its lines",
  ],
  ["markdown.css", ".orz-markdown-frontmatter td", SOURCE],
];

/** What a side is set to that is the same from either: the middle, and a phone's own edges. */
const EITHER =
  /^-?50%$|^calc\(calc\(1 \/ 2 \* 100%\) \* -1\)$|safe-area-inset|--orz-rib-shade/;

const SIDE =
  /^(?:left|right|(?:scroll-)?(?:padding|margin)-(?:left|right)|border-(?:left|right)(?:-\w+)?|border-(?:top|bottom)-(?:left|right)-radius)$/;
const FOUR =
  /^(?:(?:scroll-)?(?:padding|margin)|inset|border-(?:width|style|color))$/;
const MOVE = /^(?:translate|--tw-(?:enter-|exit-)?translate-x)$/;

/** The variant as compiled, and as markdown.css has it for a rule that names a tag, at no weight. */
const FROM_RIGHT =
  /:is\(\[dir="?rtl"?\], \[dir="?rtl"?\] \*\):not\(:where\([^()]*\)\)|:where\(:is\(\[dir="?rtl"?\], \[dir="?rtl"?\] \*\):not\([^()]*\)\)/;

/** A selector without the variant, on each of those it lists. */
const plain = (selector: string) =>
  selector.replace(new RegExp(FROM_RIGHT, "g"), "");

const swapped = (side: string) =>
  side.replace(/left|right/, (at) => (at === "left" ? "right" : "left"));

/** A value's parts, a function's own spaces left alone. */
function pieces(value: string): string[] {
  const found = [""];
  let depth = 0;
  for (const c of value) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === " " && depth === 0) found.push("");
    else found[found.length - 1] += c;
  }
  return found;
}

/** Whether a declaration draws its left other than its right. */
function hasSide({ prop, value, parent }: postcss.Declaration): boolean {
  if (EITHER.test(value)) return false;
  if (SIDE.test(prop))
    return !(parent as postcss.Rule).nodes.some(
      (other) =>
        other.type === "decl" &&
        other.prop === swapped(prop) &&
        other.value === value,
    );
  if (prop === "text-align" || prop === "float" || prop === "clear")
    return /left|right/.test(value);
  const parts = pieces(value);
  if (FOUR.test(prop)) return parts.length === 4 && parts[1] !== parts[3];
  if (prop === "clip-path") {
    const cut = pieces(value.match(/^inset\((.*)\)$/)?.[1] ?? "");
    return cut.length === 4 && cut[1] !== cut[3];
  }
  if (prop === "border-radius") {
    const [tl, tr = tl, br = tl, bl = tr] = parts;
    return !value.includes("/") && (tl !== tr || bl !== br);
  }
  if (MOVE.test(prop)) {
    const x = parts[0] as string;
    return !(EITHER.test(x) || /^var\(--tw-|^-?0[a-z%]*$|^none$/.test(x));
  }
  return (
    /gradient\(/.test(value) && /to (?:left|right)|\b(?:90|270)deg/.test(value)
  );
}

/** Whether a rule under `from-right:` takes the declaration back, or turns the whole part. */
function turned(file: postcss.Root, { prop, parent }: postcss.Declaration) {
  const { selector } = parent as postcss.Rule;
  let found = false;
  file.walkRules(FROM_RIGHT, (rule) => {
    if (!plain(rule.selector).endsWith(selector)) return;
    rule.walkDecls((decl) => {
      if ([prop, swapped(prop), "scale"].includes(decl.prop)) found = true;
      if (decl.prop.startsWith(`${prop}-`)) found = true;
    });
  });
  return found;
}

/** The declarations of a file that name a side, or move to one, and are not turned. */
function sided(name: string): [selector: string, found: string][] {
  const file = postcss.parse(compiledFile(name));
  const found: [string, string][] = [];
  file.walkDecls((decl) => {
    if (decl.parent?.type !== "rule") return;
    const { selector } = decl.parent as postcss.Rule;
    if (/^(?:from|to|\d+%)$/.test(selector) || FROM_RIGHT.test(selector))
      return;
    if (hasSide(decl) && !turned(file, decl))
      found.push([selector, `${selector} { ${decl.prop}: ${decl.value} }`]);
  });
  return found;
}

const meant = (name: string, selector: string) =>
  SIDED.filter(
    ([file, held]) =>
      (file === "*" || file === name) && selector.includes(held),
  );

/** Whether a rule under `from-right:` reaches the innermost of `dirs`, each inside the one before. */
function reached(...dirs: string[]): boolean {
  let inner: HTMLElement = document.body;
  for (const dir of dirs) {
    const el = document.createElement("div");
    if (dir) el.dir = dir;
    inner.append(el);
    inner = el;
  }
  const icon = document.createElement("i");
  icon.className = "orz-menu-sheet-back-icon";
  inner.append(icon);
  const turned = partCascaded(icon, "rotate") === "180deg";
  document.body.replaceChildren();
  return turned;
}

describe("from-right:", () => {
  it.each([
    [[], false],
    [["rtl"], true],
    [["rtl", ""], true],
    [["ltr", "rtl"], true],
    [["rtl", "ltr"], false],
    [["rtl", "ltr", ""], false],
  ])("under %j is %s", (dirs, turned) => {
    expect(reached(...(dirs as string[]))).toBe(turned);
  });

  // Vite's build aims before Chrome 120 unless told, and writes `:dir(rtl)` as a list of `:lang()`,
  // which `dir="rtl"` alone never matches: the rule held in development and in no app (UI-710).
  it("is how every look asks, never :dir()", () => {
    const asking = CONTRACTS.flatMap(({ dir }) => {
      const from = join(ROOT, dir, "src/css");
      return readdirSync(from, { recursive: true, encoding: "utf8" })
        .filter((file) => file.endsWith(".css"))
        .filter((file) =>
          /:dir\(/.test(
            readFileSync(join(from, file), "utf8").replace(
              /\/\*[\s\S]*?\*\//g,
              "",
            ),
          ),
        );
    });
    expect(asking).toEqual([]);
  });
});

describe("a look drawn the other way round from the right", () => {
  const files = LOOK_FILES.map(({ file }) => file);
  it.each(files)("names no left or right in %s", (file) => {
    expect(
      sided(file)
        .filter(([selector]) => meant(file, selector).length === 0)
        .map(([, found]) => found),
    ).toEqual([]);
  });

  it("has an entry in the list for nothing that is not there", () => {
    const used = new Set(
      files.flatMap((file) =>
        sided(file).flatMap(([selector]) => meant(file, selector)),
      ),
    );
    expect(SIDED.filter((entry) => !used.has(entry))).toEqual([]);
  });
});

/** Every source file of the packages. */
const SOURCES = CONTRACTS.flatMap(({ dir }) => {
  const from = join(ROOT, dir, "src");
  return readdirSync(from, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => ({
      file: `${dir.replace("packages/", "")}/${file}`,
      text: readFileSync(join(from, file), "utf8"),
    }));
});

// What a component writes in a style of its own is held to the same: a nav's indent was a
// `paddingLeft` (UI-720).
describe("a style written in a component", () => {
  /** The files that write a side, each into another library's rules for source text. */
  const SIDES = [
    "ui-code/code-block.tsx",
    "ui-code/diff-css.ts",
    "ui-codemirror/components/code-editor.tsx",
    "ui-codemirror/lib/code-hang.ts",
  ];

  it("names no left or right", () => {
    const written =
      /\b(?:padding|margin|border)(?:-?left|-?right)(?:-?\w+)?\s*:|\btext-?align"?\s*:\s*"?(?:left|right)/i;
    expect(
      SOURCES.filter(({ text }) => written.test(text)).map(({ file }) => file),
    ).toEqual(SIDES);
  });
});

// An icon that points along the line points the other way from the right.
describe("an icon that points to a side", () => {
  /** By file and icon, in order: the class it is turned by, or why it is not. */
  const POINTING: [file: string, icon: string, by: string][] = [
    [
      "ui/components/breadcrumb.tsx",
      "ChevronRight",
      ".orz-breadcrumb-menu-icon",
    ],
    [
      "ui/components/breadcrumb.tsx",
      "ChevronRight",
      ".orz-breadcrumb-separator-icon",
    ],
    [
      "ui/components/dropdown-menu.tsx",
      "ChevronRight",
      ".orz-dropdown-menu-sub-trigger-icon",
    ],
    [
      "ui/components/filter-menu.tsx",
      "ChevronRight",
      ".orz-filter-menu-submenu-trigger > svg",
    ],
    [
      "ui/components/filter-menu.tsx",
      "ChevronRight",
      ".orz-filter-menu-submenu-trigger > svg",
    ],
    [
      "ui/components/menu-sheet/title-bar.tsx",
      "ChevronLeft",
      ".orz-menu-sheet-back-icon",
    ],
    [
      "ui/components/sticky-title.tsx",
      "ChevronRight",
      ".orz-sticky-title-section-icon",
    ],
    [
      "ui/components/theme-editor/token-list.tsx",
      "ChevronRight",
      ".orz-theme-editor-group-chevron",
    ],
    [
      "ui/components/toolbar/search.tsx",
      "ArrowLeft",
      ".orz-toolbar-search-back-icon",
    ],
    ["ui/components/tree.tsx", "ChevronRight", ".orz-tree-chevron"],
    ["ui-code/patch-view.tsx", "ChevronRight", SOURCE],
    [
      "ui-content/attachment/list.tsx",
      "ChevronRight",
      ".orz-attachment-list-chevron",
    ],
    [
      "ui-content/attachment/viewer.tsx",
      "ChevronLeft",
      ".orz-attachment-viewer-pages-icon",
    ],
    [
      "ui-content/attachment/viewer.tsx",
      "ChevronRight",
      ".orz-attachment-viewer-pages-icon",
    ],
    ["ui-json/json-row.tsx", "ChevronRight", SOURCE],
  ];

  it("is in the list", () => {
    const used = SOURCES.flatMap(({ file, text }) =>
      [
        ...text
          .replace(/^import[\s\S]*?from "[^"]*";$/gm, "")
          .matchAll(
            /\b((?:Chevrons?|Arrow|Move|Panel|Corner)(?:Up|Down)?(?:Left|Right)|ArrowUpRight|Undo\d?|Redo\d?|Reply|Forward|Log(?:In|Out)|Send)Icon\b/g,
          ),
      ].map(([, icon]) => `${file} ${icon}`),
    );
    expect(used.sort()).toEqual(
      POINTING.map(([file, icon]) => `${file} ${icon}`).sort(),
    );
  });

  it.each(
    [...new Set(POINTING.map(([, , by]) => by))].filter((by) => by !== SOURCE),
  )("is turned: %s", (by) => {
    const turns = LOOK_FILES.some(({ file }) => {
      let found = false;
      postcss.parse(compiledFile(file)).walkRules(FROM_RIGHT, (rule) => {
        if (plain(rule.selector).endsWith(by))
          rule.walkDecls("rotate", ({ value }) => {
            if (value === "180deg") found = true;
          });
      });
      return found;
    });
    expect(turns).toBe(true);
  });
});
