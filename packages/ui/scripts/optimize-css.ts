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
import { optimize } from "@tailwindcss/node";
import postcss, { type ChildNode, type Root, type Rule } from "postcss";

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

/** `css`, as Tailwind compiled it, with its nesting flattened and its rules merged, each one kept. */
export function optimized(css: string): string {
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
  return root.toString();
}
