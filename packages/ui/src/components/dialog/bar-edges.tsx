import {
  type CSSProperties,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { finePointer } from "../../lib/fine-pointer.ts";
import { windowOf } from "../../lib/other-window.ts";
import { slotOf } from "../../names/index.ts";
import {
  type Edge,
  laid,
  pageAt,
  pageGround,
  skinAt,
  surfaceAt,
} from "./edge-colour.ts";

/**
 * What Safari on a phone colours its status bar and its toolbar by while an overlay is open (UI-728).
 *
 * It asks what is fixed under the middle of the window's upper and lower edge, whether or not that
 * takes the pointer. For a scrim, and for whatever fills the window, it keeps the colour the bar had;
 * for a sheet narrower than the window it takes the pixels, as they stand a frame into the fade. A
 * strip along the edge alone it reads each time anew, by its `background-color`. So an overlay lays
 * one at each edge it changes the look of. A strip draws nothing: its ground is clipped to its words,
 * and it has none. Only a touch screen has them, and this window alone.
 *
 * Its colour is the one seen beside the bar (UI-745): the title bar of a sheet, or, under a scrim, the
 * page's own bar, whose colour a skin may choose. Safari lays a colour that can be seen through over
 * the page's ground, and knows of neither, so a strip is given one that cannot.
 */
const EDGES: Edge[] = ["top", "bottom"];
type Colours = Partial<Record<Edge, string>>;

const strip = (edge: Edge, backgroundColor: string): CSSProperties => ({
  position: "fixed",
  insetInline: 0,
  [edge]: 0,
  // One of 10px or less is passed over.
  height: 12,
  zIndex: 50,
  pointerEvents: "none",
  backgroundColor,
  backgroundClip: "text",
});

/** The strips of an overlay, and how each comes by its colour. */
interface Layer {
  strips: Map<Edge, HTMLElement>;
  /** The scrim, or the surface: what is on the page for the overlay, and no part of the page. */
  overlay: () => Element | null;
  /** The scrim's colour, which is laid over what was at the edge; none for a surface, in place of it. */
  scrim?: () => string;
}
/** Those open, the last over the others. */
const layers: Layer[] = [];
/** What is still on the page of those that have closed, on its way out: no part of the page either. */
const leaving = new Set<Element>();

/** Gives each strip its colour, from the page up: over a sheet, a dialog's scrim dims the sheet's. */
function paint() {
  for (const gone of leaving) if (!gone.isConnected) leaving.delete(gone);
  const overlays = [
    ...layers.flatMap(({ overlay }) => overlay() ?? []),
    ...leaving,
  ];
  for (const edge of EDGES) {
    if (!layers.some(({ strips }) => strips.has(edge))) continue;
    let under = pageAt(edge, overlays);
    for (const { strips, overlay, scrim } of layers) {
      const strip = strips.get(edge);
      const drawn = overlay();
      if (!strip || !drawn) continue;
      // What cannot be told, a gradient's, the skin says, in the colour that is seen in the end.
      const colour = scrim
        ? under === null
          ? skinAt(drawn, edge) || laid([...pageGround(), scrim()])
          : laid([under, scrim()])
        : surfaceAt(drawn, edge) ||
          skinAt(drawn, edge) ||
          getComputedStyle(drawn).backgroundColor;
      if (!colour) continue;
      strip.style.backgroundColor = colour;
      under = colour;
    }
  }
}

let frame = 0;
/** In the frame that first shows what has changed, all of it there by then: the page is laid out once. */
function repaint() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(paint);
}

/** A theme is written on the root, and a `ThemeMenu`'s sheet tries one after another while it is open. */
let themes: MutationObserver | null = null;

/** Lists an overlay's strips until the returned function is called. */
function lay(layer: Layer): () => void {
  layers.push(layer);
  const drawn = layer.overlay();
  // Opened again before it had gone.
  if (drawn) leaving.delete(drawn);
  if (themes === null) {
    themes = new MutationObserver(repaint);
    themes.observe(document.documentElement, { attributes: true });
    window.addEventListener("resize", repaint);
  }
  repaint();
  return () => {
    layers.splice(layers.indexOf(layer), 1);
    const last = layer.overlay();
    if (last) leaving.add(last);
    if (layers.length > 0) {
      repaint();
      return;
    }
    themes?.disconnect();
    themes = null;
    window.removeEventListener("resize", repaint);
    cancelAnimationFrame(frame);
  };
}

/** `colours` are the library's own: a strip has its until it is painted, and keeps it where it cannot be. */
function Strips({
  open,
  colours,
  overlay,
  scrim,
  within,
}: {
  open: boolean;
  colours: Colours;
  /** Told what the strips stand in, where that is the scrim. */
  within?: RefObject<HTMLElement | null>;
} & Pick<Layer, "overlay" | "scrim">) {
  const strips = useRef(new Map<Edge, HTMLElement>());
  const now = useRef({ overlay, scrim });
  now.current = { overlay, scrim };
  const dims = scrim !== undefined;
  useLayoutEffect(
    () =>
      open
        ? lay({
            strips: strips.current,
            overlay: () => now.current.overlay(),
            ...(dims && { scrim: () => now.current.scrim?.() ?? "" }),
          })
        : undefined,
    [open, dims],
  );
  // They go with their overlay, once it has faded: what it was over is painted by the page as it is then.
  useLayoutEffect(() => repaint, []);
  return EDGES.map((edge) => {
    const colour = colours[edge];
    return (
      colour && (
        <div
          key={edge}
          ref={(element) => {
            if (element) strips.current.set(edge, element);
            else strips.current.delete(edge);
            if (within && element) within.current = element.parentElement;
          }}
          data-slot={slotOf("bar-edge")}
          style={strip(edge, colour)}
        />
      )
    );
  });
}

/** Whether the overlay came up on a touch screen, as a menu decides on its sheet. */
const useTouch = (trigger: RefObject<Element | null> | undefined) =>
  useState(() => !finePointer(trigger?.current ?? null))[0];

/**
 * In a dialog's or a sheet's scrim, in the scrim's own colour, but for the edge a sheet from the top
 * or the bottom stands on, `covered`, which is `SurfaceEdges`' alone.
 */
export function ScrimEdges({
  open,
  trigger,
  covered,
}: {
  open: boolean;
  trigger?: RefObject<Element | null>;
  covered?: string;
}) {
  const scrim = useRef<HTMLElement | null>(null);
  if (!useTouch(trigger)) return null;
  const colours: Colours = {};
  for (const edge of EDGES) if (edge !== covered) colours[edge] = "inherit";
  return (
    <Strips
      open={open}
      colours={colours}
      within={scrim}
      overlay={() => scrim.current}
      scrim={() =>
        scrim.current ? getComputedStyle(scrim.current).backgroundColor : ""
      }
    />
  );
}

/**
 * Laid in front of a dialog's or a sheet's content, in its own colour, at each edge it stands on at the
 * window's middle: both for a sheet from the side on a phone and for a dialog as large as the window,
 * its own `side` for a sheet from the top or the bottom. Beside the content, as within it they would
 * move and shrink with it.
 *
 * It belongs in the scrim, or in the content where there is none. A sheet is away before its scrim has
 * faded, and were these to go with it, a bar would take the scrim's colour, or none, for the frames
 * between (UI-728).
 */
export function SurfaceEdges({
  open,
  surface,
  side,
  trigger,
  into,
}: {
  open: boolean;
  surface: RefObject<HTMLElement | null>;
  side?: string;
  trigger?: RefObject<Element | null>;
  /** What the overlay is portalled into, `<body>` when undefined. */
  into: Element | DocumentFragment | null | undefined;
}) {
  const touch = useTouch(trigger);
  const [wide, setWide] = useState(false);
  const [tall, setTall] = useState(false);
  // The content's own ref is set after the effects of what it holds: looked at in the turn after,
  // which comes before anything is painted.
  const [there, setThere] = useState(false);
  useLayoutEffect(() => setThere(touch), [touch]);
  useLayoutEffect(() => {
    const element = surface.current;
    // As it closes they keep what they had, the content being the first to go.
    if (!there || !open || !element) return;
    const view = windowOf(element);
    const look = () => {
      // Its box at rest, not where its entrance has it.
      setTall(element.offsetHeight >= view.innerHeight - 8);
      setWide(element.offsetWidth > view.innerWidth / 2);
      repaint();
    };
    look();
    const sizes = new ResizeObserver(look);
    sizes.observe(element);
    return () => sizes.disconnect();
  }, [there, open, surface]);
  const colours: Colours = {};
  for (const edge of EDGES)
    if (tall || edge === side) colours[edge] = "var(--orz-popover)";
  if (!wide || Object.keys(colours).length === 0) return null;
  return createPortal(
    <Strips open={open} colours={colours} overlay={() => surface.current} />,
    into ?? document.body,
  );
}

/**
 * In a menu, a select's list or a popover that is a phone's sheet: the upper edge, in the colour of
 * the scrim the wrapper around it draws (menu-sheet.css), and in front of that. The lower edge is
 * the sheet's own.
 */
export function MenuSheetEdge({
  open,
  surface,
  into,
}: {
  open: boolean;
  surface: HTMLElement | null;
  /** What the overlay is portalled into, `<body>` when undefined. */
  into: Element | DocumentFragment | null | undefined;
}) {
  const [isDimmed, setDimmed] = useState(false);
  useLayoutEffect(() => {
    // Radix keeps what a select's list holds rendered while it is shut, off the page; and no bar of
    // Safari's is another window's, or a frame's.
    const wrapper = document.contains(surface) ? surface?.parentElement : null;
    setDimmed(!!wrapper && scrimOf(wrapper) !== null);
  }, [surface]);
  if (!isDimmed) return null;
  return createPortal(
    <Strips
      open={open}
      colours={{ top: "var(--orz-color-scrim)" }}
      overlay={() => surface?.parentElement ?? null}
      scrim={() =>
        (surface?.parentElement && scrimOf(surface.parentElement)) ?? ""
      }
    />,
    into ?? document.body,
  );
}

/** The colour of the scrim a sheet's wrapper draws before itself, null where it draws none. */
function scrimOf(wrapper: Element): string | null {
  const { content, backgroundColor } = getComputedStyle(wrapper, "::before");
  return ["none", "normal", ""].includes(content) ? null : backgroundColor;
}
