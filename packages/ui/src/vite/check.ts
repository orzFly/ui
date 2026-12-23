// The checks a stylesheet's selectors answer to, shared by the Vite plugin and `orzui skin lint`:
// a production build renames every contract name and writes no `data-slot`, so a selector that
// names a part wrongly, or reads one by its text or its slot, silently matches nothing there.
import type { Root } from "postcss";
import selectorParser from "postcss-selector-parser";

/** What the checks read from an app's contracts, taken as one. */
export interface NameContract {
  /** The packages they are of, `@orz/ui` first. */
  readonly packages: readonly string[];
  /** Every name they hold, readable, to its short name, in contract order. */
  readonly names: ReadonlyMap<string, string>;
  /** Each short name to the readable name it stands for. */
  readonly shorts: ReadonlyMap<string, string>;
  /** Every part, by its name alone (`button`), which is its `data-slot` in development. */
  readonly parts: readonly string[];
  /** Whether `text` mentions `orz-`, or, with `shortNames`, a short name or `data-slot`: anything the checks read. */
  mentions(text: string, shortNames: boolean): boolean;
}

export function nameContract(
  names: ReadonlyMap<string, string>,
  packages: readonly string[],
): NameContract {
  const shorts = new Map([...names].map(([name, short]) => [short, name]));
  const shortRe = new RegExp(
    `\\.(?:${[...shorts.keys()].join("|")})(?![\\w-])`,
  );
  return {
    packages,
    names,
    shorts,
    parts: [...names.keys()]
      .filter((name) => !name.includes("--"))
      .map((name) => name.slice("orz-".length)),
    mentions: (text, shortNames) =>
      text.includes("orz-") ||
      (shortNames && (shortRe.test(text) || SLOT_RE.test(text))),
  };
}

// An HTML attribute's name matches in any case.
const SLOT_RE = /data-slot/i;

const unknownName = (
  name: string,
  packages: readonly string[],
  suggestion: string | undefined,
) =>
  `orz: .${name} is in no contract this app has (${packages.join(", ")})${suggestion === undefined ? "" : ` (did you mean .${suggestion}?)`}`;

const classAttribute = (attribute: string) =>
  `orz: ${attribute} reads a class by its text, which is renamed in production; use the class selector`;

const shortNameClash = (short: string, name: string) =>
  `orz: .${short} is a short name orz gives ${name}; rename this class`;

/** How many classes a message names before it counts the rest. */
const NAMED = 3;

const readBySlot = (attribute: string, parts: readonly string[]) => {
  const [first] = parts;
  const classes = parts.slice(0, NAMED).map((part) => `.orz-${part}`);
  const rest = parts.length - classes.length;
  return [
    `orz: ${attribute} finds ${parts.length === 1 ? "a part" : "parts"} by data-slot, which a production build does not write; use the class, `,
    classes.join(", "),
    rest > 0 ? ` and ${rest} more` : "",
    ` (in a script, sel("orz-${first}"))`,
    parts.length === 1
      ? `; for an element of your own, write ${attribute}:not(.orz-${first})`
      : "",
  ].join("");
};

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

/** The contract name nearest `name`, the first in contract order on a tie; none past 3 edits. */
function suggestion(name: string, names: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestDistance = 4;
  for (const candidate of names) {
    const distance = editDistance(name, candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/** A selector that mentions what the checks read, parsed. */
export interface OrzSelector {
  ast: selectorParser.Root;
  /** Where the selector starts in the stylesheet's source, when postcss recorded it. */
  offset: number | undefined;
  /** Puts the selector back, renamed. */
  write(selector: string): void;
}

/**
 * The text postcss parsed: it keeps a comment out of `selector` and `params`, which would shift
 * every offset past it.
 */
function written(
  value: string,
  raw: { value: string; raw: string } | undefined,
): string {
  return raw?.value === value ? raw.raw : value;
}

/** Each parenthesised selector list of an `@scope` prelude, `(<start>) to (<end>)`. */
export function scopeLists(prelude: string): { start: number; end: number }[] {
  const lists: { start: number; end: number }[] = [];
  let depth = 0;
  let open = 0;
  let quote = "";
  for (let i = 0; i < prelude.length; i++) {
    const char = prelude[i];
    if (char === "\\") i++;
    else if (quote !== "") {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(") {
      if (depth++ === 0) open = i + 1;
    } else if (char === ")" && depth > 0 && --depth === 0) {
      lists.push({ start: open, end: i });
    }
  }
  return lists;
}

/**
 * The selectors in `root` worth a closer look, parsed: each rule's, and the lists an `@scope`
 * prelude scopes by, which a renamed build would otherwise leave matching nothing.
 */
export function orzSelectors(
  root: Root,
  contract: NameContract,
  shortNames: boolean,
): OrzSelector[] {
  const found: OrzSelector[] = [];
  root.walk((node) => {
    if (node.type === "rule") {
      const text = written(node.selector, node.raws.selector);
      if (!contract.mentions(text, shortNames)) return;
      found.push({
        ast: selectorParser().astSync(text),
        offset: node.source?.start?.offset,
        write: (selector) => {
          node.selector = selector;
        },
      });
    } else if (node.type === "atrule" && node.name.toLowerCase() === "scope") {
      const prelude = written(node.params, node.raws.params);
      if (!contract.mentions(prelude, shortNames)) return;
      const at = node.source?.start?.offset;
      const preludeAt =
        at === undefined
          ? undefined
          : at + 1 + node.name.length + (node.raws.afterName ?? "").length;
      // Odd pieces are the lists, even ones the text around them, so a list written back keeps
      // the others and the `to` between them.
      const pieces: string[] = [];
      let last = 0;
      for (const { start, end } of scopeLists(prelude)) {
        pieces.push(prelude.slice(last, start), prelude.slice(start, end));
        last = end;
      }
      pieces.push(prelude.slice(last));
      for (let i = 1; i < pieces.length; i += 2) {
        if (!contract.mentions(pieces[i], shortNames)) continue;
        found.push({
          ast: selectorParser().astSync(pieces[i]),
          offset:
            preludeAt === undefined
              ? undefined
              : preludeAt + pieces.slice(0, i).join("").length,
          write: (selector) => {
            pieces[i] = selector;
            node.params = pieces.join("");
          },
        });
      }
    }
  });
  return found;
}

/** A problem with one part of a selector, at its offset in the selector. */
export interface SelectorProblem {
  message: string;
  sourceIndex: number;
}

/**
 * What is wrong with one selector as the stylesheet wrote it: an `orz-` class no contract holds,
 * a class attribute read by its text, and, with `shortNames`, a class of the app's own that a
 * contract name's short name would collide with.
 */
export function selectorProblems(
  ast: selectorParser.Root,
  contract: NameContract,
  shortNames: boolean,
): SelectorProblem[] {
  const problems: SelectorProblem[] = [];
  ast.walk((node) => {
    if (node.type === "class") {
      const name = node.value;
      const clash = shortNames ? contract.shorts.get(name) : undefined;
      if (clash !== undefined) {
        problems.push({
          message: shortNameClash(name, clash),
          sourceIndex: node.sourceIndex,
        });
      }
      if (name.startsWith("orz-") && !contract.names.has(name)) {
        problems.push({
          message: unknownName(
            name,
            contract.packages,
            suggestion(name, contract.names.keys()),
          ),
          sourceIndex: node.sourceIndex,
        });
      }
    } else if (node.type === "attribute") {
      if (
        node.attribute.toLowerCase() === "class" &&
        node.value?.includes("orz-")
      ) {
        problems.push({
          message: classAttribute(node.toString().trim()),
          sourceIndex: node.sourceIndex,
        });
      }
    }
  });
  return problems;
}

/** Whether an attribute selector names `attribute` by its value; one without a value names none. */
function attributeMatches(
  { operator, value = "", insensitive }: selectorParser.Attribute,
  attribute: string,
): boolean {
  const fold = (text: string) => (insensitive ? text.toLowerCase() : text);
  const wanted = fold(value);
  const given = fold(attribute);
  switch (operator) {
    case "=":
    case "~=":
      return given === wanted;
    case "|=":
      return given === wanted || given.startsWith(`${wanted}-`);
    case "^=":
      return wanted !== "" && given.startsWith(wanted);
    case "$=":
      return wanted !== "" && given.endsWith(wanted);
    case "*=":
      return wanted !== "" && given.includes(wanted);
    default:
      return false;
  }
}

/** The nodes of a selector that are about the element `at` is, and whether that is its subject. */
function compoundOf(nodes: readonly selectorParser.Node[], at: number) {
  const isCombinator = ({ type }: selectorParser.Node) => type === "combinator";
  const start = nodes.slice(0, at).findLastIndex(isCombinator) + 1;
  const length = nodes.slice(at).findIndex(isCombinator);
  return {
    compound: nodes.slice(start, length === -1 ? undefined : at + length),
    subject: length === -1,
  };
}

/**
 * The classes a `:not()` keeps off the element `node` is about: one beside it, or beside an `:is()`
 * or `:not()` it stands in.
 */
function ruledOut(node: selectorParser.Node): Set<string> {
  const classes = new Set<string>();
  let at = node;
  for (;;) {
    const selector = at.parent as selectorParser.Selector;
    const nodes: readonly selectorParser.Node[] = selector.nodes;
    const { compound, subject } = compoundOf(nodes, nodes.indexOf(at));
    for (const each of compound) {
      if (each.type !== "pseudo" || each.value !== ":not") continue;
      for (const { nodes: inner } of each.nodes)
        if (inner.length === 1 && inner[0].type === "class")
          classes.add(inner[0].value);
    }
    const holder = selector.parent as selectorParser.Node | undefined;
    if (
      !subject ||
      holder?.type !== "pseudo" ||
      !/^:(?:is|where|not)$/.test(holder.value)
    )
      return classes;
    at = holder;
  }
}

/** A selector's read of the library's parts by their `data-slot`. */
export interface SlotRead extends SelectorProblem {
  /** The selector it stands in, of a list's the one. */
  selector: string;
  /** Whether it finds an element whose `data-slot` is `slot`. */
  finds(slot: string): boolean;
}

/**
 * Each attribute selector that finds a part of the contracts by its `data-slot`. One that names no
 * part is left alone, the app's own or another library's as it is, and so is one whose element a
 * `:not(.orz-card)` says is not the part.
 */
export function slotReads(
  ast: selectorParser.Root,
  contract: NameContract,
): SlotRead[] {
  const reads: SlotRead[] = [];
  for (const selector of ast.nodes)
    selector.walkAttributes((node) => {
      if (node.attribute.toLowerCase() !== "data-slot") return;
      const finds = (slot: string) => attributeMatches(node, slot);
      const others = ruledOut(node);
      const parts = contract.parts.filter(
        (part) => finds(part) && !others.has(`orz-${part}`),
      );
      if (parts.length === 0) return;
      reads.push({
        message: readBySlot(node.toString().trim(), parts),
        sourceIndex: node.sourceIndex,
        selector: selector.toString().trim(),
        finds,
      });
    });
  return reads;
}

/** A problem in a stylesheet, at its offset in the stylesheet's source. */
export interface Problem {
  message: string;
  offset: number;
}

/** Every selector problem a build, `hashed` or not, would have with a stylesheet, in source order. */
export function nameProblems(
  root: Root,
  contract: NameContract,
  hashed: boolean,
): Problem[] {
  return orzSelectors(root, contract, hashed).flatMap(({ ast, offset }) =>
    [
      ...selectorProblems(ast, contract, hashed),
      ...(hashed ? slotReads(ast, contract) : []),
    ].map((problem) => ({
      message: problem.message,
      offset: (offset ?? 0) + problem.sourceIndex,
    })),
  );
}
