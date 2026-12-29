export type Edge = "top" | "bottom";

/** How far in from the window's edge Safari looks for what stands there. */
const INWARD = 4;

let canvas: CanvasRenderingContext2D | null | undefined;

/**
 * What comes of `colours` laid over one another, the first the lowest, as `rgb()`: null where they
 * leave something to be seen through them, or in a DOM that draws nothing. Drawn, as a computed
 * colour may be written in any syntax the browser knows.
 */
export function laid(colours: readonly string[]): string | null {
  canvas ??= document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  if (!canvas) return null;
  canvas.clearRect(0, 0, 1, 1);
  for (const colour of colours) {
    canvas.fillStyle = colour;
    canvas.fillRect(0, 0, 1, 1);
  }
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
  return a === 255 ? `rgb(${r}, ${g}, ${b})` : null;
}

/** The page's own ground, which Safari takes where nothing is pinned to an edge. */
export function pageGround(): string[] {
  const { documentElement: root, body } = document;
  return [
    "white",
    ...[root, body].map((el) => getComputedStyle(el).backgroundColor),
  ];
}

/** Whether `el` is in something that stays at its place in the window as the page scrolls. */
function isPinned(el: Element): boolean {
  for (let at: Element | null = el; at !== null; at = at.parentElement)
    if (/^(?:fixed|sticky)$/.test(getComputedStyle(at).position)) return true;
  return false;
}

/**
 * The colour the page has at `edge`, at the middle of the window, with `overlays` off it: a bar's
 * pinned there, or the page's own; null where that bar is a picture or a gradient.
 */
export function pageAt(
  edge: Edge,
  overlays: readonly Element[],
): string | null {
  const ground = pageGround();
  const y = edge === "top" ? INWARD : window.innerHeight - INWARD;
  const { documentElement: root, body } = document;
  const under = (
    document.elementsFromPoint?.(window.innerWidth / 2, y) ?? []
  ).filter(
    (el) =>
      el !== root && el !== body && !overlays.some((own) => own.contains(el)),
  );
  const [first] = under;
  if (first === undefined || !isPinned(first)) return laid(ground);
  return seen(ground, under.reverse());
}

/**
 * What is seen of `ground` with `elements` over it, the last on top: null where that is a picture or
 * a gradient, unless something hides it, as a bar does the page that scrolls by under it.
 */
function seen(ground: readonly string[], elements: readonly Element[]) {
  let colours = [...ground];
  let isPicture = false;
  for (const el of elements) {
    const { backgroundColor, backgroundImage } = getComputedStyle(el);
    if (laid([backgroundColor]) !== null) {
      colours = [];
      isPicture = false;
    }
    colours.push(backgroundColor);
    isPicture ||= backgroundImage !== "" && backgroundImage !== "none";
  }
  return isPicture ? null : laid(colours);
}

/**
 * The colour `surface` has along its own `edge`, at its middle: a title bar's, or its own; null where
 * a picture or a gradient is part of it. By boxes, not by a hit, as it may still be on its way in.
 */
export function surfaceAt(surface: Element, edge: Edge): string | null {
  const box = surface.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = edge === "top" ? box.top + INWARD : box.bottom - INWARD;
  const there: Element[] = [];
  let at: Element | undefined = surface;
  while (at) {
    there.push(at);
    at = [...at.children].reverse().find((child) => {
      const { left, right, top, bottom } = child.getBoundingClientRect();
      return left <= x && x <= right && top <= y && y <= bottom;
    });
  }
  return seen([], there);
}

/** What a skin says an overlay's bar is, where it cannot be told from the page: a gradient's. */
export const skinAt = (overlay: Element, edge: Edge): string =>
  getComputedStyle(overlay).getPropertyValue(`--orz-bar-edge-${edge}`).trim();
