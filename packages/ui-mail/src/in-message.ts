import { FRAME_URL } from "./html.ts";

/** The place a fragment names, by its `id` or, as mail often does, an anchor's `name`. */
function findPlace(doc: Document, fragment: string): Element | null {
  const named = (name: string) =>
    doc.getElementById(name) ??
    [...doc.querySelectorAll("a[name]")].find(
      (anchor) => anchor.getAttribute("name") === name,
    );
  let decoded = fragment;
  try {
    decoded = decodeURIComponent(fragment);
  } catch {
    // Not an encoding: the name is what it says.
  }
  const place = named(fragment) ?? named(decoded);
  if (place) return place;
  return fragment === "" || decoded.toLowerCase() === "top" ? doc.body : null;
}

/**
 * Takes over the links that go to a place in the message, so that whatever the frame sits in
 * scrolls to it (Firefox scrolls only the frame, which is as tall as its document), and the
 * reader's Back button still leaves the page. WebKit tells no listener of a sandboxed frame that
 * runs no script: there the link goes by itself.
 */
export function followInMessage(doc: Document): () => void {
  const follow = (event: MouseEvent) => {
    if (event.button === 2) return;
    // Not `instanceof`: the frame has an Element of its own.
    const href = (event.target as Element | null)
      ?.closest?.("a, area")
      ?.getAttribute("href");
    if (!href?.startsWith(`${FRAME_URL}#`)) return;
    // Whichever way it was clicked: a tab of its own would have nothing to show.
    event.preventDefault();
    const place = findPlace(doc, href.slice(FRAME_URL.length + 1));
    if (!place) return;
    place.scrollIntoView();
    // Reading, and the next Tab, go on from there.
    const focus = () => (place as HTMLElement).focus({ preventScroll: true });
    focus();
    if (doc.activeElement !== place) {
      place.setAttribute("tabindex", "-1");
      focus();
    }
  };
  doc.addEventListener("click", follow);
  doc.addEventListener("auxclick", follow);
  return () => {
    doc.removeEventListener("click", follow);
    doc.removeEventListener("auxclick", follow);
  };
}
