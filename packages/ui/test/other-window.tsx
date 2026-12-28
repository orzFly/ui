import { cleanup, render } from "@testing-library/react";
import { Window } from "happy-dom";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, vi } from "vitest";
import { PortalContainerContext } from "../src/lib/portal-container.ts";

/**
 * Parts rendered into another window's document, as an app renders a part
 * of its page into a Document Picture-in-Picture window: every overlay there
 * portals into that window's body. happy-dom's second window has a document
 * of its own, with its own focus and ids, but shares this realm's classes,
 * where a real window's nodes are of its own realm. `ownRealm` stands in for
 * that: it swaps this realm's node classes for ones only what is in this
 * window's document is an instance of, so an `instanceof` against them fails
 * for the other window's nodes as it does for a real one's. Everything else
 * about them stands, as it does there: their constants, and the prototypes a
 * library reads a setter from.
 */
export function ownRealm() {
  beforeEach(() => {
    for (const name of Object.getOwnPropertyNames(globalThis)) {
      if (!/^(Node|Element|CharacterData|Text|HTML\w*Element)$/.test(name))
        continue;
      const real: unknown = Reflect.get(globalThis, name);
      if (typeof real !== "function") continue;
      vi.stubGlobal(
        name,
        new Proxy(real, {
          get: (target, key) =>
            key === Symbol.hasInstance
              ? (node: Node | null) =>
                  node instanceof target &&
                  (node.ownerDocument ?? node) === document
              : Reflect.get(target, key),
        }),
      );
    }
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
}

const windows: Window[] = [];

/**
 * What last had the focus in this window: the button that opened the other.
 * This document's focus stays on it, so a part that reads this document's
 * in place of its own finds a button, not the body.
 */
export const opener = document.createElement("button");
opener.textContent = "Open in a window";

/** A second window's document, opened from `opener`; `closeWindows` closes it. */
export function openWindow(): Document {
  const view = new Window();
  windows.push(view);
  document.body.append(opener);
  opener.focus();
  return view.document as unknown as Document;
}

/** Unmounts what was rendered, then closes every window `openWindow` opened. */
export async function closeWindows() {
  cleanup();
  opener.remove();
  for (const view of windows.splice(0)) await view.happyDOM.close();
}

/** `children` in the other window's body, their overlays with them. */
export function there(other: Document, children: ReactNode) {
  return createPortal(
    <PortalContainerContext.Provider value={other.body}>
      {children}
    </PortalContainerContext.Provider>,
    other.body,
  );
}

/** Renders `children` there. */
export function renderThere(other: Document, children: ReactNode) {
  return render(there(other, children));
}
