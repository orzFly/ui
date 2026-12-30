// Sentences that name what the code knows, where the reason around the names is the point and
// the names stay prose: each is held to the code here rather than generated.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { builtinThemes } from "@orz/themes";
import { autoTagColor, Badge, TAG_COLORS } from "@orz/ui/components/badge";
import { SegmentedControlCount } from "@orz/ui/components/segmented-control";
import { Toaster } from "@orz/ui/components/sonner";
import { formatTimestampRange } from "@orz/ui/components/timestamp";
import { ToolbarCount } from "@orz/ui/components/toolbar";
import { createThemeStore, ThemeProvider } from "@orz/ui/theme";
import { ANSI_PREVIEW_MAX_BYTES } from "@orz/ui-ansi";
import { CAST_MAX_BYTES } from "@orz/ui-asciinema";
import { LARGE_DIFF_LINES } from "@orz/ui-code";
import {
  LONG_TEXT_BYTES,
  TEXT_PREVIEW_HARD_MAX_BYTES,
  TEXT_PREVIEW_MAX_BYTES,
} from "@orz/ui-content";
import { HEX_PREVIEW_MAX_BYTES } from "@orz/ui-hex/content";
import { MARKDOWN_RENDER_MAX_CHARS } from "@orz/ui-markdown";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  CONTRACT,
  NAMES,
  type OrzClass,
} from "../../../packages/ui/src/contract.ts";
import { shortName } from "../../../packages/ui/src/names/hash.ts";
import { layerStatement } from "../../../packages/ui/src/vite/index.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { workspaces } from "../../../scripts/install.ts";
import { partClasses, utilityClasses } from "../scripts/data.ts";
import { SKILL_PATH } from "../scripts/llms.ts";
import { ms } from "../src/sizes.ts";

const read = (path: string) =>
  readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

/** The backticked names, and React, in the one sentence of `text` that matches `pattern`. */
function named(text: string, pattern: RegExp): string[] {
  const sentences = text
    .split(/\n\s*\n/)
    .flatMap((paragraph) => paragraph.replace(/\n/g, " ").split(/(?<=\.)\s/))
    .filter((sentence) => pattern.test(sentence));
  expect(sentences, String(pattern)).toHaveLength(1);
  const sentence = (sentences[0] ?? "").split(pattern)[0] ?? "";
  return [
    ...[...sentence.matchAll(/`([^`]+)`/g)].map(([, name = ""]) => name),
    ...(/\bReact\b/.test(sentence) ? ["React"] : []),
  ].sort();
}

/** A stylesheet without its comments, which speak of what its rules leave out. */
const rulesOnly = (path: string) => read(path).replace(/\/\*[\s\S]*?\*\//g, "");

const ui = workspaces().get("@orz/ui")?.manifest;
const peers = Object.keys(ui?.peerDependencies ?? {})
  .filter((peer) => !ui?.peerDependenciesMeta?.[peer]?.optional)
  .map((peer) => (peer === "react" || peer === "react-dom" ? "React" : peer));
const orzDependencies = Object.keys(ui?.dependencies ?? {}).filter((name) =>
  name.startsWith("@orz/"),
);

describe.each([
  ["packages/ui/README.md", / are dependencies of /],
  ["apps/docs/src/content/start.mdx", / are `@orz\/ui`'s own dependencies/],
])("%s", (path, dependencies) => {
  const text = read(path);

  it("names @orz/ui's required peers", () => {
    expect(named(text, / are peer dependencies/)).toEqual(
      [...new Set(peers)].sort(),
    );
  });

  it("names @orz/ui's @orz/ dependencies", () => {
    expect(named(text, dependencies)).toEqual(orzDependencies.sort());
  });

  it("names the skill where @orz/ui packs it, beside its docs/", () => {
    const skill = `node_modules/${ui?.name}/${SKILL_PATH}`;
    const paths = [...text.matchAll(/node_modules\/\S+?\/SKILL\.md/g)];
    expect(paths.length).toBeGreaterThan(0);
    for (const [path] of paths) expect(path).toBe(skill);
    expect(text).toContain("`docs/`");
    expect(ui?.files).toEqual(expect.arrayContaining(["docs", "skills"]));
    // How TanStack Intent finds a package's skills.
    expect(ui?.keywords).toContain("tanstack-intent");
  });
});

describe("typography", () => {
  it("draws DialogTitle and SheetTitle as the scale's title, CardTitle as a module's name", () => {
    for (const [look, part] of [
      ["dialog", "dialog-title"],
      ["sheet", "sheet-title"],
    ]) {
      expect(partClasses(look, [`orz-${part}`]).split(" "), part).toEqual(
        expect.arrayContaining(["font-heading", "text-title", "font-semibold"]),
      );
    }
    expect(partClasses("card", ["orz-card-title"]).split(" ")).toEqual(
      expect.arrayContaining(["font-heading", "text-ui", "font-semibold"]),
    );
    expect(
      read(
        "apps/docs/src/content/guidelines/foundations/typography.mdx",
      ).replace(/\s+/g, " "),
    ).toContain(
      "`DialogTitle` and `SheetTitle` are `font-heading text-title font-semibold`, a `CardTitle` is a module's name in its header, `font-heading text-ui font-semibold`, a `Badge` is `text-ui-xs`, a `dot` the size of the words it is set among, and a count after a label is a part drawn as the scale says: `NavListCount` and `TreeCount` at a row's end, `SegmentedControlCount` and `ToolbarCount` in a segment or a command, those two in the label's own colour once it is pressed.",
    );
  });

  it("draws every count after a label as the scale's count row, the pressed ones in the label's colour", () => {
    const row = ["text-ui-sm", "text-muted-foreground", "tabular-nums"];
    // NavListCount and TreeCount draw a row's count (css/shared/rows.css), not the toolbar's:
    // a row has no pressed state.
    expect(utilityClasses("row-count").split(" ")).toEqual(
      expect.arrayContaining(row),
    );
    for (const [look, part] of [
      ["nav-list", "nav-list-count"],
      ["tree", "tree-count"],
    ] as const)
      expect(partClasses(look, [`orz-${part}`]).split(" "), part).toContain(
        "row-count",
      );
    // Both draw the shared count (css/shared/toolbar.css).
    expect(utilityClasses("toolbar-count").split(" ")).toEqual(
      expect.arrayContaining([...row, "in-aria-pressed:text-[inherit]"]),
    );
    for (const [look, part, Count] of [
      ["segmented-control", "segmented-control-count", SegmentedControlCount],
      ["toolbar", "toolbar-count", ToolbarCount],
    ] as const) {
      expect(partClasses(look, [`orz-${part}`]).split(" "), part).toContain(
        "toolbar-count",
      );
      const html = renderToString(createElement(Count, null, 3));
      expect(/class="([^"]*)"/.exec(html)?.[1]?.split(" "), part).toContain(
        `orz-${part}`,
      );
    }
  });

  it("sets a figure in the prose scale's third heading, semibold and in tabular figures", () => {
    const value = partClasses(
      "description-list",
      ["orz-description-list-value"],
      ["orz-description-list", "orz-description-list--variant-figures"],
    ).split(" ");
    expect(value).toEqual(
      expect.arrayContaining([
        "text-heading-3",
        "font-semibold",
        "tabular-nums",
      ]),
    );
    expect(
      read(
        "apps/docs/src/content/guidelines/foundations/typography.mdx",
      ).replace(/\s+/g, " "),
    ).toContain(
      'A figure read at a glance, a `DescriptionList` with `variant="figures"`, steps out of the UI scale into the prose scale\'s `text-heading-3`, semibold and in tabular figures,',
    );
  });

  it("sets a Badge in text-ui-xs, a dot at the size of the words around it", () => {
    expect(
      partClasses("badge", ["orz-badge", "orz-badge--variant-default"]).split(
        " ",
      ),
    ).toContain("text-ui-xs");
    // A dot's own size comes after the badge's, which it stands in for.
    const dot = partClasses("badge", [
      "orz-badge",
      "orz-badge--variant-dot",
    ]).split(" ");
    expect(dot.lastIndexOf("text-[length:inherit]")).toBeGreaterThan(
      dot.lastIndexOf("text-ui-xs"),
    );
    const html = renderToString(createElement(Badge, { variant: "dot" }, "a"));
    expect(/class="([^"]*)"/.exec(html)?.[1]?.split(" ")).toContain(
      "orz-badge--variant-dot",
    );
  });
});

describe("color", () => {
  it("names the tag colour autoTagColor never picks", () => {
    const text = read("apps/docs/src/content/guidelines/foundations/color.mdx");
    const picked = new Set(
      Array.from({ length: 2000 }, (_, i) => autoTagColor(`tag ${i}`)),
    );
    const never = TAG_COLORS.filter((color) => !picked.has(color));
    expect(never.length).toBeGreaterThan(0);
    expect(named(text, /, which is left for a tag/)).toEqual(
      ["autoTagColor", ...never].sort(),
    );
  });
});

describe("fonts", () => {
  const require = createRequire(import.meta.url);
  const titled = (script: string) =>
    `${script.charAt(0).toUpperCase()}${script.slice(1)}`;
  /** The subsets a stylesheet's rules are named for, in the comment before each. */
  const subsets = (css: string, pattern: RegExp) =>
    [...readFileSync(css, "utf8").matchAll(pattern)].map(
      ([, subset = ""]) => subset,
    );
  /** A subset's script: an `-ext` one counted as its script. */
  const script = (subset: string) => titled(subset.replace(/-ext$/, ""));
  const FONTS = "packages/ui/fonts";
  const atkinson = subsets(
    new URL(
      `../../../${FONTS}/atkinson-hyperlegible-next-ui.css`,
      import.meta.url,
    ).pathname,
    /\/\* atkinson-hyperlegible-next-ui-([a-z-]+)-(?:normal|italic) \*\//g,
  );
  const noto = subsets(
    require.resolve("@fontsource-variable/noto-sans/wght.css"),
    /\/\* noto-sans-([a-z-]+)-wght-normal \*\//g,
  );
  const openmono = subsets(
    new URL(`../../../${FONTS}/openmono.css`, import.meta.url).pathname,
    /\/\* openmono-([a-z-]+)-\d+-(?:normal|italic) \*\//g,
  );
  const listed = (text = "") => text.split(/, | and /).sort();

  it("draws Latin in Atkinson alone, its three files all Latin", () => {
    expect([...new Set(atkinson)].sort()).toEqual([
      "latin",
      "latin-ext",
      "rare",
    ]);
  });

  it.each([
    "packages/ui/README.md",
    "apps/docs/src/content/start.mdx",
    "apps/docs/src/content/guidelines/foundations/typography.mdx",
  ])("%s names the scripts fonts.css covers", (path) => {
    const [, sans, fallback, mono] =
      read(path)
        .replace(/\s+/g, " ")
        .match(
          /loads Atkinson Hyperlegible Next for ([^;.]+?), Noto Sans for ([^;.]+?), and OpenMono for monospace ([^;.]+?)\./,
        ) ?? [];
    const own = ["Latin"];
    // OpenMono's symbol files (arrows, box, …) are no script.
    const scripts = (names: string[]) =>
      [...new Set(names.filter((n) => noto.includes(n)).map(script))].sort();
    expect([listed(sans), listed(fallback), listed(mono)]).toEqual([
      own,
      scripts(noto).filter((s) => !own.includes(s)),
      scripts(openmono),
    ]);
  });

  it("gives the Typography page the size Atkinson is drawn at", () => {
    const css = read(`${FONTS}/atkinson-hyperlegible-next-ui.css`);
    const sizes = new Set(
      [...css.matchAll(/size-adjust: ([\d.]+%);/g)].map(([, size]) => size),
    );
    expect(sizes.size).toBe(1);
    expect(
      read(
        "apps/docs/src/content/guidelines/foundations/typography.mdx",
      ).replace(/\s+/g, " "),
    ).toContain(`It is set at ${[...sizes][0]},`);
  });
});

describe("useOverlayScrollbars", () => {
  it("is named in the README with the theme it applies", () => {
    const [, applied] =
      read("packages/ui/src/hooks/use-overlay-scrollbars.ts").match(
        /theme: "([\w-]+)"/,
      ) ?? [];
    expect(applied).toBeDefined();
    const named = [
      ...read("packages/ui/README.md").matchAll(/os-theme-[\w-]+/g),
    ].map(([name]) => name);
    expect(named.length).toBeGreaterThan(0);
    expect(new Set(named)).toEqual(new Set([applied]));
  });
});

describe("the toasts", () => {
  // sonner's default, which the Toaster keeps, and names in its region's label.
  const html = renderToString(
    createElement(
      ThemeProvider,
      {
        store: createThemeStore({ storageKey: "facts", themes: builtinThemes }),
      },
      createElement(Toaster),
    ),
  );
  const label = /aria-label="Notifications ([^"]+)"/.exec(html)?.[1] ?? "";

  it.each([
    "apps/docs/src/content/guidelines/content/accessibility.mdx",
    "apps/docs/src/content/guidelines/patterns/feedback.mdx",
    "apps/docs/src/content/guidelines/patterns/destructive-actions.mdx",
  ])("%s names the hotkey the Toaster answers to", (path) => {
    expect(label.toLowerCase()).toBe("alt+t");
    expect(read(path)).toContain("Alt+T");
  });
});

describe("motion", () => {
  it("times the arriving jobs as their example draws them", () => {
    const rows = [
      ...read("apps/docs/src/examples/motion/arriving-jobs.tsx").matchAll(
        /"([^"]*\banimate-in\b[^"]*)"/g,
      ),
    ].map(([, text = ""]) => text);
    expect(rows).toHaveLength(1);
    const row = rows[0] ?? "";
    expect(row).toMatch(/(?:^|\s)fade-in(?:\s|$)/);
    expect(row).toMatch(/(?:^|\s)slide-in-from-top-\d+(?:\s|$)/);
    expect(
      read("apps/docs/src/content/guidelines/foundations/motion.mdx").replace(
        /\s+/g,
        " ",
      ),
    ).toContain(`fades and drops in from just above in ${ms(row)}ms`);
  });
});

describe("blocks", () => {
  it("names the commands every block shares as @orz/ui-content draws them", () => {
    // ContentName is the block's name rather than a command, and the page
    // names it in a sentence of its own.
    const parts = [
      ...read(
        "packages/ui-content/src/attachment/content-commands.tsx",
      ).matchAll(/^export function (Content\w+)/gm),
    ]
      .map(([, name = ""]) => name)
      .filter((name) => name !== "ContentName");
    expect(parts.length).toBeGreaterThan(0);
    expect(
      named(
        read("apps/docs/src/content/guidelines/patterns/long-content.mdx"),
        /, each with its icon,/,
      ),
    ).toEqual(parts.sort());
  });
});

describe("dates and times", () => {
  it("quotes an hour's range as TimestampRange writes it", () => {
    const text = read("apps/docs/src/content/guidelines/content/writing.mdx");
    const quoted = text
      .replace(/\s+/g, " ")
      .match(/an hour on one day reads "([^"]+)"/)?.[1];
    expect(quoted).toBeDefined();
    const written = formatTimestampRange(
      "2026-11-27T18:00:00Z",
      "2026-11-27T19:00:00Z",
      "datetime",
      { locale: "en-US", timeZone: "UTC", now: "2026-11-27T12:00:00Z" },
    );
    expect(written).toBe(quoted);
  });
});

describe("overlays in another window", () => {
  const text = read("apps/docs/src/content/guidelines/patterns/overlays.mdx");
  const dir = "packages/ui/src/components/";
  // Each of @orz/ui's components, and whether it hands a `container` to the
  // portal it opens in, before its theme root's (`usePortalContainer`). A
  // `*Portal` part is that portal, which passes on whatever it is given.
  const takesContainer = new Map<string, boolean>();
  /** Those that ask for their theme root's container themselves. */
  const readsContext = new Set<string>();
  for (const file of readdirSync(new URL(`../../../${dir}`, import.meta.url), {
    recursive: true,
    encoding: "utf8",
  })) {
    if (!file.endsWith(".tsx")) continue;
    const parts = read(`${dir}${file}`).split(
      /^(?:export )?function (\w+)\s*[<(]/m,
    );
    for (let i = 1; i < parts.length; i += 2) {
      if (parts[i + 1]?.includes("usePortalContainer()"))
        readsContext.add(parts[i] ?? "");
      takesContainer.set(
        parts[i] ?? "",
        !(parts[i] ?? "").endsWith("Portal") &&
          /\bcontainer=\{container(?: \?\? fallback)?\}/.test(
            parts[i + 1] ?? "",
          ),
      );
    }
  }

  it("names every overlay that takes another window's container", () => {
    expect(named(text, / takes that window's `document\.body`/)).toEqual(
      [...takesContainer]
        .filter(([, takes]) => takes)
        .map(([name]) => name)
        .sort(),
    );
  });

  it("names as opening there by the context alone overlays that take none", () => {
    const context = named(text, / has no `container`/);
    expect(context.length).toBeGreaterThan(0);
    for (const name of context) {
      expect(takesContainer.get(name), name).toBe(false);
      expect(readsContext.has(name), name).toBe(true);
    }
  });

  it("names as main-window only overlays that read neither", () => {
    const only = named(text, /, opens only in the main window/);
    expect(only.length).toBeGreaterThan(0);
    for (const name of only) {
      expect(takesContainer.get(name), name).toBe(false);
      expect(readsContext.has(name), name).toBe(false);
    }
  });
});

describe("package READMEs", () => {
  const readmes = [...workspaces().values()].map(
    ({ dir, manifest }) =>
      [manifest.name, readFileSync(join(dir, "README.md"), "utf8")] as const,
  );
  const limits: Record<string, number> = {
    ANSI_PREVIEW_MAX_BYTES,
    LONG_TEXT_BYTES,
    CAST_MAX_BYTES,
    HEX_PREVIEW_MAX_BYTES,
    LARGE_DIFF_LINES,
    MARKDOWN_RENDER_MAX_CHARS,
    TEXT_PREVIEW_HARD_MAX_BYTES,
    TEXT_PREVIEW_MAX_BYTES,
  };
  // A constant in backticks or in a code block, then what it is: "is 16 MiB", "(2,000)",
  // ", 1 MiB" after a default, "// 10 MiB" in a code block.
  const NAMED =
    /\b([A-Z][A-Z\d]*(?:_[A-Z\d]+)+)`?(?: is |, | \(| \/\/ )(\d+(?:,\d{3})*(?: ?KiB| ?MiB|K)?)\b/g;
  const UNITS: Record<string, number> = {
    "": 1,
    K: 1024,
    KiB: 1024,
    MiB: 1024 ** 2,
  };
  /** A README's "2,000", "1 MiB" or "128K" as the number it stands for. */
  const amount = (written: string) => {
    const [, digits, unit = ""] =
      /^(\d+(?:,\d{3})*) ?(K|KiB|MiB)?$/.exec(written) ?? [];
    expect(digits, written).toBeDefined();
    return Number(digits?.replace(/,/g, "")) * (UNITS[unit] ?? Number.NaN);
  };
  /** The groups of the one match of `pattern` in `text`, its whitespace folded. */
  const captured = (text: string, pattern: RegExp) => {
    const matches = [
      ...text.replace(/\s+/g, " ").matchAll(new RegExp(pattern, "g")),
    ];
    expect(matches, String(pattern)).toHaveLength(1);
    return matches[0]?.slice(1) ?? [];
  };
  /** A number its package keeps to itself, read from the file that declares it (NaN if gone). */
  const unexported = (path: string, name: string) =>
    Number(
      new RegExp(`\\bconst ${name} = (\\d+(?:\\.\\d+)?);`).exec(
        read(path),
      )?.[1],
    );

  it.each(readmes)(
    "%s writes each limit it names as the code holds it",
    (_, text) => {
      for (const [, name = "", written = ""] of text
        .replace(/\s+/g, " ")
        .matchAll(NAMED)) {
        // A limit named for the first time goes in `limits`, so it is held too.
        expect(Object.keys(limits), name).toContain(name);
        expect(amount(written), name).toBe(limits[name]);
      }
    },
  );

  it("finds every limit it holds named in a README", () => {
    const named = new Set(
      readmes.flatMap(([, text]) =>
        [...text.replace(/\s+/g, " ").matchAll(NAMED)].map(([, name]) => name),
      ),
    );
    expect([...named].sort()).toEqual(Object.keys(limits).sort());
  });

  it.each([
    [
      "packages/ui-code/README.md",
      /Text over (\d+ MiB), declared or found once loaded, is drawn plain/,
      TEXT_PREVIEW_MAX_BYTES,
    ],
    [
      "packages/ui-code/README.md",
      /a patch up to (\d+ MiB) is never asked about/,
      TEXT_PREVIEW_HARD_MAX_BYTES,
    ],
    [
      "packages/ui-code/README.md",
      /stops looking past (\d,\d{3}) lines removed and added/,
      unexported("packages/ui-code/src/edit-path.ts", "MAX_EDITS"),
    ],
    [
      "packages/ui-ansi/README.md",
      /and stops at (\d+ MiB)\./,
      TEXT_PREVIEW_MAX_BYTES,
    ],
    [
      "packages/ui-ansi/README.md",
      /including the (\d+ MiB) cap/,
      ANSI_PREVIEW_MAX_BYTES,
    ],
    [
      "packages/ui-ansi/README.md",
      /dropped once it passes (\d+ KiB)/,
      unexported("packages/ui-ansi/src/parse/tokenizer.ts", "STRING_MAX"),
    ],
    [
      "packages/ui-mermaid/README.md",
      /The width is taken in (\d+)px steps/,
      unexported("packages/ui-mermaid/src/use-diagram.ts", "STEP"),
    ],
    [
      "packages/ui-content/README.md",
      /← → seek (\d+) s/,
      unexported(
        "packages/ui-content/src/attachment/media-player.tsx",
        "SEEK_STEP",
      ),
    ],
  ])("%s writes %s as the code holds it", (path, pattern, held) => {
    expect(captured(read(path), pattern).map(amount)).toEqual([held]);
  });

  it("sizes the charts' bars and cells as the charts do", () => {
    const page = read("apps/docs/src/content/guidelines/patterns/charts.mdx");
    const bars = "packages/ui-chart/src/lib/bar-shape.tsx";
    const heatmap = "packages/ui-chart/src/calendar-heatmap.tsx";
    expect(
      captured(page, /A bar is no wider than (\d+)px/).map(Number),
    ).toEqual([unexported(bars, "BAR_MAX")]);
    expect(captured(page, /leaves (\d+)px between bars/).map(Number)).toEqual([
      unexported(bars, "BAR_GAP"),
    ]);
    expect(
      captured(page, /cells run from ([\d.]+)rem to ([\d.]+)rem/).map(Number),
    ).toEqual([
      unexported(heatmap, "CELL_MIN_REM"),
      unexported(heatmap, "CELL_MAX_REM"),
    ]);
  });

  it("sketches the viewer with the limits it defaults to", () => {
    const product = (written: string) =>
      written.split("*").reduce((total, factor) => total * Number(factor), 1);
    expect(
      captured(
        read("packages/ui-content/README.md"),
        /textPreviewMaxBytes=\{([\d *]+)\} .* textPreviewHardMaxBytes=\{([\d *]+)\}/,
      ).map(product),
    ).toEqual([TEXT_PREVIEW_MAX_BYTES, TEXT_PREVIEW_HARD_MAX_BYTES]);
  });

  it("cuts a long block where the READMEs say", () => {
    const source = read(
      "packages/ui-content/src/attachment/content-collapse.tsx",
    );
    const base = read("packages/ui-content/src/css/content-collapse.base.css");
    const flat = (path: string) => read(path).replace(/\s+/g, " ");
    const body = flat("packages/ui-content/src/css/content-collapse.base.css");
    const card = flat("packages/ui-content/src/css/document-card.base.css");
    const [px = "", vh = ""] = captured(
      base,
      /\.orz-content-collapse-box\[data-cut\] \{ max-height: min\((\d+)px, (\d+)vh\);/,
    );
    expect(captured(source, /const CAP_PX = (\d+);/)).toEqual([px]);
    // "or half the screen"
    expect(vh).toBe("50");
    // "one and a half times the cut"
    expect(
      captured(
        source,
        /return ([\d.]+) \* Math\.min\(CAP_PX, window\.innerHeight \/ 2\)/,
      ),
    ).toEqual(["1.5"]);
    // Unmeasured, a body is as tall as one that is cut, with its bar; so is the wait for one. A
    // view that keeps to the cut by itself waits at the cut alone.
    const cut = `min(${px}px, ${vh}vh)`;
    for (const [row, on] of [
      ["var(--orz-spacing-row, 1.875rem)", ""],
      ["var(--orz-spacing-touch, 36px)", "@variant touch { "],
    ]) {
      expect(body).toContain(`${on}max-height: calc(${cut} + ${row});`);
      expect(card).toContain(`${on}min-height: calc(${cut} + ${row});`);
    }
    expect(card).toContain(`min-height: ${cut};`);
    // "from 4 KB"
    expect(
      read("apps/docs/src/content/guidelines/patterns/long-content.mdx"),
    ).toContain(`from ${LONG_TEXT_BYTES / 1024} KB`);
    // pierre's lines: 20px, with 8px above and below them.
    const lines = (Number(px) - 2 * 8) / 20;
    for (const [path, pattern] of [
      [
        "packages/ui-code/README.md",
        /cuts the content at (\d+) lines \(or half the screen\)/,
      ],
      [
        "packages/ui-content/README.md",
        /the body cuts at (\d+) lines' height \(or half the screen\)/,
      ],
    ] as const) {
      const text = read(path);
      expect(captured(text, pattern), path).toEqual([String(lines)]);
      expect(text.replace(/\s+/g, " "), path).toContain(
        "one and a half times the cut",
      );
    }
  });

  it("caps the code views and the viewer's pane at the heights the READMEs write", () => {
    const [card = ""] = captured(
      read("packages/ui-code/src/css/code-block.base.css"),
      /\.orz-code-block-box--fit-flow \{\s*max-height: (\d+vh);/,
    );
    const patch = read("packages/ui-code/src/css/patch-view.base.css");
    const [flow = ""] = captured(
      patch,
      /\.orz-patch-view--fit-flow \{\s*max-height: (\d+vh);/,
    );
    const [patchPane = ""] = captured(
      patch,
      /\.orz-patch-view--fit-pane \{\s*max-height: calc\((\d+vh) -/,
    );
    const [pane = ""] = captured(
      read("packages/ui-content/src/css/attachment-viewer.base.css"),
      /--orz-attachment-pane-height: max\(\s*4rem,\s*min\(\s*(\d+vh),/,
    );
    expect(patchPane).toBe(pane);
    const code = read("packages/ui-code/README.md");
    expect(captured(code, /to (\d+vh) once the card shows it all/)).toEqual([
      card,
    ]);
    expect(
      captured(
        code,
        /a (\d+vh) scroller, and in the viewer the (\d+vh) pane less its bar/,
      ),
    ).toEqual([flow, pane]);
    expect(
      captured(
        read("packages/ui-content/README.md"),
        /`--orz-attachment-pane-height` \(`(\d+vh)`, or the remaining height when maximized or in a window too short for that\)/,
      ),
    ).toEqual([pane]);
  });

  it("bounds an ANSI view shown whole at the height its README writes", () => {
    const [shown = ""] = captured(
      read("packages/ui-ansi/src/view/ansi-view.tsx"),
      /const SHOWN_HEIGHT = "(\d+vh)";/,
    );
    expect(
      captured(
        read("packages/ui-ansi/README.md"),
        /, (\d+vh) once that is shown whole/,
      ),
    ).toEqual([shown]);
  });
});

describe("the home page", () => {
  /** Each viewer the viewers claim names, as it names it, and the package that draws it. */
  const VIEWERS = {
    "ANSI logs": "@orz/ui-ansi",
    diffs: "@orz/ui-code",
    "terminal recordings": "@orz/ui-asciinema",
    hex: "@orz/ui-hex",
    JSON: "@orz/ui-json",
    mail: "@orz/ui-mail",
    markdown: "@orz/ui-markdown",
  };

  it("names in its viewers claim only viewers that have a package of their own", () => {
    const matches = [
      ...read("apps/docs/src/content/index.mdx").matchAll(
        /<HomeClaim shows="viewers"[^>]*>(.+?) each have a package of their own/g,
      ),
    ];
    expect(matches).toHaveLength(1);
    const names = (matches[0]?.[1] ?? "").split(/, | and /);
    expect(names).toEqual(Object.keys(VIEWERS));
    const published = workspaces();
    for (const pkg of Object.values(VIEWERS)) {
      expect(published.has(pkg), pkg).toBe(true);
    }
  });
});

describe("the contract", () => {
  const OWN_LOOK = "apps/docs/src/content/guidelines/foundations/own-look.mdx";

  it.each(["apps/docs/src/content/start.mdx", OWN_LOOK])(
    "%s writes the layer order the Vite plugin writes",
    (path) => {
      const written = [...read(path).matchAll(/^@layer [^;{\n]+;$/gm)].map(
        ([statement]) => statement,
      );
      expect(written.length).toBeGreaterThan(0);
      for (const statement of written) expect(statement).toBe(layerStatement());
    },
  );

  // A class a selector writes (`.orz-buton` among them), and any name that starts as a part's
  // class does: a part, a modifier, a name a script passes. A condition (`orz-unstyled`) or a
  // pattern (`orz-<part>`) is neither.
  const parts = Object.keys(CONTRACT).join("|");
  const CLASS = new RegExp(
    `(?<![\\w/-])\\.(orz-[\\w-]+)|(?<![\\w-])(orz-(?:${parts})(?:-[\\w-]*)?)(?![\\w<-])`,
    "g",
  );

  it.each([
    OWN_LOOK,
    "packages/ui/README.md",
    "scripts/templates/orz-ui-skill.md",
  ])("%s names only classes the contract holds", (path) => {
    const named = new Set(
      [...read(path).matchAll(CLASS)].map(([, selected, name]) =>
        String(selected ?? name),
      ),
    );
    expect(named.size).toBeGreaterThan(0);
    expect(
      [...named].filter((name) => !NAMES.includes(name as OrzClass)),
    ).toEqual([]);
  });

  // What a skin may draw on: the page tells it to take ::before, as the base files keep ::after. A base
  // that only takes another library's ::before away, as a moving toast's, keeps none (contract.json's
  // `pseudos` counts the same).
  it("names every look whose base file keeps the ::before", () => {
    const keeping = CONTRACTS.flatMap(({ dir }) =>
      readdirSync(new URL(`../../../${dir}/src/css`, import.meta.url))
        .filter((file) => file.endsWith(".base.css"))
        .filter((file) =>
          /::?before\b/.test(
            rulesOnly(`${dir}/src/css/${file}`).replace(
              /[^{}]*::?before\b[^{}]*\{\s*content:\s*none[^{}]*\}/g,
              "",
            ),
          ),
        )
        .map((file) => file.replace(".base.css", "")),
    );
    const after =
      read(OWN_LOOK).replace(/\s+/g, " ").split("keep their `::before`")[1] ??
      "";
    expect(
      [...(after.split(".")[0] ?? "").matchAll(/`([a-z-]+)`/g)].map(
        ([, look]) => look,
      ),
    ).toEqual(keeping.sort());
  });

  // The page's rule for the ground behind a phone's keys: on the part where its base draws it there,
  // and round every part whose look has it come up as a menu's sheet.
  it("fills the ground behind the keys where the base files draw it (UI-785)", () => {
    const rule =
      /```css\n([^`]*data-radix-popper-content-wrapper[^`]*)```/.exec(
        read(OWN_LOOK),
      )?.[1] ?? "";
    const css = (name: string) => rulesOnly(`packages/ui/src/css/${name}.css`);
    const parts = (text: string) =>
      [...text.matchAll(/\.orz-([\w-]+)/g)].map(([, name = ""]) => name);
    const [own = "", wrapper = ""] = rule.split(
      "[data-radix-popper-content-wrapper]",
    );
    expect(parts(own)).toEqual(["sheet-content--side-bottom"]);
    expect(css("sheet.base")).toMatch(
      /\.orz-sheet-content--side-bottom\[data-over-keyboard\] \{[^}]*&[^{]*::after \{[^}]*background-color: var\(--orz-popover/,
    );
    expect(css("menu-sheet.base")).toMatch(
      /\[data-radix-popper-content-wrapper\]:has\([^{]*\)::after \{[^}]*background-color: var\(--orz-popover/,
    );
    const sheets = ["dropdown-menu", "popover", "select"].flatMap((look) =>
      [...css(look).matchAll(/([^{}]*)\{\s*@apply menu-sheet;/g)].flatMap(
        ([, selector = ""]) => parts(selector),
      ),
    );
    expect(parts(wrapper).sort()).toEqual(sheets.sort());
  });

  it("gives the short name a hashed build gives", () => {
    const pairs = [
      ...read(OWN_LOOK)
        .replace(/\s+/g, " ")
        .matchAll(/`(orz-[\w-]+)` is `(\w+)`/g),
    ];
    expect(pairs.length).toBeGreaterThan(0);
    for (const [, name = "", short] of pairs)
      expect(shortName(name)).toBe(short);
  });
});
