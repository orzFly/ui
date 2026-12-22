import { describe, expect, it, vi } from "vitest";
import { sel } from "../src/names.ts";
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

  it("leaves the svg's size to css/mermaid.base.css, which no inline style may beat", async () => {
    const { renderDiagram } = await fresh();
    for (const source of [FLOW, SEQUENCE]) {
      const result = await renderDiagram(source, FONTS);
      if (!result.ok) throw new Error(result.error);
      const svg = svgOf(result.svg);
      expect(svg.getAttribute("width")).toBe(String(result.width));
      expect(svg.getAttribute("style") ?? "").not.toMatch(
        /(^|;)\s*(max-)?(width|height)\s*:/,
      );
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

describe("a diagram's images", () => {
  const LOGO = "https://pictures.example/logo.png?a=1&b=2";
  const OTHER = "https://pictures.example/other.png";
  const nodes = `  A@{ img: "${LOGO}", label: "Logo", w: 60, h: 60 } --> B[Done]
  B --> C@{ img: "${OTHER}", w: 40, h: 40 } --> D@{ img: "${LOGO}", w: 60, h: 60 }`;
  const draw = async (
    source: string,
    image?: (href: string) => string | null,
  ) => {
    const { renderDiagram } = await fresh();
    const result = await renderDiagram(source, {
      ...FONTS,
      ...(image && { image }),
    });
    if (!result.ok) throw new Error(result.error);
    return { ...result, root: svgOf(result.svg) };
  };
  const hrefs = (root: Element) =>
    [...root.querySelectorAll("image")].map((el) => el.getAttribute("href"));
  const box = (el: Element) =>
    ["x", "y", "width", "height"].map((name) => el.getAttribute(name));

  it.each(["flowchart LR", "swimlane-beta LR"])(
    "are drawn from the source's addresses in a %s nobody is asked about",
    async (type) => {
      const { root, images } = await draw(`${type}\n${nodes}`);
      expect(hrefs(root).toSorted()).toEqual([LOGO, LOGO, OTHER].toSorted());
      expect(images).toBeUndefined();
    },
  );

  it.each(["flowchart LR", "swimlane-beta LR"])(
    "are drawn from the answers in a %s, each address asked about once, as written",
    async (type) => {
      const image = vi.fn((href: string) => `/proxy?"<${href}`);
      const { root, images } = await draw(`${type}\n${nodes}`, image);
      expect(image.mock.calls.flat().toSorted()).toEqual([LOGO, OTHER]);
      expect(new Set(hrefs(root))).toEqual(
        new Set([`/proxy?"<${LOGO}`, `/proxy?"<${OTHER}`]),
      );
      expect(root.querySelectorAll("image")).toHaveLength(3);
      expect(images).toEqual(
        new Map([
          [LOGO, `/proxy?"<${LOGO}`],
          [OTHER, `/proxy?"<${OTHER}`],
        ]),
      );
    },
  );

  it("hold their place where the answer is null, moving nothing", async () => {
    const source = `flowchart LR\n${nodes}`;
    const all = await draw(source);
    const some = await draw(source, (href) => (href === LOGO ? null : href));
    expect(hrefs(some.root)).toEqual([OTHER]);
    const held = [
      ...some.root.querySelectorAll(sel("orz-mermaid-image-place")),
    ];
    expect(held.map(box)).toEqual(
      [...all.root.querySelectorAll("image")]
        .filter((el) => el.getAttribute("href") === LOGO)
        .map(box),
    );
    expect([some.width, some.height]).toEqual([all.width, all.height]);
    expect(some.root.textContent).toContain("Logo");
  });

  it("take an address as answered, whatever pele would make of it", async () => {
    for (const answer of [
      "/proxy?of=a%5Cn.png",
      "blob:https://app.example/1-2",
      "data:image/png;base64,AAAA",
    ]) {
      const { root } = await draw(
        `flowchart LR\n  A@{ img: "${OTHER}", label: "x" }`,
        () => answer,
      );
      expect(hrefs(root)).toEqual([answer]);
    }
  });

  it("cannot be passed off as an answer", async () => {
    const image = vi.fn(() => null);
    const { root } = await draw(
      `flowchart LR\n  A@{ img: "orz-image:1", label: "x" } --> B["<image href=orz-image:0 x=1/>"]\n  B --> C@{ img: "${OTHER}" }`,
      image,
    );
    expect(image.mock.calls).toEqual([["orz-image:1"], [OTHER]]);
    expect(hrefs(root)).toEqual([]);
    expect(root.querySelectorAll(sel("orz-mermaid-image-place"))).toHaveLength(
      2,
    );
  });

  it("are asked about in a pair laid out alike", async () => {
    const { renderDiagram, renderTurnedLoaded } = await fresh();
    await renderDiagram(FLOW, FONTS);
    const turned = renderTurnedLoaded(`flowchart LR\n${nodes}`, {
      ...FONTS,
      image: () => null,
    });
    if (!turned?.ok) throw new Error("not drawn");
    expect(hrefs(svgOf(turned.svg))).toEqual([]);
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
