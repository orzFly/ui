import type { TextMateTheme } from "@orz/ui/theme";

// A token's colour under a TextMate theme object, as shiki finds it: shiki
// tokenizes with vscode-textmate, and this is its `Theme.match` cut down to the
// foreground. A palette's own theme reaches the editor as an object, and the
// editor has to colour JSON as the Code view, which goes through shiki, does.

/** A rule as the trie holds it: how many segments its scope reached, and its ancestors' selectors. */
type Rule = {
  depth: number;
  // Innermost first, `>` kept as its own entry.
  parents: readonly string[];
  foreground: string | undefined;
};

/** One dot-separated segment of a scope, with the rules of every scope ending here. */
class Node {
  readonly children = new Map<string, Node>();
  readonly main: Rule;
  readonly withParents: Rule[];

  constructor(main: Rule, withParents: Rule[]) {
    this.main = main;
    this.withParents = withParents;
  }

  insert(depth: number, scope: string, rule: Omit<Rule, "depth">): void {
    if (scope === "") {
      this.here(depth, rule);
      return;
    }
    const dot = scope.indexOf(".");
    const head = dot === -1 ? scope : scope.slice(0, dot);
    let child = this.children.get(head);
    if (child === undefined) {
      // A scope takes what its prefix sets, so `string.quoted` is drawn by a
      // `string` rule. The copy is made once, when the scope first appears,
      // which is why rules go in shortest scope first.
      child = new Node(
        { ...this.main },
        this.withParents.map((r) => ({ ...r })),
      );
      this.children.set(head, child);
    }
    child.insert(depth + 1, dot === -1 ? "" : scope.slice(dot + 1), rule);
  }

  private here(depth: number, rule: Omit<Rule, "depth">): void {
    const overwrite = (target: Rule) => {
      target.depth = depth;
      if (rule.foreground !== undefined) target.foreground = rule.foreground;
    };
    if (rule.parents.length === 0) {
      overwrite(this.main);
      return;
    }
    const same = this.withParents.find(
      (r) => r.parents.join(" ") === rule.parents.join(" "),
    );
    if (same !== undefined) {
      overwrite(same);
      return;
    }
    this.withParents.push({
      depth,
      parents: rule.parents,
      foreground: rule.foreground ?? this.main.foreground,
    });
  }

  /** The rules for `scope`, the most specific first. */
  match(scope: string): Rule[] {
    if (scope !== "") {
      const dot = scope.indexOf(".");
      const child = this.children.get(dot === -1 ? scope : scope.slice(0, dot));
      if (child !== undefined) {
        return child.match(dot === -1 ? "" : scope.slice(dot + 1));
      }
    }
    return [...this.withParents, this.main].sort(bySpecificity);
  }
}

// The deeper scope first, then the longer ancestor selectors, then more of them.
function bySpecificity(a: Rule, b: Rule): number {
  if (a.depth !== b.depth) return b.depth - a.depth;
  let i = 0;
  let j = 0;
  for (;;) {
    if (a.parents[i] === ">") i++;
    if (b.parents[j] === ">") j++;
    if (i >= a.parents.length || j >= b.parents.length) break;
    const longer = b.parents[j].length - a.parents[i].length;
    if (longer !== 0) return longer;
    i++;
    j++;
  }
  return b.parents.length - a.parents.length;
}

const matchesScope = (scope: string, selector: string) =>
  scope === selector ||
  (scope.startsWith(selector) && scope[selector.length] === ".");

/** Whether `path`, innermost first, has `parents` as ancestors in that order. */
function parentsMatch(path: readonly string[], parents: readonly string[]) {
  let at = 0;
  for (let index = 0; index < parents.length; index++) {
    let selector = parents[index];
    let direct = false;
    if (selector === ">") {
      if (index === parents.length - 1) return false;
      selector = parents[++index];
      direct = true;
    }
    while (at < path.length && !matchesScope(path[at], selector)) {
      if (direct) return false;
      at++;
    }
    if (at >= path.length) return false;
    at++;
  }
  return true;
}

type Parsed = { root: Node; foreground: string };

function parse(theme: TextMateTheme): Parsed {
  const rules: { scope: string; index: number; rule: Omit<Rule, "depth"> }[] =
    [];
  theme.tokenColors.forEach((entry, index) => {
    const raw: unknown = entry.scope;
    const selectors =
      typeof raw === "string"
        ? raw.replace(/^,+|,+$/g, "").split(",")
        : Array.isArray(raw)
          ? (raw as string[])
          : [""];
    // Any CSS colour, as shiki takes it: a palette's theme may hold oklch().
    const colour = entry.settings.foreground;
    const foreground =
      typeof colour === "string" && colour !== ""
        ? colour.toLowerCase()
        : undefined;
    for (const selector of selectors) {
      const segments = selector.trim().split(" ").filter(Boolean);
      // An exclusion or an alternation is syntax a theme's rule has no use
      // for here; a selector written with one matches nothing rather than
      // too much.
      if (segments.some((s) => s.startsWith("-") || s.includes("|"))) {
        continue;
      }
      rules.push({
        scope: segments.at(-1) ?? "",
        index,
        rule: { parents: segments.slice(0, -1).reverse(), foreground },
      });
    }
  });
  rules.sort(
    (a, b) =>
      compare(a.scope, b.scope) ||
      compareParents(a.rule.parents, b.rule.parents) ||
      a.index - b.index,
  );
  // A rule with no scope sets the colour every token starts from, as shiki's
  // own, which it makes from `editor.foreground`, does.
  let foreground = theme.colors["editor.foreground"].toLowerCase();
  while (rules[0]?.scope === "" && rules[0].rule.parents.length === 0) {
    foreground = rules.shift()?.rule.foreground ?? foreground;
  }
  const root = new Node({ depth: 0, parents: [], foreground: undefined }, []);
  for (const { scope, rule } of rules) root.insert(0, scope, rule);
  return { root, foreground };
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function compareParents(a: readonly string[], b: readonly string[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const order = compare(a[i], b[i]);
    if (order !== 0) return order;
  }
  return a.length - b.length;
}

const parsedThemes = new WeakMap<TextMateTheme, Parsed>();
const answers = new WeakMap<TextMateTheme, Map<string, string>>();

/**
 * The foreground `theme` gives a token whose scope stack is `scopes`,
 * outermost first. Going down the stack, a scope that a rule matches, its
 * ancestors included, takes that rule's colour, so the innermost scope a rule
 * covers decides; a token no rule covers keeps the theme's
 * `editor.foreground`, which is what shiki writes for it.
 */
export function tokenColour(
  theme: TextMateTheme,
  scopes: readonly string[],
): string {
  let cache = answers.get(theme);
  if (cache === undefined) {
    cache = new Map();
    answers.set(theme, cache);
  }
  const key = scopes.join(" ");
  const known = cache.get(key);
  if (known !== undefined) return known;
  let parsed = parsedThemes.get(theme);
  if (parsed === undefined) {
    parsed = parse(theme);
    parsedThemes.set(theme, parsed);
  }
  let colour = parsed.foreground;
  for (let depth = 0; depth < scopes.length; depth++) {
    const ancestors = scopes.slice(0, depth).reverse();
    const rule = parsed.root
      .match(scopes[depth])
      .find((r) => parentsMatch(ancestors, r.parents));
    if (rule?.foreground !== undefined) colour = rule.foreground;
  }
  cache.set(key, colour);
  return colour;
}
