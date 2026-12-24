// The CSS half of a skin a theme brings: while the nearest `data-skin` names it, the default looks
// it turns off match nothing, and its own stylesheet's rules match only then. A look goes by its
// file, as `unstyled` turns it off, never by its layer: one may write in `orz.base` or `orz-over`
// too. Each condition weighs nothing, so what wins over what stays as it was.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type AtRule, type ChildNode, type Container } from "postcss";
import selectorParser from "postcss-selector-parser";
import { scopeLists } from "./check.ts";

/** What a skin's name may be, as it goes into a selector and an attribute as it is. */
export const SKIN_NAME_RE = /^[\w-]+$/;

/**
 * An element that wears one of `skins`, and one that wears something else, the default look (an
 * empty `data-skin`) among it.
 */
function roots(skins: readonly string[]) {
  const each = skins.map((name) => `[data-skin="${name}"]`);
  return {
    wearing: each.length === 1 ? each[0] : `:is(${each.join(", ")})`,
    other: `[data-skin]:not(${each.join(", ")})`,
  };
}

/**
 * Asks that the nearest root around the element wears one of `skins`. It sees two roots: in a skin
 * inside another look inside that same skin, the innermost, it answers for the middle one. Seeing
 * a third would take the looks from 399 KB to 893 KB.
 */
function insideOf(skins: readonly string[]): string {
  const { wearing, other } = roots(skins);
  return `:where(${wearing} *):not(:where(${wearing} ${other} *))`;
}

const isPseudo = (node: selectorParser.Node, name: RegExp) =>
  node.type === "pseudo" && name.test(node.value);
/** A pseudo-element, the four that may be written with one colon among them. */
const PSEUDO_ELEMENT_RE = /^(?:::|:(?:before|after|first-line|first-letter)$)/i;
const ROOT_RE = /^:root$/i;

/** Puts `condition` at the end of what a selector asks of its subject, ahead of a pseudo-element. */
function ask(selector: selectorParser.Selector, condition: string) {
  const { nodes } = selector;
  const at = nodes.find((node) => isPseudo(node, PSEUDO_ELEMENT_RE));
  const asked = selectorParser.tag({ value: condition });
  // The space around a list's comma is kept on the selector's first and last node, where one
  // left between them and the condition would read as a descendant.
  if (at === undefined) {
    const last = nodes.at(-1);
    if (last !== undefined) {
      asked.spaces.after = last.spaces.after;
      last.spaces.after = "";
    }
    selector.append(asked);
  } else {
    asked.spaces.before = at.spaces.before;
    at.spaces.before = "";
    selector.insertBefore(at, asked);
  }
}

/** The nodes that say what a selector's subject is, its last compound. */
function subjectOf(selector: selectorParser.Selector): selectorParser.Node[] {
  const last = selector.nodes.findLastIndex(
    ({ type }) => type === "combinator",
  );
  return selector.nodes.slice(last + 1);
}

/** Whether `test` takes a node of the subject, or one its pseudo-classes hold. */
function subjectHas(
  selector: selectorParser.Selector,
  test: (node: selectorParser.Node) => boolean,
): boolean {
  return subjectOf(selector).some((node) => {
    if (test(node)) return true;
    let found = false;
    if (node.type === "pseudo")
      node.walk((inner) => {
        found ||= test(inner);
      });
    return found;
  });
}

const isKeyframes = (node: Container) =>
  node.type === "atrule" &&
  /keyframes$/i.test((node as unknown as AtRule).name);

/** Rewrites each selector of the rules no other rule holds; one nested in a rule goes with it. */
function rewrite(
  code: string,
  each: (selector: selectorParser.Selector, inScope: boolean) => void,
): string {
  const root = postcss.parse(code);
  const list = (text: string, inScope: boolean) =>
    selectorParser((ast) => {
      ast.each((selector) => each(selector, inScope));
    }).processSync(text);
  const visit = (holder: Container<ChildNode>, inScope: boolean) => {
    holder.each((node) => {
      if (node.type === "rule") {
        node.selector = list(node.selector, inScope);
      } else if (node.type === "atrule" && node.nodes && !isKeyframes(node)) {
        const scopes = node.name.toLowerCase() === "scope";
        // What it starts at, where it says: declarations may stand right in it, in no rule.
        const [start] = scopes ? scopeLists(node.params) : [];
        const starts =
          start !== undefined &&
          /^\s*\($/.test(node.params.slice(0, start.start));
        if (starts)
          node.params = [
            node.params.slice(0, start.start),
            list(node.params.slice(start.start, start.end), inScope),
            node.params.slice(start.end),
          ].join("");
        visit(node, inScope || starts);
      }
    });
  };
  visit(root, false);
  return root.toString();
}

/** Whether a rule in an `@scope` is about the element the scope starts at, which has the condition. */
const isScopeStart = (node: selectorParser.Node) =>
  node.type === "nesting" || isPseudo(node, /^:scope$/i);

/** A default look's stylesheet, its rules off inside a root that wears one of `skins`. */
export function gateLook(code: string, skins: readonly string[]): string {
  const outside = `:not(${insideOf(skins)})`;
  return rewrite(code, (selector, inScope) => {
    if (inScope && subjectHas(selector, isScopeStart)) return;
    ask(selector, outside);
  });
}

/**
 * A skin's own stylesheet, its rules on only inside a root that wears one of `skins`. `:root` in it
 * is that root, whichever element it is, so the variables declared there are on a root of its own
 * and its portal as well; `html` is the page's alone. `layers` is the statement of the page's layer
 * order: the paint guard may load this file ahead of the page's own, and a layer takes its place
 * where it is first named.
 */
export function scopeSkin(
  code: string,
  skins: readonly string[],
  layers: string | null,
): string {
  const { wearing } = roots(skins);
  const inside = insideOf(skins);
  const isRoot = (node: selectorParser.Node) => isPseudo(node, ROOT_RE);
  const isHtml = (node: selectorParser.Node) =>
    node.type === "tag" && node.value.toLowerCase() === "html";
  const isPage = (node: selectorParser.Node) => isRoot(node) || isHtml(node);
  const out = rewrite(code, (selector, inScope) => {
    const isItself = subjectOf(selector).some(isPage);
    const mayBe = subjectHas(selector, isPage);
    const subject = new Set(subjectOf(selector));
    selector.walk((node) => {
      if (isRoot(node)) {
        node.replaceWith(
          selectorParser.tag({ value: wearing, spaces: node.spaces }),
        );
      } else if (isHtml(node) && isInSubject(node, subject)) {
        node.replaceWith(
          selectorParser.tag({
            value: `${node.toString().trim()}:where(${wearing})`,
            spaces: node.spaces,
          }),
        );
      }
    });
    if (isItself || (inScope && subjectHas(selector, isScopeStart))) return;
    ask(selector, mayBe ? `:where(${wearing}, ${inside})` : inside);
  });
  return layers === null ? out : `${layers}\n${out}`;
}

/** Whether `node` is one of `subject`, or stands in one. */
function isInSubject(
  node: selectorParser.Node,
  subject: ReadonlySet<selectorParser.Node>,
): boolean {
  let at: selectorParser.Node | undefined = node;
  while (at !== undefined) {
    if (subject.has(at)) return true;
    at = at.parent as selectorParser.Node | undefined;
  }
  return false;
}

/** The layers of a look's own file that no other stylesheet of the library or an app writes in. */
const LOOK_LAYER_RE = /^orz\.(?:default|context)$/;

/** Whether a stylesheet has a rule in the layers the default looks are drawn in. */
export function holdsLooks(code: string): boolean {
  if (!/@layer\s+orz\b/.test(code)) return false;
  let found = false;
  const visit = (holder: Container<ChildNode>, layer: string) => {
    holder.each((node) => {
      if (found) return false;
      if (node.type === "rule") found = LOOK_LAYER_RE.test(layer);
      else if (node.type === "atrule" && node.nodes)
        visit(
          node,
          node.name.toLowerCase() === "layer"
            ? [layer, node.params.trim()].filter(Boolean).join(".")
            : layer,
        );
    });
  };
  visit(postcss.parse(code), "");
  return found;
}

const LOOK_FILE_RE = /^(.*)\/(?:dist|src)\/css\/([\w-]+?)(\.base)?\.css$/;

/** The name in a directory's package.json. */
function packageIn(dir: string): string | undefined {
  const file = join(dir, "package.json");
  if (!existsSync(file)) return;
  return JSON.parse(readFileSync(file, "utf8")).name;
}

/** The look a stylesheet is of, by its path in the package whose contract has that look; null for any other file. */
export function lookFile(
  file: string,
  lookOwners: ReadonlyMap<string, string>,
): { look: string; base: boolean } | null {
  const [, dir, look = "", base] = LOOK_FILE_RE.exec(file) ?? [];
  const owner = lookOwners.get(look);
  if (dir === undefined || owner === undefined || packageIn(dir) !== owner)
    return null;
  return { look, base: base !== undefined };
}
