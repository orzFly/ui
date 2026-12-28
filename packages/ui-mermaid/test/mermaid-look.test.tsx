import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { APART, apart, VISIONS } from "../../../scripts/colour-vision.ts";
import { inksOf } from "../../themes/src/index.ts";
import { WRITTEN_IN } from "../../themes/src/series.ts";
import { labOfValue } from "../../themes/src/tag.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";
import { compiledFile, partCascaded } from "../../ui/test/part-css.ts";
import {
  ColumnDiagram,
  DiagramDrawing,
  ErrorLine,
} from "../src/diagram-parts.tsx";
import { MermaidBlock } from "../src/mermaid-block.tsx";
import { partClass } from "../src/names.ts";
import { renderDiagram } from "../src/render.ts";

const SVG =
  '<svg width="200" height="80"><rect class="orz-mermaid-image-place"/></svg>';

const looks = (el: Element | null, properties: string[]) => {
  if (el === null) throw new Error("nothing drawn");
  return Object.fromEntries(properties.map((p) => [p, partCascaded(el, p)]));
};
const first = (root: Element) => root.firstElementChild as HTMLElement;

describe("a diagram in a column", () => {
  it("shrinks to 75% of its natural width, then scrolls in its own box", () => {
    const { container } = render(<ColumnDiagram svg={SVG} width={200} />);
    const diagram = first(container);
    expect(diagram.style.getPropertyValue("--orz-diagram-width")).toBe("200px");
    expect(partCascaded(diagram, "overflow-x")).toBe("auto");
    expect(partCascaded(diagram, "padding-top")).toBeUndefined();
    const svg = looks(diagram.querySelector("svg"), [
      "width",
      "min-width",
      "max-width",
      "height",
      "display",
    ]);
    expect(svg).toMatchObject({
      "max-width": "none",
      height: "auto",
      display: "block",
    });
    expect(svg.width).toBe("min(var(--orz-diagram-width, 100%), 100%)");
    // Not in `width`: an app's `svg { max-width: 100% }` would shrink it past the floor.
    expect(svg["min-width"]).toBe("calc(var(--orz-diagram-width, 100%) * .75)");
  });

  it("has the room round it a block's column is measured less", () => {
    const { container } = render(
      <ColumnDiagram svg={SVG} width={200} padded />,
    );
    // `ColumnWidth inset={32}` in mermaid-block.tsx.
    expect(partCascaded(first(container), "padding-left")).toBe("1rem");
  });
});

// Counted, a wide diagram and a long line of a source made an auto column of a grid as wide as
// themselves; left out of the block's own width too, a diagram in a row would have none (UI-671).
describe("the column a diagram stands in", () => {
  const column = async (source: string) => {
    const { container } = render(<MermaidBlock source={source} />);
    await waitFor(() =>
      expect(
        container.querySelector(
          ".orz-mermaid-diagram > svg, .orz-mermaid-error",
        ),
      ).not.toBeNull(),
    );
    return container.querySelector(".orz-mermaid-column") as Element;
  };

  it.each([
    ["a diagram", "flowchart LR\n  a --> b"],
    ["a source that does not parse", "flowchart LR\n  a[start --> b[[end"],
  ])(
    "asks for no width for %s, and for all of it at most",
    async (_, source) => {
      const el = await column(source);
      expect(looks(el, ["display", "grid-template-columns"])).toEqual({
        display: "grid",
        "grid-template-columns": "minmax(0, auto)",
      });
      // One track, whose rows are no taller than what stands in them.
      expect(partCascaded(el, "align-content")).toBe("start");
      for (const child of el.children)
        expect(partCascaded(child, "contain")).toBeUndefined();
    },
  );

  it("is asked for a diagram's width as written, though it was laid out again in less", () => {
    const { container } = render(
      <ColumnDiagram svg={SVG} width={200} natural={900} />,
    );
    const diagram = first(container);
    expect(diagram.style.getPropertyValue("--orz-diagram-natural-width")).toBe(
      "900px",
    );
    const line = (property: string) =>
      partCascaded(diagram, property, { pseudo: "::after" });
    expect(line("content")).toBe('""');
    expect(line("display")).toBe("grid");
    expect(line("grid-template-columns")).toBe(
      "minmax(0, var(--orz-diagram-natural-width, 0))",
    );
  });
});

describe("a drawing a box sizes", () => {
  it("is as wide as the box, and fills one with a height where asked", () => {
    const { container } = render(<DiagramDrawing svg={SVG} />);
    const drawing = first(container);
    expect(looks(drawing, ["display", "height"])).toEqual({
      display: "block",
      height: undefined,
    });
    expect(looks(drawing.querySelector("svg"), ["width", "height"])).toEqual({
      width: "100%",
      height: "auto",
    });
    const filled = first(render(<DiagramDrawing svg={SVG} fill />).container);
    expect(looks(filled, ["width", "height"])).toEqual({
      width: "100%",
      height: "100%",
    });
  });

  it("dashes the frame of a picture left out, in the diagram's border", () => {
    const { container } = render(<DiagramDrawing svg={SVG} />);
    expect(
      looks(container.querySelector("rect"), ["fill", "stroke"]),
    ).toMatchObject({ fill: "none", stroke: "var(--pele-border)" });
    expect(partCascaded(first(container), "--pele-border")).toBe(
      "var(--orz-input)",
    );
  });
});

describe("with the look off", () => {
  it("keeps the page's ink and grounds, and an empty frame for a picture left out", () => {
    const base = compiledFile("mermaid.base.css");
    // pele's own are fixed for a light page, and an svg fills a shape in black.
    for (const kept of [
      "--pele-line: var(--orz-foreground)",
      "--pele-surface: var(--orz-muted)",
      "fill: none",
    ])
      expect(base).toContain(kept);
  });
});

describe("the parser's complaint", () => {
  const drawn = (className?: string) =>
    first(
      first(
        render(
          <div className={className}>
            <ErrorLine error="Expecting 'SQE'" />
          </div>,
        ).container,
      ),
    );
  const properties = [
    "margin-bottom",
    "background-color",
    "padding-left",
    "flex-shrink",
  ];

  it("is a strip in a trace of the danger colour over the source, with no paragraph's room", () => {
    expect(looks(drawn(), properties)).toEqual({
      "margin-bottom": "0",
      "background-color":
        "color-mix(in oklab, var(--orz-destructive) 8%, var(--orz-card))",
      "padding-left": "var(--orz-content-inset, .75rem)",
      "flex-shrink": undefined,
    });
  });

  it("stands in the side's own room in a comparison", () => {
    expect(looks(drawn(partClass("mermaid-side-failed")), properties)).toEqual({
      "margin-bottom": "0",
      "background-color": "#0000",
      "padding-left": "0",
      "flex-shrink": undefined,
    });
  });

  it("stays whole over a source that scrolls in the viewer", () => {
    expect(
      looks(drawn(partClass("mermaid-failed")), properties)["flex-shrink"],
    ).toBe("0");
  });
});

/** A hex as the build writes it. */
const short = (hex: string) => hex.replace(/^#(.)\1(.)\2(.)\3$/, "#$1$2$3");

// pele writes them in the ground's colour, a grey on a dark card.
describe("the words on a fill", () => {
  it.each([
    ["pie", 'pie\n "Docs" : 45\n "API" : 30\n "Assets" : 25', 3],
    ["treemap", 'treemap-beta\n"All"\n  "Docs": 10\n  "API": 20', 4],
    ["git graph", 'gitGraph\n commit id: "one"\n branch next\n commit', 2],
    ["timeline", "timeline\n 2024 : Draft\n 2025 : Release", 2],
    [
      "gantt",
      "gantt\n dateFormat YYYY-MM-DD\n Build it :2026-01-01, 9d\n Ship it :crit, 2026-01-02, 9d",
      2,
    ],
  ])("are white or near black in a %s", async (_, source, count) => {
    const drawn = await renderDiagram(source, {
      fontFamily: "sans-serif",
      fontFamilyMono: "monospace",
    });
    if (!drawn.ok) throw new Error(drawn.error);
    const { container } = render(
      <ColumnDiagram svg={drawn.svg} width={drawn.width} />,
    );
    const words = [...container.querySelectorAll("text")].filter(
      (text) =>
        (text.getAttribute("fill") ??
          text.closest("g[fill]")?.getAttribute("fill")) === "var(--_bg)",
    );
    expect(words).toHaveLength(count);
    for (const text of words) {
      const set = text.hasAttribute("fill")
        ? text
        : (text.closest("g[fill]") as Element);
      expect(partCascaded(set, "fill")).toBe(short(WRITTEN_IN.light));
      expect(partCascaded(set, "fill", { dark: true })).toBe(
        short(WRITTEN_IN.dark),
      );
    }
  });
});

// Its last slice lies beside its first, whichever series that is.
describe("a pie's slices", () => {
  const drawnPie = async (count: number) => {
    const parts = Array.from({ length: count }, (_, i) => ` "Part ${i}" : 9`);
    const drawn = await renderDiagram(["pie", ...parts].join("\n"), {
      fontFamily: "sans-serif",
      fontFamilyMono: "monospace",
    });
    if (!drawn.ok) throw new Error(drawn.error);
    const { container } = render(
      <ColumnDiagram svg={drawn.svg} width={drawn.width} />,
    );
    const pie = container.querySelector("svg.pele-pie") as Element;
    /** The theme's variable each is filled with, as the pie or its wrapper sets pele's. */
    const fills = (part: string) =>
      [...pie.querySelectorAll(part)].map((el) => {
        const [, name = ""] =
          /^var\((--pele-series-\d)/.exec(el.getAttribute("fill") ?? "") ?? [];
        const set =
          partCascaded(pie, name) ??
          partCascaded(pie.parentElement as Element, name);
        return /^var\(--orz-([\w-]+)\)$/.exec(set ?? "")?.[1] ?? `no ${name}`;
      });
    return { pie, slices: fills(".pele-slice"), fills };
  };

  it.each([2, 3, 4, 5, 6, 7, 8])(
    "are told from the ones on both sides of %i, in every palette",
    async (count) => {
      const { slices, fills } = await drawnPie(count);
      expect(slices).toHaveLength(count);
      expect(fills(".pele-legend-item > rect")).toEqual(slices);
      const near = resolvedPalettes.flatMap(({ name, tokens, scheme }) => {
        const colours = { ...tokens, ...inksOf(tokens, scheme) };
        const labs = slices.map((slice) =>
          labOfValue(colours[slice as "chart-6"]),
        );
        return VISIONS.flatMap((vision) =>
          labs.flatMap((lab, i) => {
            const next = labs[(i + 1) % count] as typeof lab;
            const distance = apart(lab, next, vision);
            return distance >= APART[vision]
              ? []
              : [`${name} ${i} ${vision} ${distance.toFixed(1)}`];
          }),
        );
      });
      expect(near).toEqual([]);
    },
  );

  it("are parted by 4px of the ground", async () => {
    const { pie } = await drawnPie(3);
    const slices = pie.querySelector(".pele-slices") as Element;
    expect(slices.getAttribute("stroke")).toBe("var(--_bg)");
    expect(partCascaded(slices, "stroke-width")).toBe("4px");
  });
});
