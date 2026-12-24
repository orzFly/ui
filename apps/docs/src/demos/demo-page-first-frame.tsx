import href from "../../drafting/skin/index.css?url";
import { useHydrated } from "../hydrated.tsx";
import { LOOK } from "./demo-page-state.ts";

// A page is prerendered in the site's look, as the address's `?look=drafting` is the reader's. Two
// inline scripts dress it as the browser parses it, before the page's own scripts have come: until
// those ran it would be drawn in the wrong look, for seconds on a slow network.

/**
 * For the `<head>` of a page that holds `WearSkin`: asks for the skin's stylesheet where the
 * address names the skin, and downloads nothing where it does not. Written, as the theme's paint
 * guard writes a skin's: of all that adds a stylesheet from a script, only that holds the first
 * frame in every browser. One that does not come takes itself out, so drafting-look.tsx, which
 * takes this link for its own, asks again.
 */
export const askForSkin = `if(new URLSearchParams(location.search).get(${JSON.stringify(LOOK)})==="drafting")document.write('<link rel="stylesheet" href="${href}" data-drafting onerror="this.remove()">')`;

/**
 * Run by the parser once the stylesheets ahead of it have come or failed, and before it reads the
 * demo: puts the skin on the box around the demo and presses its segment in the bar. Without the
 * stylesheet nothing would draw the parts whose looks are off, so the page stays as served.
 */
export const wearSkin = `if(document.querySelector("link[data-drafting]")?.sheet){document.currentScript.closest("[data-demo-preview]").firstElementChild.dataset.skin="drafting";for(const each of document.querySelectorAll("[data-look-segment]"))each.setAttribute("aria-pressed",each.dataset.lookSegment==="drafting")}`;

/** `wearSkin`, first in the box it dresses, on a page as served. A page opened from another needs none. */
export function WearSkin() {
  return useHydrated() ? null : <script>{wearSkin}</script>;
}
