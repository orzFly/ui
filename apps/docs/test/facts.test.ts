// Sentences that name what the code knows, where the reason around the names is the point and
// the names stay prose: each is held to the code here rather than generated.
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  builtinThemes,
  defaultStyle,
  raymondStyle,
  themesForStyle,
} from "@orz/themes";
import { autoTagColor, TAG_COLORS } from "@orz/ui/components/badge";
import { Toaster } from "@orz/ui/components/sonner";
import { formatTimestampRange } from "@orz/ui/components/timestamp";
import { createThemeStore, ThemeProvider, useStyle } from "@orz/ui/theme";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { workspaces } from "../../../scripts/install.ts";
import { classOf } from "../scripts/data.ts";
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
    for (const [file, slot] of [
      ["dialog.tsx", "dialog-title"],
      ["sheet.tsx", "sheet-title"],
    ]) {
      expect(classOf(file, `slot:${slot}`).split(" "), slot).toEqual(
        expect.arrayContaining(["font-heading", "text-title", "font-medium"]),
      );
    }
    expect(classOf("card.tsx", "slot:card-title").split(" ")).toEqual(
      expect.arrayContaining(["font-heading", "text-ui-sm", "font-semibold"]),
    );
    expect(
      read(
        "apps/docs/src/content/guidelines/foundations/typography.mdx",
      ).replace(/\s+/g, " "),
    ).toContain(
      "`DialogTitle` and `SheetTitle` are `font-heading text-title font-medium`, a `CardTitle` is a module's name in its ruled header, `font-heading text-ui-sm font-semibold`, and a `Badge` is `text-ui-xs`.",
    );
  });

  it("sets a Badge in text-ui-xs", () => {
    expect(classOf("badge.tsx", "group/badge").split(" ")).toContain(
      "text-ui-xs",
    );
  });
});

describe("styles", () => {
  const text = read("apps/docs/src/content/guidelines/foundations/styles.mdx");
  const themes = builtinThemes;

  it("names the style options as createThemeStore takes them", () => {
    expect(named(text, / style alone, and the menu has no Style row/)).toEqual([
      "createThemeStore({ styles, defaultStyle })",
      "defaultStyle",
      "styles",
    ]);
    const bevel = { id: "bevel", label: "Bevel" };
    const offered = createThemeStore({
      storageKey: "facts",
      themes,
      styles: [defaultStyle, bevel],
      defaultStyle: "bevel",
    });
    expect(offered.getStyle()).toBe("bevel");
    expect(
      createThemeStore({ storageKey: "facts", themes }).getStyles(),
    ).toEqual([defaultStyle]);
  });

  it("names how to offer raymond", () => {
    expect(named(text, / whose built-in themes\s+include its own/)).toEqual([
      "@orz/themes",
      "@orz/ui",
      "@orz/ui/styles.css",
      "@orz/ui/styles/raymond.css",
      "raymondStyle",
    ]);
    expect(raymondStyle.id).toBe("raymond");
    expect(themesForStyle(builtinThemes, raymondStyle.id)).not.toEqual([]);
    expect(
      Object.keys(workspaces().get("@orz/ui")?.manifest.exports ?? {}),
    ).toContain("./styles/*.css");
    expect(
      readFileSync(
        new URL("../../../packages/ui/styles/raymond.css", import.meta.url),
      ),
    ).toBeTruthy();
  });

  it("names the calls that switch the style", () => {
    expect(named(text, / switches it\./)).toEqual([
      "ThemeMenu",
      "setStyle",
      "useStyle()",
    ]);
    expect(
      createThemeStore({ storageKey: "facts", themes }).setStyle,
    ).toBeTypeOf("function");
    expect(useStyle).toBeTypeOf("function");
  });
});

describe("color", () => {
  it("names colours raymond's palettes add as tokens of raymondStyle", () => {
    const text = read("apps/docs/src/content/guidelines/foundations/color.mdx");
    const sentence = text
      .replace(/\s+/g, " ")
      .match(/raymond draws its bevels from [^.]*\./)?.[0];
    const tokens = [...(sentence ?? "").matchAll(/`([^`]+)`/g)].map(
      ([, name = ""]) => name,
    );
    expect(tokens.length).toBeGreaterThan(0);
    expect(raymondStyle.tokens).toEqual(expect.arrayContaining(tokens));
  });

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
  /** The scripts a face's wght.css covers, an `-ext` subset counted as its script. */
  const scripts = (face: string) =>
    new Set(
      [
        ...readFileSync(
          require.resolve(`@fontsource-variable/${face}/wght.css`),
          "utf8",
        ).matchAll(
          new RegExp(`/\\* ${face}-([a-z]+)(?:-ext)?-wght-normal`, "g"),
        ),
      ].map(
        ([, script = ""]) =>
          `${script.charAt(0).toUpperCase()}${script.slice(1)}`,
      ),
    );
  const listed = (text = "") => text.split(/, | and /).sort();
  const sans = scripts("noto-sans");
  const mono = scripts("noto-sans-mono");
  const both = [...sans].filter((script) => mono.has(script)).sort();
  const sansOnly = [...sans].filter((script) => !mono.has(script)).sort();

  it("covers no script in the mono face that the sans face lacks", () => {
    expect(sans.size).toBeGreaterThan(0);
    expect([...mono].filter((script) => !sans.has(script))).toEqual([]);
  });

  it.each([
    "packages/ui/README.md",
    "apps/docs/src/content/start.mdx",
    "apps/docs/src/content/guidelines/foundations/typography.mdx",
  ])("%s names the scripts fonts.css covers", (path) => {
    const [, shared, own] =
      read(path)
        .replace(/\s+/g, " ")
        .match(
          /loads Noto Sans and Noto Sans Mono for ([^;.]+?), and Noto Sans for ([^;.]+?) too/,
        ) ?? [];
    expect([listed(shared), listed(own)]).toEqual([both, sansOnly]);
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
    // Intl's thin and narrow spaces, which the page writes as plain ones.
    expect(written.replace(/\s/g, " ")).toBe(quoted);
  });
});

describe("overlays in another window", () => {
  const text = read("apps/docs/src/content/guidelines/patterns/overlays.mdx");
  const dir = "packages/ui/src/components/";
  // Each of @orz/ui's components, and whether it hands a `container` to the
  // portal it opens in.
  const takesContainer = new Map<string, boolean>();
  for (const file of readdirSync(new URL(`../../../${dir}`, import.meta.url), {
    recursive: true,
    encoding: "utf8",
  })) {
    if (!file.endsWith(".tsx")) continue;
    const parts = read(`${dir}${file}`).split(
      /^(?:export )?function (\w+)\s*[<(]/m,
    );
    for (let i = 1; i < parts.length; i += 2)
      takesContainer.set(
        parts[i] ?? "",
        /\bcontainer=\{container\}/.test(parts[i + 1] ?? ""),
      );
  }

  it("names every overlay that takes another window's container", () => {
    expect(named(text, / takes that window's `document\.body`/)).toEqual(
      [...takesContainer]
        .filter(([, takes]) => takes)
        .map(([name]) => name)
        .sort(),
    );
  });

  it("names as main-window only overlays that take none", () => {
    const only = named(text, /, opens only in the main window/);
    expect(only.length).toBeGreaterThan(0);
    for (const name of only) expect(takesContainer.get(name), name).toBe(false);
  });
});
