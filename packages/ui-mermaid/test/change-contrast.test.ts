// What a comparison marks in a diagram, in every palette: the colours `colourChanges` writes into the
// drawing and the ones css/mermaid.base.css gives its words, worked out here as a browser does.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { inksOf } from "../../themes/src/inks.ts";
import {
  contrast,
  type Lab,
  labOf,
  type Rgb,
  srgb,
} from "../../themes/src/rgb.ts";
import { labOfValue, mixOklab } from "../../themes/src/tag.ts";
import { resolvedPalettes } from "../../themes/test/palettes.ts";
import { colourChanges, type DrawnSide } from "../src/lib/mermaid-change.ts";
import { renderDiagram } from "../src/render.ts";

const TEXT = 4.5;
const LINE = 3;

// Once a palette: stepping its inks costs far more than all the rest here.
const palettes = resolvedPalettes.map((palette) => ({
  ...palette,
  inks: inksOf(palette.tokens, palette.scheme),
}));
type Palette = (typeof palettes)[number];

const CSS = readFileSync(
  join(import.meta.dirname, "../src/css/mermaid.base.css"),
  "utf8",
);
/** What the base file sets a `--orz-mermaid-*` to. */
function given(name: string): string {
  const value = new RegExp(`${name}:\\s*([^;]*);`).exec(CSS)?.[1];
  if (value === undefined) throw new Error(`${name} is not set`);
  return value.replace(/\s+/g, " ");
}

/** `value` over `ground` in a palette. A comparison lies on a card, which is its `--orz-background`. */
function painted(value: string, ground: Lab, palette: Palette): Lab {
  const { tokens, scheme, inks } = palette;
  const flat = (name: string): Lab => {
    if (name === "black") return [0, 0, 0];
    if (name === "white") return [1, 0, 0];
    // Set on dark alone, its fallback standing on light.
    const end = /^var\((--orz-mermaid-words-end), (\w+)\)$/.exec(name);
    if (end) return flat(scheme === "dark" ? given(end[1] ?? "") : `${end[2]}`);
    const key = /^var\(--orz-([\w-]+)\)$/.exec(name)?.[1] ?? "";
    if (key.startsWith("mermaid-"))
      return painted(given(`--orz-${key}`), ground, palette);
    const token =
      key === "background"
        ? tokens.card
        : { ...tokens, ...inks }[key as "ring"];
    if (token === undefined) throw new Error(`no colour for ${name}`);
    return labOfValue(token);
  };
  const mix =
    /^color-mix\( ?in oklab, (\S+) ([\d.]+)%, (\w+|var\([^)]*\)) ?\)$/.exec(
      value,
    );
  if (mix === null) return flat(value);
  const [, colour = "", percent, rest = ""] = mix;
  const share = Number(percent) / 100;
  if (rest !== "transparent") return mixOklab(flat(rest), flat(colour), share);
  // Laid thin, which a browser blends in sRGB.
  const [top, under] = [srgb(flat(colour)), srgb(ground)];
  return labOf(under.map((v, i) => v + ((top[i] ?? v) - v) * share) as Rgb);
}

const proto = SVGGraphicsElement.prototype;
const original = Object.getOwnPropertyDescriptor(proto, "getBBox");
beforeEach(() => {
  Object.defineProperty(proto, "getBBox", {
    configurable: true,
    value: () => ({ x: 0, y: 0, width: 1, height: 1 }),
  });
});
afterEach(() => {
  if (original) Object.defineProperty(proto, "getBBox", original);
});

async function drawn(source: string): Promise<DrawnSide> {
  const result = await renderDiagram(source, {
    fontFamily: "sans-serif",
    fontFamilyMono: "monospace",
  });
  if (!result.ok) throw new Error(result.error);
  return { source, svg: result.svg };
}

/** Both sides with what changed marked, each a `find` that takes a selector's paint. */
async function marked(before: string, after: string) {
  const out = colourChanges(await drawn(before), await drawn(after));
  return [out.before, out.after].map((svg) => {
    const side = document.createElement("div");
    side.innerHTML = svg;
    return (selector: string, name: "fill" | "stroke") => {
      const value = side
        .querySelector<SVGElement>(selector)
        ?.style.getPropertyValue(name);
      if (!value) throw new Error(`${selector} has no ${name}`);
      return value;
    };
  });
}

/** What falls short, by palette, of `paint` on `under`, laid one over the other on a card. */
function short(
  floor: number,
  paint: string,
  under: readonly string[],
  /** The ground below them, where it is not the card itself. */
  base: (palette: Palette, card: Lab) => Lab = (_, card) => card,
): string[] {
  return palettes.flatMap((palette) => {
    const ground = under.reduce(
      (below, value) => painted(value, below, palette),
      base(palette, labOfValue(palette.tokens.card)),
    );
    const ratio = contrast(srgb(painted(paint, ground, palette)), srgb(ground));
    return ratio < floor ? [`${palette.name} ${ratio.toFixed(2)}`] : [];
  });
}

/** pele's subgraph, half of `--pele-surface-alt` over what it lies on. */
const cluster = ({ tokens }: Palette, card: Lab): Lab => {
  const alt = srgb(mixOklab(card, labOfValue(tokens.muted), 0.5));
  return labOf(srgb(card).map((v, i) => (v + (alt[i] ?? v)) / 2) as Rgb);
};
const inside = (depth: number) => (palette: Palette, card: Lab) =>
  Array.from({ length: depth }).reduce<Lab>(
    (below) => cluster(palette, below),
    card,
  );

describe("in every palette", () => {
  it("a flowchart's marked nodes, edges and their labels read, in a subgraph too", async () => {
    const flow = (more: string) => `flowchart LR
  a[A] --> b[B]
  b --> c[C]
  c --> d[D]${more}`;
    const gained = "\n  a -->|one more| e[E]";
    const sides = [
      ...(await marked(flow(gained), flow(""))).slice(0, 1),
      ...(await marked(flow(""), flow(gained))).slice(1),
    ];
    for (const find of sides) {
      const node = "g.pele-node[data-change]";
      const fill = find(`${node} > rect`, "fill");
      const edge = "g.pele-edge[data-change]";
      for (const depth of [0, 1, 2]) {
        const on = inside(depth);
        expect(short(TEXT, find(`${node} text`, "fill"), [fill], on)).toEqual(
          [],
        );
        const lines = [
          find(`${node} > rect`, "stroke"),
          find(`${edge} > path`, "stroke"),
          find(`${edge} > .pele-marker`, "fill"),
        ];
        for (const line of lines) {
          expect(short(LINE, line, [], on)).toEqual([]);
          expect(short(LINE, line, [fill], on)).toEqual([]);
        }
      }
      const label = find("g.pele-edge-label[data-change] text", "fill");
      expect(short(TEXT, label, [])).toEqual([]);
    }
  });

  it("a sequence diagram's marked messages, conditions and participants read", async () => {
    const sequence = (name: string, text: string, when: string) =>
      `sequenceDiagram
  participant A
  participant B as ${name}
  A->>B: ${text}
  B->>A: same
  A->>B: same too
  alt ${when}
    B->>A: done
  end`;
    const sides = await marked(
      sequence("Bot", "ask", "passes"),
      sequence("Runner", "ask again", "all pass"),
    );
    for (const find of sides) {
      const band = find("rect[data-band]", "fill");
      for (const words of [
        "g.pele-edge-label[data-change] text",
        "text.pele-frame-label[data-change]",
      ])
        expect(short(TEXT, find(words, "fill"), [band])).toEqual([]);
      const actor = "g.pele-actor[data-change]";
      expect(
        short(TEXT, find(`${actor} text`, "fill"), [
          find(`${actor} > rect`, "fill"),
        ]),
      ).toEqual([]);
      const message = "g.pele-message[data-change] > ";
      for (const line of [
        find(`${message}path`, "stroke"),
        find(`${message}.pele-marker`, "fill"),
      ])
        expect(short(LINE, line, [band])).toEqual([]);
      expect(short(LINE, find(`${actor} > rect`, "stroke"), [])).toEqual([]);
    }
  });

  it("the words boxed on a diagram's own colours read, whichever lies behind", async () => {
    const pairs: [
      string,
      (name: string) => string,
      share: number,
      times: number,
    ][] = [
      [
        "sankey",
        (name) => `sankey-beta\n\nAds,${name},9\nAds,Mail,5\nMail,Free,4`,
        0.4,
        2,
      ],
      [
        "venn",
        (name) =>
          `venn-beta\n set A["Code"]\n set B["Docs"]\n union A,B["${name}"]`,
        0.2,
        3,
      ],
      [
        "gantt",
        (name) =>
          `gantt\n dateFormat YYYY-MM-DD\n ${name} :active, 2026-01-01, 9d\n Same :2026-01-02, 9d`,
        0.25,
        1,
      ],
    ];
    // The first series over itself, as many times as pele lays one there.
    const behind =
      (share: number, times: number) => (palette: Palette, card: Lab) =>
        Array.from({ length: times }).reduce<Lab>((below) => {
          const [top, under] = [
            srgb(labOfValue(palette.inks["chart-1-written"])),
            srgb(below),
          ];
          return labOf(
            under.map((v, i) => v + ((top[i] ?? v) - v) * share) as Rgb,
          );
        }, card);
    for (const [, source, share, times] of pairs)
      for (const find of await marked(source("Bought"), source("Paid"))) {
        const fill = find("rect[data-change]", "fill");
        const words = find("rect[data-change] + text", "fill");
        expect(short(TEXT, words, [fill], behind(share, times))).toEqual([]);
      }
  });

  it("the words boxed in any other type read, and the box round them", async () => {
    const state = (name: string, edge: string) =>
      `stateDiagram-v2\n  Idle --> ${name}: ${edge}\n  Idle --> Done: same`;
    const timeline = (year: string, event: string) =>
      `timeline\n  2025 : Tokens\n  ${year} : Skins : ${event}`;
    const boxes = [
      ...(await marked(state("Old", "go"), state("New", "went"))),
      ...(await marked(timeline("2026", "Charts"), timeline("2027", "Mail"))),
    ];
    const box = "rect[data-change]";
    const muted = ({ tokens }: Palette) => labOfValue(tokens.muted);
    for (const [i, find] of boxes.entries()) {
      const fill = find(box, "fill");
      const words = find(`${box} + text`, "fill");
      expect(short(TEXT, words, [fill])).toEqual([]);
      // A node's own surface, under the box.
      if (i < 2) expect(short(TEXT, words, [fill], muted)).toEqual([]);
      for (const under of [[], [fill]])
        expect(short(LINE, find(box, "stroke"), under)).toEqual([]);
    }
  });
});
