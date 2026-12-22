// @vitest-environment node
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  allowedIn,
  readWords,
  utilitiesIn,
  type Words,
} from "./no-utilities.ts";

// A part draws from its look. A utility written in src/ reaches an app only while the app's
// Tailwind scans @orz/ui's dist/ (styles.css's `@source "./dist"`), which UI-538 drops. So each
// word of src/'s strings that Tailwind compiles is listed in no-utilities.allowed.txt: a class an
// element still takes from the app's build (`held`, each given a home before the scan goes), or
// a word that only happens to be a utility's name (`word`: an event's "resize", a computed
// "absolute").

const PACKAGE = join(import.meta.dirname, "..");
/** Defines `cn`, which sibling packages and apps still merge their own class lists with. */
const UTILS = "src/lib/utils.ts";

const { found, stale, untraced, cn } = await utilitiesIn(PACKAGE);
const lines = allowedIn(PACKAGE);
const held = lines.filter((line) => line.why.startsWith("held: ")).length;

describe("Tailwind utilities in @orz/ui's source", () => {
  it("are read from values and from the keys a class list is joined from, never from a comment, a type or an import path", () => {
    const found: Words = new Map();
    const cn: string[] = [];
    readWords(
      "fixture.tsx",
      [
        'import "./look.css";',
        'import { cn } from "../lib/utils.ts";',
        'export { a } from "./a.ts";',
        'export * from "./b.ts";',
        "// px-1, /* px-1 */",
        'type Kind = "type-word";',
        'interface Props { kind?: Kind; tone?: "interface-word" }',
        'const SIZE = { xs: "size-3 touch:size-4" } as const;',
        'const TONE = { a: "text-red-500" } satisfies Record<string, string>;',
        'const lazy = () => import("./lazy.ts");',
        "export function Box({ kind }: Props) {",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: the fixture's own template literal
        '  return <div className={cn("px-2", `gap-${kind} flex`)} title="hello">text-xs</div>;',
        "}",
        'export const on = (open: boolean) => clsx({ hidden: !open, "px-3": open }, [open && { block: open }]);',
        "export const keys = { inline: 1 };",
      ].join("\n"),
      found,
      cn,
    );
    expect([...found.keys()].sort()).toEqual([
      "block",
      "flex",
      "gap-",
      "hello",
      "hidden",
      "px-2",
      "px-3",
      "size-3",
      "text-red-500",
      "touch:size-4",
    ]);
    expect(found.get("size-3")).toEqual(new Map([["fixture.tsx", [8]]]));
    expect(cn).toEqual(["fixture.tsx:2", "fixture.tsx:12"]);
  });

  it("are traced from every rule they generate to a string", () => {
    expect(untraced).toEqual([]);
  });

  it("are listed, each string with its file", () => {
    expect(
      found,
      "Draw a class an element needs from its part's look. A word that is only a utility's name (an event, a computed value) gets a line `<class> <file>: word: <what it is>` in test/no-utilities.allowed.txt.",
    ).toEqual([]);
  });

  it("are listed only while a string generates them, once each", () => {
    expect(stale).toEqual([]);
  });

  it(`are each held or a word, the ${held} held classes first: UI-538 gives each a home`, () => {
    let pastHeld = false;
    const wrong = lines.flatMap((line) => {
      const kind = /^(held|word): \S/.exec(line.why)?.[1];
      if (kind === "word") pastHeld = true;
      return kind && !(kind === "held" && pastHeld)
        ? []
        : [`${line.at}: ${line.text}`];
    });
    expect(wrong).toEqual([]);
  });
});

describe("cn", () => {
  it("is neither imported nor called in src but where it is defined", () => {
    expect(cn.filter((use) => !use.startsWith(`${UTILS}:`))).toEqual([]);
  });
});
