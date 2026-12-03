/** The styles whose looks the ground has to follow: the default one, and raymond. */
const STYLES = ["", "raymond"] as const;

/** A class's variants and its utility, split at the colons outside its brackets. */
function parts(token: string): { variants: string[]; utility: string } {
  const out: string[] = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < token.length; i++) {
    const char = token[i];
    if (char === "[" || char === "(") depth++;
    else if (char === "]" || char === ")") depth--;
    else if (char === ":" && depth === 0) {
      out.push(token.slice(from, i));
      from = i + 1;
    }
  }
  return { variants: out, utility: token.slice(from).replace(/!$/, "") };
}

/** The token a `bg-…` utility paints with, or null for one that is no colour of the theme's. */
function fillOf(utility: string): string | null {
  const named = /^bg-(popover|card|background|muted|field)$/.exec(utility);
  if (named) return named[1] ?? null;
  const token = /^bg-\(--([\w-]+)\)$/.exec(utility);
  return token ? (token[1] ?? null) : null;
}

/** The token an element's `--background` is set to, by `[--background:var(--…)]`. */
function groundOf(utility: string): string | null {
  const token = /^\[--background:var\(--([\w-]+)\)\]$/.exec(utility);
  return token ? (token[1] ?? null) : null;
}

/**
 * For each style, the colour an element's classes paint it and the ground they hand down as
 * `--background`, where the two part: an empty list where every style's fill is its ground.
 * A style that sets neither keeps the default's.
 */
export function partedGrounds(
  className: string,
): { style: string; fill: string | null; ground: string | null }[] {
  const fill = new Map<string, string>();
  const ground = new Map<string, string>();
  for (const token of className.split(/\s+/).filter(Boolean)) {
    const { variants, utility } = parts(token);
    if (variants.length > 1) continue;
    const style = variants[0] ?? "";
    if (!STYLES.includes(style as (typeof STYLES)[number])) continue;
    const painted = fillOf(utility);
    if (painted) fill.set(style, painted);
    const handed = groundOf(utility);
    if (handed) ground.set(style, handed);
  }
  return STYLES.map((style) => ({
    style,
    fill: fill.get(style) ?? fill.get("") ?? null,
    ground: ground.get(style) ?? ground.get("") ?? null,
  })).filter(({ fill, ground }) => fill !== ground);
}
