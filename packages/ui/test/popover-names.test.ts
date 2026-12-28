// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseSync } from "vite";
import { expect, it } from "vitest";

// A popover is a `dialog` to a screen reader, and one without a name is read as "dialog" alone.
// The library's own, and those of its docs, stories and demos, are each given one, or a role of
// their own: what an app is told to do on the Accessibility page.

const ROOT = join(import.meta.dirname, "../../..");
const NAMES = ["aria-label", "aria-labelledby"];

// biome-ignore lint/suspicious/noExplicitAny: ESTree from oxc, walked generically
type Node = any;

/** Each dialog `source` draws without a word on what it is, by line. */
function nameless(file: string, source: string): number[] {
  const { program, errors } = parseSync(file, source);
  if (errors.length > 0) throw new Error(`${file}: ${errors[0]?.message}`);
  const lines: number[] = [];
  const walk = (node: Node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null || typeof node !== "object") return;
    if (node.type === "JSXOpeningElement") {
      const given = new Map<string, Node>(
        node.attributes
          .filter((at: Node) => at.type === "JSXAttribute")
          .map((at: Node) => [at.name.name, at.value]),
      );
      const role = given.get("role");
      const dialog =
        role?.value === "dialog" ||
        (node.name.name === "PopoverContent" && !given.has("role"));
      if (dialog && !NAMES.some((name) => given.has(name))) {
        lines.push(source.slice(0, node.start).split("\n").length);
      }
    }
    for (const value of Object.values(node)) walk(value);
  };
  walk(program);
  return lines;
}

it("finds a popover without a name, and lets one with a name or a role be", () => {
  const source = `
    const a = <PopoverContent className="w-64">words</PopoverContent>;
    const b = <PopoverContent aria-label="Rename" />;
    const c = <PopoverContent role="status" />;
    const d = <PopoverContent role="dialog" />;
    const e = <div role="dialog" aria-labelledby={id} />;
  `;
  expect(nameless("fixture.tsx", source)).toEqual([2, 5]);
});

it("is given a name wherever the workspace draws one", () => {
  const files = globSync("{packages,apps}/*/{src,drafting}/**/*.tsx", {
    cwd: ROOT,
  });
  expect(files.length).toBeGreaterThan(100);
  // PopoverContent itself, which passes on what it is given.
  const own = join("packages", "ui", "src", "components", "popover.tsx");
  const found = files
    .filter((file) => file !== own)
    .flatMap((file) => {
      const path = join(ROOT, file);
      return nameless(path, readFileSync(path, "utf8")).map(
        (line) => `${relative(ROOT, path)}:${line}`,
      );
    });
  expect(
    found,
    "Give the popover an aria-label saying what it holds, as a dialog's title does.",
  ).toEqual([]);
});
