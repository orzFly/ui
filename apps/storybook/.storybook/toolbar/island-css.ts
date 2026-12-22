import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

/**
 * The elements the island's base rules reach: the layer every overlay the menus open portals into
 * (`LAYER` in island.tsx), and each tool's host.
 */
export const SCOPE = ":where([data-orz-toolbar-layer], [data-orz-toolbar])";

/** Splits on commas outside parentheses, as `input:where([a], [b])` needs. */
function splitTopLevel(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      out.push(list.slice(start, i));
      start = i + 1;
    }
  }
  out.push(list.slice(start));
  return out.map((s) => s.trim()).filter((s) => s !== "");
}

/** The index of a top-level `::`, or -1. */
function pseudoElementAt(selector: string): number {
  let depth = 0;
  for (let i = 0; i < selector.length - 1; i++) {
    const c = selector[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (depth === 0 && c === ":" && selector[i + 1] === ":") return i;
  }
  return -1;
}

/**
 * `E::p` as `& E::p, &:is(E)::p`. Pasted inside the scope as it is, preflight
 * would reach only the scope's descendants, and the popover surface itself
 * would keep content-box sizing and render wider than in a page. `:is()`
 * cannot hold a pseudo-element, so it wraps only the element part.
 */
function scopeSelector(selector: string): string {
  const at = pseudoElementAt(selector);
  const element = (at === -1 ? selector : selector.slice(0, at)) || "*";
  const pseudo = at === -1 ? "" : selector.slice(at);
  return `& ${element}${pseudo}, &:is(${element})${pseudo}`;
}

/** Rewrites every rule's selector list, recursing into at-rule blocks such as @supports. */
function scopeRules(css: string): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf("{", i);
    if (open === -1) break;
    const prelude = css.slice(i, open).trim();
    let depth = 1;
    let close = open + 1;
    for (; close < css.length && depth > 0; close++) {
      if (css[close] === "{") depth++;
      else if (css[close] === "}") depth--;
    }
    const body = css.slice(open + 1, close - 1);
    out += prelude.startsWith("@")
      ? `${prelude} {\n${scopeRules(body)}}\n`
      : `${splitTopLevel(prelude).map(scopeSelector).join(", ")} {${body}}\n`;
    i = close;
  }
  return out;
}

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const at = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url));

/**
 * The island's stylesheet entry. Storybook's manager has an unlayered reset of
 * its own and class names such as `container`, so this takes neither
 * Tailwind's global preflight nor `@orz/ui/styles.css`'s base layer: the
 * tokens come from `@orz/ui/theme.css`, and preflight is scoped to the island.
 */
export function islandCss(): string {
  const require = createRequire(import.meta.url);
  const preflight = stripComments(
    readFileSync(require.resolve("tailwindcss/preflight.css"), "utf8"),
  );
  const components = at("../../../../packages/ui/src/components");
  return `@layer theme, base;
@import "tailwindcss/theme.css" layer(theme);
/* Unlayered: Storybook's unlayered button { font-size: inherit } beats any layered rule. */
@import "tailwindcss/utilities.css" source(none);
@import "@orz/ui/theme.css";
/* No automatic detection. These are the files whose utilities the toolbar's menus carry; what
   the looks draw comes with the components. test/toolbar-css.test.tsx fails on a class with no
   rule here: add the file it is written in. */
@source "${components}/{theme-menu,filter-menu,popover,button,dropdown-menu}.tsx";
/* A word in those files, and the class of Storybook's sidebar. */
@source not inline("container");
@source "${at("./island.tsx")}";
/* Storybook's reset (button, input { font-size: inherit }) is unlayered, so inside the island it
   would beat every look, each in a layer. This takes what a rule by tag sets back to the layers:
   two tags outweigh the reset's one, and a utility's class outweighs both. */
html body ${SCOPE} * {
  all: revert-layer;
}
/* The menus' overlays portal into this layer (island.tsx), where they stack
   among themselves at a page's scale (popover.base.css,
   dropdown-menu.base.css), each over the one it opened from, the ▾'s menu
   over the theme menu. The layer as a whole goes over the manager: the menus
   open across the sidebar's edge, where Storybook's resize handle sits at
   z-index 100 and would take their clicks. This is Storybook's own popovers'
   z-index. No overlay in it is lifted on its own, which would set it over
   the overlays opened from it. Fixed, it takes no room, and it is no
   containing block for the overlays' own fixed boxes. */
[data-orz-toolbar-layer] {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 100000;
}
@layer base {
  ${SCOPE} {
${scopeRules(preflight)}
    &, & * {
      @apply border-border outline-ring/50;
    }
  }
}
`;
}
