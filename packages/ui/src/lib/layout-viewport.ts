import { isTouchWebKit } from "./platform.ts";

/** A stretch of the window from top to foot, where `getBoundingClientRect` would say it is. */
export type Strip = { top: number; foot: number };

// Off WebKit on a phone or a tablet (`isTouchWebKit`), `innerHeight` is the layout viewport's height
// and `visualViewport` is on time, so nothing there pays for the measuring below.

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
 * Whether a keyboard may be over part of `view`: what shows is shorter than the page is laid out
 * for with Safari's bars out, the shortest it ever is by itself.
 */
export function isCovered(view: Window): boolean {
  const { scrollingElement, documentElement } = view.document;
  const vv = view.visualViewport;
  // Before the first layout the window has no height, and nothing over it.
  if (vv == null || view.innerHeight === 0) return false;
  return vv.height < (scrollingElement ?? documentElement).clientHeight - 1;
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
 *
 * How tall the box is comes late in its turn, as the window takes another size: while a page loads it
 * was still the whole screen's, 160px too tall, some 125 ms after the last event there was, and what
 * was worked out from it then stayed (UI-757). So it is asked only while a keyboard may be up. With
 * nothing over the window what shows is the layout viewport, and Safari's own number is on time.
 */
export function layoutViewport(view: Window): Strip & { pan: number | null } {
  const whole = { top: 0, foot: view.innerHeight, pan: null };
  if (!isTouchWebKit()) return whole;
  const doc = view.document;
  const held = probes.get(doc)?.el;
  const el = held ?? put(doc);
  // Something may have emptied the document since.
  place(doc, el);
  const box = el.getBoundingClientRect();
  if (held === undefined) el.remove();
  const { top } = box;
  const shown = view.visualViewport?.height ?? 0;
  const height = shown > 0 && !isCovered(view) ? shown : box.height;
  if (height <= 0) return whole;
  if (top < -1) moves = true;
  return { top, foot: top + height, pan: moves ? -top : null };
}
