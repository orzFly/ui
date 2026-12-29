// Whose a custom property is, by its name. A surface of the library's may stand on someone else's
// page (theme.css, tokens.css), whose `:root` hands every variable of the host's down to it and takes
// every one the library sets there. So each of the library's is named `--orz-*`, a part's own that no
// app reads included, and a stylesheet or a source names no other but these.
//
// Tailwind's own theme keys are the one exception, in theme.css alone: a class is named after one
// (`--text-ui` makes `text-ui`), so they keep Tailwind's names and only say which variable each
// reads. They reach a page only where an app's own CSS reads one.

import postcss from "postcss";

/** What starts the name of a variable that is not the library's: Tailwind's, and those of what its packages draw with. */
export const OTHERS: Readonly<Record<string, string>> = {
  "--tw-": "Tailwind",
  "--radix-": "Radix",
  "--removed-body-scroll-bar-size": "react-remove-scroll-bar",
  "--normal-": "sonner",
  "--success-": "sonner",
  "--info-": "sonner",
  "--warning-": "sonner",
  "--error-": "sonner",
  "--gray": "sonner",
  "--toast-": "sonner",
  "--os-": "overlayscrollbars",
  "--diffs-": "pierre",
  "--pele-": "pele",
  "--term-color-": "asciinema-player",
};

/** What sonner moves a toast by, each name whole: so short, they start names of anyone's. */
const SONNER_MOVES: ReadonlySet<string> = new Set([
  "--y",
  "--lift",
  "--lift-amount",
  "--offset",
  "--scale",
  "--toasts-before",
  "--swipe-amount-x",
  "--swipe-amount-y",
]);

/** Whether a package may name `property`: its own, or another library's. */
export const mayName = (property: string): boolean =>
  property.startsWith("--orz-") ||
  SONNER_MOVES.has(property) ||
  Object.keys(OTHERS).some((start) => property.startsWith(start));

const NAME = /(?<![\w-])--[a-zA-Z][\w-]*/g;

/**
 * The custom properties `css`, a compiled stylesheet, sets or reads that no package may name. An
 * `@supports` asks about the browser with a name of nobody's (`var(--tw)`).
 */
export function strayNames(css: string): string[] {
  const found = new Set<string>();
  postcss.parse(css).walk((node) => {
    const text =
      node.type === "decl"
        ? `${node.prop}: ${node.value}`
        : node.type === "atrule" && node.name !== "supports"
          ? node.params
          : "";
    for (const [name] of text.matchAll(NAME))
      if (!mayName(name)) found.add(name);
  });
  return [...found];
}
