import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// pierre draws in its shadow root, which reads these from diffs-container, the element it
// renders; the plain text shown before it lands draws in font-mono (code-block-look.test.tsx).
const styles = (file: string) =>
  readFileSync(join(import.meta.dirname, "../src/css", file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

/** What `file` declares on pierre's own element. */
function declared(file: string): string {
  const css = styles(file);
  const first = css.indexOf("diffs-container {");
  expect(first).toBeGreaterThanOrEqual(0);
  return css.slice(first, css.indexOf("}", first));
}

describe("pierre's faces", () => {
  it("are the page's, set on every diffs-container", () => {
    // With the look off as well: what stands in wraps as pierre does only in one face.
    const body = declared("code-block.base.css");
    expect(body).toContain(
      "--diffs-font-family: var(--orz-font-mono, monospace);",
    );
    expect(body).toContain("--diffs-header-font-family: var(--orz-font-ui);");
  });
});

describe("pierre's line numbers", () => {
  it("take the muted foreground on every diffs-container", () => {
    expect(declared("code-block.css")).toContain(
      "--diffs-fg-number-override: var(--orz-muted-foreground);",
    );
  });
});
