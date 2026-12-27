import "#base/content-collapse.css";
import "#look/content-collapse.css";
import { frameBarClass } from "@orz/ui/components/frame";
import { useLayoutRead } from "@orz/ui/lib/read-layout";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import { ChevronDownIcon, ChevronUpIcon, Maximize2Icon } from "lucide-react";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { partClass } from "../names.ts";
import { useFoundInside } from "./found-inside.ts";
import { useViewerImage } from "./viewer-image.ts";

// The cut: 20 lines of pierre's 20px and its 8px above and below, or half the
// screen where that is shorter. A body less than half as tall again is drawn
// whole, since a bar to show a few lines more costs about what they do. Its
// look cuts at the same two heights (css/content-collapse.base.css).
const CAP_PX = 416;

const COLLAPSE = partClass("content-collapse");
const BOX = partClass("content-collapse-box");
const FADE = partClass("content-collapse-fade");
// The block's foot, its frame's band as its header is.
const BAR = clsx(frameBarClass("bottom"), partClass("content-collapse-bar"));

function threshold(): number {
  return 1.5 * Math.min(CAP_PX, window.innerHeight / 2);
}

type Collapse = {
  collapse: boolean | "measure";
  /** Undefined in the viewer, where the bar expands in place instead. */
  onOpen: (() => void) | undefined;
  lines: number | undefined;
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  /** Whether the body measured tall, null until it is. */
  measured: boolean | null;
  setMeasured: (tall: boolean) => void;
  /** Long enough for a cut and its bar, expanded or not. */
  tall: boolean;
  cut: boolean;
  /** The cut box, and the fade over its foot while it is cut. */
  box: RefObject<HTMLDivElement | null>;
  fade: RefObject<HTMLDivElement | null>;
};

const CollapseContext = createContext<Collapse | null>(null);

export type ContentCollapseProps = {
  /**
   * `true`: collapsed from the first frame, for a length known up front (a fence's line count).
   * `"measure"`: collapsed once the body proves taller than 1.5 times the cap, measured again as
   * it or the window changes. `false`: never, and `useContentCollapse` answers null inside.
   */
  collapse: boolean | "measure";
  /**
   * Opens the whole content elsewhere, the attachment viewer. Given, the bar opens it rather than
   * expanding in place; inside the viewer it is ignored and the bar expands in place. Either way
   * `expand` from `useContentCollapse` lifts the cut in place.
   */
  onOpen?: () => void;
  /**
   * The content's line count, which a bar that expands in place names: given only where the block
   * shows its text line for line.
   */
  lines?: number;
  children: ReactNode;
};

/**
 * Holds whether a long block is cut at the cap, and what its bar does, for the header and body
 * inside it. Draws nothing; `ContentCollapseBody` is the cut box and its bar.
 */
export function ContentCollapse({
  collapse,
  onOpen,
  lines,
  children,
}: ContentCollapseProps) {
  const [expanded, setExpanded] = useState(false);
  // Null until measured. A count known up front is tall from the first frame,
  // so a prerendered page does not jump.
  const [measured, setMeasured] = useState<boolean | null>(null);
  const tall =
    collapse === true || (collapse === "measure" && measured === true);
  const cut = tall && !expanded;
  const box = useRef<HTMLDivElement>(null);
  const fade = useRef<HTMLDivElement>(null);
  // Already in the viewer, the block is what the viewer would show.
  const inViewer = useViewerImage() !== null;
  const open = inViewer ? undefined : onOpen;
  const value = useMemo(
    () => ({
      collapse,
      onOpen: open,
      lines,
      expanded,
      setExpanded,
      measured,
      setMeasured,
      tall,
      cut,
      box,
      fade,
    }),
    [collapse, open, lines, expanded, measured, tall, cut],
  );
  return (
    <CollapseContext.Provider value={value}>
      {children}
    </CollapseContext.Provider>
  );
}

/**
 * What the block around does with its cut, for a view inside it. `cut` says it is cut now, measured
 * tall and not expanded: a view that scrolls down leaves that to the page while it is. `expanded`
 * says it was expanded in place, and `expand` lifts the cut in place even where the bar would open
 * the viewer: for a part that takes the reader to something past the cut, such as a file a patch's
 * files menu jumps to. `shows` says whether what stands from `top` to `bottom` in the window shows
 * whole, clear of the fade, which everything does while the block is not cut; it reads the layout,
 * so call it in an event or a layout effect. Null outside a `ContentCollapse`, or in one that never
 * collapses. A virtualized view picks its box by it.
 */
export function useContentCollapse(): {
  cut: boolean;
  expanded: boolean;
  expand: () => void;
  shows: (top: number, bottom: number) => boolean;
} | null {
  const state = useContext(CollapseContext);
  const expanded = state?.expanded ?? false;
  const cut = state?.cut ?? false;
  const on = state !== null && state.collapse !== false;
  const setExpanded = state?.setExpanded;
  const box = state?.box;
  const fade = state?.fade;
  const shows = useCallback(
    (top: number, bottom: number) => {
      const cutBox = cut ? box?.current?.getBoundingClientRect() : undefined;
      if (cutBox === undefined) return true;
      const foot = fade?.current?.getBoundingClientRect().top ?? cutBox.bottom;
      return top >= cutBox.top && bottom <= foot;
    },
    [cut, box, fade],
  );
  return useMemo(
    () =>
      on && setExpanded !== undefined
        ? { cut, expanded, expand: () => setExpanded(true), shows }
        : null,
    [on, cut, expanded, setExpanded, shows],
  );
}

/** The element a shift of the page is taken up by: the nearest ancestor that scrolls. */
function scrollPage(from: HTMLElement, by: number) {
  if (by === 0) return;
  for (let el = from.parentElement; el !== null; el = el.parentElement) {
    if (el === document.body || el === document.documentElement) break;
    const { overflowY } = getComputedStyle(el);
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      el.scrollHeight > el.clientHeight
    ) {
      el.scrollTop += by;
      return;
    }
  }
  window.scrollBy(0, by);
}

type Shift =
  /** Show less: the bar's top before, which it is put back at. */
  | { kind: "back"; top: number }
  /** Expanded by a scroll of the cut box: how far it had scrolled. */
  | { kind: "down"; by: number };

/**
 * The body of a `ContentCollapse`: cut at `min(416px, 50vh)` with a fade and a bar that shows all
 * of it, in place or in the viewer, its words and icon saying which. Past the cut the content
 * stays in the DOM, and find in page expands it in place, whichever its bar does.
 */
export function ContentCollapseBody({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const state = useContext(CollapseContext);
  const collapse = state?.collapse ?? false;
  const expanded = state?.expanded ?? false;
  const setMeasured = state?.setMeasured;
  const setExpanded = state?.setExpanded;
  const inner = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLButtonElement>(null);
  const id = useId();
  const shift = useRef<Shift | null>(null);

  // Not while expanded: the body may then be drawn in a shorter box than it
  // was cut from (a patch's 70vh scroller), and measured there its bar would
  // go. Measured again on the way back.
  const measures = collapse === "measure" && !expanded;
  useLayoutRead(() => {
    const el = inner.current;
    if (!measures || el === null) return undefined;
    const tall = el.offsetHeight > threshold();
    return () => setMeasured?.(tall);
  }, [measures, setMeasured]);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!measures || el === null) return;
    const check = () => setMeasured?.(el.offsetHeight > threshold());
    window.addEventListener("resize", check);
    // Before the frame is painted: a body that has just arrived, its text or its picture, would
    // else show at its whole height for one, and all that stands below it with it.
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => flushSync(check));
    observer?.observe(el);
    return () => {
      window.removeEventListener("resize", check);
      observer?.disconnect();
    };
  }, [measures, setMeasured]);

  useFoundInside(inner, state?.cut ?? false, () => setExpanded?.(true));

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on the commit that expanded or cut the body, whose layout the shift is measured against
  useLayoutEffect(() => {
    const move = shift.current;
    const box = state?.box.current ?? null;
    shift.current = null;
    if (move === null || box === null) return;
    if (move.kind === "down") {
      scrollPage(box, move.by);
    } else if (bar.current !== null) {
      scrollPage(box, bar.current.getBoundingClientRect().top - move.top);
    }
  }, [expanded]);

  if (state === null || collapse === false) return children;

  // Once expanded, even where the bar would open the viewer (a part lifted
  // the cut), the bar only cuts it again.
  const opens = state.onOpen !== undefined && !expanded;
  const { tall, cut, lines, measured, box, fade } = state;
  return (
    <>
      <div
        data-slot={slotOf("content-collapse")}
        data-cut={cut ? "" : undefined}
        className={clsx(COLLAPSE, className)}
      >
        <div
          ref={box}
          id={id}
          data-slot={slotOf("content-collapse-box")}
          data-cut={cut ? "" : undefined}
          data-measuring={
            !cut && measured === null && collapse === "measure" ? "" : undefined
          }
          className={BOX}
          onScroll={
            cut && state.onOpen === undefined
              ? (event) => {
                  // Tab scrolled the cut box to something past the cut, or find
                  // in page or an anchor where the browser does not say so
                  // first (useFoundInside): show it all, and keep that thing
                  // where it was on screen.
                  const by = event.currentTarget.scrollTop;
                  if (by <= 0) return;
                  shift.current = { kind: "down", by };
                  state.setExpanded(true);
                }
              : undefined
          }
        >
          <div ref={inner}>{children}</div>
        </div>
        {cut && (
          <div
            ref={fade}
            aria-hidden="true"
            data-slot={slotOf("content-collapse-fade")}
            className={FADE}
          />
        )}
      </div>
      {tall && (
        <button
          ref={bar}
          type="button"
          data-slot={slotOf("content-collapse-bar")}
          aria-controls={opens ? undefined : id}
          aria-expanded={opens ? undefined : expanded}
          aria-haspopup={opens ? "dialog" : undefined}
          onClick={() => {
            if (opens) {
              state.onOpen?.();
              return;
            }
            if (expanded && bar.current !== null) {
              shift.current = {
                kind: "back",
                top: bar.current.getBoundingClientRect().top,
              };
            }
            state.setExpanded(!expanded);
          }}
          className={BAR}
        >
          {opens ? (
            <>
              <Maximize2Icon />
              Show all in the viewer
            </>
          ) : expanded ? (
            <>
              <ChevronUpIcon />
              Show less
            </>
          ) : (
            <>
              <ChevronDownIcon />
              {lines === undefined
                ? "Show all"
                : `Show all ${lines.toLocaleString("en-US")} lines`}
            </>
          )}
        </button>
      )}
    </>
  );
}
