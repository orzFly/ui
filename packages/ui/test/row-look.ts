import { type PartQuery, partCascaded } from "./part-css.ts";

/** The measures a list, a table and a tree hand their rows, and an open row its box, which these are drawn in. */
const OWN =
  /var\((--orz-(?:list|table|tree|row|file-status)-[\w-]+)(?:, ((?:[^()]|\([^()]*\))*))?\)/;

/**
 * `value` with each measure of the family's own it reads worked out where `el` stands, or its
 * fallback where nothing sets one: what is left names only the theme's tokens.
 */
export function resolved(
  el: Element,
  value: string,
  query: PartQuery = {},
): string {
  const found = OWN.exec(value);
  if (found === null) return value;
  const [whole, name = "", fallback = ""] = found;
  let at: Element | null = el;
  let set: string | undefined;
  while (at && set === undefined) {
    if (/(^|\s)orz-/.test(at.className))
      set = partCascaded(at, name, { ...query, pseudo: undefined });
    if (set === undefined) at = at.parentElement;
  }
  const next =
    set === undefined || set === "initial" || at === null
      ? resolved(el, fallback, query)
      : resolved(at, set, query);
  return resolved(el, value.replace(whole, next), query);
}

/** What the cascade gives `property` of `el`, in the theme's tokens. */
export function drawnAs(el: Element, property: string, query: PartQuery = {}) {
  const value = partCascaded(el, property, query);
  return value === undefined ? undefined : resolved(el, value, query);
}
