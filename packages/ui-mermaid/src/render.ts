import "#base/mermaid.css";
import "#look/mermaid.css";
import type { DiagramModel, ParsedDiagramModel } from "pele/lazy";
import { cls } from "./names.ts";

export type DiagramResult =
  | {
      ok: true;
      svg: string;
      width: number;
      height: number;
      /** Its width as written, where it was laid out again within a column's. */
      natural?: number;
      /** What `image` answered for each address it was asked about. */
      images?: ReadonlyMap<string, string | null>;
    }
  | { ok: false; error: string };

/** What a diagram is laid out for: the fonts its text is measured in, and the width it fits. */
export type DiagramOptions = {
  fontFamily: string;
  fontFamilyMono: string;
  /**
   * The width to lay the diagram out within: pele wraps and tightens it, and in a narrow width
   * turns a left-to-right one top to bottom when that is not enough.
   */
  maxWidth?: number;
  /** Whether pele may turn it to fit `maxWidth`. Default true. */
  turn?: boolean;
  /**
   * The address to draw an image from, given the one in the source, or null to hold its place
   * empty. Without it, pele draws an http or https one from where the source says.
   */
  image?: (href: string) => string | null;
};

type Pele = typeof import("pele/lazy");

// Each diagram type is a chunk of its own behind pele/lazy, and pele/lazy
// itself is only ever reached through this dynamic import: nothing is fetched
// until a page holds a diagram, and then only the types it holds.
let loading: Promise<Pele> | undefined;
let engine: Pele | undefined;

function loadEngine(): Promise<Pele> {
  loading ??= import("pele/lazy").then(
    (pele) => {
      engine = pele;
      return pele;
    },
    (error: unknown) => {
      // A chunk that failed once (a dropped connection) would stay rejected
      // in the memo and leave every later diagram on its source for the life
      // of the page: forget it so the next render imports again. Whether that
      // refetches is the browser's call; some still cache a failed module
      // fetch.
      loading = undefined;
      throw error;
    },
  );
  return loading;
}

let sequence = 0;

/**
 * `source` drawn once its diagram type's chunk is in; a type pele does not know, or a source that
 * does not parse, comes back as the parser's message.
 */
export async function renderDiagram(
  source: string,
  options: DiagramOptions,
): Promise<DiagramResult> {
  try {
    const pele = await loadEngine();
    // Its own type's chunk forgets a failed import too, so a later render
    // fetches it again.
    await pele.load(typeOf(pele, source));
    return draw(pele, source, options);
  } catch (error) {
    return failure(error);
  }
}

/**
 * `source` drawn there and then when the engine and its diagram type are already in, so a page's
 * second diagram of a type lands in the first frame; null until they are.
 */
export function renderLoaded(
  source: string,
  options: DiagramOptions,
): DiagramResult | null {
  const pele = loadedFor(source);
  return pele === undefined ? null : draw(pele, source, options);
}

/**
 * `source` laid out top to bottom whatever direction it was written in, as pele turns a diagram
 * that does not fit across; null until the engine and its type are in, or when the source does
 * not parse or its type has no direction to turn.
 */
export function renderTurnedLoaded(
  source: string,
  options: DiagramOptions,
): DiagramResult | null {
  const model = parseLoaded(source);
  if (model === null || !("direction" in model)) return null;
  try {
    // pele draws a model only as parse() returned it, so this one is turned
    // in place; some types hold their direction read-only.
    (model as { direction?: string }).direction = "TB";
  } catch {
    return null;
  }
  return draw(engine as Pele, model, { ...options, turn: false });
}

/** pele's model of `source`, when the engine and its diagram type are in and it parses. */
export function parseLoaded(source: string): ParsedDiagramModel | null {
  const pele = loadedFor(source);
  if (pele === undefined) return null;
  try {
    return pele.parse(source);
  } catch {
    return null;
  }
}

/**
 * Drops the text widths pele has measured: measured before a web font loads, they are the
 * fallback's.
 */
export function forgetTextWidths() {
  engine?.forgetTextWidths();
}

function loadedFor(source: string): Pele | undefined {
  if (engine === undefined) return undefined;
  const type = typeOf(engine, source);
  return type !== null && engine.registered(type) ? engine : undefined;
}

// A source whose type cannot be told goes on to render(), which reports it in
// its own words ("No diagram type detected …").
function typeOf(pele: Pele, source: string) {
  try {
    return pele.detectType(source);
  } catch {
    return null;
  }
}

function draw(
  pele: Pele,
  source: string | DiagramModel,
  { fontFamily, fontFamilyMono, maxWidth, turn = true, image }: DiagramOptions,
): DiagramResult {
  try {
    const asked = image && askImages(pele, source, image);
    const { svg, width, height } = pele.render(asked?.model ?? source, {
      fontFamily,
      fontFamilyMono,
      ...(maxWidth === undefined ? {} : { maxWidth }),
      autoDirection: turn,
      // Its svg would hold an inline `max-width` and `height`, which no rule in a cascade layer
      // beats without `!important`: css/mermaid.base.css sizes it.
      responsive: false,
      // The ids an accessible title or a gradient takes, unique on the page.
      idPrefix: `diagram-${++sequence}`,
      // As a link in the markdown around the fence goes.
      linkRel: "noopener noreferrer",
      // Once an app is asked, an address it was not asked about is not drawn.
      ...(asked === undefined ? {} : { imageSchemes: [IMAGE_SCHEME] }),
    });
    return asked === undefined
      ? { ok: true, svg, width, height }
      : {
          ok: true,
          svg: placeImages(svg, asked.hrefs, asked.images),
          width,
          height,
          images: asked.images,
        };
  } catch (error) {
    return failure(error);
  }
}

// pele takes no answer per image, and rewrites the addresses it is given (a
// `%5Cn` in a query is dropped), so the images go through it as numbers and
// the answers are written into its drawing.
const IMAGE_SCHEME = "orz-image";
const IMAGE_PLACE = cls("orz-mermaid-image-place");
const DRAWN_IMAGE =
  /<image href="orz-image:(\d+)"((?: (?:x|y|width|height)="[^"]*")*)([^>]*)\/>/g;

/** The model of `source` with its images numbered, and what `image` answers for each address. */
function askImages(
  pele: Pele,
  source: string | DiagramModel,
  image: NonNullable<DiagramOptions["image"]>,
) {
  const model = typeof source === "string" ? pele.parse(source) : source;
  const images = new Map<string, string | null>();
  const hrefs: string[] = [];
  // A swimlane's model is a flowchart's; no other type draws an image.
  if (model.type === "flowchart") {
    for (const node of model.nodes.values()) {
      if (node.img === undefined) continue;
      if (!images.has(node.img)) images.set(node.img, image(node.img));
      hrefs.push(node.img);
      node.img = `${IMAGE_SCHEME}:${hrefs.length - 1}`;
    }
  }
  return { model, hrefs, images };
}

function placeImages(
  svg: string,
  hrefs: readonly string[],
  images: ReadonlyMap<string, string | null>,
): string {
  return svg.replace(
    DRAWN_IMAGE,
    (_, index: string, box: string, rest: string) => {
      const href = images.get(hrefs[Number(index)] ?? "") ?? null;
      return href === null
        ? `<rect class="${IMAGE_PLACE}"${box}/>`
        : `<image href="${escapeAttribute(href)}"${box}${rest}/>`;
    },
  );
}

const escapeAttribute = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function failure(error: unknown): DiagramResult {
  return {
    ok: false,
    error: error instanceof Error ? error.message : String(error),
  };
}

/**
 * A host to measure a drawing in, already appended to `<body>`; the caller removes it once done.
 * Hidden rather than `display: none`, because getBBox() needs a layout box.
 */
export function scratchHost(): HTMLDivElement {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText =
    "position:fixed;top:0;left:0;width:100%;visibility:hidden;pointer-events:none";
  document.body.append(host);
  return host;
}

/**
 * The parser's errors quote the offending line and draw a caret under it, which only lines up in
 * the monospace block the error came from. The summary above the source keeps where it failed,
 * and what it got there.
 */
export function errorSummary(message: string): string {
  const lines = message
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length <= 1) return lines[0] ?? "";
  const got = lines.at(-1) ?? "";
  return /^Parse error/.test(lines[0] ?? "") && /got /.test(got)
    ? `${lines[0]} ${got}`
    : (lines[0] ?? "");
}
