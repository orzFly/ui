// Regenerates src/lib/json-colour-table.ts: for each syntax theme pierre resolves by name, the
// colour it gives each kind of JSON token, read off pierre's own highlighter, the shiki, names
// and theme data the Code view draws with. Run `node scripts/gen-json-colours.ts` inside
// packages/ui-codemirror; the output is checked in, and json-colour-table.test.ts fails when it
// no longer matches what pierre draws.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type DiffsHighlighter, getSharedHighlighter } from "@pierre/diffs";
import { themes } from "@pierre/theming/themes";
import {
  JSON_ROLES,
  type JsonColours,
  type JsonRole,
  type JsonScopes,
  KEY_DEPTHS,
} from "../src/lib/json-roles.ts";

type Role = Exclude<JsonRole, "key">;
const ROLES = JSON_ROLES.filter((role): role is Role => role !== "key");

// Every kind but the key once, in the top-level object, where the editor
// takes each kind's colour from: none changes with depth or inside an array
// in any theme pierre names.
const SAMPLE = '{"key": "text", "n": 3, "b": true, "z": null, "l": [1]}';
const AT: Record<Role, number> = {
  bracket: SAMPLE.indexOf("{"),
  "key-quote": SAMPLE.indexOf('"key"'),
  colon: SAMPLE.indexOf(":"),
  "string-quote": SAMPLE.indexOf('"text"'),
  string: SAMPLE.indexOf("text"),
  comma: SAMPLE.indexOf(","),
  number: SAMPLE.indexOf("3"),
  bool: SAMPLE.indexOf("true"),
  null: SAMPLE.indexOf("null"),
};
const SQUARE = SAMPLE.indexOf("[");

// A key's colour by depth, read well past KEY_DEPTHS to see it settle: once
// through objects alone, and once with an array between each object and the
// next, which a key's depth does not count.
const DEEPEST = 14;
const depths = Array.from({ length: DEEPEST }, (_, index) => index + 1);
const OBJECTS = `${depths.map((d) => `{"k${d}": `).join("")}"s"${"}".repeat(DEEPEST)}`;
const ARRAYS = `${depths.map((d) => `{"a${d}": [`).join("")}1${"]}".repeat(DEEPEST)}`;
const keyAt = (code: string, prefix: string, depth: number) =>
  code.indexOf(`"${prefix}${depth}"`) + 1;

type Token = {
  content: string;
  offset: number;
  color?: string;
  explanation?: { content: string; scopes: { scopeName: string }[] }[];
};

function tokens(
  highlighter: DiffsHighlighter,
  code: string,
  theme: string,
  explain = false,
): Token[] {
  const options = { lang: "json", theme, includeExplanation: explain };
  const [line] = highlighter.codeToTokens(code, options).tokens;
  return line ?? [];
}

function tokenAt(line: Token[], at: number): Token {
  const token = line.find(
    (t) => at >= t.offset && at < t.offset + t.content.length,
  );
  if (token === undefined) throw new Error(`no token at ${at}`);
  return token;
}

function colourAt(line: Token[], at: number, what: string): string {
  const colour = tokenAt(line, at).color;
  if (colour === undefined) throw new Error(`${what}: no colour`);
  return colour.toLowerCase();
}

function scopesAt(line: Token[], at: number): string[] {
  const token = tokenAt(line, at);
  let offset = token.offset;
  for (const part of token.explanation ?? []) {
    if (at < offset + part.content.length) {
      return part.scopes.map((scope) => scope.scopeName);
    }
    offset += part.content.length;
  }
  throw new Error(`no scopes at ${at}`);
}

/**
 * The colours `theme`, already loaded into `highlighter`, gives each kind of
 * token. Throws on a theme the editor's marks could not follow: one whose `{`
 * and `[` part, whose keys change colour past `KEY_DEPTHS` or across an array,
 * or whose key quotes change colour with depth.
 */
export function themeColours(
  highlighter: DiffsHighlighter,
  theme: string,
): JsonColours {
  const line = tokens(highlighter, SAMPLE, theme);
  const roles = Object.fromEntries(
    ROLES.map((role) => [role, colourAt(line, AT[role], `${theme} ${role}`)]),
  ) as Record<Role, string>;
  if (colourAt(line, SQUARE, theme) !== roles.bracket) {
    throw new Error(`${theme}: { and [ take different colours`);
  }
  const objects = tokens(highlighter, OBJECTS, theme);
  const arrays = tokens(highlighter, ARRAYS, theme);
  const keys = depths.map((d) =>
    colourAt(objects, keyAt(OBJECTS, "k", d), `${theme} key ${d}`),
  );
  for (const d of depths) {
    const quote = colourAt(objects, keyAt(OBJECTS, "k", d) - 1, theme);
    if (quote !== roles["key-quote"]) {
      throw new Error(`${theme}: a key's quotes change colour at depth ${d}`);
    }
    if (colourAt(arrays, keyAt(ARRAYS, "a", d), theme) !== keys[d - 1]) {
      throw new Error(`${theme}: an array changes the key's colour at ${d}`);
    }
  }
  if (new Set(keys.slice(KEY_DEPTHS - 1)).size > 1) {
    throw new Error(`${theme}: keys past depth ${KEY_DEPTHS} part`);
  }
  const shown = keys.slice(0, KEY_DEPTHS);
  return {
    key: new Set(shown).size === 1 ? shown[0] : shown,
    ...roles,
  };
}

/** Each kind's scope stack in shiki's JSON grammar, which no theme changes. */
export function jsonScopes(
  highlighter: DiffsHighlighter,
  theme: string,
): JsonScopes {
  const line = tokens(highlighter, SAMPLE, theme, true);
  const objects = tokens(highlighter, OBJECTS, theme, true);
  return {
    key: depths
      .slice(0, KEY_DEPTHS)
      .map((d) => scopesAt(objects, keyAt(OBJECTS, "k", d))),
    ...(Object.fromEntries(
      ROLES.map((role) => [role, scopesAt(line, AT[role])]),
    ) as Record<Role, string[]>),
  };
}

/** pierre's highlighter, with JSON and `names` loaded. */
export function pierreJson(names: string[]): Promise<DiffsHighlighter> {
  return getSharedHighlighter({
    themes: names,
    langs: ["json"],
    preferredHighlighter: "shiki-wasm",
  });
}

/** Every named theme's colours, and the scope stacks. */
export async function readJsonColours(): Promise<{
  colours: Record<string, JsonColours>;
  scopes: JsonScopes;
}> {
  const names = [...themes.getThemeNames()];
  const highlighter = await pierreJson(names);
  return {
    colours: Object.fromEntries(
      names.map((name) => [name, themeColours(highlighter, name)]),
    ),
    scopes: jsonScopes(highlighter, names[0]),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const OUT = new URL("../src/lib/json-colour-table.ts", import.meta.url);
  const { colours, scopes } = await readJsonColours();
  writeFileSync(
    OUT,
    `// Generated by scripts/gen-json-colours.ts from pierre's highlighter. Do not edit by hand.
import type { JsonColours, JsonScopes } from "./json-roles.ts";

/** Each syntax theme pierre resolves by name: the colour it gives each kind of JSON token. */
export const JSON_COLOURS: Record<string, JsonColours> = ${JSON.stringify(colours)};

/** Each kind's scope stack in shiki's JSON grammar, a key's one per depth. */
export const JSON_SCOPES: JsonScopes = ${JSON.stringify(scopes)};
`,
  );
  const deep = Object.entries(colours).filter(([, c]) => Array.isArray(c.key));
  console.log(
    `${Object.keys(colours).length} themes, ${deep.length} colouring keys by depth → ${OUT.pathname}`,
  );
}
