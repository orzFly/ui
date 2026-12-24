import { useSyncExternalStore } from "react";

/** Holds `"open"` while the reader keeps a demo's About panel open. */
const ABOUT_KEY = "orz-docs-demo-about";

const aboutListeners = new Set<() => void>();
/** The choice when storage refuses it (a private window): it lasts for this page only. */
let aboutFallback = false;

function subscribeAbout(listener: () => void) {
  aboutListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === ABOUT_KEY) listener();
  };
  addEventListener("storage", onStorage);
  return () => {
    aboutListeners.delete(listener);
    removeEventListener("storage", onStorage);
  };
}

function readAbout(): boolean {
  try {
    return localStorage.getItem(ABOUT_KEY) === "open";
  } catch {
    return aboutFallback;
  }
}

/** Whether the About panel is open beside a demo; closed until the reader opens it, on every demo. */
export function useAboutOpen(): boolean {
  return useSyncExternalStore(subscribeAbout, readAbout, () => false);
}

export function setAboutOpen(open: boolean): void {
  try {
    if (open) localStorage.setItem(ABOUT_KEY, "open");
    else localStorage.removeItem(ABOUT_KEY);
  } catch {
    aboutFallback = open;
  }
  for (const listener of aboutListeners) listener();
}

const SOURCE = "source";
/** The address's parameter for the look a demo is drawn in. */
export const LOOK = "look";
/**
 * Fired on `window` when this module changes the address; `replaceState` fires nothing itself. A demo
 * whose links carry the rest of the address listens for it by name (releases/location.ts).
 */
const CHANGE = "orz-docs:demo-page";

function subscribeAddress(listener: () => void) {
  addEventListener("popstate", listener);
  addEventListener(CHANGE, listener);
  return () => {
    removeEventListener("popstate", listener);
    removeEventListener(CHANGE, listener);
  };
}

/** A query may hold `/`, `@` and `:` as they are; `?source=@orz/fixtures/inbox.ts` reads as the import. */
const readable = (search: string) =>
  search.replace(/%2F/gi, "/").replace(/%40/g, "@").replace(/%3A/gi, ":");

function replaceAddress(href: string) {
  history.replaceState(history.state, "", href);
  dispatchEvent(new Event(CHANGE));
}

const readSource = () => new URLSearchParams(location.search).get(SOURCE);

/**
 * The file the Code view shows, kept in the URL as `?source=<name>` so a file can be linked; null
 * while the demo itself shows, and on the server, which prerenders the demo.
 */
export function useSourceParam(): string | null {
  return useSyncExternalStore(subscribeAddress, readSource, () => null);
}

/** The URL showing `name` in the Code view, or the demo where null; the demo's own parameters stay. */
export function sourceHref(name: string | null): string {
  const url = new URL(location.href);
  if (name === null) url.searchParams.delete(SOURCE);
  else url.searchParams.set(SOURCE, name);
  return url.pathname + readable(url.search) + url.hash;
}

/**
 * Replaces rather than pushes: Back leaves the demo, as it would from any page, instead of
 * stepping through the files looked at.
 */
export function setSourceParam(name: string | null): void {
  replaceAddress(sourceHref(name));
}

/** The look a demo is drawn in: the site's own, or the skin in drafting/. */
export type DemoLookParam = "drafting" | null;

const readLook = (): DemoLookParam =>
  new URLSearchParams(location.search).get(LOOK) === "drafting"
    ? "drafting"
    : null;

/** The look the address asks for as `?look=drafting`; the site's own on the server. */
export function useLookParam(): DemoLookParam {
  return useSyncExternalStore(subscribeAddress, readLook, () => null);
}

/** Switches the look, in place as `setSourceParam` does; the demo's place in the address stays. */
export function setLookParam(look: DemoLookParam): void {
  const url = new URL(location.href);
  if (look === null) url.searchParams.delete(LOOK);
  else url.searchParams.set(LOOK, look);
  replaceAddress(url.pathname + readable(url.search) + url.hash);
}
