import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// pierre draws in its shadow root, which reads these from diffs-container, the element it
// renders; the plain text shown before it lands draws in font-mono (code-block-look.test.tsx).
const STYLES = readFileSync(
  join(import.meta.dirname, "../src/css/code-block.css"),
  "utf8",
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");

describe("pierre's faces", () => {
  it("are the page's, set on every diffs-container", () => {
    const first = STYLES.indexOf("diffs-container {");
    expect(first).toBeGreaterThanOrEqual(0);
    const body = STYLES.slice(first, STYLES.indexOf("}", first));
    expect(body).toContain("--diffs-font-family: var(--font-mono);");
    expect(body).toContain("--diffs-header-font-family: var(--font-ui);");
  });
});

describe("pierre's line numbers", () => {
  it("take the muted foreground on every diffs-container", () => {
    const first = STYLES.indexOf("diffs-container {");
    const body = STYLES.slice(first, STYLES.indexOf("}", first));
    expect(body).toContain(
      "--diffs-fg-number-override: var(--muted-foreground);",
    );
  });
});
