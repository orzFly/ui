// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import postcss, { type AtRule, type Rule } from "postcss";
import { describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import {
  embedCss,
  hostLayers,
  pageCss,
  RESET_FACES,
  tokensCss,
} from "../scripts/build-css.ts";
import { mayName } from "../scripts/own-names.ts";

// A widget or an extension draws inside someone else's page and imports theme.css, or tokens.css
// compiled from it. What the page holds besides stays as its author drew it: they declare variables,
// which draw nothing until something reads one, each under a name no host has (UI-578), and draw only
// in a root of the library's own, the element a theme store paints. What a page of the app's own takes as a whole is tailwind.css's,
// and page.css's with it. It turned a dark host's page white, once (UI-566).

const ROOT = "[data-orz-theme-root]";
const PACKAGE = join(import.meta.dirname, "..");
const bare = (selector: string) => selector.replace(/\s+/g, "");

const tokens = postcss.parse(await tokensCss());
const page = postcss.parse(await pageCss());

/** A rule's declarations that draw: all but custom properties. */
const drawing = (rule: Rule) =>
  Object.fromEntries(
    rule.nodes.flatMap((each) =>
      each.type === "decl" && !each.prop.startsWith("--")
        ? [[each.prop, each.value]]
        : [],
    ),
  );

function rules(root: postcss.Root): Rule[] {
  const found: Rule[] = [];
  root.walkRules((rule) => {
    const at = rule.parent as AtRule | undefined;
    if (at?.name !== "keyframes") found.push(rule);
  });
  return found;
}

/** The rule of `root` whose selector, its spaces left out, `test` takes. */
function one(root: postcss.Root, test: (selector: string) => boolean): Rule {
  const found = rules(root).filter((rule) => test(bare(rule.selector)));
  expect(found).toHaveLength(1);
  return found[0] as Rule;
}

describe("On someone else's page", () => {
  it("tokens.css draws nothing outside a root of the library's own", () => {
    const outside = rules(tokens)
      .filter((rule) => Object.keys(drawing(rule)).length > 0)
      .flatMap((rule) => rule.selectors)
      .filter((selector) => !selector.includes(ROOT));
    expect(outside).toEqual([]);
  });

  // Tailwind's reset, a host's as well, sets `code` in the face one of the two names, so a root of
  // the library's own says them again, and nothing outside one.
  it("tokens.css sets no variable but the library's own, and on a root of its own the faces a reset reads", () => {
    const names = new Set<string>();
    const others = new Map<string, string>();
    tokens.walkDecls(/^--/, (decl) => {
      names.add(decl.prop);
      if (!decl.prop.startsWith("--orz-"))
        others.set(
          decl.prop,
          `${bare((decl.parent as Rule).selector)} ${decl.value}`,
        );
    });
    expect(names.size).toBeGreaterThan(150);
    const own = `${ROOT}:where([data-theme])`;
    expect(Object.fromEntries(others)).toEqual({
      "--default-font-family": `${own} var(--orz-font-ui)`,
      "--default-mono-font-family": `${own} var(--orz-font-mono)`,
    });
    expect([...others.keys()]).toEqual(RESET_FACES);
  });

  // A surface's own Tailwind writes the theme variables its classes read on `:root`, where a host
  // on Tailwind has the same ones. theme.css may add its own there, and changes none of Tailwind's:
  // it made the host's code its own monospace, once.
  it("theme.css leaves every variable of Tailwind's as Tailwind sets it, whatever classes a surface writes", async () => {
    const classes =
      "font-sans font-mono text-ui text-sm rounded-lg rounded-control bg-card p-2 h-control shadow-overlay animate-in".split(
        " ",
      );
    const onPage = async (...imports: string[]) => {
      const css = [
        "@layer theme, base, components, utilities;",
        '@import "tailwindcss/theme.css" layer(theme);',
        '@import "tailwindcss/utilities.css" layer(utilities) source(none);',
        ...imports,
      ].join("\n");
      const built = await compile(css, { base: PACKAGE, onDependency() {} });
      const sheet = postcss.parse(built.build(classes));
      // The registrations' first values, for a browser without @property.
      sheet.walkAtRules("layer", (layer) => {
        if (layer.params === "properties") layer.remove();
      });
      const set = new Map<string, string>();
      for (const rule of rules(sheet))
        if (rule.selectors.some((one) => /^(:root|:host|\.dark)$/.test(one)))
          rule.walkDecls(/^--/, (decl) => {
            set.set(decl.prop, decl.value);
          });
      return set;
    };
    const plain = await onPage();
    expect(plain.has("--font-mono")).toBe(true);
    const themed = [...(await onPage('@import "./theme.css";'))];
    expect(themed.filter(([name]) => mayName(name)).length).toBeGreaterThan(
      150,
    );
    expect(
      themed.filter(
        ([name, value]) => !mayName(name) && plain.get(name) !== value,
      ),
    ).toEqual([]);
  });

  it("a root takes its own side for what the browser draws, before its store has painted", () => {
    const sides = rules(tokens)
      .filter((rule) => "color-scheme" in drawing(rule))
      .map((rule) => [bare(rule.selector), drawing(rule)["color-scheme"]]);
    expect(sides).toEqual([
      [`${ROOT}:where([data-theme])`, "light"],
      [`${ROOT}:where([data-theme].dark)`, "dark"],
    ]);
  });
});

// What a surface takes from the host, rather than the host from it: a host's rules for tags reach
// whatever stands on its page, and in no layer they beat every look (UI-586).
describe("embed.css", async () => {
  const embed = postcss.parse(await embedCss());
  const OWN = `:where(${ROOT}[data-theme],${ROOT}[data-theme]*)`;
  const layered = (rule: Rule) => {
    for (let at: postcss.Node | undefined = rule; at; at = at.parent)
      if (at.type === "atrule" && (at as AtRule).name === "layer") return true;
    return false;
  };
  /** A selector less each `:where()`, which weighs nothing: what its weight comes from. */
  const weighing = (selector: string) => {
    let out = selector;
    for (
      let at = out.indexOf(":where(");
      at >= 0;
      at = out.indexOf(":where(")
    ) {
      let end = at + ":where".length;
      let depth = 0;
      do {
        if (out[end] === "(") depth++;
        else if (out[end] === ")") depth--;
        end++;
      } while (depth > 0);
      out = out.slice(0, at) + out.slice(end);
    }
    return out.trim();
  };

  it("reaches a root of the library's own and what is in it, and nothing of the host's", () => {
    const outside = rules(embed)
      .flatMap((rule) => rule.selectors)
      .filter(
        (selector) =>
          !bare(selector).includes(OWN) &&
          bare(selector) !== `:where(${ROOT}[data-theme])`,
      );
    expect(outside).toEqual([]);
    embed.walkDecls(/^--/, (decl) => {
      throw new Error(`${decl}`);
    });
  });

  it("brings the page's reset, each rule at no weight, so tokens.css wins in either order", () => {
    const reset = (root: postcss.Root, layer: string) => {
      const found: string[] = [];
      root.walkAtRules("layer", (at) => {
        if (at.params === layer)
          at.walkDecls((decl) => {
            found.push(`${decl}`);
          });
      });
      return found;
    };
    const own = reset(embed, "orz.tokens");
    // page.css's `base` opens with the reset, and goes on with the page's own rules.
    const first = page.nodes.find(
      (node) => node.type === "atrule" && node.params === "base",
    ) as AtRule;
    const wanted: string[] = [];
    first.walkDecls((decl) => {
      wanted.push(`${decl}`);
    });
    expect(wanted.length).toBeGreaterThan(60);
    expect(own).toEqual(wanted);
    const heavy = rules(embed)
      .filter(layered)
      .flatMap((rule) => rule.selectors.map(weighing))
      .filter((left) => !/^(?:::?[\w-]+)?$/.test(left));
    expect(heavy).toEqual([]);
  });

  it("hands every property back to the layers, over a rule by tag and under one by a class", () => {
    const loose = rules(embed).filter((rule) => !layered(rule));
    expect(loose).toHaveLength(1);
    const [guard] = loose as [Rule];
    expect(drawing(guard)).toEqual({ all: "revert-layer" });
    // Three tags: no class, attribute or id, whose rules (CodeMirror's, the surface's own) still win.
    expect(guard.selectors.map(weighing)).toEqual(
      [
        "",
        "::before",
        "::after",
        "::marker",
        "::placeholder",
        "::selection",
        "::file-selector-button",
      ].map((pseudo) => `html body :not(orz-none)${pseudo}`),
    );
  });
});

// A layer ranks where it is first named. A surface whose stylesheet loads before the host's and names
// `base` or `utilities` sets a `reset` the host names after them over both: the host's buttons lost
// their padding to its own reset (UI-587). So what a surface may load names the library's layers alone;
// tailwind.css and page.css, for a page of the app's own, are the two that order a whole page.
describe("The layers a surface's stylesheets name", () => {
  const read = (file: string) => readFileSync(file, "utf8");
  const sheets = (dir: string) =>
    existsSync(dir)
      ? readdirSync(dir)
          .filter((file) => file.endsWith(".css"))
          .map((file) => join(dir, file))
      : [];

  it("are the library's, in every look of every package, and in each file beside them", async () => {
    const files = CONTRACTS.flatMap(({ dir }) => {
      const at = join(PACKAGE, "../..", dir);
      return [
        at,
        join(at, "vendor"),
        join(at, "src/css"),
        join(at, "src/css/shared"),
      ];
    })
      .flatMap(sheets)
      .filter((file) => file !== join(PACKAGE, "tailwind.css"));
    expect(files.length).toBeGreaterThan(200);
    const named = (css: string, file: string) =>
      hostLayers(css).map((name) => `${file}: ${name}`);
    expect(files.flatMap((file) => named(read(file), file))).toEqual([]);
    expect([
      ...named(await tokensCss(), "tokens.css"),
      ...named(await embedCss(), "embed.css"),
    ]).toEqual([]);
  });

  // As the guide writes a surface's stylesheet: `w` is the surface's own, and `properties` holds what
  // Tailwind gives a browser without @property.
  it("are the library's and the surface's own where it has Tailwind classes", async () => {
    const css = [
      "@layer orz, w;",
      '@import "tailwindcss/theme.css" layer(w) prefix(w);',
      '@import "tailwindcss/utilities.css" layer(w) prefix(w) source(none);',
      '@import "./theme.css";',
    ].join("\n");
    const built = await compile(css, { base: PACKAGE, onDependency() {} });
    const out = built.build(["w:bg-card", "w:p-4", "w:shadow-overlay"]);
    expect(out).toContain(".w\\:bg-card");
    expect(hostLayers(out).sort()).toEqual(["orz", "properties", "w"]);
  });
});

describe("On a page of the app's own", () => {
  it("the page takes its side, and .dark the dark one, in the tokens' layer", () => {
    const sides = rules(page)
      .filter((rule) => "color-scheme" in drawing(rule))
      .map((rule) => [
        bare(rule.selector),
        drawing(rule)["color-scheme"],
        (rule.parent as AtRule).params,
      ]);
    expect(sides).toEqual([
      [":root", "light", "orz.tokens"],
      [".dark", "dark", "orz.tokens"],
    ]);
  });

  // Written twice, once for each reach; what each says and leaves out is the same.
  it("a [lang] element's face and selected text are what they are in a root", () => {
    const lang = (scope: string) => (selector: string) =>
      selector.startsWith(`:where(${scope}[lang]:not(`);
    const inRoot = one(tokens, lang(`${ROOT}[data-theme]`));
    const onPage = one(page, lang("body"));
    const leftOut = (rule: Rule) =>
      /:not\((.*)\)\)$/.exec(bare(rule.selector))?.[1]?.split(",").sort();
    expect(leftOut(onPage)?.length).toBeGreaterThan(5);
    expect(leftOut(inRoot)).toEqual(leftOut(onPage));
    expect(drawing(inRoot)).toEqual(drawing(onPage));

    const selected = (selector: string) => selector.endsWith("::selection");
    expect(drawing(one(tokens, selected))).toEqual(
      drawing(one(page, selected)),
    );
  });

  // Both leave a card's edge its colour, which its look names nowhere.
  it("an edge and an outline take the theme's colours as they do in a root, over a host's own `*`", () => {
    const edged = (root: postcss.Root) =>
      rules(root).filter(
        (rule) =>
          "border-color" in drawing(rule) && "outline-color" in drawing(rule),
      );
    const [inRoot, ...others] = edged(tokens);
    const onPage = edged(page).find((rule) => rule.selector === "*");
    expect(others).toEqual([]);
    expect(drawing(inRoot as Rule)).toEqual({
      "border-color": "var(--orz-border)",
      "outline-color": "var(--orz-ring)",
    });
    expect(drawing(onPage as Rule)).toEqual(drawing(inRoot as Rule));
    // One tag over `*`, and no more: an app's rule for a tag of its own still wins, coming later.
    expect(bare((inRoot as Rule).selector)).toBe(
      `:where(${ROOT}[data-theme],${ROOT}[data-theme]*):not(orz-none)`,
    );
  });
});

it("tailwind.css imports theme.css first, so a page has both", () => {
  expect(
    readFileSync(join(PACKAGE, "tailwind.css"), "utf8").startsWith(
      '@import "./theme.css";',
    ),
  ).toBe(true);
});
