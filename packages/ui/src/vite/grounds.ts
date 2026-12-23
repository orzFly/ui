// The ground a surface hands down: a look that fills a part sets the fill's colour again as a token,
// `--orz-background` above all, for what stands in the part and draws on the ground that token names.
// Only what fills knows its colour, so with the look off a skin sets the token itself, and one that
// does not looks right until a viewer or a tag it leaves in its default look stands there.
import type { Declaration, Root } from "postcss";
import selectorParser from "postcss-selector-parser";
import {
  atRulesOver,
  compoundsOf,
  flatSelector,
  nearestRule,
  partOf,
  type Subject,
  subjectsOf,
} from "./selectors.ts";

/** The tokens a part reads as the ground it stands on: the page's, or a card's, which a key steps from. */
export const GROUNDS: readonly string[] = ["--orz-background", "--orz-card"];

/** What a look sets again for what its parts hold, as contract.json lists it under the look. */
export interface HandsDown {
  /** Where the look sets them, as selectors; `*` stands for each value of a dimension. */
  on: string[];
  /** The tokens it sets there, a ground first. */
  tokens: string[];
}

export interface HandedDown extends HandsDown {
  look: string;
}

/** A part a skin fills whose ground it does not hand down. */
export interface KeptGround {
  /** The fill. */
  decl: Declaration;
  /** The part, with the values it is filled for. */
  on: string;
  /** The ground the part's look hands down there, and what else it does. */
  token: string;
  others: readonly string[];
}

/** What a rule gives a part: its fill, or a token for what it holds. */
interface Given {
  decl: Declaration;
  subject: Subject;
  /** The contract's classes the selector asks for anywhere, the part's own among them. */
  classes: ReadonlySet<string>;
}

// A compiler writes `transparent` as `#0000`.
const CLEAR_RE =
  /^(?:0|none|transparent|#(?:[\da-f]{3}0|[\da-f]{6}00)|inherit|initial|unset|revert|revert-layer)$/i;
// A page printed, or drawn in the system's own colours, takes nothing from the theme.
const OTHER_COLOURS_RE = /\bprint\b|\bforced-colors\b/i;
// `:not()` narrows which elements, where the rest name a moment of one.
const STATE_RE = /^(?::(?!not\()|\[)/i;
const ALONE_RE = /^var\(\s*(--[\w-]+)\s*\)$/;

const squeeze = (value: string) => value.trim().replace(/\s+/g, " ");

/** `background`'s layers, split at the commas between them. */
function layersOf(value: string): string[] {
  const layers = [""];
  let depth = 0;
  for (const char of value) {
    if (char === "(") depth++;
    else if (char === ")") depth--;
    if (char === "," && depth === 0) layers.push("");
    else layers[layers.length - 1] += char;
  }
  return layers;
}

/** What a declaration fills its element with, its last layer, or undefined where it leaves the ground as it is. */
function fillOf({ prop, value }: Declaration): string | undefined {
  if (!/^background(?:-color)?$/i.test(prop)) return undefined;
  const last = squeeze(layersOf(value).at(-1) ?? "");
  // A layer that does not repeat is a line or a picture on the ground.
  return CLEAR_RE.test(last) || /\b(?:no-repeat|repeat-[xy])\b/i.test(last)
    ? undefined
    : last;
}

const holdsState = ({ conditions }: Subject) =>
  conditions.some((condition) => STATE_RE.test(condition));

const onPseudoElement = (compound: readonly selectorParser.Node[]) =>
  compound.some(
    ({ type, value }) =>
      type === "pseudo" && /^(?:::|:(?:before|after)$)/i.test(String(value)),
  );

/** Each part the declarations `read` picks are for: the one filled, or for a token the one that holds what it is set on. */
function givenIn(
  root: Root,
  read: (decl: Declaration) => boolean,
  use: "fill" | "token",
): Given[] {
  const found: Given[] = [];
  root.walkDecls((decl) => {
    if (!read(decl)) return;
    const rule = nearestRule(decl);
    if (rule === undefined) return;
    const text = flatSelector(rule);
    if (!text.includes("orz-")) return;
    if (atRulesOver(decl).some(({ params }) => OTHER_COLOURS_RE.test(params)))
      return;
    for (const selector of selectorParser().astSync(text).nodes) {
      const compounds = compoundsOf(selector);
      const subjects = compounds.map((compound) => subjectsOf(compound));
      if (onPseudoElement(compounds[0])) continue;
      const at =
        use === "fill"
          ? 0
          : subjects.findIndex((each) =>
              each.some(({ parts }) => parts.length > 0),
            );
      const above = subjects
        .slice(at + 1)
        .flatMap((each) => each.flatMap(({ classes }) => classes));
      for (const subject of subjects[at] ?? [])
        if (subject.parts.length > 0 && !holdsState(subject))
          found.push({
            decl,
            subject,
            classes: new Set([...subject.classes, ...above]),
          });
    }
  });
  return found;
}

/** What the skin gives each custom property for the page rather than a part, by where: `#fff` on `:root`, `#111` on `.dark`. */
type PageVariables = ReadonlyMap<string, ReadonlyMap<string, string>>;

function pageVariables(roots: readonly Root[]): PageVariables {
  const given = new Map<string, Map<string, string>>();
  for (const root of roots)
    root.walkDecls(/^--/, (decl) => {
      const rule = nearestRule(decl);
      if (rule === undefined) return;
      const selector = flatSelector(rule);
      if (selector.includes("orz-")) return;
      const where = [
        ...atRulesOver(decl).flatMap(({ name, params }) =>
          name === "layer" ? [] : `@${name} ${params}`,
        ),
        selector,
      ].join(" ");
      const values = given.get(decl.prop) ?? new Map<string, string>();
      given.set(decl.prop, values.set(where, squeeze(decl.value)));
    });
  return given;
}

/** A colour with what else it goes by: `var(--paper)`, all the page gives `--paper`, and, where that is one thing, what it is in turn. */
function namesOf(colour: string, given: PageVariables): Set<string> {
  const names = new Set([colour]);
  for (const name of names) {
    const values = given.get(ALONE_RE.exec(name)?.[1] ?? "");
    if (values === undefined) continue;
    names.add(JSON.stringify([...values].sort()));
    const [one, ...more] = new Set(values.values());
    if (more.length === 0) names.add(one);
  }
  return names;
}

/** The classes a selector of `on` asks for, the last compound's part first. */
function askedBy(on: string): { part: string; classes: string[] } {
  const compounds = on.split(" ").map((each) => each.split(".").slice(1));
  return {
    part: partOf(compounds.at(-1)?.[0] ?? "") ?? "",
    classes: compounds.reverse().flat(),
  };
}

const isValue = (name: string) => name.includes("--");

const within = (some: ReadonlySet<string>, all: ReadonlySet<string>) =>
  [...some].every((each) => all.has(each));

const same = (some: ReadonlySet<string>, others: ReadonlySet<string>) =>
  some.size === others.size && within(some, others);

/** Whether a fill that asks for no value reaches an element of `part` with the `asked` classes: one its selector does not narrow to others. */
const fillsAll = (
  { subject: { parts, conditions } }: Given,
  part: string,
  asked: readonly string[],
) =>
  parts.every((each) => each === part) &&
  conditions.every(
    (condition) =>
      condition.startsWith(":not(") &&
      !asked.some((name) => condition.includes(`.${name}`)),
  );

/**
 * Each part `roots`, a skin's stylesheets, fill without handing down the ground its look does, a
 * line for the part and each value it is filled for. A fill for a moment, `:hover` or `[data-open]`,
 * asks for none, nor does one that is the ground already. What an app's own class or place narrows a
 * selector to is not told apart, so a token set for the part answers for a fill in one place.
 */
export function keptGrounds(
  roots: readonly Root[],
  handed: readonly HandsDown[],
): KeptGround[] {
  const variables = pageVariables(roots);
  const fills = roots.flatMap((root) =>
    givenIn(root, (decl) => fillOf(decl) !== undefined, "fill"),
  );
  const set = roots.flatMap((root) =>
    givenIn(root, ({ prop }) => prop.startsWith("--"), "token"),
  );

  const found = new Map<string, KeptGround>();
  for (const { on, tokens } of handed) {
    const [token = "", ...others] = tokens;
    if (!GROUNDS.includes(token)) continue;
    const ground = namesOf(`var(${token})`, variables);
    for (const where of on) {
      const { part, classes: asked } = askedBy(where);
      const parts = new Set(asked.map(partOf));
      const wanted = new Set(asked.filter(isValue));
      const valuesOf = ({ classes }: Given) =>
        new Set(
          [...classes].filter(
            (name) => isValue(name) && parts.has(partOf(name)),
          ),
        );
      const given = set.filter(({ subject }) => subject.parts.includes(part));

      for (const fill of fills) {
        if (!fill.subject.parts.includes(part)) continue;
        const values = valuesOf(fill);
        const reaches =
          within(wanted, values) ||
          (within(values, wanted) && fillsAll(fill, part, asked));
        if (!reaches) continue;
        const colour = fillOf(fill.decl) ?? "";
        if ([...namesOf(colour, variables)].some((name) => ground.has(name)))
          continue;
        // Given for just the values the fill is for, or that the look hands down for.
        const givenHere = (name: string) =>
          given.some(
            (each) =>
              each.decl.prop === name &&
              (same(valuesOf(each), values) ||
                (within(values, wanted) && same(valuesOf(each), wanted))),
          );
        // Given for more, the token is the fill's colour where the two are written as one, or where
        // what it reads is given again here.
        const handsDown =
          givenHere(token) ||
          given.some((each) => {
            const { prop, value } = each.decl;
            const reads = ALONE_RE.exec(value)?.[1];
            return (
              prop === token &&
              within(valuesOf(each), values) &&
              (squeeze(value) === colour ||
                (reads !== undefined && givenHere(reads)))
            );
          });
        if (handsDown) continue;

        const own = [...values].filter((name) => partOf(name) === part);
        const named =
          within(values, wanted) || own.length === 0
            ? where
            : `.${own.join(".")}`;
        if (!found.has(named))
          found.set(named, { decl: fill.decl, on: named, token, others });
      }
    }
  }
  return [...found.values()];
}
