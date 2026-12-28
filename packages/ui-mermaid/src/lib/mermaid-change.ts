import type { FlowchartModel, SequenceModel } from "pele/lazy";
import { parseLoaded, scratchHost } from "../render.ts";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Past this share of both sides' units without a partner, colour no longer
 * points at what changed — nearly the whole diagram is one colour — so both
 * sides are drawn plain.
 */
export const MAX_CHANGED = 0.5;

/**
 * Which keys have no partner on the other side: the k-th occurrence of a key
 * is surplus when the other side holds that key fewer than k times, so
 * repeated keys pair one-to-one.
 */
export function surplusLabels(
  before: readonly string[],
  after: readonly string[],
): { before: boolean[]; after: boolean[] } {
  return { before: surplus(before, after), after: surplus(after, before) };
}

function surplus(own: readonly string[], other: readonly string[]): boolean[] {
  const available = new Map<string, number>();
  for (const text of other) available.set(text, (available.get(text) ?? 0) + 1);
  const seen = new Map<string, number>();
  return own.map((text) => {
    const k = (seen.get(text) ?? 0) + 1;
    seen.set(text, k);
    return k > (available.get(text) ?? 0);
  });
}

type Change = "removed" | "added";

/**
 * One thing a change is coloured as — a message, a participant, a node, an
 * edge — with the key that has to match on the other side. `measure` reads
 * every box it needs and returns the step that paints: all units are
 * measured before any is painted, since a band or box added to the drawing
 * would move the next box measured in it.
 */
type Unit = { key: string; measure: (change: Change) => () => void };

/** One version of a diagram: its source, and pele's drawing of it. */
export type DrawnSide = { source: string; svg: string };

const color = (change: Change) =>
  change === "removed"
    ? "var(--orz-diff-deletion)"
    : "var(--orz-diff-addition)";

const tint = (change: Change, percent: number, ground = "transparent") =>
  `color-mix(in oklab, ${color(change)} ${percent}%, ${ground})`;

/** A line's colour: the change's ink, as the colour itself fades into some themes' grounds. */
const inkOf = (change: Change) =>
  change === "removed"
    ? "var(--orz-diff-deletion-ink)"
    : "var(--orz-diff-addition-ink)";

/** A word's, which stands on the change's own tint too (css/mermaid.base.css). */
const wordsOf = (change: Change) =>
  change === "removed"
    ? "var(--orz-mermaid-removed-words)"
    : "var(--orz-mermaid-added-words)";

/** What `el` is painted with, by its own attribute or style or the nearest above it. */
function paintOf(el: Element, name: "fill" | "stroke"): string {
  for (let at: Element | null = el; at !== null; at = at.parentElement) {
    const own =
      (at as SVGElement).style?.getPropertyValue(name) || at.getAttribute(name);
    if (own) return own;
  }
  return "";
}

/**
 * On a ground the source colours itself, which no theme's ink is held to, pele draws in a light or
 * a dark that reads there: this is that one with some of the change's colour in it.
 */
const onOwnGround = (paint: string, change: Change) =>
  paint.includes("--pele-fg-on-")
    ? `color-mix(in oklab, ${color(change)} 35%, ${paint})`
    : null;

/**
 * The two drawings with what changed between them coloured, red on the old
 * side and green on the new. Sequence diagrams and flowcharts are read as
 * units, keyed by pele's model of each source and found in the drawing by
 * their `data-id`; any other type, or a drawing that no longer holds what the
 * model names, falls back to boxing the unpaired labels for both sides alike.
 */
export function colourChanges(
  before: DrawnSide,
  after: DrawnSide,
): { before: string; after: string } {
  let host: HTMLDivElement | undefined;
  try {
    // Measured in a laid-out host: getBBox() needs a layout box.
    host = scratchHost();
    const [old, next] = [before, after].map(({ svg }) => {
      const side = document.createElement("div");
      side.innerHTML = svg;
      host?.append(side);
      return side;
    }) as [HTMLDivElement, HTMLDivElement];
    const [oldUnits, nextUnits] = pairedUnits(
      old,
      next,
      parseLoaded(before.source),
      parseLoaded(after.source),
    );
    const marks = surplusLabels(
      oldUnits.map((u) => u.key),
      nextUnits.map((u) => u.key),
    );
    const total = oldUnits.length + nextUnits.length;
    const changed =
      marks.before.filter(Boolean).length + marks.after.filter(Boolean).length;
    if (total === 0 || changed / total > MAX_CHANGED)
      return { before: before.svg, after: after.svg };
    const paints = [
      ...oldUnits.flatMap((u, i) =>
        marks.before[i] ? [u.measure("removed")] : [],
      ),
      ...nextUnits.flatMap((u, i) =>
        marks.after[i] ? [u.measure("added")] : [],
      ),
    ];
    for (const paint of paints) paint();
    return { before: old.innerHTML, after: next.innerHTML };
  } catch {
    // The colours are an aid; a diagram is never held back for them.
    return { before: before.svg, after: after.svg };
  } finally {
    host?.remove();
  }
}

type Model = ReturnType<typeof parseLoaded>;

/** Both sides read the same way, so a key on one means what it does on the other. */
function pairedUnits(
  old: Element,
  next: Element,
  oldModel: Model,
  nextModel: Model,
): [Unit[], Unit[]] {
  const oldSvg = old.querySelector("svg");
  const nextSvg = next.querySelector("svg");
  if (
    oldSvg !== null &&
    nextSvg !== null &&
    oldModel !== null &&
    oldModel.type === nextModel?.type
  ) {
    const oldUnits = modelUnits(oldSvg, oldModel);
    const nextUnits = modelUnits(nextSvg, nextModel);
    if (oldUnits !== null && nextUnits !== null) return [oldUnits, nextUnits];
  }
  return [boxUnits(old), boxUnits(next)];
}

function modelUnits(svg: SVGSVGElement, model: NonNullable<Model>) {
  if (model.type === "sequence") return sequenceUnits(svg, model);
  if (model.type === "flowchart") return flowchartUnits(svg, model);
  return null;
}

const norm = (text: string) => text.replace(/\s+/g, " ").trim();

/** The drawing's elements of `selector`, by their `data-id`. */
function byDataId(svg: Element, selector: string): Map<string, SVGElement[]> {
  const found = new Map<string, SVGElement[]>();
  for (const el of svg.querySelectorAll<SVGElement>(selector)) {
    const id = el.getAttribute("data-id");
    if (id === null) continue;
    found.set(id, [...(found.get(id) ?? []), el]);
  }
  return found;
}

/** Words in the change's colour, semibold, so a mark never rests on its hue alone. */
function ink(text: SVGElement, change: Change, paint = wordsOf(change)) {
  text.setAttribute("data-change", change);
  text.style.setProperty("fill", paint);
  text.style.setProperty("font-weight", "600");
}

/** A node's or a participant's shapes tinted and edged, its words inked. */
function shapes(g: Element, change: Change) {
  g.setAttribute("data-change", change);
  for (const shape of g.querySelectorAll<SVGElement>(
    ":scope > rect, :scope > polygon, :scope > path, :scope > circle, :scope > ellipse",
  )) {
    // Only what pele fills: a cylinder's rim or a stick figure's limbs are
    // lines, which a fill would close into shapes.
    if (shape.getAttribute("fill") !== "none")
      shape.style.setProperty("fill", tint(change, 16));
    shape.style.setProperty("stroke", inkOf(change));
    shape.style.setProperty("stroke-width", "2px");
  }
  for (const text of g.querySelectorAll<SVGElement>("text")) ink(text, change);
}

/** An edge's or a message's line drawn heavier in the change's colour, with its arrowheads. */
function line(g: Element, change: Change) {
  g.setAttribute("data-change", change);
  const paint = onOwnGround(paintOf(g, "stroke"), change) ?? inkOf(change);
  for (const path of g.querySelectorAll<SVGElement>(":scope > path")) {
    if (!path.classList.contains("pele-marker")) {
      path.style.setProperty("stroke", paint);
      path.style.setProperty("stroke-width", "2.5px");
    }
  }
  // An arrowhead is filled, a cross is stroked, each as pele drew it.
  for (const marker of g.querySelectorAll<SVGElement>(
    ":scope > .pele-marker",
  )) {
    const fill = marker.getAttribute("fill");
    if (fill !== null && fill !== "none")
      marker.style.setProperty("fill", paint);
    if (marker.getAttribute("stroke") !== "none")
      marker.style.setProperty("stroke", paint);
  }
}

function label(g: Element | undefined, change: Change) {
  if (g === undefined) return;
  g.setAttribute("data-change", change);
  for (const text of g.querySelectorAll<SVGElement>("text"))
    ink(text, change, onOwnGround(paintOf(text, "fill"), change) ?? undefined);
}

// LINETYPE.NOTE: a note sits among the messages in the model, and is drawn
// as a note.
const NOTE = 2;

/**
 * Participants by their id and name, both boxes together; messages by sender
 * id → receiver id and text, so renaming a participant colours only the
 * participant; alt / loop / else conditions by text.
 */
function sequenceUnits(
  svg: SVGSVGElement,
  model: SequenceModel,
): Unit[] | null {
  const view = viewBox(svg);
  // pele draws the whole diagram in one translated group, which a band is
  // laid in.
  const host = svg.querySelector<SVGGElement>(":scope > g");
  if (view === null || host === null) return null;
  const shift = translateX(host);
  const actors = byDataId(svg, "g.pele-actor");
  const messages = byDataId(svg, "g.pele-message");
  const labels = byDataId(svg, "g.pele-edge-label");
  const units: Unit[] = [];

  for (const [id, actor] of model.actors) {
    const parts = actors.get(id);
    if (parts === undefined) return null;
    units.push({
      key: `actor ${id} ${norm(actor.description)}`,
      measure: (change) => () => {
        for (const g of parts) shapes(g, change);
      },
    });
  }

  const band = (top: number, bottom: number, change: Change) => {
    const rect = document.createElementNS(SVG_NS, "rect");
    rect.setAttribute("data-band", "");
    rect.setAttribute("data-change", change);
    rect.setAttribute("x", String(view.x - shift));
    rect.setAttribute("y", String(top));
    rect.setAttribute("width", String(view.width));
    rect.setAttribute("height", String(bottom - top));
    rect.setAttribute("style", `fill:${tint(change, 11)};pointer-events:none`);
    // Under everything, the lifelines included.
    host.insertBefore(rect, host.firstElementChild);
  };

  for (const message of model.messages) {
    const { from, to, type, message: text } = message;
    if (
      from === undefined ||
      to === undefined ||
      type === NOTE ||
      typeof text !== "string"
    )
      continue;
    // pele's id for the message's drawing, its model id prefixed.
    const dataId = `i${message.id}`;
    const g = messages.get(dataId)?.[0] as SVGGraphicsElement | undefined;
    if (g === undefined) return null;
    const words = labels.get(dataId)?.[0] as SVGGraphicsElement | undefined;
    units.push({
      key: `message ${from} > ${to} ${norm(text)}`,
      measure: (change) => {
        const l = g.getBBox();
        const t = words?.getBBox() ?? l;
        const top = Math.min(t.y, l.y) - 5;
        const bottom = Math.max(t.y + t.height, l.y + l.height) + 7;
        return () => {
          band(top, bottom, change);
          line(g, change);
          label(words, change);
        };
      },
    });
  }

  for (const text of svg.querySelectorAll<SVGTextElement>(
    "text.pele-frame-label",
  )) {
    units.push({
      key: `condition ${norm(text.textContent ?? "")}`,
      measure: (change) => {
        const t = text.getBBox();
        return () => {
          band(t.y - 4, t.y + t.height + 4, change);
          ink(text, change);
        };
      },
    });
  }
  return units;
}

/**
 * Nodes by id and text; edges by the ids of both ends and their label, so an
 * edge with no label is a unit too.
 */
function flowchartUnits(
  svg: SVGSVGElement,
  model: FlowchartModel,
): Unit[] | null {
  const nodes = byDataId(svg, "g.pele-node");
  const edges = byDataId(svg, "g.pele-edge");
  const labels = byDataId(svg, "g.pele-edge-label");
  // A subgraph an edge ends on is a node in the model, drawn as a cluster.
  const clusters = new Set(model.subgraphs.map((s) => s.id));
  const units: Unit[] = [];

  for (const [id, node] of model.nodes) {
    if (clusters.has(id)) continue;
    const g = nodes.get(id)?.[0];
    if (g === undefined) return null;
    units.push({
      key: `node ${id} ${norm(node.text ?? id)}`,
      measure: (change) => () => shapes(g, change),
    });
  }

  for (const edge of model.edges) {
    const drawn = edge.id === undefined ? undefined : edges.get(edge.id);
    // An edge's id is spelled from its ends' ids, so `a_b → c` and
    // `a → b_c` can share one, and which drawing is which is not known.
    if (edge.id === undefined || drawn?.length !== 1) return null;
    const [g] = drawn as [SVGElement];
    const words = labels.get(edge.id)?.[0];
    units.push({
      key: `edge ${edge.start} > ${edge.end} ${norm(edge.text)}`,
      measure: (change) => () => {
        line(g, change);
        label(words, change);
      },
    });
  }
  return units;
}

function translateX(g: Element): number {
  const x = /translate\(\s*(-?[\d.]+)/.exec(g.getAttribute("transform") ?? "");
  return x === null ? 0 : Number(x[1]);
}

function viewBox(svg: SVGSVGElement) {
  const [x, y, width, height] = (svg.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  return x === undefined ||
    y === undefined ||
    width === undefined ||
    height === undefined ||
    [x, y, width, height].some(Number.isNaN)
    ? null
    : { x, y, width, height };
}

type Label = { element: SVGGraphicsElement; text: string };

function collectLabels(root: Element): Label[] {
  const labels: Label[] = [];
  for (const element of root.querySelectorAll<SVGGraphicsElement>("text")) {
    const text = norm(element.textContent ?? "");
    if (text !== "") labels.push({ element, text });
  }
  return labels;
}

/** The paints pele writes words in that are a theme's, to be the change's: any other is the source's. */
const THEME_INKS = ["", "var(--_fg)", "var(--_m)"];

/**
 * Whether a word drawn outside any node stands on a series the diagram lays thin: a gantt's task under
 * way, beside it in its group, or a venn's sets and a sankey's links, which are drawn before all words.
 */
const onThinColour = (text: Element) =>
  text.parentElement?.querySelector(":scope > [fill-opacity]") != null ||
  text.closest("svg")?.querySelector(".pele-venn-sets, .pele-sankey-links") !=
    null;

/**
 * Every label as a unit keyed by its text alone, boxed when it has no
 * partner: it works for every diagram type and is blind to what has
 * no text — an unlabelled edge, a changed shape.
 */
function boxUnits(root: Element): Unit[] {
  // A node holding several unpaired labels gets one box.
  const boxed = new Set<Element>();
  return collectLabels(root).map(({ element, text }) => ({
    key: text,
    measure: (change) => {
      // Words cut out of a chart's colour, on a slice, a branch or a year, are
      // boxed by themselves: that colour may be the change's own.
      const reversed = paintOf(element, "fill") === "var(--_bg)";
      const node = element.closest<SVGGraphicsElement>("g.pele-node");
      if (node !== null && !reversed) {
        if (boxed.has(node)) return () => {};
        boxed.add(node);
        const rect = markRect(node.getBBox(), 2, change);
        // An event is filled with a trace of its year's colour, and its words
        // fall short on that and the tint together.
        if (node.querySelector(":scope > [fill-opacity]") !== null)
          plate(rect, change);
        const words = [...node.querySelectorAll<SVGElement>("text")];
        const first = words.find((word) => word.parentNode === node) ?? null;
        return () => {
          // Over the node's shape and under its words.
          node.insertBefore(rect, first);
          for (const word of words) wordInBox(word, change);
        };
      }
      // A treemap's leaf holds a name over a number, closer than two boxes are
      // tall: they share one, which would hide half of the other line.
      const lines =
        node === null
          ? [element]
          : [...node.children].filter(
              (child): child is SVGGraphicsElement =>
                child.localName === "text",
            );
      const [top = element] = lines;
      if (boxed.has(top)) return () => {};
      boxed.add(top);
      const rect = markRect(
        around(lines.map((line) => line.getBBox())),
        3,
        change,
      );
      const own = !reversed && !THEME_INKS.includes(paintOf(element, "fill"));
      // The colours behind would come through the tint, and there the words
      // fall short; words the source coloured are picked for what is behind.
      if (reversed || (!own && onThinColour(element))) plate(rect, change);
      const transform = element.getAttribute("transform");
      if (transform !== null) rect.setAttribute("transform", transform);
      return () => {
        // Straight under the words: an edge's label has an opaque backdrop,
        // which would hide a box beneath that.
        top.before(rect);
        for (const line of lines)
          if (reversed) line.style.setProperty("fill", wordsOf(change));
          else wordInBox(line, change);
      };
    },
  }));
}

/** The box that holds them all. */
function around(boxes: readonly DOMRect[]): Box {
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
  };
}

/** A box that hides what it lies on: the tint on the diagram's own ground. */
const plate = (rect: SVGRectElement, change: Change) =>
  rect.style.setProperty("fill", tint(change, 18, "var(--orz-background)"));

/**
 * A boxed word in the change's ink, and what in it has a colour of its own, a sankey's number, where it
 * is in one of the theme's and not the source's own.
 */
function wordInBox(text: SVGElement, change: Change) {
  if (!THEME_INKS.includes(paintOf(text, "fill"))) return;
  text.style.setProperty("fill", wordsOf(change));
  for (const part of text.querySelectorAll<SVGElement>("tspan[fill]"))
    if (THEME_INKS.includes(part.getAttribute("fill") ?? ""))
      part.style.setProperty("fill", wordsOf(change));
}

type Box = Pick<DOMRect, "x" | "y" | "width" | "height">;

function markRect(box: Box, pad: number, change: Change): SVGRectElement {
  const rect = document.createElementNS(SVG_NS, "rect");
  rect.setAttribute("data-change", change);
  rect.setAttribute("x", String(box.x - pad));
  rect.setAttribute("y", String(box.y - pad));
  rect.setAttribute("width", String(box.width + pad * 2));
  rect.setAttribute("height", String(box.height + pad * 2));
  rect.setAttribute("rx", "4");
  rect.setAttribute(
    "style",
    `fill:${tint(change, 18)};stroke:${inkOf(change)};stroke-width:1.5px;vector-effect:non-scaling-stroke;pointer-events:none`,
  );
  return rect;
}
