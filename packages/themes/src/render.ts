import { groundOf } from "./ground.ts";
import { inksOf } from "./inks.ts";
import { TERMINAL_TOKEN_NAMES, TOKEN_NAMES } from "./tokens.ts";
import type { ColorScheme, TerminalTokens, Tokens } from "./types.ts";

/**
 * "color-scheme: dark; --orz-background: oklch(…); …" — UI tokens, then what
 * CSS cannot work out from them: the page's chroma and hue for the keys
 * (`groundOf`) and the words that read where a token's own colour does not
 * (`inksOf`); no selector, no braces.
 */
export function renderDeclarations(
  tokens: Tokens,
  scheme: ColorScheme,
): string {
  return [
    `color-scheme: ${scheme};`,
    ...TOKEN_NAMES.map((name) => `--orz-${name}: ${tokens[name]};`),
    ...Object.entries({ ...groundOf(tokens), ...inksOf(tokens, scheme) }).map(
      ([name, value]) => `--orz-${name}: ${value};`,
    ),
  ].join(" ");
}

/** "--orz-terminal-background: #…; …; --orz-ansi-bright-white: #…;" */
export function renderTerminalDeclarations(terminal: TerminalTokens): string {
  return TERMINAL_TOKEN_NAMES.map(
    (name) => `--orz-${name}: ${terminal[name]};`,
  ).join(" ");
}

/**
 * "--orz-page-ansi-black: #…; …": the page's own sixteen, for what is drawn in the page's colours
 * (a log) while a terminal theme the reader picked has the `--orz-ansi-*`.
 */
export function renderPageAnsiDeclarations(terminal: TerminalTokens): string {
  return TERMINAL_TOKEN_NAMES.filter((name) => name.startsWith("ansi-"))
    .map((name) => `--orz-page-${name}: ${terminal[name]};`)
    .join(" ");
}
