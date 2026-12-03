import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

// raymond is opt-in: theme.css declares its variant to draw nothing, and only
// @orz/ui/styles/raymond.css defines it. Tailwind dropping everything under a
// variant with no @slot is not documented, so this compiles the site's
// stylesheets as an app would, with and without raymond.css.

// Not `new URL(…, import.meta.url)`: see packages/ui/test/raymond.test.ts.
const ROOT = join(import.meta.dirname, "../../..");
const SITE_CSS = join(ROOT, "apps/docs/src/styles.css");
const RAYMOND = '@import "@orz/ui/styles/raymond.css";';
const MARKER = 'data-style="raymond"';
const RAYMOND_QUERY = "@container style(--orz-style: raymond)";

/** A bare stylesheet id, resolved as Tailwind's own loader would: the package's `style` export. */
function resolveBare(id: string, from: string): string {
  const parts = id.split("/");
  const name = id.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
  const subpath = id.slice(name.length);
  for (let dir = from; ; dir = dirname(dir)) {
    const pkg = join(dir, "node_modules", name);
    if (existsSync(pkg)) {
      if (subpath) return join(pkg, subpath);
      const manifest = JSON.parse(
        readFileSync(join(pkg, "package.json"), "utf8"),
      );
      return join(pkg, manifest.exports?.["."]?.style ?? manifest.style);
    }
    if (dir === dirname(dir)) throw new Error(`cannot resolve ${id}`);
  }
}

async function loadStylesheet(id: string, base: string) {
  const path = id.startsWith(".") ? resolve(base, id) : resolveBare(id, base);
  return { path, base: dirname(path), content: readFileSync(path, "utf8") };
}

/** The site's stylesheet imports, with raymond.css left out or moved. */
function siteImports(raymond: "none" | "after-ui" | "last"): string {
  const imports = readFileSync(SITE_CSS, "utf8")
    .split("\n")
    .filter((line) => line.startsWith("@import "));
  const rest = imports.filter((line) => line !== RAYMOND);
  expect(rest.length, "the site imports raymond.css").toBe(imports.length - 1);
  if (raymond === "none") return rest.join("\n");
  if (raymond === "last") return [...rest, RAYMOND].join("\n");
  const ui = rest.indexOf('@import "@orz/ui/styles.css";');
  return [...rest.slice(0, ui + 1), RAYMOND, ...rest.slice(ui + 1)].join("\n");
}

const RAYMOND_CLASSES = [
  ...new Set(
    globSync("packages/*/src/**/*.{ts,tsx}", { cwd: ROOT }).flatMap((file) =>
      [
        ...readFileSync(join(ROOT, file), "utf8").matchAll(
          /(?<![\w-])raymond:(?:[^\s"'`[]|\[[^\]\s]*\])+/g,
        ),
      ].map(([name]) => name),
    ),
  ),
];
const PLAIN_CLASSES = ["bg-muted", "flex", "dark:bg-input/30"];
/** Every class in the packages and the apps that names a scroll bar part, under any variant. */
const SCROLL_BAR_CLASSES = [
  ...new Set(
    globSync("{packages,apps}/*/src/**/*.{ts,tsx}", { cwd: ROOT }).flatMap(
      (file) =>
        [
          ...readFileSync(join(ROOT, file), "utf8").matchAll(
            /[^\s"'`]*::-webkit-scrollbar[^\s"'`]*/g,
          ),
        ].map(([name]) => name),
    ),
  ),
];

async function build(raymond: "none" | "after-ui" | "last") {
  const compiler = await compile(siteImports(raymond), {
    base: dirname(SITE_CSS),
    loadStylesheet,
  });
  return compiler.build([
    ...RAYMOND_CLASSES,
    ...PLAIN_CLASSES,
    ...SCROLL_BAR_CLASSES,
  ]);
}

/** Every style rule whose selector names a scroll bar part, with the preludes around it. */
function scrollBarRules(css: string) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const around: string[] = [];
  const rules: { selector: string; around: string[] }[] = [];
  let head = "";
  let quote = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\") {
      // An escape, a class's `\'` among them, in a string or out of one.
      head += c + text[++i];
    } else if (quote) {
      head += c;
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'") {
      quote = c;
      head += c;
    } else if (c === "{") {
      const prelude = head.trim().replace(/\s+/g, " ");
      if (prelude.includes("::-webkit-scrollbar")) {
        rules.push({ selector: prelude, around: [...around] });
      }
      around.push(prelude);
      head = "";
    } else if (c === "}") {
      around.pop();
      head = "";
    } else if (c === ";") {
      head = "";
    } else {
      head += c;
    }
  }
  return rules;
}

/** A class name as a selector, as Tailwind escapes it. */
const selectorOf = (name: string) =>
  `.${name.replace(/[^\w-]/g, (c) => `\\${c}`)}`;

describe("raymond opt-in", () => {
  it("finds the raymond: classes it compiles", () => {
    expect(RAYMOND_CLASSES.length).toBeGreaterThan(50);
  });

  it("carries no raymond CSS when raymond.css is not imported", async () => {
    const css = await build("none");
    expect(css).not.toContain(MARKER);
    expect(css).not.toContain(RAYMOND_QUERY);
    for (const name of PLAIN_CLASSES) expect(css).toContain(selectorOf(name));
    console.log(`without raymond.css: ${css.length} bytes`);
  });

  it("draws every raymond part when it is", async () => {
    const css = await build("after-ui");
    for (const name of RAYMOND_CLASSES) {
      expect(css, name).toContain(selectorOf(name));
    }
    // A package stylesheet's `@variant raymond` blocks, asked as the classes are.
    for (const part of [".orz-hex", "diffs-container"]) {
      const at = css.indexOf(`${part}:is(:root *)`);
      expect(at, part).toBeGreaterThan(0);
      expect(css.lastIndexOf("@container", at), part).toBe(
        css.lastIndexOf(RAYMOND_QUERY, at),
      );
    }
    console.log(`with raymond.css: ${css.length} bytes`);
  });

  it("draws the same wherever raymond.css follows @orz/ui/styles.css", async () => {
    // Its own tokens move with it in the output, so the rules match, not their order.
    const lines = (css: string) => css.split("\n").sort();
    expect(lines(await build("last"))).toEqual(lines(await build("after-ui")));
  });

  it("puts the variant before a pseudo-element, and never on :scope", async () => {
    const css = await build("after-ui");
    expect(css).not.toContain("::before:is(");
    expect(css).not.toContain("::after:is(");
    expect(css).not.toContain(":scope:is(");
  });

  it("keeps the scroll bars off any root not wearing raymond", async () => {
    // Chromium draws a bar of its own, at no width, on every element a
    // ::-webkit-scrollbar selector matches, a style query around it unmet or
    // not. So no such rule is under a style query, a variant's included, and
    // raymond's own hold only within the nearest root wearing it.
    const rules = scrollBarRules(await build("after-ui"));
    expect(rules.length).toBeGreaterThanOrEqual(10);
    for (const { selector, around } of rules) {
      expect(around.join(" / "), selector).not.toContain("@container");
      expect(
        around.map((p) => p.replace(/\(\s+/g, "(").replace(/\s+\)/g, ")")),
        selector,
      ).toContain(
        '@scope ([data-style="raymond"]) to ([data-style]:not([data-style="raymond"]))',
      );
    }
    expect(scrollBarRules(await build("none"))).toEqual([]);
  });

  it("keys raymond rules only through the variant", () => {
    const own = "packages/ui/styles/raymond.css";
    const sheets = globSync("packages/*/**/*.css", {
      cwd: ROOT,
      exclude: (path) => /(^|\/)(node_modules|dist)$/.test(path),
    }).filter((file) => relative(own, file) !== "");
    expect(sheets).toContain("packages/ui-hex/styles.css");
    for (const file of sheets) {
      const text = readFileSync(join(ROOT, file), "utf8");
      expect(text, file).not.toContain(`[${MARKER}]`);
      expect(text, file).not.toContain("@apply raymond:");
    }
  });
});

// The same build, for what a root of its own (`createThemeStore({ root })`) takes from theme.css.
describe("a root of its own", () => {
  it("asks dark: of the nearest root, at a class's weight", async () => {
    const css = await build("after-ui");
    const at = css.indexOf(`${selectorOf("dark:bg-input/30")}:is(:root *)`);
    expect(at).toBeGreaterThan(0);
    expect(css.lastIndexOf("@container", at)).toBe(
      css.lastIndexOf("@container style(--orz-scheme: dark)", at),
    );
  });

  it("starts from the default style's tokens, resolved to their values", async () => {
    const css = await build("after-ui");
    expect(css).not.toContain("--theme(");
    const head =
      "[data-orz-theme-root]:where([data-style]) {\n    --spacing-hit";
    const start = css.indexOf(head);
    expect(start).toBeGreaterThan(0);
    const own = new Map(
      [
        ...css
          .slice(start, css.indexOf("\n  }", start))
          .matchAll(/\n {4}(--[\w-]+): ([^;]+);/g),
      ].map(([, name, value]) => [name, value.replace(/\s+/g, " ")]),
    );
    expect(own.get("--spacing-control")).toBe("1.75rem");
    expect(own.get("--font-ui-face")).toMatch(
      /^"Atkinson Hyperlegible Next UI", "Noto Sans Variable"/,
    );
    expect(own.get("--font-ui")).toMatch(/^var\(--font-ui-face\)/);
    // Made from other variables, worked out again on the root.
    expect(own.get("--color-key")).toMatch(/^oklch\( from var\(--card\)/);
    expect(own.get("--radius-md")).toBe("calc(var(--radius) * 0.8)");
    expect(own.get("--default-mono-font-family")).toBe("var(--font-mono)");
  });
});
