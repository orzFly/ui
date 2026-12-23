// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import postcss, { type AtRule, type Rule } from "postcss";
import { describe, expect, it } from "vitest";
import { pageCss, RESET_FACES, tokensCss } from "../scripts/build-css.ts";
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
      "font-sans font-mono text-ui text-sm rounded-lg rounded-control bg-card p-2 h-control shadow-menu animate-in".split(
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
