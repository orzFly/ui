/**
 * The kinds of JSON token a syntax theme colours apart, as `jsonSupport`
 * marks them: a key and its quotes, a string and its quotes, a number,
 * true/false, null, the colon, the comma, and the brackets, `{}` and `[]`
 * being one kind in every theme pierre names.
 */
export const JSON_ROLES = [
  "key",
  "key-quote",
  "string",
  "string-quote",
  "number",
  "bool",
  "null",
  "colon",
  "comma",
  "bracket",
] as const;

export type JsonRole = (typeof JSON_ROLES)[number];

/** The custom property the editor sets a role's colour in. */
export const roleVar = (role: JsonRole): string => `--orz-json-${role}`;

/**
 * A key nested this deep or deeper takes one colour: the themes that colour a
 * key by its depth all settle on one from the ninth object in.
 */
export const KEY_DEPTHS = 9;

/** The custom property for a key `depth` objects in, the first being `key`'s own. */
export const keyDepthVar = (depth: number): string =>
  depth === 1 ? roleVar("key") : `--orz-json-key-${depth}`;

/**
 * A theme's colour for each role. A key is one colour, or, in a theme that
 * colours keys by depth, `KEY_DEPTHS` of them, the first object's first.
 */
export type JsonColours = Record<Exclude<JsonRole, "key">, string> & {
  key: string | readonly string[];
};

/**
 * Each role's TextMate scope stack in shiki's JSON grammar, outermost first;
 * a key's, one per depth.
 */
export type JsonScopes = Record<Exclude<JsonRole, "key">, readonly string[]> & {
  key: readonly (readonly string[])[];
};
