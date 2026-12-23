// A prerendered page as Markdown, for agents: the page's indexed body, with each live example
// replaced by its source, and every other part search skips (controls, demo chrome, heading
// anchors) left out unless it is marked `data-markdown-keep`, as are the parts `aria-hidden` hides
// from a screen reader. Read from the HTML rather than the MDX, so the facts the site generates
// (sizes, install lines, the packages table) arrive filled in.
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import type { Element, ElementContent, Root } from "hast";
import type { Root as MdRoot } from "mdast";
import rehypeParse from "rehype-parse";
import rehypeRemark from "rehype-remark";
import remarkGfm from "remark-gfm";
import remarkStringify from "remark-stringify";
import { unified } from "unified";
import { partSpellings } from "./part-names.ts";

const EXAMPLES = fileURLToPath(new URL("../src/examples/", import.meta.url));

export interface MarkdownMeta {
  title: string;
  description?: string;
}

const element = (
  tagName: string,
  children: ElementContent[],
  properties: Element["properties"] = {},
): Element => ({ type: "element", tagName, properties, children });

const text = (value: string): ElementContent => ({ type: "text", value });

function exampleCode(path: string): Element {
  const source = readFileSync(join(EXAMPLES, path), "utf8").trimEnd();
  return element("pre", [
    element("code", [text(source)], { className: ["language-tsx"] }),
  ]);
}

/** A tag of this script's own, which `handlers` turns into a fence with its info string. */
const FENCE = "orz-fence";

/**
 * A page's code block as the fence it was written as, from the text of its code: its frame's
 * header, chip and cut bar name and work the block, and are not its text.
 */
function fenceCode(frame: Element, info: string): Element {
  const code = findElement(frame, (node) => node.tagName === "code");
  const source = code === undefined ? "" : textOf(code);
  // Inside a `pre`, whose whitespace the conversion keeps as written.
  return element(FENCE, [element("pre", [element("code", [text(source)])])], {
    dataInfo: info,
  });
}

function findElement(
  node: Root | Element,
  test: (node: Element) => boolean,
): Element | undefined {
  for (const child of node.children) {
    if (child.type !== "element") continue;
    if (test(child)) return child;
    const found = findElement(child, test);
    if (found) return found;
  }
  return undefined;
}

function findBody(node: Root | Element): Element | undefined {
  return findElement(
    node,
    (child) => child.properties.dataPagefindBody !== undefined,
  );
}

/**
 * How a page's links are written: as the site serves them (`site`), or for the copy @orz/ui
 * ships (`package`), where a page links to another relatively and to the rest of the site by
 * its public address, so the copy reads the same whatever base the site was built under.
 */
export type PageLinks =
  | { kind: "site" }
  | {
      kind: "package";
      /** The page's own route. */
      route: string;
      /** The public site's address, ending in a slash. */
      site: string;
    };

/**
 * A link to one of the site's pages points at its Markdown copy; Storybook and anything off the
 * site keep their address, which in a `package` copy is the public one.
 */
function pageLink(href: string, base: string, links: PageLinks) {
  if (!href.startsWith(base)) return href;
  const [path = "", hash] = href.split("#");
  const anchor = hash === undefined ? "" : `#${hash}`;
  const page = path.endsWith("/") && !href.startsWith(`${base}storybook/`);
  if (links.kind === "package") {
    if (!page) return links.site + href.slice(base.length);
    const dir = posix.relative(links.route, `/${path.slice(base.length)}`);
    return `${dir ? `${dir}/` : ""}index.md${anchor}`;
  }
  return page ? `${path}index.md${anchor}` : href;
}

/**
 * A GFM table cell holds one line, so a paragraph after the cell's first content (an install
 * line's "For <entry>: …") would run straight on from it: a semicolon keeps them apart.
 */
function joinParagraphs(children: ElementContent[]): ElementContent[] {
  // Inside the paragraph: a space at its edge would be trimmed with the paragraph.
  return children.map((child, i) =>
    i > 0 && child.type === "element" && child.tagName === "p"
      ? { ...child, children: [text("; "), ...child.children] }
      : child,
  );
}

function clean(
  children: ElementContent[],
  base: string,
  links: PageLinks,
): ElementContent[] {
  const out: ElementContent[] = [];
  const alone =
    children.filter((child) => child.type === "element").length === 1;
  for (const child of children) {
    if (child.type !== "element") {
      if (child.type === "text") out.push(child);
      continue;
    }
    const {
      ariaHidden,
      dataExample,
      dataFence,
      dataMarkdownKeep,
      dataPagefindIgnore,
      href,
    } = child.properties;
    if (typeof dataExample === "string") {
      out.push(exampleCode(dataExample));
      continue;
    }
    if (typeof dataFence === "string") {
      out.push(fenceCode(child, dataFence));
      continue;
    }
    if (dataPagefindIgnore !== undefined && dataMarkdownKeep === undefined) {
      continue;
    }
    if (ariaHidden === "true") continue;
    if (child.tagName === "a" && typeof href === "string") {
      child.properties.href = pageLink(href, base, links);
    }
    child.children = clean(child.children, base, links);
    if (child.tagName === "td" || child.tagName === "th") {
      child.children = joinParagraphs(child.children);
    }
    const asCard = child.tagName === "a" ? card(child) : undefined;
    if (asCard === undefined) out.push(child);
    else if (alone) out.push(...asCard);
    else out.push(element("p", asCard));
  }
  return out;
}

/**
 * A link drawn as a card holds parts with no words between them: a name, then what is there
 * (a LinkCard's title and description, past the label above them). As they stand they would run
 * into one link text, so the name is the link and the other parts follow it as words. A card
 * alone in its parent (a list item) is that parent's line; cards side by side are each a
 * paragraph, or they would run into one line.
 */
function card(link: Element): ElementContent[] | undefined {
  const words = link.children.some(
    (child) => child.type === "text" && child.value.trim() !== "",
  );
  const parts = link.children.filter(
    (child): child is Element =>
      child.type === "element" &&
      !hasPart(child, "orz-link-card-label") &&
      textOf(child).trim() !== "",
  );
  const [name, ...rest] = parts;
  if (words || name === undefined || rest.length === 0) return undefined;
  return [
    { ...link, children: name.children },
    text(`: ${rest.map(wordsOf).join(" ")}`),
  ];
}

/** Whether an element carries a part's class, readable or short. */
function hasPart(node: Element, name: string): boolean {
  const classes = node.properties.className;
  return (
    Array.isArray(classes) &&
    partSpellings(name).some((spelling) => classes.includes(spelling))
  );
}

/** A part's words, with parts set side by side and nothing between them (badges) listed. */
function wordsOf(node: ElementContent): string {
  if (node.type === "text") return node.value.replace(/\s+/g, " ");
  if (node.type !== "element") return "";
  const listed = node.children.every((child) => child.type === "element");
  return node.children
    .map(wordsOf)
    .filter((said) => !listed || said.trim() !== "")
    .join(listed ? ", " : "")
    .trim();
}

const processor = unified()
  .use(rehypeRemark, {
    handlers: {
      [FENCE]: (_state, node) => {
        const info = String(node.properties.dataInfo ?? "").trim();
        const space = info.search(/\s/);
        const lang = space === -1 ? info : info.slice(0, space);
        const meta = space === -1 ? "" : info.slice(space + 1).trim();
        return {
          type: "code",
          lang: lang === "" ? null : lang,
          meta: meta === "" ? null : meta,
          value: textOf(node),
        };
      },
    },
  })
  .use(remarkGfm)
  .use(remarkStringify, { bullet: "-", fences: true, rule: "-" });

/**
 * The page in `html` as Markdown. A page whose body does not open with its own `h1` (a bare
 * page: the home page, a demo) gets one from `meta`, with the description under it.
 */
export async function pageMarkdown(
  html: string,
  meta: MarkdownMeta,
  base: string,
  links: PageLinks = { kind: "site" },
): Promise<string> {
  const tree = unified().use(rehypeParse).parse(html);
  const body = findBody(tree);
  if (!body) throw new Error(`${meta.title}: no [data-pagefind-body]`);
  let children = clean(body.children, base, links);
  // A bare page names itself in data-title; its own h1, if any, is a headline (the home page)
  // or the name again (a demo's bar), and a demo's About panel says the description again.
  if (body.properties.dataTitle !== undefined) {
    children = [
      element("h1", [text(meta.title)]),
      ...(meta.description ? [element("p", [text(meta.description)])] : []),
      ...withoutRepeats(children, meta),
    ];
  }
  const mdast = await processor.run({ type: "root", children });
  return processor.stringify(withoutEmptyHeadings(mdast as MdRoot));
}

const textOf = (node: ElementContent): string =>
  node.type === "text"
    ? node.value
    : node.type === "element"
      ? node.children.map(textOf).join("")
      : "";

/** The tree without an h1 that only repeats the title, or a paragraph that only repeats the description. */
function withoutRepeats(
  children: ElementContent[],
  meta: MarkdownMeta,
): ElementContent[] {
  return children.flatMap((child): ElementContent[] => {
    if (child.type !== "element") return [child];
    const said = textOf(child).trim();
    if (child.tagName === "h1" && said === meta.title) return [];
    if (child.tagName === "p" && said === meta.description) return [];
    child.children = withoutRepeats(child.children, meta);
    return [child];
  });
}

/**
 * A heading whose whole section was left out (a home module that is all controls) heads
 * nothing: it goes too.
 */
function withoutEmptyHeadings(root: MdRoot): MdRoot {
  const kept = root.children.filter((node, i, all) => {
    if (node.type !== "heading") return true;
    const next = all[i + 1];
    return (
      next !== undefined &&
      !(next.type === "heading" && next.depth <= node.depth)
    );
  });
  return { ...root, children: kept };
}
