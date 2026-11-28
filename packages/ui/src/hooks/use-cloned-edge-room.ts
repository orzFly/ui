import { type RefCallback, useCallback, useLayoutEffect, useRef } from "react";

const OWNED = [
  "padding-inline-end",
  "flex-grow",
  "flex-shrink",
  "flex-basis",
  "min-width",
] as const;
type Owned = (typeof OWNED)[number];

/** An inline declaration as `style` holds it: its value and its priority. */
type Declaration = readonly [value: string, priority: string];

interface Write {
  original: Declaration;
  written: Declaration;
}

interface Flow {
  view: Window & typeof globalThis;
  chips: Set<HTMLElement>;
  owned: Map<HTMLElement, Map<Owned, Write>>;
  sizes: Map<HTMLElement, { width: number; height: number }>;
  resize: ResizeObserver | null;
  mutation: MutationObserver | null;
  frame: number | null;
  stopFonts: () => void;
}

const flows = new WeakMap<Document, Flow>();

// Past this a piece is out: sub-pixel layout rounds an edge that touches the
// padding edge to a few hundredths either way.
const TOLERANCE = 0.05;

const px = (value: string) => Number.parseFloat(value) || 0;

function declaration(el: HTMLElement, property: Owned): Declaration {
  return [
    el.style.getPropertyValue(property),
    el.style.getPropertyPriority(property),
  ];
}

function same(a: Declaration, b: Declaration) {
  return a[0] === b[0] && a[1] === b[1];
}

function put(el: HTMLElement, property: Owned, [value, priority]: Declaration) {
  if (same(declaration(el, property), [value, priority])) return;
  if (value) el.style.setProperty(property, value, priority);
  else el.style.removeProperty(property);
}

function write(flow: Flow, el: HTMLElement, property: Owned, value: string) {
  let block = flow.owned.get(el);
  if (!block) {
    block = new Map();
    flow.owned.set(el, block);
  }
  const original = block.get(property)?.original ?? declaration(el, property);
  put(el, property, [value, "important"]);
  // Read back rather than kept: a style serializes a length its own way
  // (258.671875px reads as 258.672px), and restore() tells its own write
  // from the caller's by what it reads.
  block.set(property, { original, written: declaration(el, property) });
}

function restore(flow: Flow) {
  for (const [el, block] of flow.owned) {
    for (const [property, { original, written }] of block) {
      // Anything else there was set since the last pass, by the caller
      // (React updating a `style` prop, say): it is the value to keep.
      if (same(declaration(el, property), written)) put(el, property, original);
    }
  }
  flow.owned.clear();
}

function blockOf(flow: Flow, chip: HTMLElement): HTMLElement | null {
  for (let el = chip.parentElement; el; el = el.parentElement) {
    const display = flow.view.getComputedStyle(el).display;
    if (display !== "inline" && display !== "contents") return el;
  }
  return null;
}

function depth(el: Element) {
  let n = 0;
  for (let parent = el.parentElement; parent; parent = parent.parentElement)
    n++;
  return n;
}

function sizeOf(el: HTMLElement) {
  const { width, height } = el.getBoundingClientRect();
  return { width, height };
}

function observe(flow: Flow, blocks: Iterable<HTMLElement>) {
  flow.mutation?.takeRecords();
  flow.mutation?.disconnect();
  flow.resize?.disconnect();
  for (const block of blocks) {
    flow.resize?.observe(block, { box: "border-box" });
    flow.mutation?.observe(block, {
      childList: true,
      characterData: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  }
}

function pass(flow: Flow) {
  restore(flow);

  const groups = new Map<HTMLElement, HTMLElement[]>();
  for (const chip of flow.chips) {
    if (!chip.isConnected) continue;
    // A chip made a block (a flex item, say) lays out as one box and is
    // never broken across lines.
    if (flow.view.getComputedStyle(chip).display !== "inline") continue;
    const block = blockOf(flow, chip);
    if (!block) continue;
    const chips = groups.get(block);
    if (chips) chips.push(chip);
    else groups.set(block, [chip]);
  }
  const changed =
    groups.size !== flow.sizes.size ||
    [...groups.keys()].some((block) => !flow.sizes.has(block));
  if (changed) {
    for (const block of [...flow.sizes.keys()])
      if (!groups.has(block)) flow.sizes.delete(block);
    observe(flow, groups.keys());
  }

  // An ancestor's room narrows its descendants, which can put a piece out
  // that was in; one pass in this order settles, because room never changes
  // a block's outer width (see the flex freeze below).
  const order = [...groups].sort(([a], [b]) => depth(a) - depth(b));
  for (const [block, chips] of order) {
    if (block.clientWidth === 0) continue;
    const style = flow.view.getComputedStyle(block);
    const box = block.getBoundingClientRect();
    const rtl = style.direction === "rtl";
    // The padding edge, not the content edge: a piece reaching into the
    // padding is still inside the block, and `overflow: hidden` clips there.
    const edge = rtl
      ? box.left + px(style.borderLeftWidth)
      : box.right - px(style.borderRightWidth);
    let room = 0;
    let out = false;
    for (const chip of chips) {
      const chipStyle = flow.view.getComputedStyle(chip);
      // Every chip's edge rather than only the ones out: the block reflows
      // with the room, and a chip that was in may then break where it was not.
      room = Math.max(
        room,
        px(chipStyle.paddingInlineEnd) + px(chipStyle.borderInlineEndWidth),
      );
      out ||= [...chip.getClientRects()].some(
        (piece) =>
          piece.width > 0 &&
          piece.height > 0 &&
          (rtl ? edge - piece.left : piece.right - edge) > TOLERANCE,
      );
    }
    if (!out || room === 0) continue;

    const parent = block.parentElement;
    const parentStyle = parent && flow.view.getComputedStyle(parent);
    if (
      parentStyle &&
      (parentStyle.display === "flex" ||
        parentStyle.display === "inline-flex") &&
      parentStyle.flexDirection.startsWith("row")
    ) {
      // A flex item would grow by the room and take it from its siblings
      // (2.83px measured in a row of two); held at the width it was given,
      // the room comes out of its own content instead.
      const basis =
        style.boxSizing === "border-box"
          ? box.width
          : box.width -
            px(style.paddingLeft) -
            px(style.paddingRight) -
            px(style.borderLeftWidth) -
            px(style.borderRightWidth) -
            room;
      write(flow, block, "flex-grow", "0");
      write(flow, block, "flex-shrink", "0");
      write(flow, block, "flex-basis", `${basis}px`);
      write(flow, block, "min-width", "0");
    }
    write(
      flow,
      block,
      "padding-inline-end",
      `${px(style.paddingInlineEnd) + room}px`,
    );
  }

  // The pass's own writes would otherwise come back as a resize or a
  // mutation and run it again.
  for (const block of groups.keys()) flow.sizes.set(block, sizeOf(block));
  flow.mutation?.takeRecords();
}

function schedule(flow: Flow) {
  if (flow.frame !== null) return;
  flow.frame = flow.view.requestAnimationFrame(() => {
    flow.frame = null;
    pass(flow);
  });
}

function flowOf(doc: Document): Flow | null {
  const existing = flows.get(doc);
  if (existing) return existing;
  const view = doc.defaultView;
  if (!view) return null;
  const flow: Flow = {
    view,
    chips: new Set(),
    owned: new Map(),
    sizes: new Map(),
    resize: null,
    mutation: null,
    frame: null,
    stopFonts: () => {},
  };
  if (typeof view.ResizeObserver === "function")
    flow.resize = new view.ResizeObserver((entries) => {
      for (const { target } of entries) {
        const last = flow.sizes.get(target as HTMLElement);
        const now = sizeOf(target as HTMLElement);
        if (!last || last.width !== now.width || last.height !== now.height) {
          schedule(flow);
          return;
        }
      }
    });
  if (typeof view.MutationObserver === "function")
    flow.mutation = new view.MutationObserver(() => schedule(flow));
  // Absent outside a browser that loads web fonts (happy-dom, say).
  const fonts = doc.fonts as FontFaceSet | undefined;
  if (fonts) {
    const loaded = () => {
      if (flows.get(doc) === flow) schedule(flow);
    };
    fonts.addEventListener("loadingdone", loaded);
    fonts.ready.then(loaded, () => {});
    flow.stopFonts = () => fonts.removeEventListener("loadingdone", loaded);
  }
  flows.set(doc, flow);
  return flow;
}

function register(chip: HTMLElement) {
  const flow = flowOf(chip.ownerDocument);
  if (!flow) return;
  flow.chips.add(chip);
  schedule(flow);
}

function unregister(chip: HTMLElement) {
  const doc = chip.ownerDocument;
  const flow = flows.get(doc);
  if (!flow?.chips.delete(chip)) return;
  if (flow.chips.size > 0) {
    schedule(flow);
    return;
  }
  restore(flow);
  flow.resize?.disconnect();
  flow.mutation?.disconnect();
  if (flow.frame !== null) flow.view.cancelAnimationFrame(flow.frame);
  flow.stopFonts();
  flows.delete(doc);
}

/**
 * Room for the closing edge `box-decoration-break: clone` draws on an inline
 * element at each line break, which Chromium lays the line out without: the
 * returned ref's element registers while `enabled`, and the block its lines
 * sit in takes that edge as extra inline-end padding whenever one of its
 * pieces would otherwise pass the block's padding edge.
 */
export function useClonedEdgeRoom(enabled: boolean): RefCallback<HTMLElement> {
  const chip = useRef<HTMLElement | null>(null);

  // No deps: a new label breaks somewhere else, and React says nothing to
  // the ref when only the children change.
  useLayoutEffect(() => {
    const el = chip.current;
    if (!el) return;
    const flow = flows.get(el.ownerDocument);
    if (flow) schedule(flow);
  });

  return useCallback(
    (el: HTMLElement | null) => {
      if (!enabled || !el) return;
      chip.current = el;
      register(el);
      return () => {
        chip.current = null;
        unregister(el);
      };
    },
    [enabled],
  );
}
