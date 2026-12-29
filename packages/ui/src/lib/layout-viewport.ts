/** A stretch of the window from top to foot, where `getBoundingClientRect` would say it is. */
export type Strip = { top: number; foot: number };

/**
 * Whether the browser is WebKit on a phone or a tablet, by a property it alone knows. Everywhere
 * else `innerHeight` is the layout viewport's height and `visualViewport` is on time, so nothing
 * there pays for the measuring below.
 */
export function isTouchWebKit(): boolean {
  const knows = (value: string) =>
    globalThis.CSS?.supports?.("-webkit-touch-callout", value) ?? false;
  // The DOM an app's tests run in may say yes to anything.
  return knows("none") && !knows("no-such-value");
}

type Probe = { el: HTMLElement; holds: number };
const probes = new WeakMap<Document, Probe>();
/** Whether a fixed box has been seen away from 0, as it is where client coordinates follow a pan. */
let moves = false;

function put(doc: Document): HTMLElement {
  // A name no app renders, so React, hydrating a whole document, takes it for none of its own.
  const el = doc.createElement("orz-viewport");
  el.setAttribute("aria-hidden", "true");
  // Of no width, so Safari, which colours its bars by what is fixed at their middle, never finds it.
  el.style.cssText =
    "all:initial;position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none";
  place(doc, el);
  return el;
}

/**
 * Before `<body>`, not in it: an app may count what is in there, or style its last child, and
 * `body:last-child` still holds.
 */
function place(doc: Document, el: HTMLElement) {
  if (el.isConnected) return;
  doc.documentElement.insertBefore(el, doc.body);
}

/**
 * Keeps the probe `layoutViewport` reads in `view`'s document until the returned function is
 * called, for a caller that reads it again and again. It puts nothing there where none is needed.
 */
export function holdLayoutProbe(view: Window): () => void {
  if (!isTouchWebKit()) return () => {};
  const doc = view.document;
  const probe = probes.get(doc) ?? { el: put(doc), holds: 0 };
  probes.set(doc, probe);
  probe.holds += 1;
  return () => {
    probe.holds -= 1;
    if (probe.holds > 0) return;
    probe.el.remove();
    probes.delete(doc);
  };
}

/**
 * The layout viewport, which `fixed` and `sticky` edges stand on, and how far down it the visual
 * viewport has been panned: null where only `visualViewport` knows.
 *
 * On an iPhone none of the numbers a page is given is its height (iOS 26.4 and 27.3, UI-730).
 * `innerHeight` shrinks as the keyboard comes and grows again as the page is dragged;
 * `clientHeight` keeps the height it has with Safari's bars out. A `fixed` box is what the edges
 * themselves go by. Client coordinates start at the top of the visual viewport there, so where the
 * box stands is the pan, at once, and `offsetTop` says it some 400 ms later.
 */
export function layoutViewport(view: Window): Strip & { pan: number | null } {
  const whole = { top: 0, foot: view.innerHeight, pan: null };
  if (!isTouchWebKit()) return whole;
  const doc = view.document;
  const held = probes.get(doc)?.el;
  const el = held ?? put(doc);
  // Something may have emptied the document since.
  place(doc, el);
  const { top, height } = el.getBoundingClientRect();
  if (held === undefined) el.remove();
  if (height <= 0) return whole;
  if (top < -1) moves = true;
  return { top, foot: top + height, pan: moves ? -top : null };
}
