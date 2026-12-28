import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import { describe, expect, it } from "vitest";

// Source text and data read from the left on any page, the frame round them turning with it: from
// the right, `if (a) {` ends in its opening brace, `[2 items]` reads `[items 2]` and ⌘C C⌘ (UI-710). It is
// in each part's base file, so it stays with the look turned off.

const PACKAGES = join(import.meta.dirname, "../..");

const PINNED: [file: string, part: string][] = [
  ["ui/src/css/dropdown-menu.base.css", ".orz-dropdown-menu-shortcut"],
  ["ui/src/css/inline-code.base.css", ".orz-inline-code"],
  ["ui/src/css/kbd.base.css", ".orz-kbd"],
  ["ui-ansi/src/css/ansi-view.base.css", ".orz-ansi-view-scroller"],
  ["ui-asciinema/src/css/asciinema-player.base.css", ".orz-cast-screen"],
  [
    "ui-chart/src/css/calendar-heatmap.base.css",
    ".orz-calendar-heatmap-scroller",
  ],
  ["ui-chart/src/css/chart.base.css", ".orz-chart-plot"],
  ["ui-chart/src/css/chart.base.css", ".orz-chart-readout"],
  ["ui-code/src/css/code-block.base.css", ".orz-code-block-view"],
  ["ui-code/src/css/code-block.base.css", ".orz-code-block-plain"],
  ["ui-code/src/css/code-block.base.css", ".orz-code-block-diff"],
  ["ui-code/src/css/patch-view.base.css", ".orz-patch-view"],
  ["ui-code/src/css/patch-view.base.css", ".orz-patch-view-menu-path"],
  ["ui-code/src/css/patch-view.base.css", ".orz-patch-view-counts"],
  ["ui-codemirror/src/css/code-editor.base.css", ".orz-code-editor"],
  ["ui-hex/src/css/hex.base.css", ".orz-hex-scroller"],
  ["ui-hex/src/css/hex-inspector.base.css", ".orz-hex-inspector-value"],
  ["ui-markdown/src/css/markdown.base.css", ":where(pre, code)"],
  ["ui-markdown/src/css/markdown.base.css", ".orz-markdown-frontmatter"],
  ["ui-mermaid/src/css/mermaid.base.css", ".orz-mermaid-source"],
];

const named = (selector: string, part: string) =>
  selector.split(/[\s,()]+|(?=:)/).some((piece) => piece === part) ||
  selector.endsWith(part);

describe("source text", () => {
  it.each(PINNED)("reads from the left in %s, %s", (file, part) => {
    const found: string[] = [];
    postcss
      .parse(readFileSync(join(PACKAGES, file), "utf8"))
      .walkDecls("direction", (decl) => {
        const rule = decl.parent as postcss.Rule;
        if (named(rule.selector, part)) found.push(decl.value);
      });
    expect(found).toEqual(["ltr"]);
  });
});
