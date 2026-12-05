import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's
// class, which node:fs refuses as a file URL.
const STYLES = readFileSync(join(import.meta.dirname, "../styles.css"), "utf8");

describe("styles.css", () => {
  it("styles the markdown body", () => {
    expect(STYLES).toContain(".markdown-body");
  });

  // These rules came out of an app whose review and diagram surfaces this
  // package does not ship; a leftover selector would be dead weight at best.
  it("carries no app-only spec or mermaid rules", () => {
    expect(STYLES).not.toMatch(/spec-/);
    expect(STYLES).not.toMatch(/mermaid/);
  });

  // The package's components render no utility classes, so the file needs no
  // @source, and it imports nothing a consumer has not already imported.
  it("uses no Tailwind directives", () => {
    expect(STYLES).not.toMatch(/@(apply|source|import)\b/);
  });

  it("draws inline code with @orz/ui's code tokens, and under raymond only its edge", () => {
    const flat = STYLES.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
    // Every block opened by `selector {`, a nested `@variant` block included.
    const blocks = (selector: string) =>
      [
        ...flat.matchAll(
          new RegExp(`${selector} \\{ ([^{}]*(?:\\{[^{}]*\\}[^{}]*)*)\\}`, "g"),
        ),
      ].map((m) => m[1]);
    const code = blocks("\\.markdown-body code");
    const plain = code.filter((body) => !body.includes("@variant"));
    const raymond = code.filter((body) => body.includes("@variant raymond"));
    expect(plain.join(" ")).toContain(
      "background-color: --theme(--color-code inline);",
    );
    expect(plain.join(" ")).toContain(
      "color: --theme(--color-code-ink inline);",
    );
    expect(raymond.join(" ")).toContain("background-color: transparent;");
    expect(raymond.join(" ")).toContain("color: inherit;");
    const fenced = blocks("\\.markdown-body pre code").filter(
      (body) => !body.includes("@variant"),
    );
    expect(fenced.join(" ")).toContain("color: inherit;");
  });
});
