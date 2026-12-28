// The words a diagram writes on a series laid thin, in every palette: each drawn by pele, the shapes under
// each found by where they lie, and blended as a browser does.
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { inksOf } from "../../themes/src/index.ts";
import { contrast, type Lab, srgb } from "../../themes/src/rgb.ts";
import { laidOn } from "../../themes/src/surfaces.ts";
import { labOfValue } from "../../themes/src/tag.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";
import { partCascaded } from "../../ui/test/part-css.ts";
import { ColumnDiagram } from "../src/diagram-parts.tsx";
import { renderDiagram } from "../src/render.ts";

type Palette = (typeof resolvedPalettes)[number];

async function draw(source: string): Promise<Element> {
  const drawn = await renderDiagram(source, {
    fontFamily: "sans-serif",
    fontFamilyMono: "monospace",
  });
  if (!drawn.ok) throw new Error(drawn.error);
  const { container } = render(
    <ColumnDiagram svg={drawn.svg} width={drawn.width} />,
  );
  return container.querySelector("svg.pele") as Element;
}

/** The token a paint of pele's comes to, through the variables the look sets on the wrapper. */
function tokenOf(paint: string, svg: Element): string {
  const own: Record<string, string> = {
    "--_bg": "--pele-bg",
    "--_fg": "--pele-fg",
    "--_m": "--pele-muted",
    "--_s": "--pele-surface",
    "--_c": "--pele-accent",
  };
  const [, name = ""] = /^var\((--[\w-]+)/.exec(paint) ?? [];
  if (name.startsWith("--orz-")) return name.slice("--orz-".length);
  const set = partCascaded(svg.parentElement as Element, own[name] ?? name);
  if (set === undefined) throw new Error(`${paint} is not set`);
  return tokenOf(set, svg);
}

const inherited = (el: Element, name: string) =>
  el.closest(`[${name}]`)?.getAttribute(name) ?? undefined;
const number = (el: Element, name: string) => Number(el.getAttribute(name));

/** The shapes a word is drawn on, from the lowest: those it says it is in, or that lie round it. */
function under(text: Element, svg: Element): Element[] {
  const region = text.closest(".pele-venn-region, .pele-cynefin-domain");
  if (region !== null) {
    const names = region.getAttribute("data-id")?.split("|") ?? [];
    return [
      ...svg.querySelectorAll(".pele-venn-set, .pele-cynefin-region"),
    ].filter((shape) => names.includes(shape.getAttribute("data-id") ?? ""));
  }
  const own = text.parentElement?.querySelector(":scope > [fill-opacity]");
  if (svg.matches(".pele-mindmap")) return own ? [own] : [];
  const [x, y] = [number(text, "x"), number(text, "y")];
  return [...svg.querySelectorAll("rect")].filter(
    (rect) =>
      rect.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING &&
      rect.getAttribute("fill") !== "none" &&
      x >= number(rect, "x") &&
      x <= number(rect, "x") + number(rect, "width") &&
      y >= number(rect, "y") &&
      y <= number(rect, "y") + number(rect, "height"),
  );
}

interface Word {
  says: string;
  ink: string;
  on: { token: string; share: number }[];
}

function wordOf(text: Element, svg: Element): Word {
  const paint =
    partCascaded(text, "fill") ?? inherited(text, "fill") ?? "var(--_fg)";
  return {
    says: text.textContent ?? "",
    ink: tokenOf(paint, svg),
    on: under(text, svg).map((shape) => ({
      token: tokenOf(shape.getAttribute("fill") ?? "", svg),
      share: Number(inherited(shape, "fill-opacity") ?? 1),
    })),
  };
}

function ratioOf({ ink, on }: Word, { tokens }: Palette, inks: object) {
  const value = (name: string) =>
    labOfValue({ ...tokens, ...inks }[name as "card"] ?? `no ${name}`);
  // `--orz-background`, which a frame hands down as its plate's.
  const ground = on.reduce<Lab>(
    (below, { token, share }) => laidOn(below, value(token), share),
    value("card"),
  );
  return contrast(srgb(value(ink)), srgb(ground));
}

const drawnIn = resolvedPalettes.map((palette) => ({
  palette,
  inks: inksOf(palette.tokens, palette.scheme),
}));
const below = (words: Word[], floor = 4.5) =>
  drawnIn.flatMap(({ palette, inks }) =>
    words.flatMap((word) => {
      const ratio = ratioOf(word, palette, inks);
      return ratio >= floor
        ? []
        : [`${palette.name}: ${word.says} ${ratio.toFixed(2)}`];
    }),
  );

const EIGHT = ["a", "b", "c", "d", "e", "f", "g", "h"];
const TREE = `treemap-beta\n${EIGHT.map((x) => `"${x}"\n  "${x}2"\n    "${x}3"\n      "leaf ${x}": 9`).join("\n")}`;
const VENN = `venn-beta
 set A["One"]
 set B["Two"]
 set C["Three"]
 union A,B["Pair"]
 union A,B,C["All"]`;

describe("the words on a series laid thin", () => {
  it.each([
    [
      "a mindmap's branch",
      `mindmap\n root((r))\n${EIGHT.map((x) => `  ${x}\n   ${x}2`).join("\n")}`,
      ".pele-shape-branch > .pele-label",
      8,
    ],
    [
      "a gantt's task under way",
      `gantt\n dateFormat YYYY-MM-DD\n${["One", "Two"].map((x) => ` section ${x}\n Do ${x} :active, 2026-01-01, 90d\n Mend ${x} :active, crit, 2026-01-02, 90d`).join("\n")}`,
      ".pele-active > .pele-label",
      4,
    ],
    [
      "a cynefin domain",
      'cynefin-beta\n clear\n  "one"',
      ".pele-cynefin-domain > text",
      14,
    ],
    [
      "one set of a venn diagram",
      VENN,
      '.pele-venn-region:not([data-id*="|"]) > text',
      3,
    ],
  ])("read at 4.5:1 on %s in every palette", async (_, source, sel, count) => {
    const svg = await draw(source);
    const words = [...svg.querySelectorAll(sel)].map((el) => wordOf(el, svg));
    expect(words).toHaveLength(count);
    for (const { on } of words) expect(on.at(-1)?.share).toBeGreaterThan(0.1);
    expect(below(words)).toEqual([]);
  });

  it("read at 4.5:1 on a treemap's section and one in it, and most on a third", async () => {
    const svg = await draw(TREE);
    const words = [...svg.querySelectorAll(".pele-section > text")].map((el) =>
      wordOf(el, svg),
    );
    expect(words).toHaveLength(48);
    const deep = (n: number) => words.filter(({ on }) => on.length === n);
    expect([1, 2, 3].map((n) => deep(n).length)).toEqual([16, 16, 16]);
    expect(below([...deep(1), ...deep(2)])).toEqual([]);
    // Past what an ink can do in these: the ground is a middle grey.
    const short = below(deep(3)).map((line) => line.split(":")[0]);
    expect(new Set(short).size).toBeLessThanOrEqual(6);
    expect(below(deep(3), 3.8)).toEqual([]);
  });

  it("are the page's own where those read already", () => {
    const moved = (name: "chart-tint-ink" | "chart-tint-quiet") =>
      drawnIn.filter(({ palette: { tokens }, inks }) => {
        const own =
          name === "chart-tint-ink"
            ? tokens.foreground
            : tokens["muted-foreground"];
        return inks[name] !== own;
      }).length;
    expect(moved("chart-tint-ink")).toBeLessThan(30);
    expect(moved("chart-tint-quiet")).toBeLessThan(50);
  });
});

// Two thin colours over each other, or one at 40%, come to a tone in the middle that neither black nor
// white reads on in many palettes.
describe("the words where thin colours lie over each other", () => {
  const ringed = (el: Element) => ({
    order: partCascaded(el, "paint-order"),
    stroke: partCascaded(el, "stroke"),
    width: partCascaded(el, "stroke-width"),
  });
  const RING = {
    order: "stroke",
    stroke: "var(--orz-background)",
    width: "3px",
  };

  it("are read on the ground they carry round them, on a venn diagram's overlap", async () => {
    const svg = await draw(VENN);
    const words = (sel: string) => [...svg.querySelectorAll(`${sel} > text`)];
    const overlaps = words('.pele-venn-region[data-id*="|"]');
    expect(overlaps).toHaveLength(2);
    for (const el of overlaps) {
      expect(ringed(el)).toEqual(RING);
      expect(below([{ ...wordOf(el, svg), on: [] }])).toEqual([]);
    }
    for (const el of words('.pele-venn-region:not([data-id*="|"])'))
      expect(ringed(el).stroke).toBeUndefined();
  });

  it("are read on the ground they carry round them, on a sankey's links", async () => {
    const svg = await draw("sankey-beta\n\nA,B,10\nA,C,5\nB,D,6");
    const labels = [...svg.querySelectorAll(".pele-label > text")];
    expect(labels).toHaveLength(4);
    for (const el of labels) {
      expect(ringed(el)).toEqual(RING);
      const value = el.querySelector(".pele-sankey-value") as Element;
      for (const word of [el, value])
        expect(below([{ ...wordOf(word, svg), on: [] }])).toEqual([]);
    }
  });

  it("are left as the source colours them", async () => {
    const svg = await draw(
      `${VENN}\n style A,B fill:#0000ff,color:#ffff00\n style A color:#ff0000`,
    );
    const label = (id: string) =>
      svg.querySelector(
        `.pele-venn-region[data-id="${id}"] > text`,
      ) as SVGElement;
    expect(label("A|B").getAttribute("style")).toContain("fill:#ffff00");
    expect(ringed(label("A|B")).stroke).toBeUndefined();
    // Written on the element, which no rule in a layer beats.
    expect(label("A").getAttribute("style")).toContain("fill:#ff0000");
  });
});
