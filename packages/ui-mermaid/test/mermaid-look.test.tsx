import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { compiledFile, partCascaded } from "../../ui/test/part-css.ts";
import {
  ColumnDiagram,
  DiagramDrawing,
  ErrorLine,
} from "../src/diagram-parts.tsx";
import { partClass } from "../src/names.ts";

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
