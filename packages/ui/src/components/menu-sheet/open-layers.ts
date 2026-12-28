import type * as React from "react";
import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";

/**
 * Keeps the layers open in one window out of the way of those in another (UI-661, UI-673).
 *
 * Radix has one list of the layers that are open, and takes each for lying over the one before it,
 * whichever windows they are in. With a dialog open here, one opened in a Picture-in-Picture window
 * took the pointer, the press outside, Escape and Tab from it. And of `<body>`, which the first modal
 * layer takes off the pointer, Radix remembers what it said before in one place, and writes that back
 * where the last one closes: in another window, the first one's page stayed dead.
 *
 * Here they are listed again, and each is asked only about those over it in its own window. While all
 * are in this one, Radix has it right and nothing is changed.
 */
export interface OpenLayer {
  /** Another window's document, which it is drawn in; null for this one's. */
  owner: Document | null;
  /** Whether it keeps the pointer from the page under it. */
  modal: boolean;
  /** Whether it is modal by our doing alone, and to Radix a plain one: a menu in another window. */
  plain: boolean;
  surface: () => HTMLElement | null;
  /** What Escape does to it, as Radix would. */
  escape: (event: KeyboardEvent) => void;
}

/** In the order they opened. */
const list: OpenLayer[] = [];
const listeners = new Set<() => void>();
const hear = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const hearNothing = () => () => {};

const over = (layer: OpenLayer) => {
  const at = list.indexOf(layer);
  return at === -1 ? [] : list.slice(at + 1);
};
const documentOf = (layer: OpenLayer) => layer.owner ?? document;
/** Whether Radix holds a page off the pointer for it. */
const holds = (layer: OpenLayer) => layer.modal && !layer.plain;

/** What of the pointer it is to have, where Radix has it wrong; undefined where it has not. */
function pointerFor(layer: OpenLayer): "none" | "auto" | undefined {
  if (list.every((each) => each.owner === null)) return undefined;
  const above = over(layer);
  if (above.some((each) => each.modal && each.owner === layer.owner))
    return "none";
  return above.some(holds) ? "auto" : undefined;
}

/**
 * Whether it is the one to press in its window, and yet under a modal one to Radix, which then takes
 * no press outside it for one.
 */
export const isPassedOver = (layer: OpenLayer): boolean =>
  pointerFor(layer) === "auto";

/**
 * Whether Radix has stopped keeping the focus in it, for one opened since in another window. It does
 * for any layer, modal or not.
 */
export function isLeftUnkept(layer: OpenLayer): boolean {
  const above = over(layer);
  return above.length > 0 && above.every((each) => each.owner !== layer.owner);
}

/** Whether `target` is in a layer of this window that Radix has under one in another. */
export function inPassedOver(target: EventTarget | null): boolean {
  return list.some(
    (layer) =>
      layer.owner === null &&
      isPassedOver(layer) &&
      layer.surface()?.contains(target as Node),
  );
}

/**
 * Escape goes to the topmost layer of the window it is pressed in. Radix has the topmost of them all
 * hear it, in that one's window alone. It listens on the document, and closing by a key prevents the
 * key's own answer, so what comes to the root untouched no layer has heard.
 */
const hearing = new Map<Document, AbortController>();
function hearEscape(owner: Document) {
  if (hearing.has(owner)) return;
  const until = new AbortController();
  hearing.set(owner, until);
  owner.documentElement.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      list.findLast((layer) => documentOf(layer) === owner)?.escape(event);
    },
    { capture: true, signal: until.signal },
  );
}

/** What each window's `<body>` said of the pointer before the first layer that took it off. */
const said = new Map<Document, string>();
/** The surfaces of those told to close, which Radix still counts until they have left the page. */
const leaving = new Set<HTMLElement>();
/** Radix's word to its layers that its list has changed, once it has written on `<body>`. */
const CHANGED = "dismissableLayer.update";

/** Writes on each `<body>` what Radix would, had it a list for every window. */
function setBodies() {
  if ([...said.keys()].every((owner) => owner === document)) return;
  for (const [owner, before] of said) {
    // Not ours to give back: something else had it off the pointer already.
    if (before === "none") continue;
    const { style } = owner.body;
    const held = list.some((each) => holds(each) && documentOf(each) === owner);
    const now = held ? "none" : before;
    if (style.pointerEvents !== now) style.pointerEvents = now;
  }
}

function onChanged() {
  setBodies();
  for (const surface of leaving)
    if (!surface.isConnected) leaving.delete(surface);
  const isOver = () => !list.some(holds) && leaving.size === 0;
  if (!isOver()) return;
  // Radix may have the last one's `<body>` still to write on in this turn.
  setTimeout(() => {
    if (!isOver()) return;
    setBodies();
    said.clear();
    document.removeEventListener(CHANGED, onChanged);
  });
}

function add(layer: OpenLayer): () => void {
  const owner = documentOf(layer);
  if (holds(layer)) {
    // Added once however often: the same listener.
    document.addEventListener(CHANGED, onChanged);
    if (!said.has(owner)) said.set(owner, owner.body.style.pointerEvents);
  }
  list.push(layer);
  hearEscape(owner);
  for (const listener of listeners) listener();
  return () => {
    const surface = layer.surface();
    if (holds(layer) && surface?.isConnected) leaving.add(surface);
    list.splice(list.indexOf(layer), 1);
    if (!list.some((each) => documentOf(each) === owner)) {
      hearing.get(owner)?.abort();
      hearing.delete(owner);
    }
    for (const listener of listeners) listener();
  };
}

/**
 * For the content of what Radix draws as a layer: lists it while it is `open`, and says what style goes
 * over its own, undefined as long as Radix has it right.
 */
export function useOpenLayer({
  open,
  owner,
  modal,
  plain = false,
  surface,
  onEscapeKeyDown,
  close,
}: Pick<OpenLayer, "owner" | "modal" | "surface"> &
  Partial<Pick<OpenLayer, "plain">> & {
    open: boolean;
    onEscapeKeyDown?: (event: KeyboardEvent) => void;
    close: () => void;
  }): { layer: OpenLayer; held: React.CSSProperties | undefined } {
  const latest = useRef({ surface, onEscapeKeyDown, close });
  useLayoutEffect(() => {
    latest.current = { surface, onEscapeKeyDown, close };
  });
  const layer = useMemo<OpenLayer>(
    () => ({
      owner,
      modal,
      plain,
      surface: () => latest.current.surface(),
      escape: (event) => {
        latest.current.onEscapeKeyDown?.(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        latest.current.close();
      },
    }),
    [owner, modal, plain],
  );
  useLayoutEffect(() => (open ? add(layer) : undefined), [open, layer]);
  const pointer = useSyncExternalStore(
    open ? hear : hearNothing,
    () => pointerFor(layer),
    () => undefined,
  );
  return {
    layer,
    held: pointer === undefined ? undefined : { pointerEvents: pointer },
  };
}
