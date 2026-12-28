import type { Element, ElementContent, Root } from "hast";

/**
 * What ends a task's line, though it is in the same item: a block, which a label cannot hold, and a
 * picture, which may be drawn as one.
 */
const ENDS = new Set(
  "blockquote details div dl h1 h2 h3 h4 h5 h6 hr img ol p pre section table ul".split(
    " ",
  ),
);

const isElement = (
  child: ElementContent | undefined,
  ...tags: string[]
): child is Element =>
  child?.type === "element" && tags.includes(child.tagName);

const isBox = (child: ElementContent) =>
  isElement(child, "input") && child.properties.type === "checkbox";

const isBlank = (child: ElementContent) =>
  child.type === "text" && child.value.trim() === "";

/** The words a reader is given for `nodes`: their text, and a picture's alt. */
function wordsOf(nodes: readonly ElementContent[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text") return node.value;
      if (node.type !== "element") return "";
      return node.tagName === "img"
        ? String(node.properties.alt ?? "")
        : wordsOf(node.children);
    })
    .join("");
}

/** Names the box a task's item opens with. */
function label(item: Element) {
  const opening = item.children.find((child) => !isBlank(child));
  // An item of a loose list holds its line in a paragraph.
  const line = isElement(opening, "p") ? opening : item;
  const from = line.children.findIndex((child) => !isBlank(child));
  const box = line.children[from];
  if (box === undefined || !isBox(box)) return;
  const isEnd = (child: ElementContent, but?: string) =>
    child.type === "element" &&
    child.tagName !== but &&
    ENDS.has(child.tagName);
  const upTo = (but?: string) => {
    const end = line.children.findIndex(
      (child, i) => i > from && isEnd(child, but),
    );
    return end === -1 ? line.children.length : end;
  };
  let to = upTo();
  while (isBlank(line.children[to - 1] as ElementContent)) to--;
  const own = line.children.slice(from, to);
  if (wordsOf(own).trim() !== "") {
    line.children.splice(from, to - from, {
      type: "element",
      tagName: "label",
      properties: {},
      children: own,
    });
    return;
  }
  const name = wordsOf(line.children.slice(from, upTo("img")))
    .replace(/\s+/g, " ")
    .trim();
  if (name !== "") (box as Element).properties.ariaLabel = name;
}

/**
 * Puts a task's box and the words after it in a `<label>`, so the box has a name: remark-gfm draws it
 * bare. A label rather than an `aria-labelledby` or an `aria-label`, as Orca reads a line named either
 * of those ways twice in a browser, once for the box and once for the words, and one in a label once.
 * The name ends where the line does, before the list under it. A picture stays outside, where it has
 * room to be drawn as a block; a task that is one alone is named by its alt.
 */
export function rehypeTaskLabels() {
  return (tree: Root) => {
    const visit = (node: Root | Element) => {
      for (const child of node.children) {
        if (child.type !== "element") continue;
        visit(child);
        const { className } = child.properties;
        if (
          child.tagName === "li" &&
          Array.isArray(className) &&
          className.includes("task-list-item")
        )
          label(child);
      }
    };
    visit(tree);
  };
}
