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

/**
 * What Safari on a phone colours its status bar and its toolbar by while an overlay is open (UI-728).
 *
 * It asks what is fixed under the middle of the window's upper and lower edge, whether or not that
 * takes the pointer. For a scrim, and for whatever fills the window, it keeps the colour the bar had;
 * for a sheet narrower than the window it takes the pixels, as they stand a frame into the fade. A
 * strip along the edge alone it reads each time anew, by its `background-color`. So an overlay lays
 * one at each edge it changes the look of. A strip draws nothing: its ground is clipped to its words,
 * and it has none. Only a touch screen has them, and this window alone.
 */
type Edge = "top" | "bottom";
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

/** The strips of each overlay open, the last over the others. */
interface Layer {
  strips: Map<Edge, HTMLElement>;
  /** Whether they are a scrim's, over what was at the edge, and not a surface's in place of it. */
  dims: boolean;
}
const layers: Layer[] = [];
/** How many scrims deep a strip is, and the colour it has over the page alone. */
const depths = new WeakMap<HTMLElement, { depth: number; own: string }>();

/** Any denser, and Safari takes a colour to be a solid one rather than lay it over the page's. */
const DENSEST = 0.74;

/**
 * Safari lays a scrim's colour over the page's own and knows of no other scrim between, so over one a
 * strip is as dense as the two together. Worked out for all of them as one comes or goes: a dialog a
 * menu's row opens is there before the menu goes.
 */
function deepen() {
  const under = { top: 0, bottom: 0 };
  for (const { strips, dims } of layers)
    for (const edge of EDGES) {
      const element = strips.get(edge);
      if (!element) continue;
      const depth = dims ? under[edge] + 1 : 0;
      under[edge] = depth;
      const { style } = element;
      const was = depths.get(element) ?? {
        depth: 1,
        own: style.backgroundColor,
      };
      if (depth === was.depth || !dims) continue;
      depths.set(element, { depth, own: was.own });
      style.backgroundColor = was.own;
      if (depth > 1)
        style.backgroundColor = `rgb(from ${getComputedStyle(element).backgroundColor} r g b / min(${DENSEST}, 1 - pow(1 - alpha, ${depth})))`;
    }
}

/** Lists an overlay's strips until the returned function is called. */
function lay(layer: Layer): () => void {
  layers.push(layer);
  deepen();
  return () => {
    layers.splice(layers.indexOf(layer), 1);
    deepen();
  };
}

/** `colours` are the library's own; `drawn` is what the overlay is seen to have, where it may differ. */
function Strips({
  open,
  colours,
  drawn,
  dims = false,
}: {
  open: boolean;
  colours: Colours;
  drawn?: string;
  dims?: boolean;
}) {
  const strips = useRef(new Map<Edge, HTMLElement>());
  useLayoutEffect(() => {
    // An app's own colour. The library's stays the token, which follows the theme while it is open.
    for (const element of strips.current.values())
      if (drawn && getComputedStyle(element).backgroundColor !== drawn)
        element.style.backgroundColor = drawn;
  }, [drawn]);
  useLayoutEffect(
    () => (open ? lay({ strips: strips.current, dims }) : undefined),
    [open, dims],
  );
  return EDGES.map((edge) => {
    const colour = colours[edge];
    return (
      colour && (
        <div
          key={edge}
          ref={(element) => {
            if (element) strips.current.set(edge, element);
            else strips.current.delete(edge);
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
  if (!useTouch(trigger)) return null;
  const colours: Colours = {};
  for (const edge of EDGES) if (edge !== covered) colours[edge] = "inherit";
  return <Strips open={open} colours={colours} dims />;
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
  const [drawn, setDrawn] = useState<string | null>(null);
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
      const wide = element.offsetWidth > view.innerWidth / 2;
      setTall(element.offsetHeight >= view.innerHeight - 8);
      setDrawn(wide ? getComputedStyle(element).backgroundColor : null);
    };
    look();
    const sizes = new ResizeObserver(look);
    sizes.observe(element);
    return () => sizes.disconnect();
  }, [there, open, surface]);
  const colours: Colours = {};
  for (const edge of EDGES)
    if (tall || edge === side) colours[edge] = "var(--orz-popover)";
  if (drawn === null || Object.keys(colours).length === 0) return null;
  return createPortal(
    <Strips open={open} colours={colours} drawn={drawn} />,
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
  const [drawn, setDrawn] = useState<string | null>(null);
  useLayoutEffect(() => {
    // Radix keeps what a select's list holds rendered while it is shut, off the page; and no bar of
    // Safari's is another window's, or a frame's.
    const wrapper = document.contains(surface) ? surface?.parentElement : null;
    if (!wrapper) return setDrawn(null);
    const scrim = getComputedStyle(wrapper, "::before");
    setDrawn(
      ["none", "normal", ""].includes(scrim.content)
        ? null
        : scrim.backgroundColor,
    );
  }, [surface]);
  if (drawn === null) return null;
  return createPortal(
    <Strips
      open={open}
      colours={{ top: "var(--orz-color-scrim)" }}
      drawn={drawn}
      dims
    />,
    into ?? document.body,
  );
}
