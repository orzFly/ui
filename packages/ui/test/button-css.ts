import { readPart } from "../src/names/index.ts";
import {
  type PartLooks,
  partCascaded,
  partDeclaration,
  partDeclarations,
  partLength,
  type Won,
} from "./part-css.ts";

// What a Button draws, read from orz's CSS and the caller's classes as part-css.ts reads any
// part's, for an element that is a Button or inside one.

export { px, type Won } from "./part-css.ts";

/** The Button `el` is or is inside, by its classes. */
export function buttonOf(el: Element): Element | null {
  for (let at: Element | null = el; at; at = at.parentElement)
    if (readPart(at, "button")) return at;
  return null;
}

export type ButtonLooks = PartLooks;

export interface ButtonQuery extends ButtonLooks {
  /** The `::after` of `el` rather than `el`. */
  after?: boolean;
  /** `false` reads the Button's CSS alone, without the caller's classes. */
  utilities?: boolean;
}

function checked(el: Element, { after, ...query }: ButtonQuery) {
  if (buttonOf(el) === null) throw new Error("not a Button, nor inside one");
  return { ...query, pseudo: after ? ("::after" as const) : undefined };
}

/**
 * The declaration the cascade picks for a longhand `property` of `el`, a Button or an element
 * inside one, from orz's CSS and the classes from `el` up to the Button, which are the caller's
 * and win over every orz rule that matches. `undefined` when nothing sets it.
 */
export function buttonDeclaration(
  el: Element,
  property: string,
  query: ButtonQuery = {},
): Won | undefined {
  return partDeclaration(el, property, checked(el, query));
}

/** `buttonDeclaration` of each of `properties`, read together; see `partDeclarations`. */
export function buttonDeclarations(
  el: Element,
  properties: readonly string[],
  query: ButtonQuery = {},
): Map<string, Won> {
  return partDeclarations(el, properties, checked(el, query));
}

/** The value the cascade gives a longhand `property` of `el`; see `buttonDeclaration`. */
export function buttonCascaded(
  el: Element,
  property: string,
  query: ButtonQuery = {},
): string | undefined {
  return partCascaded(el, property, checked(el, query));
}

/**
 * `property` of `el` in px, its `var()`s read first from the custom properties the cascade sets
 * on `el` and on each element up to its Button; `undefined` when nothing sets it or it is `auto`.
 */
export function buttonPx(
  el: Element,
  property: string,
  query: ButtonQuery = {},
): number | undefined {
  return partLength(el, property, checked(el, query));
}
