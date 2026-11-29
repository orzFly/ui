import type { ArgSpec } from "../../src/commands.ts";

/** Free text after the command name, the way a `/me` line is written. */
export const VERBATIM_TEXT: ArgSpec = {
  name: "text",
  value: { kind: "free" },
  rest: true,
  verbatim: true,
};

/**
 * Lines whose text a shell reading gets wrong when it opens with a quote,
 * each with the text after `/me `, quotes and all.
 */
export const VERBATIM_LINES = [
  ["/me reviews the diff", "reviews the diff"],
  ['/me "LGTM" from me', '"LGTM" from me'],
  ['/me "fixed it"', '"fixed it"'],
  ["/me 'll take this", "'ll take this"],
  ["/me isn't sure", "isn't sure"],
] as const;
