import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { defaultTheme } from "@orz/themes";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { formatColor, parseColor } from "../src/lib/color.ts";

// DESIGN.md is the library's look as a design tool reads it: impeccable, and the agents it briefs,
// build new screens from its frontmatter and its prose. Its numbers are this package's style
// tokens, a look's own among them, and the default palette's, so they are held here: a token
// changed in theme.css, or in the base file of the look it belongs to, fails until DESIGN.md says
// the same, and a text token added to theme.css fails until DESIGN.md gives it an entry. Nothing
// else would tell the next screen built from DESIGN.md that it is stale.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class, which node:fs
// refuses as a file URL.
const PACKAGE = join(import.meta.dirname, "..");
const REPO = join(PACKAGE, "../..");
const read = (path: string) => readFileSync(path, "utf8");

interface Type {
  fontFamily: string;
  fontSize: string;
  fontWeight: number;
  lineHeight?: string | number;
  letterSpacing?: string;
}
interface Frontmatter {
  colors: Record<string, string>;
  typography: Record<string, Type>;
  rounded: Record<string, string>;
  spacing: Record<string, string>;
  components: Record<string, Record<string, string>>;
}

const DESIGN = read(join(REPO, "DESIGN.md"));
const FRONT: Frontmatter = parse(
  /^---\n([\s\S]*?)\n---\n/.exec(DESIGN)?.[1] ?? "",
);
const SIDECAR: {
  extensions: {
    colorMeta: Record<string, unknown>;
    typographyMeta: Record<string, { displayName: string }>;
  };
} = JSON.parse(read(join(REPO, ".impeccable/design.json")));

/** A `## ` section of DESIGN.md's body, up to the next. */
function section(heading: string): string {
  const start = DESIGN.indexOf(`\n## ${heading}\n`);
  expect(start, heading).toBeGreaterThan(0);
  const end = DESIGN.indexOf("\n## ", start + 1);
  return DESIGN.slice(start, end < 0 ? undefined : end);
}

/**
 * The custom properties each block of `css` that opens with `head` declares, by their names less
 * `prefix`, comments left out and values on one line.
 */
function declared(
  css: string,
  head: string,
  prefix = "--orz-",
): Record<string, string> {
  const blocks = css.replace(/\/\*[\s\S]*?\*\//g, "").split(head);
  expect(blocks.length, head).toBeGreaterThan(1);
  return Object.fromEntries(
    blocks
      .slice(1)
      .flatMap((block) => [
        ...block
          .slice(0, block.indexOf("}"))
          .matchAll(new RegExp(`${prefix}([\\w-]+):\\s*([^;]+);`, "g")),
      ])
      .map(([, name, value]) => [name, value.replace(/\s+/g, " ").trim()]),
  );
}

const THEME = read(join(PACKAGE, "theme.css"));
// The rule each token is declared on, a page's `:root` and each root of its own.
const TOKENS = "[data-orz-theme-root]:where([data-theme]) {";
// The style tokens.
const STYLE = declared(THEME, TOKENS);
// The looks' own tokens, each declared in its look's base file rather than theme.css, as nothing
// but that look reads it (`--orz-spacing-row-head`, the table's), on the rule build-css.ts names
// `OWN_TOKENS`.
const CSS = join(PACKAGE, "src/css");
const LOOK_TOKENS: Record<string, string> = Object.assign(
  {},
  ...readdirSync(CSS)
    .filter((file) => file.endsWith(".base.css"))
    .map((file) => read(join(CSS, file)))
    .filter((css) => css.includes(TOKENS))
    .map((css) => declared(css, TOKENS)),
);
const RADIUS = declared(THEME, "\n:root {").radius;
const TRACKING_TIGHT = declared(
  read(
    createRequire(join(PACKAGE, "package.json")).resolve(
      "tailwindcss/theme.css",
    ),
  ),
  "@theme default {",
  "--",
)["tracking-tight"];

const px = (rem: string) => `${Number.parseFloat(rem) * 16}px`;

/** A font stack as DESIGN.md writes it: names unquoted, the UI face read in. */
function stack(value: string): string {
  return value
    .replace("var(--orz-font-ui-face)", STYLE["font-ui-face"])
    .replace(/["']/g, "")
    .split(",")
    .map((name) => name.trim())
    .join(", ");
}
const UI_FONT = stack(STYLE["font-ui"]);
const MONO_FONT = stack(STYLE["font-mono"]);

// The text token an entry is drawn in, where the entry is named for its role in the UI scale; a
// prose-scale entry is named as its token is.
const TEXT_TOKEN: Record<string, string> = {
  title: "title",
  body: "ui",
  "body-medium": "ui",
  "body-sm": "ui-sm",
  "module-title": "ui-sm",
  "block-name": "ui-sm",
  label: "ui-xs",
  data: "data",
};
const textToken = (key: string) => TEXT_TOKEN[key] ?? key;

describe("DESIGN.md typography", () => {
  const entries = Object.entries(FRONT.typography);
  const typography = section("Typography");

  it("sizes each entry as its text token, in the UI sans or the monospace", () => {
    for (const [key, entry] of entries) {
      const token = textToken(key);
      expect(entry.fontSize, key).toBe(STYLE[`text-${token}`]);
      expect(entry.lineHeight?.toString(), key).toBe(
        STYLE[`text-${token}--line-height`],
      );
      expect([UI_FONT, MONO_FONT], key).toContain(entry.fontFamily);
      if (entry.letterSpacing !== undefined) {
        expect(entry.letterSpacing, key).toBe(TRACKING_TIGHT);
      }
    }
  });

  it("gives every text token in theme.css an entry", () => {
    const tokens = Object.keys(STYLE)
      .filter((name) => name.startsWith("text-") && !name.includes("--"))
      .map((name) => name.slice("text-".length));
    const drawn = new Set(entries.map(([key]) => textToken(key)));
    // The Eleven Pixel Floor Rule's: the steps under -xs are -xs.
    const floor = ["ui-2xs", "ui-3xs"];
    expect(tokens.filter((t) => !drawn.has(t) && !floor.includes(t))).toEqual(
      [],
    );
    for (const step of floor) {
      expect(STYLE[`text-${step}`]).toBe(STYLE["text-ui-xs"]);
    }
    expect(typography).toContain(`all resolve to ${STYLE["text-ui-xs"]})`);
  });

  it("states each entry once in Hierarchy, under the sidecar's name, as the frontmatter has it", () => {
    const named = Object.fromEntries(
      Object.entries(SIDECAR.extensions.typographyMeta).map(([key, meta]) => [
        meta.displayName,
        key,
      ]),
    );
    const lines = [
      ...typography.matchAll(/^- \*\*([^*]+)\*\* \(([^)]*)\):/gm),
    ].map(([, name, spec]) => ({ key: named[name] ?? name, spec }));
    expect(lines.map(({ key }) => key).sort()).toEqual(
      entries.map(([key]) => key).sort(),
    );
    for (const { key, spec } of lines) {
      const entry = FRONT.typography[key];
      const mono = entry.fontFamily === MONO_FONT;
      const lineHeight =
        typeof entry.lineHeight === "number"
          ? px(`${Number.parseFloat(entry.fontSize) * entry.lineHeight}rem`)
          : entry.lineHeight && px(entry.lineHeight);
      expect(spec, key).toBe(
        [
          mono
            ? entry.fontWeight === 400
              ? "mono"
              : `mono ${entry.fontWeight}`
            : `${entry.fontWeight}`,
          px(entry.fontSize),
          lineHeight,
          entry.letterSpacing,
        ]
          .filter(Boolean)
          .join(", "),
      );
    }
  });

  it("gives a paragraph's leading and a column's measure as theme.css does", () => {
    for (const [utility, value] of [
      ["leading-prose", STYLE["leading-prose"]],
      ["leading-prose-sm", STYLE["leading-prose-sm"]],
      ["max-w-prose", STYLE["max-width-prose"]],
    ]) {
      // "28px (`leading-prose`)", or "on 24px lines (`leading-prose-sm`)".
      const stated = new RegExp(
        `([\\d.]+(?:px|em))(?: lines)? \\(\`${utility}\`\\)`,
      ).exec(typography)?.[1];
      expect(stated, utility).toBe(value.endsWith("rem") ? px(value) : value);
    }
  });
});

describe("DESIGN.md shape and spacing", () => {
  it("rounds each part as its radius token", () => {
    for (const [key, value] of Object.entries(FRONT.rounded)) {
      const token = STYLE[`radius-${key}`];
      expect(token, key).toBeDefined();
      expect(value, key).toBe(token === "var(--orz-radius)" ? RADIUS : token);
    }
    expect(section("Shapes")).toContain(`(\`--orz-radius\` ${RADIUS})`);
  });

  it("spaces each part as its spacing token, and a card as its own padding", () => {
    // A card pads by its own property, `--orz-card-spacing`, rather than a token: its look sets it
    // on the card, and on a small one.
    const card = read(join(PACKAGE, "src/css/card.css"));
    const padding = (selector: string) => {
      const steps = new RegExp(
        `\\n\\s*${selector.replace(/[.-]/g, "\\$&")} \\{[^}]*\\[--orz-card-spacing:--spacing\\((\\d+)\\)\\]`,
      ).exec(card)?.[1];
      return `${Number(steps) * 0.25}rem`;
    };
    const own: Record<string, string> = {
      card: padding(".orz-card"),
      "card-sm": padding(".orz-card--size-sm"),
    };
    for (const [key, value] of Object.entries(FRONT.spacing)) {
      expect(value, key).toBe(
        own[key] ?? STYLE[`spacing-${key}`] ?? LOOK_TOKENS[`spacing-${key}`],
      );
    }
  });

  it("reads a look's own token from the look's base file, not theme.css", () => {
    // A table's header row: the frontmatter's `row-head`, which `table-head` refers to.
    expect(STYLE["spacing-row-head"]).toBeUndefined();
    expect(LOOK_TOKENS["spacing-row-head"]).toBeDefined();
    expect(FRONT.spacing["row-head"]).toBe(LOOK_TOKENS["spacing-row-head"]);
    expect(FRONT.components["table-head"]?.height).toBe("{spacing.row-head}");
  });
});

describe("DESIGN.md colours", () => {
  // Each colour the default palette names, by the role DESIGN.md names it for.
  const PALETTE: Record<string, string> = {
    primary: "primary",
    "primary-foreground": "primary-foreground",
    canvas: "background",
    surface: "card",
    ink: "foreground",
    "quiet-fill": "muted",
    "quiet-ink": "muted-foreground",
    "state-fill": "accent",
    sidebar: "sidebar",
    "sidebar-state-fill": "sidebar-accent",
    rule: "border",
    "field-edge": "input",
    "marker-tint": "marker",
    destructive: "destructive",
    success: "success",
    warning: "warning",
    "tag-red": "tag-red",
    "tag-orange": "tag-orange",
    "tag-yellow": "tag-yellow",
    "tag-green": "tag-green",
    "tag-teal": "tag-teal",
    "tag-blue": "tag-blue",
    "tag-purple": "tag-purple",
    "tag-pink": "tag-pink",
    "tag-gray": "tag-gray",
  };
  // Worked out in CSS from the palette, a step of lightness or a mix, and written here as the
  // default palette's light side resolves them.
  const DERIVED = [
    "primary-hover",
    "primary-held",
    "tint",
    "tint-ink",
    "key",
    "key-hover",
    "key-held",
    "key-held-edge",
    "well",
    "code",
    "masthead",
    "masthead-foreground",
  ];

  it("writes each palette colour as the default palette's light side, in hex", () => {
    expect(defaultTheme.light).toBeDefined();
    const tokens: Record<string, string> = defaultTheme.light?.tokens ?? {};
    for (const [key, value] of Object.entries(FRONT.colors)) {
      if (DERIVED.includes(key)) continue;
      const token = PALETTE[key];
      expect(token, `${key} names no palette colour`).toBeDefined();
      const parsed = parseColor(tokens[token]);
      expect(parsed, token).not.toBeNull();
      if (parsed) {
        expect(value, key).toBe(formatColor(parsed.color, "hex"));
      }
    }
  });
});

describe("DESIGN.md frontmatter", () => {
  it("refers its components only to tokens it has", () => {
    for (const [name, props] of Object.entries(FRONT.components)) {
      for (const value of Object.values(props)) {
        const ref = /^\{(\w+)\.([\w-]+)\}$/.exec(String(value));
        if (!ref) continue;
        const [, group, key] = ref;
        const tokens = FRONT[group as keyof Frontmatter] as
          | Record<string, unknown>
          | undefined;
        expect(tokens?.[key], `${name}: ${value}`).toBeDefined();
      }
    }
  });

  it("has the sidecar describe every colour and type entry, and nothing else", () => {
    expect(Object.keys(SIDECAR.extensions.colorMeta).sort()).toEqual(
      Object.keys(FRONT.colors).sort(),
    );
    expect(Object.keys(SIDECAR.extensions.typographyMeta).sort()).toEqual(
      Object.keys(FRONT.typography).sort(),
    );
  });
});
