import { useSyncExternalStore } from "react";

/**
 * Which pointer the whole site sizes its controls for: the device's own, or
 * one the reader picked, in Settings or with `/touch` and `/pointer`.
 */
export type Sizes = "auto" | "pointer" | "touch";

/** Holds `pointer` or `touch`; Auto is the key's absence. */
export const SIZES_STORAGE_KEY = "orz-docs-sizes";

/**
 * What each choice writes on `<html>` as `data-pointer`, which every
 * `touch:`, `can-hover:` and `no-hover:` below it reads, unless an example
 * or a demo nearer to it says otherwise.
 */
const POINTER = { pointer: "fine", touch: "coarse" } as const;

/** The pointer `sizes` forces, `data-pointer`'s value; the device's own under Auto. */
export const pointerOf = (sizes: Sizes) =>
  sizes === "auto" ? undefined : POINTER[sizes];

const listeners = new Set<() => void>();
/** The choice when storage refuses it (a private window): it lasts for this page only. */
let fallback: Sizes = "auto";

const parse = (value: string | null): Sizes =>
  value === "pointer" || value === "touch" ? value : "auto";

function read(): Sizes {
  try {
    return parse(localStorage.getItem(SIZES_STORAGE_KEY));
  } catch {
    return fallback;
  }
}

function paint(sizes: Sizes) {
  const root = document.documentElement;
  const pointer = pointerOf(sizes);
  if (pointer === undefined) root.removeAttribute("data-pointer");
  else root.setAttribute("data-pointer", pointer);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab picking sizes repaints this one too.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== SIZES_STORAGE_KEY) return;
    paint(read());
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The sizes the reader picked; Auto until they pick, and on the server. */
export function useSizes(): Sizes {
  return useSyncExternalStore(subscribe, read, () => "auto");
}

/** Keeps `sizes` in this browser and paints the site with it at once. */
export function setSizes(sizes: Sizes): void {
  try {
    if (sizes === "auto") localStorage.removeItem(SIZES_STORAGE_KEY);
    else localStorage.setItem(SIZES_STORAGE_KEY, sizes);
  } catch {
    fallback = sizes;
  }
  paint(sizes);
  for (const listener of listeners) listener();
}

/**
 * Inline in `<head>`, beside the theme's paint guard: puts the kept sizes on
 * `<html>` before the first frame, so a page drawn for touch never shows a
 * frame drawn for a pointer.
 */
export function sizesPaintScript(): string {
  const key = JSON.stringify(SIZES_STORAGE_KEY);
  const pointer = JSON.stringify(POINTER);
  return `try{var s=localStorage.getItem(${key}),p=${pointer};if(s&&p.hasOwnProperty(s))document.documentElement.setAttribute("data-pointer",p[s])}catch(e){}`;
}
