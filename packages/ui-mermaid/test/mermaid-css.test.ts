import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { renderDiagram } from "../src/render.ts";

// The ink and the grounds, which stay with the look off, and what the look adds.
const FILES = ["mermaid.base.css", "mermaid.css"].map((file) =>
  readFileSync(join(import.meta.dirname, "../src/css", file), "utf8"),
);

/** The `--pele-*` variables the package's wrappers set. */
function mapped(): Set<string> {
  return new Set(
    FILES.flatMap((css) => {
      const block =
        /\.orz-mermaid-diagram,\s*\.orz-mermaid-drawing\s*\{([^}]*)\}/.exec(
          css,
        )?.[1];
      if (block === undefined) throw new Error("a file with no mapping block");
      return [...block.matchAll(/(--pele-[\w-]+)\s*:/g)].map(
        (m) => m[1] as string,
      );
    }),
  );
}

// Handed to pele as it measures, so the drawing's fonts are the measured ones;
// and the ink on a fill the author wrote into the source, which no theme knows.
const UNMAPPED = new Set([
  "--pele-font",
  "--pele-font-mono",
  "--pele-fg-on-light",
  "--pele-fg-on-dark",
]);

const SOURCES = {
  gantt: `gantt
  dateFormat YYYY-MM-DD
  title Release plan
  section Build
  Registry  :done, a1, 2026-01-05, 7d
  Renderers :active, a2, after a1, 10d
  Review    :crit, a3, after a2, 2d
  section Ship
  Publish   :a4, after a3, 3d`,
  pie: `pie title Labels
  "bug" : 12
  "feature" : 30
  "chore" : 8`,
  flowchart: `flowchart LR
  subgraph build [Build]
    a[Request] --> b{Signed in?}
  end
  b -- yes --> c[Board]
  b -- no --> d([Sign in])`,
  sequence: `sequenceDiagram
  participant A as Browser
  A->>B: POST /cards
  alt created
    B-->>A: 201
  else refused
    B-->>A: 403
  end
  Note over A,B: retried once`,
  class: `classDiagram
  class Card {
    +number id
    +move(status)
  }
  Card "1" --> "*" Comment`,
};

describe("the diagram's css", () => {
  it.each(Object.entries(SOURCES))(
    "sets every variable pele paints a %s with",
    async (_type, source) => {
      const result = await renderDiagram(source, {
        fontFamily: "sans-serif",
        fontFamilyMono: "monospace",
      });
      if (!result.ok) throw new Error(result.error);
      const used = new Set(
        [...result.svg.matchAll(/var\((--pele-[\w-]+)/g)].map((m) => m[1]),
      );
      expect(used.size).toBeGreaterThan(0);
      const set = mapped();
      expect(
        [...used].filter((name) => !UNMAPPED.has(name) && !set.has(name)),
      ).toEqual([]);
    },
  );
});
