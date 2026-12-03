import { describe, expect, it, vi } from "vitest";
import { errorSummary, scratchHost } from "../src/render.ts";

const pele = vi.hoisted(() => ({ failImports: 0, imports: 0 }));

// The real engine, unless a case makes its import fail.
vi.mock("pele/lazy", async (importOriginal) => {
  pele.imports++;
  if (pele.failImports > 0) {
    pele.failImports--;
    throw new Error("Failed to fetch dynamically imported module");
  }
  return importOriginal();
});

/**
 * render.ts as a page that has drawn nothing yet holds it, its engine not imported. pele's own
 * record of the diagram types it has loaded lasts the whole file.
 */
async function fresh() {
  vi.resetModules();
  return import("../src/render.ts");
}

const FONTS = { fontFamily: '"Noto Sans", sans-serif', fontFamilyMono: "mono" };
const FLOW =
  "flowchart LR\n  a[Request] --> b{Signed in?}\n  b -- yes --> c[Board]";
const SEQUENCE =
  "sequenceDiagram\n  participant A as Browser\n  A->>B: POST /cards\n  B-->>A: 201";
const WIDE = `flowchart LR\n${Array.from(
  { length: 8 },
  (_, i) => `  s${i}[Step ${i}] --> s${i + 1}[Step ${i + 1}]`,
).join("\n")}`;

function svgOf(markup: string): SVGSVGElement {
  const host = document.createElement("div");
  host.innerHTML = markup;
  const svg = host.querySelector("svg");
  if (svg === null) throw new Error("no svg");
  return svg;
}

describe("renderDiagram", () => {
  // Runs first: once the engine has been imported, the mock keeps the module
  // for the rest of the file.
  it("reports an engine that fails to load, and fetches it again next time", async () => {
    const { renderDiagram } = await fresh();
    pele.failImports = 1;
    // In vitest's words, which wrap the factory's error.
    expect(await renderDiagram(FLOW, FONTS)).toEqual({
      ok: false,
      error: expect.any(String),
    });
    expect((await renderDiagram(FLOW, FONTS)).ok).toBe(true);
    expect(pele.imports).toBe(2);
  });

  it("draws a flowchart and a sequence diagram, at the size it reports", async () => {
    const { renderDiagram } = await fresh();
    for (const [source, type] of [
      [FLOW, "pele-flowchart"],
      [SEQUENCE, "pele-sequence"],
    ] as const) {
      const result = await renderDiagram(source, FONTS);
      if (!result.ok) throw new Error(result.error);
      const svg = svgOf(result.svg);
      expect(svg.classList.contains("pele")).toBe(true);
      expect(svg.classList.contains(type)).toBe(true);
      expect(result.width).toBeGreaterThan(0);
      expect(result.height).toBeGreaterThan(0);
      expect(svg.getAttribute("width")).toBe(String(result.width));
      expect(svg.getAttribute("height")).toBe(String(result.height));
    }
  });

  it("measures in the fonts it is given", async () => {
    const { renderDiagram } = await fresh();
    const result = await renderDiagram(FLOW, FONTS);
    if (!result.ok) throw new Error(result.error);
    const style = svgOf(result.svg).getAttribute("style") ?? "";
    expect(style).toContain('--pele-font,"Noto Sans", sans-serif');
    expect(style).toContain("--pele-font-mono,mono");
  });

  it("lays a wide diagram out within the width given", async () => {
    const { renderDiagram } = await fresh();
    const natural = await renderDiagram(WIDE, FONTS);
    const fitted = await renderDiagram(WIDE, { ...FONTS, maxWidth: 320 });
    if (!natural.ok || !fitted.ok) throw new Error("not drawn");
    expect(natural.width).toBeGreaterThan(320);
    expect(fitted.width).toBeLessThanOrEqual(320);
    expect(fitted.height).toBeGreaterThan(natural.height);
  });

  it("gives each drawing ids of its own", async () => {
    const { renderDiagram } = await fresh();
    const titled = "flowchart LR\n  accTitle: Steps\n  a --> b";
    const ids = await Promise.all(
      [0, 1].map(async () => {
        const result = await renderDiagram(titled, FONTS);
        if (!result.ok) throw new Error(result.error);
        return svgOf(result.svg).querySelector("title")?.id;
      }),
    );
    expect(ids[0]).toMatch(/^diagram-\d+-title$/);
    expect(ids[1]).toMatch(/^diagram-\d+-title$/);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it("reports a source that does not parse in the parser's words", async () => {
    const { renderDiagram } = await fresh();
    const result = await renderDiagram(
      "flowchart LR\n  A[start --> B[[end",
      FONTS,
    );
    if (result.ok) throw new Error("drawn");
    expect(errorSummary(result.error)).toMatch(
      /^Parse error on line 2: Expecting .+, got '[^']+'$/,
    );
    expect(errorSummary(result.error)).not.toContain("\n");
  });

  it("reports a source of no type it knows", async () => {
    const { renderDiagram } = await fresh();
    expect(await renderDiagram("hello world", FONTS)).toEqual({
      ok: false,
      error: "No diagram type detected for the given text.",
    });
  });
});

describe("renderLoaded and parseLoaded", () => {
  it("answer nothing until the engine and the diagram's type are in, then there and then", async () => {
    const { parseLoaded, renderDiagram, renderLoaded } = await fresh();
    expect(renderLoaded(FLOW, FONTS)).toBeNull();
    expect(parseLoaded(FLOW)).toBeNull();

    await renderDiagram(FLOW, FONTS);
    const drawn = renderLoaded(FLOW, FONTS);
    expect(drawn?.ok).toBe(true);
    expect(parseLoaded(FLOW)?.type).toBe("flowchart");
    // The engine is in, a pie chart's chunk is not: nothing in this file
    // draws one.
    const pie = 'pie\n  "a" : 1\n  "b" : 2';
    expect(renderLoaded(pie, FONTS)).toBeNull();
    expect(parseLoaded(pie)).toBeNull();
  });

  it("parse nothing from a source that does not parse", async () => {
    const { parseLoaded, renderDiagram } = await fresh();
    await renderDiagram(FLOW, FONTS);
    expect(parseLoaded("flowchart LR\n  A[start --> B[[end")).toBeNull();
  });
});

describe("scratchHost", () => {
  it("is hidden but laid out, fixed, and out of the accessibility tree", () => {
    const host = scratchHost();
    try {
      expect(host.isConnected).toBe(true);
      // Hidden, not display: none: getBBox() needs a layout box.
      expect(host.style.visibility).toBe("hidden");
      expect(host.style.position).toBe("fixed");
      expect(host.getAttribute("aria-hidden")).toBe("true");
    } finally {
      host.remove();
    }
  });
});

describe("errorSummary", () => {
  it("keeps a single-line error as it is", () => {
    expect(errorSummary("No diagram type detected")).toBe(
      "No diagram type detected",
    );
  });

  it("sums up a parse error as where it failed and what it got", () => {
    expect(
      errorSummary(
        "Parse error on line 2:\n  A[start --> B[[end\n---------------^\nExpecting 'SQE', 'UNICODE_TEXT', 'TEXT', 'TAGSTART', got 'SUBROUTINESTART'",
      ),
    ).toBe(
      "Parse error on line 2: Expecting 'SQE', 'UNICODE_TEXT', 'TEXT', 'TAGSTART', got 'SUBROUTINESTART'",
    );
  });
});
