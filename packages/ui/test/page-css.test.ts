// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import postcss, { type AtRule, type Rule } from "postcss";
import { describe, expect, it } from "vitest";
import {
  compileLooks,
  LAYERS,
  missingTokens,
  pageCss,
  tokensCss,
} from "../scripts/build-css.ts";
import { themeTokens } from "../scripts/contract-data.ts";
import { layerStatement } from "../src/vite/index.ts";

// Which stylesheet an app imports, and what each holds: tailwind.css with Tailwind; page.css
// without it, compiled from tailwind.css and theme.css; styles.css, page.css and every look, for a
// page that loads its stylesheets itself; tokens.css, the variables alone. What an app draws from
// page.css is what it draws from tailwind.css, which is measured in a browser, not here.

const PACKAGE = join(import.meta.dirname, "..");
const PACKAGES = join(PACKAGE, "..");
const source = (file: string) => readFileSync(join(PACKAGE, file), "utf8");
const bare = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "").trim();
const normal = (selector: string) =>
  selector
    .replace(/\s+/g, " ")
    .replace(/\( | \)/g, (found) => found.trim())
    .trim();

/** The layer a rule stands in, or null; a keyframe's steps, no rule of a page's, are none. */
function layerOf(rule: Rule): string | null | undefined {
  for (let at = rule.parent; at && at.type !== "root"; at = at.parent) {
    const { name, params } = at as AtRule;
    if (name === "keyframes") return undefined;
    if (name === "layer") return params;
  }
  return null;
}

const tokens = await tokensCss();
const page = await pageCss();
const { compiled, properties } = await compileLooks(
  join(PACKAGE, "src/css"),
  new Set(themeTokens()),
);

describe("tokens.css", () => {
  const root = postcss.parse(tokens);

  it("states orz's layers and stands in the first of them, whole", () => {
    expect(tokens.startsWith(LAYERS)).toBe(true);
    root.walkRules((rule) => {
      expect(layerOf(rule), rule.selector).toBe("orz.tokens");
    });
    // A registration is a Tailwind class's; each look brings those it reads.
    root.walkAtRules("property", (rule) => {
      throw new Error(`@property ${rule.params}`);
    });
    expect(tokens).not.toContain(".shimmer");
  });

  it("declares every contract token on :root, and names one it does not", () => {
    expect(themeTokens().length).toBeGreaterThan(100);
    expect(missingTokens(tokens)).toEqual([]);
    expect(
      missingTokens(tokens, ["--orz-background", "--no-such-token"]),
    ).toEqual([
      "dist/css/tokens.css: --no-such-token is a contract token and is not declared on :root",
    ]);
  });

  it("declares on .dark whatever theme.css does", () => {
    const declared = (css: string) => {
      const names = new Set<string>();
      postcss.parse(css).walkRules((rule) => {
        if (rule.selectors.includes(".dark"))
          rule.walkDecls(/^--/, (decl) => {
            names.add(decl.prop);
          });
      });
      return [...names].sort();
    };
    const wanted = declared(source("theme.css"));
    expect(wanted.length).toBeGreaterThan(20);
    expect(declared(tokens)).toEqual(wanted);
  });

  // In `base`, where theme.css writes it, a `[lang]` element's face loses to the one the reset
  // gives a tag (`pre`, `code`); in orz.tokens, over the reset, it would win: a page without
  // Tailwind would set `<pre lang="ts">` in the UI's face.
  it("gives a [lang] element no face the reset gives by its tag", () => {
    const require = createRequire(import.meta.url);
    const tags = new Set<string>();
    postcss
      .parse(readFileSync(require.resolve("tailwindcss/preflight.css"), "utf8"))
      .walkRules((rule) => {
        let faced = false;
        rule.walkDecls(/^font(-family)?$/, () => {
          faced = true;
        });
        if (faced)
          for (const one of rule.selectors)
            if (/^[a-z]+$/.test(one) && one !== "html") tags.add(one);
      });
    expect(tags).toContain("pre");
    let left: string[] | undefined;
    root.walkRules((rule) => {
      // A root's own; a page's is held to it by host-page.test.ts.
      const found =
        /^:where\(\[data-orz-theme-root\]\[data-theme\] \[lang\]:not\((.*)\)\)$/.exec(
          normal(rule.selector),
        )?.[1];
      if (found) left = found.split(/,\s*/);
    });
    expect(left?.sort()).toEqual([...tags].sort());
  });
});

describe("without Tailwind", () => {
  // Tailwind writes a plain `@theme` variable on the page only when a class of the app's uses it,
  // and without Tailwind nothing does.
  it("no component reads a variable of Tailwind's without a fallback", () => {
    const require = createRequire(import.meta.url);
    const plain = new Set<string>();
    for (const css of [
      readFileSync(require.resolve("tailwindcss/theme.css"), "utf8"),
      source("theme.css"),
    ])
      postcss.parse(css).walkAtRules("theme", (theme) => {
        theme.walkDecls(/^--/, (decl) => {
          plain.add(decl.prop);
        });
      });
    const missing = new Set(
      missingTokens(tokens, plain).map((line) => line.split(" ")[1]),
    );
    expect(missing).toContain("--spacing");
    const bare: string[] = [];
    for (const dir of readdirSync(PACKAGES)) {
      const src = join(PACKAGES, dir, "src");
      if (!existsSync(src)) continue;
      for (const file of readdirSync(src, {
        recursive: true,
        encoding: "utf8",
      }))
        if (/\.tsx?$/.test(file))
          for (const [read, name = ""] of readFileSync(
            join(src, file),
            "utf8",
          ).matchAll(/var\((--[\w-]+)\)/g))
            if (missing.has(name)) bare.push(`${dir}/src/${file}: ${read}`);
    }
    expect(bare).toEqual([]);
  });

  it("the looks register every variable of an animation they read, or an overlay's slide would reach what is animated in it", () => {
    const read = new Set(
      [...compiled.values()].flatMap(({ css }) =>
        [...css.matchAll(/var\((--tw-(?:enter|exit|animation)-[\w-]+)/g)].map(
          ([, name = ""]) => name,
        ),
      ),
    );
    expect(read).toContain("--tw-enter-translate-x");
    expect([...read].filter((name) => !properties.has(name))).toEqual([]);
    for (const name of read)
      expect(properties.get(name), name).toContain("inherits: false");
  });
});

// `orz-over` comes after the app's utilities, so where a look with rules in it loads before the
// page's order is stated, the file leaves the name to its own block, last.
it("every look states orz's four layers, and none where the fifth goes", () => {
  for (const { css } of compiled.values()) {
    expect(css.startsWith(LAYERS)).toBe(true);
    expect(css).not.toMatch(/@layer[^{};]*orz-over[^{}]*;/);
  }
  expect(
    [...compiled.values()].filter(({ css }) =>
      css.includes("@layer orz-over {"),
    ),
  ).toHaveLength(4);
});

describe("page.css", () => {
  const root = postcss.parse(page);

  it("states the order the Vite plugin injects, then imports the tokens", () => {
    const [first, second] = root.nodes;
    expect(`${first}`).toBe(layerStatement().replace(/;$/, ""));
    expect(`${second}`).toBe('@import "./tokens.css"');
  });

  it("resets the page in `base`, under Tailwind's licence", () => {
    expect(page).toMatch(/\/\*! tailwindcss v[\d.]+ \| MIT License/);
    const reset: string[] = [];
    root.walkRules((rule) => {
      if (layerOf(rule) === "base")
        rule.walkDecls("box-sizing", () => {
          reset.push(...rule.selectors);
        });
    });
    expect(reset).toContain("*");
  });

  it("leaves outside every layer only what has to beat one", () => {
    const loose = new Set<string>();
    root.walkRules((rule) => {
      if (layerOf(rule) === null) loose.add(normal(rule.selector));
    });
    expect([...loose].sort()).toEqual([
      "*, :before, :after",
      ".os-scrollbar.os-theme-orz",
      ":where([data-header-follow], [data-vv-follow]) > *",
      "html[data-header-settling] [data-header-follow]",
    ]);
  });

  it("holds every rule of tailwind.css's", () => {
    const selectors = (css: string) => {
      const out = new Set<string>();
      postcss.parse(css).walkRules((rule) => {
        if (layerOf(rule) === undefined) return;
        for (const one of rule.selectors)
          out.add(normal(one).replace(/::(before|after)/g, ":$1"));
      });
      return out;
    };
    const written = selectors(source("tailwind.css"));
    expect(written.size).toBeGreaterThan(8);
    const kept = selectors(page);
    expect([...written].filter((one) => !kept.has(one))).toEqual([]);
  });
});

describe("the stylesheets at a package's root", () => {
  const packages = readdirSync(PACKAGES).filter((dir) =>
    existsSync(join(PACKAGES, dir, "styles.css")),
  );

  it("are, as styles.css, the package's looks and no rule of its own", () => {
    expect(packages.length).toBeGreaterThan(10);
    for (const dir of packages)
      expect(
        bare(readFileSync(join(PACKAGES, dir, "styles.css"), "utf8")),
        dir,
      ).toBe(
        dir === "ui"
          ? '@import "./dist/css/page.css";\n@import "./dist/css/all.css";'
          : '@import "./dist/css/all.css";',
      );
  });

  it("ask no app's Tailwind to scan a package", () => {
    for (const dir of readdirSync(PACKAGES)) {
      const files = readdirSync(join(PACKAGES, dir)).filter((file) =>
        file.endsWith(".css"),
      );
      for (const file of files)
        expect(
          bare(readFileSync(join(PACKAGES, dir, file), "utf8")),
          `${dir}/${file}`,
        ).not.toContain("@source");
    }
  });
});
