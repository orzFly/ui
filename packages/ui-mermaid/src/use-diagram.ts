import { useLayoutRead } from "@orz/ui/lib/read-layout";
import { useTheme } from "@orz/ui/theme";
import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type MermaidImageResolver,
  useMermaidImages,
} from "./mermaid-images.tsx";
import {
  type DiagramOptions,
  type DiagramResult,
  forgetTextWidths,
  renderDiagram,
  renderLoaded,
} from "./render.ts";

type Fonts = Pick<DiagramOptions, "fontFamily" | "fontFamilyMono">;

/** The least share of its natural width a diagram is shrunk to in a column (css/mermaid.base.css). */
const MIN_SCALE = 0.75;
/** A column's width is taken in these steps, so a few pixels either way lay nothing out again. */
const STEP = 40;

// Web fonts arriving: one listener for the page, and one redraw a frame
// however many files land in it, a font being a file per weight and per
// unicode-range subset.
let fontsLoaded = 0;
let fontsWatched = false;
let frame = 0;
const fontListeners = new Set<() => void>();

function watchFonts(listener: () => void): () => void {
  if (!fontsWatched && typeof document !== "undefined" && "fonts" in document) {
    fontsWatched = true;
    document.fonts.addEventListener("loadingdone", () => {
      // pele keeps the widths it has measured, by font: before the font
      // arrived, those were its fallback's.
      forgetTextWidths();
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        fontsLoaded++;
        for (const notify of fontListeners) notify();
      });
    });
  }
  fontListeners.add(listener);
  return () => {
    fontListeners.delete(listener);
  };
}

const readFontsLoaded = () => fontsLoaded;

export function readFonts(el: Element): Fonts {
  const style = getComputedStyle(el);
  return {
    fontFamily: style.fontFamily,
    fontFamilyMono:
      style.getPropertyValue("--orz-font-mono").trim() || "monospace",
  };
}

/**
 * The width to lay a diagram out again within, in `column`: none while it fits there at its
 * natural size, or shrunk to no less than `MIN_SCALE`.
 */
export function fitWidth(
  natural: DiagramResult,
  column: number | undefined,
): number | undefined {
  if (column === undefined || !natural.ok) return undefined;
  if (natural.width * MIN_SCALE <= column) return undefined;
  return Math.max(STEP, Math.floor(column / STEP) * STEP);
}

type Drawing = {
  /** What it is drawn from: the source, its fonts, and the web fonts loaded by then. */
  key: string;
  /** What its images were asked of. */
  image: MermaidImageResolver | null;
  /** The diagram as written, at its natural size. */
  natural: DiagramResult;
  /** The width it was laid out again within, if it had to be. */
  fit: number | undefined;
  /** What shows: `natural`, or the drawing laid out within `fit`. */
  result: DiagramResult;
};

/** Whether `image` answers for a drawing's images as the function they were asked of did. */
function sameImages(
  { image: asked, natural }: Drawing,
  image: MermaidImageResolver | null,
): boolean {
  // The function itself first: one that answers anew each time it is asked
  // would otherwise be drawn again without end.
  if (asked === image) return true;
  if (asked === null || image === null) return false;
  const images = natural.ok ? [...(natural.images ?? [])] : [];
  return images.every(([href, answer]) => image(href) === answer);
}

/**
 * `source` drawn in the fonts in effect on `probe`; null until the first drawing is back. The
 * colours are CSS variables (css/mermaid.css), so a new theme repaints it as it stands. The fonts are
 * read again on a theme change, and it is drawn again when they differ then, or when a web font
 * arrives, or when the `MermaidImageProvider` above answers otherwise for one of its images.
 *
 * Given the `column` it sits in, a diagram that would shrink below 75% there is laid out again
 * within the column's width, taken in 40px steps.
 */
export function useDiagram(
  probe: RefObject<HTMLElement | null>,
  source: string,
  { column }: { column?: number } = {},
): DiagramResult | null {
  const { pref, theme, colorScheme, variant, amoled } = useTheme();
  const loaded = useSyncExternalStore(
    watchFonts,
    readFontsLoaded,
    readFontsLoaded,
  );
  const image = useMermaidImages();
  const [fonts, setFonts] = useState<Fonts | null>(null);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  // Read by a render that lands later, which lays out for the column then.
  const columnNow = useRef(column);
  useLayoutEffect(() => {
    columnNow.current = column;
  });

  useLayoutEffect(() => {
    // Read only as a trigger: the fonts come off the computed style below,
    // which the store has already switched by the time it notifies.
    void [pref, theme, colorScheme, variant, amoled];
    const el = probe.current;
    if (el === null) return;
    const next = readFonts(el);
    setFonts((last) =>
      last?.fontFamily === next.fontFamily &&
      last.fontFamilyMono === next.fontFamilyMono
        ? last
        : next,
    );
  }, [probe, pref, theme, colorScheme, variant, amoled]);

  const key =
    fonts === null
      ? null
      : JSON.stringify([
          source,
          fonts.fontFamily,
          fonts.fontFamilyMono,
          loaded,
        ]);
  const current =
    drawing?.key === key && sameImages(drawing, image) ? drawing : null;
  const fit = current === null ? undefined : fitWidth(current.natural, column);
  const settled = current !== null && current.fit === fit;

  // A layout effect, so a diagram whose engine and type are already in lands
  // in the first frame: a page's second diagram of a type, the viewer opened
  // on a drawn one.
  useLayoutEffect(() => {
    if (fonts === null || key === null || settled) return;
    let live = true;
    const written = image === null ? fonts : { ...fonts, image };
    const land = (
      natural: DiagramResult,
      within: number | undefined,
      result: DiagramResult,
    ) => {
      if (!live) return;
      if (natural.ok && result.ok && result !== natural)
        result = { ...result, natural: natural.width };
      setDrawing({ key, image, natural, fit: within, result });
    };
    const layOut = (natural: DiagramResult, within: number | undefined) => {
      if (within === undefined) {
        land(natural, within, natural);
        return;
      }
      const options = { ...written, maxWidth: within };
      const now = renderLoaded(source, options);
      if (now !== null) land(natural, within, now);
      else
        void renderDiagram(source, options).then((later) =>
          land(natural, within, later),
        );
    };
    if (current !== null) {
      layOut(current.natural, fit);
    } else {
      const now = renderLoaded(source, written);
      if (now !== null) layOut(now, fitWidth(now, columnNow.current));
      else
        void renderDiagram(source, written).then((later) => {
          if (live) layOut(later, fitWidth(later, columnNow.current));
        });
    }
    return () => {
      live = false;
    };
  }, [source, fonts, image, key, current, fit, settled]);

  return drawing?.result ?? null;
}

/**
 * Tells `onWidth` the width of `of`'s content box less `inset`, in whole pixels, before the first
 * paint and as it resizes; undefined while the element has no width, not laid out. It draws
 * nothing: it is a component, set after `of`, so that the render a read of the layout costs is
 * its own and not the whole block's.
 */
export function ColumnWidth({
  of,
  inset,
  onWidth,
}: {
  of: RefObject<HTMLElement | null>;
  inset: number;
  onWidth: (width: number | undefined) => void;
}) {
  const take = useCallback(
    (content: number) => {
      const column = Math.floor(content - inset);
      onWidth(content > 0 && column > 0 ? column : undefined);
    },
    [inset, onWidth],
  );
  useLayoutRead(() => {
    const el = of.current;
    if (el === null) return undefined;
    const style = getComputedStyle(el);
    const content =
      el.clientWidth -
      (Number.parseFloat(style.paddingLeft) || 0) -
      (Number.parseFloat(style.paddingRight) || 0);
    return () => take(content);
  }, [of, take]);
  useLayoutEffect(() => {
    const el = of.current;
    if (el === null || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) take(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [of, take]);
  return null;
}
