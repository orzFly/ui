// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { optimize } from "@tailwindcss/node";
import { describe, expect, it } from "vitest";
import { optimized } from "../scripts/optimize-css.ts";
import { rulesOf } from "./cascade.ts";
import { ROOT } from "./compile-looks.ts";

// lightningcss loses a rule in about one process in a hundred, for a spot in a stylesheet where
// rules merge twice over (scripts/optimize-css.ts). Among 600 such spots, each with hashes of its
// own, a single process loses about four.
const SPOTS = 600;
const STATES = ["open", "on", "held"];

/** The six rules that merge into one, each under the selector `on` gives. */
const spot = (on: (state: string) => string) =>
  STATES.flatMap((state) => [
    `${on(state)} { top: 1px }`,
    `${on(state)} { left: 2px }`,
  ]).join("\n");

const SHAPES: [string, (i: number) => string][] = [
  ["nested", (i) => `.s${i} { ${spot((s) => `&[data-${s}="${i}"]`)} }`],
  [
    "nested after the parent's own declarations",
    (i) => `.s${i} { color: red; ${spot((s) => `&[data-${s}="${i}"]`)} }`,
  ],
  ["side by side", (i) => spot((s) => `.s${i}[data-${s}="${i}"]`)],
  [
    "in a condition",
    (i) =>
      `.s${i} { @media print { ${spot((s) => `&[data-${s}="${i}"]`)} } @media print { &[data-${STATES[0]}="${i}"] { left: 2px } } }`,
  ],
];

/** How many spots lack a declaration of one of their states. */
function lost(css: string, spots: number): number {
  const found = new Set<string>();
  for (const { selector, declarations } of rulesOf(css))
    for (const [, i, state] of selector.matchAll(
      /\.s(\d+)\[data-(\w+)="\d+"\]/g,
    ))
      for (const property of Object.keys(declarations))
        found.add(`${i} ${state} ${property}`);
  let count = 0;
  for (let i = 0; i < spots; i++)
    if (
      STATES.some(
        (state) =>
          !found.has(`${i} ${state} top`) || !found.has(`${i} ${state} left`),
      )
    )
      count++;
  return count;
}

const sheet = (shape: (i: number) => string, spots: number) =>
  Array.from({ length: spots }, (_, i) => shape(i)).join("\n");

describe("optimized", () => {
  it.each(SHAPES)("keeps every rule, %s", (_, shape) => {
    const css = optimized(sheet(shape, SPOTS));
    expect(lost(css, SPOTS)).toBe(0);
    // An app's own build runs lightningcss over what we ship, and finds nothing left to merge twice.
    expect(lost(optimize(css, { minify: false }).code, SPOTS)).toBe(0);
  });

  // Once this fails, lightningcss is mended, and Tailwind's `optimize` will do by itself.
  it("is needed: lightningcss alone loses some", () => {
    const spots = SPOTS * 10;
    const css = sheet(SHAPES[0][1], spots);
    expect(lost(optimize(css, { minify: false }).code, spots)).toBeGreaterThan(
      0,
    );
  });

  it("merges the rules one selector has, and those that declare the same", () => {
    const css = optimized(`.a {
      color: red;
      ${spot((s) => `&[data-${s}]`)}
      &:hover { top: 1px }
    }`);
    expect(rulesOf(css).map((rule) => rule.selector)).toEqual([
      ".a",
      ".a[data-open], .a[data-on], .a[data-held]",
      ".a:hover",
    ]);
    expect(css).not.toContain("--orz-apart");
  });

  it("files a rule for several classes under each, where they weigh the same", () => {
    const selectors = (css: string) =>
      rulesOf(optimized(css)).map((rule) => rule.selector);
    // What nesting under a list comes to, before a pseudo-element too.
    expect(selectors(".a, .b[data-x] .c { &:hover { top: 1px } }")).toEqual([
      ":is(.a, .b[data-x] .c):hover",
    ]);
    expect(selectors(".a, .b { &:hover::after { top: 1px } }")).toEqual([
      ".a:hover:after, .b:hover:after",
    ]);
    expect(selectors(".p > :is(.a, [data-b]):not(.c) { top: 1px }")).toEqual([
      ".p > .a:not(.c), .p > [data-b]:not(.c)",
    ]);
    // No weight to a list of its own, so each branch keeps to one.
    expect(selectors(".p :where(.a, .b > .c) { top: 1px }")).toEqual([
      ".p :where(.a), .p :where(.b > .c)",
    ]);
    // Nor a name to `.b *`, so writing it out would gain nothing.
    expect(selectors(":where(.b, .b *):hover { top: 1px }")).toEqual([
      ":where(.b, .b *):hover",
    ]);
    expect(selectors(":is(.a, .b .c):hover { top: 1px }")).toEqual([
      ":is(.a, .b .c):hover",
    ]);
    // A subject with a name of its own is filed by that.
    expect(selectors(".a:is(.b, .c) { top: 1px }")).toEqual([".a:is(.b, .c)"]);
  });

  it("merges no rule over one between, nor a keyframe's steps", () => {
    const css = optimized(`
      .a { top: 1px } .b { top: 2px } .a { left: 1px } .b { right: 2px }
      @keyframes spin { 10% { top: 1px } 20% { top: 1px } 30% { left: 0 } }
    `);
    expect(rulesOf(css).map((rule) => rule.selector)).toEqual([
      ".a",
      ".b",
      ".a",
      ".b",
      "10%",
      "20%",
      "30%",
    ]);
  });

  // Tailwind's `optimize`, or its Vite or PostCSS plugin, which runs that in a build by itself: an
  // app here builds with `optimizedTailwind(tailwindcss)` of scripts/optimized-tailwind.ts.
  it("is what every script, test and build here optimizes with", () => {
    const own = [
      "packages/ui/scripts/optimize-css.ts",
      "packages/ui/test/optimize-css.test.ts",
      // Holds the dev server's plugins to those of Tailwind's own.
      "apps/docs/test/optimized-tailwind.test.ts",
    ];
    expect(
      sourcesIn(ROOT)
        .map((path) => relative(ROOT, path))
        .filter((path) => !own.includes(path))
        .filter((path) =>
          optimizesItself(readFileSync(join(ROOT, path), "utf8")),
        ),
    ).toEqual([]);
  });

  it.each([
    'import { compile, optimize } from "@tailwindcss/node";',
    'const { optimize } = requireUi("@tailwindcss/node");',
    'import tailwindcss from "@tailwindcss/vite";\nexport default { plugins: [tailwindcss()] };',
    'import tw from "@tailwindcss/vite";\nplugins: [react(), tw({ optimize: true })]',
    'import tailwindcss from "@tailwindcss/postcss";\nplugins: [tailwindcss]',
    'const { default: tailwindcss } = await import("@tailwindcss/vite");',
  ])("would be told of `%s`", (source) => {
    expect(optimizesItself(source)).toBe(true);
  });
});

/** Whether a source has Tailwind optimize for it, by `optimize` or by one of its plugins. */
function optimizesItself(source: string): boolean {
  if (/\boptimize\b[^;]*["']@tailwindcss\/node["']/.test(source)) return true;
  if (/["']@tailwindcss\/postcss["']/.test(source)) return true;
  if (/\bimport\(\s*["']@tailwindcss\/vite["']/.test(source)) return true;
  const [, plugin] =
    /\bimport\s+(\w+)\s+from\s+["']@tailwindcss\/vite["']/.exec(source) ?? [];
  return plugin !== undefined && new RegExp(`\\b${plugin}\\(`).test(source);
}

/** What a build or an install writes, and no one edits. */
const WRITTEN = ["node_modules", "dist", "storybook-static"];

/** Every script and module of the workspace, the configs in a dot directory among them. */
function sourcesIn(root: string): string[] {
  const found: string[] = [];
  const visit = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!WRITTEN.includes(entry.name)) visit(path);
      } else if (/\.[cm]?[jt]sx?$/.test(entry.name)) found.push(path);
    }
  };
  for (const dir of ["apps", "packages", "scripts"]) visit(join(root, dir));
  return found;
}
