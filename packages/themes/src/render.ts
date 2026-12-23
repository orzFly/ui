import { groundOf } from "./ground.ts";
import { TERMINAL_TOKEN_NAMES, TOKEN_NAMES } from "./tokens.ts";
import type { ColorScheme, TerminalTokens, Tokens } from "./types.ts";

/**
 * "color-scheme: dark; --orz-background: oklch(…); …" — UI tokens, then the
 * page's chroma and hue for the keys (`groundOf`); no selector, no braces.
 */
export function renderDeclarations(
  tokens: Tokens,
  scheme: ColorScheme,
): string {
  return [
    `color-scheme: ${scheme};`,
    ...TOKEN_NAMES.map((name) => `--orz-${name}: ${tokens[name]};`),
    ...Object.entries(groundOf(tokens)).map(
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
