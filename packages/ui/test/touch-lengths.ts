import {
  type ButtonQuery,
  buttonCascaded,
  buttonOf,
  buttonPx,
  px,
} from "./button-css.ts";

// theme.css's control sizes make some lengths alike by chance: the lg control is as tall as a
// field on touch, and the room beside it is the room beside a field. So each length here is
// read twice, once under theme.css and once under control sizes that are all unlike each other
// and unlike a field on touch (32px, since none here is taller). A length that only matches
// another by chance shows as different in the second reading.
const APART: Record<string, string> = {
  "--orz-spacing-control-xs": "18px",
  "--orz-spacing-control-sm": "22px",
  "--orz-spacing-control": "30px",
  "--orz-spacing-control-lg": "34px",
};

/** A theme.css token in px: under its own control sizes, then under APART's. */
export function tokenPx(name: string): [number, number] {
  const read = `var(--orz-${name})`;
  return [px(read), px(read, (n) => APART[n])];
}

/**
 * `property` of a Button, or of an element in one, in px, read as `tokenPx` reads a token: its
 * `var()`s from the custom properties the cascade sets on it and up to its Button first.
 * `undefined` where nothing sets it or it is `auto`.
 */
export function buttonLengths(
  el: Element,
  property: string,
  query: ButtonQuery = {},
): [number, number] | undefined {
  const value = buttonCascaded(el, property, query);
  const own = buttonPx(el, property, query);
  if (value === undefined || own === undefined) return undefined;
  const button = buttonOf(el);
  const set = (name: string) => {
    for (let at: Element | null = el; at; at = at.parentElement) {
      const found = buttonCascaded(at, name, { ...query, after: false });
      if (found !== undefined) return found;
      if (at === button) break;
    }
    return undefined;
  };
  return [own, px(value, (name) => set(name) ?? APART[name])];
}
