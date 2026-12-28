import { type RefObject, useEffect, useInsertionEffect, useRef } from "react";

/**
 * How a menu hands the focus back as it closes, kept for a dialog or sheet
 * one of its items opens. The item goes with the menu, which closes as the
 * overlay opens, while the overlay holds the focus; closed, the overlay
 * hands it back as the menu would have (UI-339).
 */
export interface MenuReturn {
  /** Its trigger, through which a menu it stands in is found. */
  trigger: () => HTMLElement | null;
  /** Does again what its closing does with the focus: to its trigger, or where its caller sends it (a tree's row). */
  restore: () => void;
}

/** What opened an overlay, and the menus it stands in. */
interface Noted {
  opener: HTMLElement;
  menus: MenuReturn[];
}

// Keyed by the overlay's content element, which Radix dispatches both
// autofocus events on, so the pair needs no state in the component.
const openers = new WeakMap<Node, Noted>();

// A menu's content, and each of its submenus', to its menu's return.
const menus = new WeakMap<Node, MenuReturn>();

/** For a menu's or a submenu's content: how an overlay its items open hands the focus back. */
export function rememberMenu(content: Node, menu: MenuReturn): void {
  menus.set(content, menu);
}

/** The menus `el` stands in, from the nearest out, each found from the last one's trigger. */
function menusAround(el: HTMLElement): MenuReturn[] {
  const found: MenuReturn[] = [];
  for (let node: Node | null = el; node; node = node.parentNode) {
    const menu = menus.get(node);
    if (menu === undefined || found.includes(menu)) continue;
    found.push(menu);
    node = menu.trigger() ?? node;
  }
  return found;
}

// What can hold the focus, for finding the control a press landed in.
const FOCUSABLE =
  "a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex], [contenteditable]:not([contenteditable='false'])";

// Per document, the control the last press landed in, or null for a press
// on nothing that takes the focus; absent once the focus has moved on.
const presses = new WeakMap<Document, Element | null>();
const watched = new WeakSet<Document>();

// The documents where a key is down that would press a button the focus came to.
const down = new WeakSet<Document>();

function watchPresses(owner: Document): void {
  if (watched.has(owner)) return;
  watched.add(owner);
  owner.addEventListener(
    "pointerdown",
    (event) => {
      // No `instanceof`: another window's nodes are of its realm.
      const target = event.target as Partial<Element> | null;
      presses.set(owner, target?.closest?.(FOCUSABLE) ?? null);
      // One whose release another window heard.
      down.delete(owner);
    },
    { capture: true, passive: true },
  );
  owner.addEventListener(
    "keydown",
    ({ key }) => {
      if (key === "Enter" || key === " ") down.add(owner);
    },
    true,
  );
  owner.addEventListener("keyup", () => down.delete(owner), true);
  owner.addEventListener(
    "focusin",
    (event) => {
      const pressed = presses.get(owner);
      // Safari hands a pressed button's focus to the nearest box around it
      // that takes the focus, a dialog's content, say, and the press still
      // names the control inside.
      const into = event.target as Partial<Node> | null;
      if (pressed != null && into?.contains?.(pressed)) return;
      presses.delete(owner);
    },
    true,
  );
}

// The press comes before any overlay is open to ask about it, and an app may
// mount the overlay only once it opens, so this window's document is watched
// from when an overlay is first imported.
if (typeof document !== "undefined") watchPresses(document);

/**
 * What opened an overlay. The focus names it when the press that opened it
 * took the focus, but Safari focuses neither a button nor a link it presses,
 * and no browser focuses an image, so the focus was on `<body>`, or on a box
 * around the control, and that is where it went back to (UI-249). The press
 * names the control then, unless the focus has moved on since. What is in the
 * overlay itself opened nothing: a field in it had the focus already.
 */
function openerIn(owner: Document, content: Node | null): Element | null {
  const active = owner.activeElement;
  const focused =
    active !== null && active !== owner.body && !content?.contains(active)
      ? active
      : null;
  const pressed = presses.get(owner);
  if (
    pressed?.isConnected &&
    !content?.contains(pressed) &&
    (focused === null || focused.contains(pressed))
  )
    return pressed;
  return focused;
}

/**
 * Calls `then` at once, or, while Enter or Space is down, when it is let go.
 * What a dialog's button or field did on the way down goes on: the press
 * comes after it, to whatever has the focus by then, and a key held down
 * comes again, so a dialog that handed the focus back meanwhile opened again
 * by the same key. Returned is what calls it off.
 */
export function onceKeysAreUp(owner: Document, then: () => void): () => void {
  if (!down.has(owner)) {
    then();
    return () => {};
  }
  const over = new AbortController();
  // Its own: this window may lie behind it, where its timers wait.
  const view = owner.defaultView ?? window;
  let timer = 0;
  // After the key's own click, which its release sends.
  owner.addEventListener(
    "keyup",
    () => {
      timer = view.setTimeout(then);
    },
    { capture: true, once: true, signal: over.signal },
  );
  return () => {
    over.abort();
    view.clearTimeout(timer);
  };
}

/** An overlay on its way out, which takes what stands in it along. */
const LEAVING =
  ':is([role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"])[data-state="closed"]';

/** Whether `el` can take the focus back: on the page, and to stay there. */
export const isStaying = (el: Element): boolean =>
  el.isConnected && el.closest(LEAVING) === null;

/**
 * Notes what opened the overlay whose content is `content`, before the
 * overlay takes the focus; `returnFocusFrom` hands it back. The pair
 * `rememberOpener` and `returnToOpener` call for a Radix overlay, given its
 * content by its autofocus events; called directly by an overlay that has no
 * such events (`ModalPage`).
 */
export function noteOpener(content: Node): void {
  // The overlay's own document, not this one: an overlay portalled into
  // another window (Picture-in-Picture, UI-231) was opened from there, while
  // this document names what last had the focus in this window, so returning
  // to that on close took the focus out of the window in use. That window's
  // elements are of its realm, which this realm's HTMLElement rejects.
  const owner = content.ownerDocument ?? document;
  // With the focus in there by now, `NoteOpener` has looked while it was not.
  if (openers.has(content) && content.contains(owner.activeElement)) return;
  const noted = lookFor(owner, content);
  if (noted !== null) openers.set(content, noted);
}

function lookFor(owner: Document, content: Node | null): Noted | null {
  // Another window's presses are watched from its first overlay on.
  watchPresses(owner);
  const opener = openerIn(owner, content);
  const view = owner.defaultView ?? window;
  return opener instanceof view.HTMLElement
    ? { opener, menus: menusAround(opener) }
    : null;
}

// By an overlay's content, what in it an `autoFocus` gave the focus, or would have.
const wanted = new WeakMap<Node, HTMLElement>();

/**
 * For an overlay's `onOpenAutoFocus`, in place of its first control: gives the
 * focus to the `autoFocus` in `content`, and says whether there is one.
 */
export function focusWanted(content: Node): boolean {
  const field = wanted.get(content);
  if (field === undefined || !content.contains(field)) return false;
  field.focus({ preventScroll: true });
  return field.ownerDocument.activeElement === field;
}

/**
 * For an overlay's content, among its children, as it comes to the page with
 * them: notes what opened the overlay before an `autoFocus` in there takes
 * the focus (UI-690). React gives it that as it puts the content on the page,
 * and Radix, finding the focus inside by then, sends no `onOpenAutoFocus`,
 * where it is noted as a rule. `owner` is the document the overlay is in,
 * this one when null, and `then` is called with the content once it is there.
 *
 * Within another modal overlay the `autoFocus` comes to nothing: that one
 * keeps the focus in itself until this one's own scope stands, and in Chromium
 * and WebKit takes it back before the field has it. What it was is noted from
 * the focus leaving for it, for `focusWanted` (UI-694).
 */
export function NoteOpener({
  content,
  owner,
  then,
}: {
  content: RefObject<HTMLElement | null>;
  owner: Document | null;
  then?: (content: HTMLElement) => void;
}): null {
  const noted = useRef<Noted | null>(null);
  const gone = useRef<{ to: EventTarget[]; over: AbortController } | null>(
    null,
  );
  // The one effect that runs before anything in the content is focused.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the content comes to the page
  useInsertionEffect(() => {
    const doc = owner ?? document;
    noted.current = lookFor(doc, null);
    const over = new AbortController();
    const to: EventTarget[] = [];
    gone.current = { to, over };
    const hear = (event: FocusEvent) => {
      const at = event.type === "focusin" ? event.target : event.relatedTarget;
      if (at !== null) to.push(at);
    };
    const options = { capture: true, signal: over.signal };
    doc.addEventListener("focusin", hear, options);
    doc.addEventListener("focusout", hear, options);
    return () => over.abort();
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the content comes to the page
  useEffect(() => {
    gone.current?.over.abort();
    const surface = content.current;
    if (surface === null) return;
    const field = gone.current?.to.findLast((each) =>
      surface.contains(each as Node),
    );
    if (field !== undefined) wanted.set(surface, field as HTMLElement);
    // Radix's event comes after this, and its note goes over this one.
    if (noted.current !== null && !openers.has(surface))
      openers.set(surface, noted.current);
    then?.(surface);
  }, []);
  return null;
}

/**
 * Hands the focus back to what `noteOpener` noted for `content`, or, when
 * that was a menu's item gone with its menu, as the menu's closing would
 * have. True when the focus went somewhere; false when what opened it has
 * left the page, or is about to, with nothing to stand in for it. The note is
 * used up either way, unless `keep` asks for it again. `before` is told what
 * is to take the focus.
 */
export function returnFocusFrom(
  content: Node,
  {
    keep = false,
    before,
  }: { keep?: boolean; before?: (to: Element) => void } = {},
): boolean {
  const noted = openers.get(content);
  if (!keep) openers.delete(content);
  if (noted === undefined) return false;
  if (isStaying(noted.opener)) {
    before?.(noted.opener);
    // A bare focus() scrolls the opener into view under the scroll-padding
    // useScrollInsets writes, as PopoverContent explains (T-388).
    noted.opener.focus({ preventScroll: true });
    return true;
  }
  // A menu's item, gone with its menu: the menu hands the focus back, or,
  // its trigger gone too, the menu it stood in.
  const owner = content.ownerDocument ?? document;
  for (const menu of noted.menus) {
    const was = owner.activeElement;
    const trigger = menu.trigger();
    if (trigger) before?.(trigger);
    menu.restore();
    const now = owner.activeElement;
    if (now !== null && now !== was && now !== owner.body) return true;
    // It finds its trigger by an id, which the app may have set another of.
    if (trigger === null || !isStaying(trigger)) continue;
    trigger.focus({ preventScroll: true });
    return true;
  }
  return false;
}

/**
 * For a modal overlay's `onOpenAutoFocus`: notes what opened it, before the
 * overlay takes the focus. Radix reads the focus too, but on close hands it
 * only to a `Trigger`, so an overlay opened by `open` alone — a row that
 * opens a viewer, a confirm before a delete — dropped it on `<body>`
 * (UI-183). Call it first, before a caller's own handler moves the focus
 * inside to pick the first one: what it reads then is inside, and gone on
 * close. `noteOpener` with the event's content.
 */
export function rememberOpener(event: Event): void {
  const content = event.currentTarget;
  if (content === null) return;
  noteOpener(content as Node);
}

/**
 * For the same overlay's `onCloseAutoFocus`: hands the focus back to what
 * `rememberOpener` noted, or, when that was a menu's item gone with its
 * menu, hands it back as the menu's closing would have. One that has left
 * the page with nothing to stand in for it falls through to Radix, which
 * focuses the `Trigger` if there is one. `returnFocusFrom` with the event's
 * content, unless a handler before it prevented the event.
 */
export function returnToOpener(event: Event): void {
  const content = event.currentTarget;
  if (content === null) return;
  if (event.defaultPrevented) {
    openers.delete(content as Node);
    return;
  }
  if (returnFocusFrom(content as Node)) event.preventDefault();
}
