// Tailwind's `optimize`, which runs lightningcss over what Tailwind compiled, without the rule that
// lightningcss now and then loses. Whatever here ships that CSS or reads it goes through this.
//
// lightningcss merges a rule into the one before it, and that one into the one before it in turn.
// It then forgets the place the second stood at, but not the second's hash. The next rule takes the
// place, and where its hash falls beside the old one it is taken for a repeat of itself and dropped.
// The hashes are seeded once a process, so about one build in a hundred lost a rule for each spot
// written so, and that build alone: a Button kept on drew as one at rest. Open as of 1.33.0:
// https://github.com/parcel-bundler/lightningcss/issues/1235
//
// It takes three rules in a row, so lightningcss is never shown three. Something stands between
// them, and what it would have merged comes together two at a time. A sheet goes out merged as far as
// it goes: an app's own build runs lightningcss over it again, which then has nothing to merge.
//
// Last, a rule for a list of classes is written with one selector for each (`spread` says why).
import { optimize } from "@tailwindcss/node";
import postcss, { type ChildNode, type Root, type Rule } from "postcss";
import selectorParser from "postcss-selector-parser";

/** Names what stands between two rules, for as long as lightningcss runs. */
const APART = "--orz-apart";
const standing = (inside: string) =>
  postcss.parse(`@supports (${APART}: 0) { ${inside} }`).first as ChildNode;
const BETWEEN = standing(`a { ${APART}: 0 }`);
const BETWEEN_NESTED = standing(`${APART}: 0`);

const isRule = (node: ChildNode | undefined): node is Rule =>
  node?.type === "rule";

/** The rules an element matches: a keyframe's steps are written as rules too. */
function rulesIn(root: Root): Rule[] {
  const rules: Rule[] = [];
  root.walkRules((rule) => {
    const { parent } = rule;
    if (parent?.type === "atrule" && /keyframes$/.test(parent.name)) return;
    rules.push(rule);
  });
  return rules;
}

const declared = (rule: Rule) => rule.nodes.map(String).join(";");

const isPlain = (rule: Rule) =>
  rule.nodes.every((node) => node.type === "decl");

/** Joins each rule to the one before it when both have one selector and nothing nested. */
function joinSame(root: Root) {
  for (const rule of rulesIn(root)) {
    const before = rule.prev();
    if (!isRule(before) || before.selector !== rule.selector) continue;
    if (!isPlain(before) || !isPlain(rule)) continue;
    rule.prepend(before.nodes);
    before.remove();
  }
}

/** One run of lightningcss over `root`, in which no more than two rules stand side by side. */
function run(root: Root): Root {
  joinSame(root);
  const between = (rule: Rule) =>
    (rule.parent?.type === "rule" ? BETWEEN_NESTED : BETWEEN).clone();
  const second = new Set<Rule>();
  for (const rule of rulesIn(root)) {
    // A nested rule comes out after its parent's own declarations, a rule by then.
    const before = rule.prev();
    if (rule.parent?.type === "rule" && !(before && "nodes" in before))
      rule.before(between(rule));
    const next = rule.next();
    if (!second.has(rule) && isRule(next) && declared(next) === declared(rule))
      second.add(next);
    else rule.after(between(rule));
  }
  const flat = postcss.parse(optimize(root.toString(), { minify: false }).code);
  flat.walkAtRules("supports", (rule) => {
    if (rule.params.includes(APART)) rule.remove();
  });
  // Each run writes a prefixed declaration again beside the one from the run before.
  flat.walkDecls((decl) => {
    if (decl.prev()?.toString() === decl.toString()) decl.remove();
  });
  return flat;
}

/** Whether lightningcss may make one of `node` and the rule or at-rule after it. */
function mayJoin(node: ChildNode): boolean {
  const next = node.next();
  if (isRule(node))
    return (
      isRule(next) &&
      (next.selector === node.selector || declared(next) === declared(node))
    );
  return (
    node.type === "atrule" &&
    next?.type === "atrule" &&
    next.name === node.name &&
    next.params === node.params
  );
}

/** What a selector weighs, or null for one that asks something this does not weigh. */
function weightOf(selector: selectorParser.Selector): string | null {
  const weight = [0, 0, 0];
  for (const node of selector.nodes) {
    if (node.type === "id") weight[0]++;
    else if (node.type === "class" || node.type === "attribute") weight[1]++;
    else if (node.type === "tag") weight[2]++;
    // A pseudo-element cannot stand in a list, and a function here would weigh what is in it.
    else if (node.type === "pseudo" && node.nodes.length === 0) weight[1]++;
    else if (node.type !== "combinator" && node.type !== "universal")
      return null;
  }
  return weight.join();
}

const NAMES = new Set(["class", "id", "attribute", "tag"]);

/** What a selector asks of its subject, its last compound. */
const subjectOf = ({ nodes }: selectorParser.Selector) =>
  nodes.slice(nodes.findLastIndex(({ type }) => type === "combinator") + 1);
const isNamed = (subject: readonly selectorParser.Node[]) =>
  subject.some(({ type }) => NAMES.has(type));

/**
 * `selector` as one for each branch of the list its subject is named by. Null where it has no such
 * list, where a branch names nothing either (`.a *`), so it would be tried on every element all the
 * same, and where the branches weigh differently, which the list evens out.
 */
function branches(selector: selectorParser.Selector) {
  const { nodes } = selector;
  const subject = subjectOf(selector);
  if (isNamed(subject)) return null;
  const list = subject.find(
    (node): node is selectorParser.Pseudo =>
      node.type === "pseudo" &&
      /^:(is|where)$/i.test(node.value) &&
      node.nodes.length > 1,
  );
  if (list?.nodes.every((branch) => isNamed(subjectOf(branch))) !== true)
    return null;
  if (/^:is$/i.test(list.value)) {
    const [first, ...rest] = list.nodes.map(weightOf);
    if (first === null || rest.some((weight) => weight !== first)) return null;
  }
  const at = nodes.indexOf(list);
  return list.nodes.map((branch) => {
    const one = selector.clone() as selectorParser.Selector;
    const alone = one.at(at) as selectorParser.Pseudo;
    const only = branch.clone() as selectorParser.Selector;
    only.first.spaces.before = "";
    only.last.spaces.after = "";
    // A class or an attribute says the same outside the list; anything else keeps to it.
    if (
      /^:is$/i.test(list.value) &&
      only.nodes.every(({ type }) => type === "class" || type === "attribute")
    )
      alone.replaceWith(...(only.nodes as selectorParser.Node[]));
    else {
      alone.removeAll();
      alone.append(only);
    }
    return one.toString().trim();
  });
}

/**
 * Writes `:is(.a, .b):hover`, which is what nesting under `.a, .b` comes to, as
 * `.a:hover, .b:hover`. They match the same elements and weigh the same, but a browser files a
 * rule by a name of its subject's, and Chromium finds none in a list: it tried each of these on
 * every element, at every restyle. With the docs site's two hundred and more written out, a whole
 * page took a fifth less time to style.
 */
export function spread(root: Root) {
  for (const rule of rulesIn(root)) {
    if (!/:(is|where)\(/i.test(rule.selector)) continue;
    const selectors: string[] = [];
    let spreads = false;
    selectorParser((all) => {
      all.each((selector) => {
        const each = branches(selector);
        spreads ||= each !== null;
        selectors.push(...(each ?? [selector.toString().trim()]));
      });
    }).processSync(rule.selector);
    if (spreads) rule.selector = selectors.join(", ");
  }
}

/** `css`, as Tailwind compiled it, with its nesting flattened and its rules merged, each one kept. */
export function merged(css: string): Root {
  let root = run(postcss.parse(css));
  for (;;) {
    let blocks = 0;
    let more = false;
    root.walk((node) => {
      if (!("nodes" in node)) return;
      blocks++;
      more ||= mayJoin(node);
    });
    if (!more) break;
    root = run(root);
    root.walk((node) => {
      if ("nodes" in node) blocks--;
    });
    // Two alike stay two where some browser may not read one's selector.
    if (blocks <= 0) break;
  }
  return root;
}

/** `merged`, as it ships: a rule for several classes filed under each. */
export function optimized(css: string): string {
  const root = merged(css);
  spread(root);
  return root.toString();
}
