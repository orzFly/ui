// The checks a stylesheet's selectors answer to, shared by the Vite plugin and `orzui skin lint`:
// a production build renames every contract name, so a selector that names one wrongly, or
// reads one by its text, silently matches nothing there.
import type { Root } from "postcss";
import selectorParser from "postcss-selector-parser";
import { RESERVED_PREFIXES } from "../contract.ts";

/** What the checks read from an app's contracts, taken as one. */
export interface NameContract {
  /** The packages they are of, `@orz/ui` first. */
  readonly packages: readonly string[];
  /** Every name they hold, readable, to its short name, in contract order. */
  readonly names: ReadonlyMap<string, string>;
  /** Each short name to the readable name it stands for. */
  readonly shorts: ReadonlyMap<string, string>;
  /** Whether `text` mentions `orz-`, or, with `shortNames`, a short name: anything the checks read. */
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
    mentions: (text, shortNames) =>
      text.includes("orz-") || (shortNames && shortRe.test(text)),
  };
}

/**
 * A name under a reserved prefix, or the prefix itself without its last `-`: ui-hex's own
 * stylesheet names its root `.orz-hex` beside `.orz-hex-*`.
 */
function isReserved(name: string): boolean {
  return RESERVED_PREFIXES.some(
    (prefix) => name.startsWith(prefix) || name === prefix.replace(/-$/, ""),
  );
}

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
function scopeLists(prelude: string): { start: number; end: number }[] {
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
      if (
        name.startsWith("orz-") &&
        !contract.names.has(name) &&
        !isReserved(name)
      ) {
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
      const value = node.value;
      if (
        node.attribute.toLowerCase() === "class" &&
        value?.includes("orz-") &&
        // `[class*=" orz-hex-"]` is how a sibling's stylesheet finds its names after the first.
        !isReserved(value.trim())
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

/** A problem in a stylesheet, at its offset in the stylesheet's source. */
export interface Problem {
  message: string;
  offset: number;
}

/** Every selector problem in a stylesheet, in source order. */
export function nameProblems(
  root: Root,
  contract: NameContract,
  shortNames: boolean,
): Problem[] {
  return orzSelectors(root, contract, shortNames).flatMap(({ ast, offset }) =>
    selectorProblems(ast, contract, shortNames).map((problem) => ({
      message: problem.message,
      offset: (offset ?? 0) + problem.sourceIndex,
    })),
  );
}
