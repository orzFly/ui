import { directionOf } from "@orz/ui/lib/bidi";
import type { Element, ElementContent, Root, RootContent } from "hast";

type Way = "ltr" | "rtl";

/** A block that reads one way throughout: every item of a list, every cell of a table with it. */
const WHOLE = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "blockquote",
  "table",
]);

/** What holds blocks that each read their own way: the footnotes, a plugin's box. */
const HOLDS = new Set(["section", "div", "article", "aside", "figure"]);

const toText = (node: Element): string =>
  node.children
    .map((child) =>
      child.type === "text"
        ? child.value
        : child.type === "element"
          ? toText(child)
          : "",
    )
    .join("");

/**
 * What is no word of the text: code, which reads from the left whatever the sentence round it does,
 * and an address written out, which is as Latin in an Arabic sentence as in an English one.
 */
function isSource(node: Element): boolean {
  if (node.tagName === "code" || node.tagName === "pre") return true;
  if (node.tagName !== "a") return false;
  const text = toText(node);
  return /^(?:https?:\/\/|www\.|\S+@\S+\.\S+$)/i.test(text);
}

/** A tag among the text, which is shown as it was typed and says nothing of the way the text reads. */
const TAG = /<[^>]*>/g;

/** The way the first word in `nodes` reads. A fold's summary holds its words as raw HTML still. */
function wayOf(
  nodes: readonly (RootContent | ElementContent)[],
): Way | undefined {
  for (const node of nodes) {
    const way =
      node.type === "text"
        ? directionOf(node.value)
        : node.type === "raw"
          ? directionOf(node.value.replace(TAG, ""))
          : node.type === "element" && !isSource(node)
            ? wayOf(node.children)
            : undefined;
    if (way !== undefined) return way;
  }
  return undefined;
}

function turn(node: Element, way: Way | undefined): void {
  if (way !== undefined && node.properties.dir === undefined)
    node.properties.dir = way;
}

function walk(nodes: readonly (RootContent | ElementContent)[]): void {
  for (const node of nodes) {
    if (node.type !== "element") continue;
    if (WHOLE.has(node.tagName)) {
      // A document's frontmatter is the file's own source, and pinned to the left by its look.
      if (node.properties.className === undefined || node.tagName !== "table")
        turn(node, wayOf(node.children));
    } else if (node.tagName === "details") {
      // The fold reads as its summary does, whose arrow stands before it; what it holds, by itself.
      const summary = node.children.find(
        (child) => child.type === "element" && child.tagName === "summary",
      );
      turn(node, wayOf(summary === undefined ? [] : [summary]));
      walk(node.children);
    } else if (HOLDS.has(node.tagName)) walk(node.children);
  }
}

/**
 * Writes on each block of the document the way it reads, by its first word, as GitHub's `dir="auto"`
 * does: an English paragraph on a page read from the right starts at the left and ends in its full stop,
 * an Arabic one on an English page the other way. A list, a quote and a table are one block each, or
 * their marks would stand on either side.
 *
 * `ltr` or `rtl` rather than `auto`, worked out here once: a look's `from-right:` rules go by the
 * attribute, so a quote's bar and a fold's arrow turn with the text, the browser has no text to read
 * through on every change, and code at the start of a sentence does not decide for it.
 */
export function rehypeTextDirection() {
  return (tree: Root): void => walk(tree.children);
}
