import { isElement, isNode, windowOf } from "../../lib/other-window.ts";

/** What a mounted `FileDrop` gives the store, read afresh at every event. */
export interface ZoneOptions {
  accept: string | undefined;
  disabled: boolean;
  onFile: (file: File) => void;
  onReject: ((file: File) => void) | undefined;
}

export type ZoneRef = { readonly current: ZoneOptions };

/** How a zone draws the drag: `ready` while a file is dragged anywhere in the window, `over` under the pointer. */
export type DragState = "ready" | "over" | undefined;

interface State {
  /** A drag carrying files is in the window. */
  active: boolean;
  /** The zone the pointer is over that would take the drop. */
  over: Element | null;
}

/**
 * One window's zones and the drag in it. A zone may stand in another
 * window's document, a Picture-in-Picture window or a frame (UI-472): only
 * that window hears a file dragged, dropped or pasted there, and a drag there
 * lights no zone in this one.
 */
interface Room {
  view: Window;
  zones: Map<Element, ZoneRef>;
  state: State;
  // The dragenters not yet matched by a dragleave. A new element's dragenter
  // fires before the old one's dragleave, so it reaches 0 only when the drag
  // leaves the window.
  depth: number;
  stale: number | undefined;
  /** Takes the room's listeners off its window. */
  stop: () => void;
}

interface Dropped {
  file: File;
  directory: boolean;
}

/**
 * What marks a zone, in every build of every copy of the package on the page: the part's class is
 * another in a build with short names than in one without.
 */
const DROP = "[data-file-drop]";

// While a drag is in the window the browser fires dragover every few hundred
// milliseconds, even when the pointer rests. A cancelled drag (Esc) that
// fires neither dragleave nor drop goes quiet; this long a silence ends it.
const STALE_MS = 1000;

const IDLE: State = { active: false, over: null };

const rooms = new Map<Window, Room>();
const subscribers = new Set<() => void>();

function set(room: Room, next: State) {
  const { state } = room;
  if (next.active === state.active && next.over === state.over) return;
  room.state = next;
  for (const notify of subscribers) notify();
}

function reset(room: Room) {
  room.depth = 0;
  room.view.clearTimeout(room.stale);
  set(room, IDLE);
}

// On the room's own window's clock: a hidden tab's timers are held back, and
// a Picture-in-Picture window stays on screen while its opener's tab hides.
function keepAlive(room: Room) {
  room.view.clearTimeout(room.stale);
  room.stale = room.view.setTimeout(() => reset(room), STALE_MS);
}

const carriesFiles = (data: DataTransfer | null): data is DataTransfer =>
  data?.types.includes("Files") === true;

// By node type, not `instanceof`: a node in another window is of that
// window's realm.
function elementOf(target: EventTarget | null): Element | null {
  if (!isNode(target)) return null;
  return isElement(target) ? target : target.parentElement;
}

/** Where the browser's own handling may be wanted: an editor that takes a dropped file itself, an `<input type=file>`. */
export function isEditable(target: EventTarget | null): boolean {
  return (
    isElement(target) &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

/**
 * The innermost zone around `target`, and its options when this store holds
 * it; none for a zone another copy of the package drew, which its own store
 * answers for.
 */
function zoneAt(room: Room, target: EventTarget | null) {
  const element = elementOf(target)?.closest(DROP);
  if (!element) return null;
  return { element, zone: room.zones.get(element) };
}

/** Of the zones `test` matches (a chain, each inside the last), the innermost. */
function innermost(room: Room, test: (element: Element) => boolean) {
  let found: [Element, ZoneRef] | undefined;
  for (const entry of room.zones) {
    if (test(entry[0]) && (!found || found[0].contains(entry[0])))
      found = entry;
  }
  return found;
}

/** Whether `<input accept>` would offer `file`: an extension, `type/*` or a whole MIME type. */
export function accepts(accept: string | undefined, file: File): boolean {
  const patterns = (accept ?? "")
    .split(",")
    .map((pattern) => pattern.trim().toLowerCase())
    .filter(Boolean);
  if (patterns.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return patterns.some((pattern) => {
    if (pattern.startsWith(".")) return name.endsWith(pattern);
    if (pattern.endsWith("/*")) return type.startsWith(pattern.slice(0, -1));
    return type === pattern;
  });
}

function filesOf(data: DataTransfer): Dropped[] {
  if (!data.items) {
    return Array.from(data.files, (file) => ({ file, directory: false }));
  }
  const dropped: Dropped[] = [];
  for (const item of Array.from(data.items)) {
    if (item.kind !== "file") continue;
    const file = item.getAsFile();
    if (file) {
      dropped.push({
        file,
        directory: item.webkitGetAsEntry?.()?.isDirectory === true,
      });
    }
  }
  return dropped;
}

/** The first file `accept` takes; a folder never. */
const pick = (dropped: Dropped[], accept: string | undefined) =>
  dropped.find(({ file, directory }) => !directory && accepts(accept, file))
    ?.file;

/** Hands the zone the first file it takes, or else the first file to refuse. */
function take(options: ZoneOptions, dropped: Dropped[]) {
  const file = pick(dropped, options.accept);
  if (file) options.onFile(file);
  else if (dropped[0]) options.onReject?.(dropped[0].file);
}

function onDragEnter(room: Room, event: DragEvent) {
  if (!carriesFiles(event.dataTransfer)) return;
  room.depth++;
  keepAlive(room);
  set(room, { ...room.state, active: true });
}

function onDragLeave(room: Room, event: DragEvent) {
  if (!carriesFiles(event.dataTransfer)) return;
  room.depth = Math.max(0, room.depth - 1);
  if (room.depth === 0) reset(room);
}

// Captured, so a handler that stops the event further in cannot let the drag
// go stale while it is still in the window.
function onDragOverCapture(room: Room, event: DragEvent) {
  if (carriesFiles(event.dataTransfer) && room.state.active) keepAlive(room);
}

// After every other handler: one that already prevented the default is an
// editor inside a zone taking the file itself, and the zone gives way.
function onDragOver(room: Room, event: DragEvent) {
  const data = event.dataTransfer;
  if (!carriesFiles(data)) return;
  if (event.defaultPrevented) {
    set(room, { ...room.state, over: null });
    return;
  }
  const hit = zoneAt(room, event.target);
  if (hit && !hit.zone) return;
  if (hit?.zone && !hit.zone.current.disabled) {
    event.preventDefault();
    data.dropEffect = "copy";
    set(room, { ...room.state, over: hit.element });
    return;
  }
  set(room, { ...room.state, over: null });
  // A file let go anywhere else would replace the page with itself.
  if (hit || !isEditable(event.target)) {
    event.preventDefault();
    data.dropEffect = "none";
  }
}

function onDropCapture(room: Room, event: DragEvent) {
  if (carriesFiles(event.dataTransfer)) reset(room);
}

function onDrop(room: Room, event: DragEvent) {
  const data = event.dataTransfer;
  if (!carriesFiles(data) || event.defaultPrevented) return;
  const hit = zoneAt(room, event.target);
  if (hit && !hit.zone) return;
  if (hit?.zone && !hit.zone.current.disabled) {
    event.preventDefault();
    take(hit.zone.current, filesOf(data));
    return;
  }
  if (hit || !isEditable(event.target)) event.preventDefault();
}

// A paste goes only to the focused element, so the window hears it and
// decides from the page as it stands: no flag that could have gone stale.
function onPaste(room: Room, event: ClipboardEvent) {
  const data = event.clipboardData;
  if (event.defaultPrevented || !data) return;
  const files = Array.from(data.files ?? []);
  if (files.length === 0) return;
  const focus = room.view.document.activeElement;
  const focused = innermost(
    room,
    (zone) => focus !== null && zone.contains(focus),
  );
  const hit = focused ?? innermost(room, (zone) => zone.matches(":hover"));
  if (!hit || hit[1].current.disabled) return;
  const options = hit[1].current;
  // Text copied from a spreadsheet or a word processor often carries a
  // picture of itself; pasted into a field, the text is what was meant.
  const typing = isEditable(focus) && data.types.includes("text/plain");
  const dropped = files.map((file) => ({ file, directory: false }));
  const file = pick(dropped, options.accept);
  if (focused) {
    if (typing && !file) return;
    event.preventDefault();
    take(options, dropped);
    return;
  }
  // The pointer resting on a zone is no sign the paste was meant for it, so
  // it takes only a file it wants, and refuses nothing.
  if (typing || !file) return;
  event.preventDefault();
  options.onFile(file);
}

const LISTENERS = [
  ["dragenter", onDragEnter, true],
  ["dragleave", onDragLeave, true],
  ["dragover", onDragOverCapture, true],
  ["dragover", onDragOver, false],
  ["drop", onDropCapture, true],
  ["drop", onDrop, false],
  ["paste", onPaste, false],
] as const;

/** A room for `view`, listening to it. */
function open(view: Window): Room {
  const controller = new AbortController();
  const room: Room = {
    view,
    zones: new Map(),
    state: IDLE,
    depth: 0,
    stale: undefined,
    stop: () => controller.abort(),
  };
  for (const [type, listener, capture] of LISTENERS) {
    view.addEventListener(
      type,
      (event) => (listener as (room: Room, event: Event) => void)(room, event),
      { capture, signal: controller.signal },
    );
  }
  return room;
}

/**
 * Puts a mounted zone in the store; its window is listened to while any zone
 * there is.
 */
export function register(element: Element, options: ZoneRef): () => void {
  const view = windowOf(element);
  const room = rooms.get(view) ?? open(view);
  rooms.set(view, room);
  room.zones.set(element, options);
  return () => {
    if (room.zones.get(element) !== options) return;
    room.zones.delete(element);
    if (room.zones.size === 0) {
      room.stop();
      reset(room);
      rooms.delete(view);
    } else if (room.state.over === element) {
      set(room, { ...room.state, over: null });
    }
  };
}

export function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
}

/**
 * How `element` draws the drag. A zone in a subtree that takes no input (one
 * behind a modal dialog) is no place to drop, so it shows no `ready`.
 */
export function dragOf(element: Element | null, disabled: boolean): DragState {
  if (!element || disabled) return undefined;
  const state = rooms.get(windowOf(element))?.state ?? IDLE;
  if (state.over === element) return "over";
  if (!state.active || element.closest('[inert], [aria-hidden="true"]'))
    return undefined;
  return "ready";
}
