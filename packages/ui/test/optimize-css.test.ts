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
    expect(lost(optimized(sheet(shape, SPOTS)), SPOTS)).toBe(0);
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

  it("is what every script and test here optimizes with", () => {
    const own = ["scripts/optimize-css.ts", "test/optimize-css.test.ts"].map(
      (file) => join("packages/ui", file),
    );
    const dirs = ["scripts"];
    for (const group of ["packages", "apps"])
      for (const name of readdirSync(join(ROOT, group)))
        for (const dir of ["scripts", "test", "src/vite"])
          dirs.push(join(group, name, dir));
    const direct: string[] = [];
    for (const dir of dirs) {
      let files: string[];
      try {
        files = readdirSync(join(ROOT, dir), {
          recursive: true,
          encoding: "utf8",
        });
      } catch {
        continue;
      }
      for (const file of files) {
        if (!/\.[cm]?tsx?$/.test(file)) continue;
        const path = relative(ROOT, join(ROOT, dir, file));
        if (own.includes(path)) continue;
        const source = readFileSync(join(ROOT, path), "utf8");
        if (/\boptimize\b[^;]*["']@tailwindcss\/node["']/.test(source))
          direct.push(path);
      }
    }
    expect(direct).toEqual([]);
  });
});
