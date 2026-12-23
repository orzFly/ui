import { partCascaded } from "./part-css.ts";

/** What a document's rules for its tags set, and a part on such a tag has to answer for. */
const REDRAWN = [
  "display",
  "width",
  "max-width",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "list-style-type",
  "background-color",
  "border-radius",
  "text-decoration-line",
  "text-underline-offset",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
];

/** What the cascade gives each part under `root` of what a document sets, by its place. */
function read(
  root: Element,
): Record<string, Record<string, string | undefined>> {
  const parts = [...root.querySelectorAll("*")].filter((el) =>
    [...el.classList].some((name) => name.startsWith("orz-")),
  );
  return Object.fromEntries(
    parts.map((el, i) => [
      `${i} ${el.localName}.${el.classList[0]}`,
      {
        ...Object.fromEntries(
          REDRAWN.map((name) => [name, partCascaded(el, name)]),
        ),
        "::after content": partCascaded(el, "content", { pseudo: "::after" }),
      },
    ]),
  );
}

/**
 * What each part that `container` holds draws where it stands and in a markdown document, for a
 * test to hold to each other: a package `@orz/ui-markdown` does not depend on has no line in its
 * `markdown-look.test.tsx`. The document holds them in a quote rather than at its edges, where the
 * margins are cleared, and gives them back, as React takes them out of `container` in the end.
 */
export function drawnInDocument(container: Element) {
  const outside = read(container);
  const root = document.createElement("div");
  root.className = "orz-markdown";
  const quote = root.appendChild(document.createElement("blockquote"));
  quote.append(...container.childNodes);
  container.append(root);
  const inside = read(quote);
  container.replaceChildren(...quote.childNodes);
  return { outside, inside };
}
