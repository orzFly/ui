import {
  PortalContainerContext,
  usePortalContainer,
} from "@orz/ui/lib/portal-container";
import { type ReactNode, useEffect, useInsertionEffect, useState } from "react";
import href from "./skin/index.css?url";

let sheet: Promise<void> | undefined;

/**
 * The skin's stylesheet, on the page once and there to stay: a page opened in the skin came with it
 * (demo-page-first-frame.tsx). One that does not come is asked for again.
 */
const loadSkin = () => {
  sheet ??= new Promise((done, fail) => {
    if (document.querySelector("link[data-drafting]")) return done();
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => done();
    link.onerror = () => {
      link.remove();
      sheet = undefined;
      fail(new Error(`${href} did not load`));
    };
    document.head.append(link);
  });
  return sheet;
};

/**
 * What it holds in the Drafting skin while `on`, once the skin's stylesheet is here; in the site's
 * look otherwise. Its children stay mounted either way. A theme that brought the skin would dress
 * the whole page and load the sheet itself; this dresses one box, whose colours stay the page's.
 */
export function DraftingLook({
  on,
  pointer,
  onFail,
  children,
}: {
  on: boolean;
  /** The pointer's sizes the page forces, on what it holds and on the overlays opened from it. */
  pointer: "fine" | "coarse" | undefined;
  /** The stylesheet did not come: what it holds is still in the site's look. */
  onFail: () => void;
  children: ReactNode;
}) {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!on || loaded) return;
    let live = true;
    loadSkin().then(
      () => live && setLoaded(true),
      () => live && onFail(),
    );
    return () => {
      live = false;
    };
  }, [on, loaded, onFail]);
  // Before the sheet is here, no rule would draw the parts whose looks are off.
  const skin = on && loaded ? "drafting" : undefined;
  return (
    <div
      data-skin={skin}
      data-pointer={pointer}
      className="h-full"
      // On a page opened in the skin, it is on the box before React is here.
      suppressHydrationWarning
    >
      <PortalContainerContext value={useOverlayRoot(skin, pointer)}>
        <div className="page h-full">{children}</div>
      </PortalContainerContext>
    </div>
  );
}

/** Where the overlays opened from the box portal, out of it: an element that wears what it wears. */
function useOverlayRoot(
  skin: string | undefined,
  pointer: string | undefined,
): HTMLElement | null {
  const outer = usePortalContainer();
  const [root] = useState(() =>
    typeof document === "undefined" ? null : document.createElement("div"),
  );
  // Before an overlay's own effects, which place it and put the focus in it.
  useInsertionEffect(() => {
    if (root === null) return;
    root.style.display = "contents";
    (outer ?? document.body).append(root);
    return () => root.remove();
  }, [root, outer]);
  useInsertionEffect(() => {
    if (root === null) return;
    for (const [name, value] of [
      ["data-skin", skin],
      ["data-pointer", pointer],
    ] as const) {
      if (value === undefined) root.removeAttribute(name);
      else root.setAttribute(name, value);
    }
  }, [root, skin, pointer]);
  return root;
}
