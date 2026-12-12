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

// Keyed by the overlay's content element, which Radix dispatches both
// autofocus events on, so the pair needs no state in the component.
const openers = new WeakMap<
  Node,
  { opener: HTMLElement; menus: MenuReturn[] }
>();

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

function watchPresses(owner: Document): void {
  if (watched.has(owner)) return;
  watched.add(owner);
  owner.addEventListener(
    "pointerdown",
    (event) => {
      // No `instanceof`: another window's nodes are of its realm.
      const target = event.target as Partial<Element> | null;
      presses.set(owner, target?.closest?.(FOCUSABLE) ?? null);
    },
    { capture: true, passive: true },
  );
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
 * names the control then, unless the focus has moved on since.
 */
function openerIn(owner: Document, content: Node): Element | null {
  const active = owner.activeElement;
  const focused = active !== null && active !== owner.body ? active : null;
  const pressed = presses.get(owner);
  if (
    pressed?.isConnected &&
    !content.contains(pressed) &&
    (focused === null || focused.contains(pressed))
  )
    return pressed;
  return focused;
}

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
  // Another window's presses are watched from its first overlay on.
  watchPresses(owner);
  const opener = openerIn(owner, content);
  const view = owner.defaultView ?? window;
  if (opener instanceof view.HTMLElement)
    openers.set(content, { opener, menus: menusAround(opener) });
}

/**
 * Hands the focus back to what `noteOpener` noted for `content`, or, when
 * that was a menu's item gone with its menu, as the menu's closing would
 * have. True when the focus went somewhere; false when what opened it has
 * left the page with nothing to stand in for it. The note is used up either
 * way.
 */
export function returnFocusFrom(content: Node): boolean {
  const noted = openers.get(content);
  openers.delete(content);
  if (noted === undefined) return false;
  if (noted.opener.isConnected) {
    // A bare focus() scrolls the opener into view under the scroll-padding
    // useScrollInsets writes, as PopoverContent explains (T-388).
    noted.opener.focus({ preventScroll: true });
    return true;
  }
  // A menu's item, gone with its menu: the menu hands the focus back, or,
  // its trigger gone too, the menu it stood in.
  const owner = content.ownerDocument ?? document;
  for (const menu of noted.menus) {
    const before = owner.activeElement;
    menu.restore();
    const now = owner.activeElement;
    if (now !== null && now !== before && now !== owner.body) return true;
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
