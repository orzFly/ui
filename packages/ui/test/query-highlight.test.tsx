import {
  type CompiledQuerySchema,
  defineQuerySchema,
  parseQuery,
  type ValueProviders,
} from "@orz/query";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  todouQualifiers,
  todouSchema,
} from "../../query/test/fixtures/todou-schema.ts";
import {
  highlightCommand,
  highlightMark,
  highlightQuery,
} from "../src/components/query-highlight.tsx";
import { type PartName, readPart } from "../src/names/index.ts";
import { LOOK, LOOK_PROVIDERS } from "./command-fixture.ts";
import { drawn, type PartLooks, partCascaded } from "./part-css.ts";

const KNOWN: ValueProviders = {
  label: { options: [{ value: "area:web" }, { value: "kind:bug" }] },
  status: { options: [{ value: "Todo" }, { value: "In Progress" }] },
  member: { options: [{ value: "alice" }] },
};

const bracesSchema = defineQuerySchema({ ...todouQualifiers, braces: true });
const shellSchema = defineQuerySchema({
  ...todouQualifiers,
  escapes: "shell",
  braces: true,
});

function mirror(
  q: string,
  schema: CompiledQuerySchema = todouSchema,
  known: ValueProviders = KNOWN,
): HTMLElement {
  // A wrapper, not a fragment: the spans are what gets queried, and render()
  // needs one element to put them in.
  const { container } = render(
    <div>{highlightQuery(q, parseQuery(schema, q), schema, known)}</div>,
  );
  return container.firstElementChild as HTMLElement;
}

/**
 * What a span is to the look: `key`, `punct`, `value:<verdict>`, or "" for a
 * bare span, which the look leaves in the field's own colour. A span with a
 * slot carries its part's class, and a bare one no class at all.
 */
function role(span: Element): string {
  const slot = span.getAttribute("data-slot");
  if (slot === null) {
    expect(span.getAttribute("class")).toBeNull();
    return "";
  }
  expect(readPart(span, slot as PartName), slot).not.toBeNull();
  const name = slot.replace(/^query-highlight-/, "");
  const verdict = span.getAttribute("data-verdict");
  return verdict === null ? name : `${name}:${verdict}`;
}

/** The mirror's spans, as `[text, role]`, in document order. */
function spans(
  q: string,
  known: ValueProviders = KNOWN,
  schema: CompiledQuerySchema = todouSchema,
): Array<[string, string]> {
  return [...mirror(q, schema, known).querySelectorAll("span")].map((s) => [
    s.textContent ?? "",
    role(s),
  ]);
}

/** The top-level spans only: shell mode nests its quoting inside a value. */
function outer(
  q: string,
  schema: CompiledQuerySchema,
  known: ValueProviders = KNOWN,
): Array<[string, string]> {
  return [...mirror(q, schema, known).children].map((s) => [
    s.textContent ?? "",
    role(s),
  ]);
}

/** What decides where a glyph lands: the look may set none of it. */
const METRICS = [
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "font-size",
  "font-weight",
  "font-family",
  "font-style",
  "font-variant-numeric",
  "letter-spacing",
  "word-spacing",
  "line-height",
];
const LOOKS: PartLooks[] = [
  {},
  { wide: true },
  { touch: true },
  { touch: true, wide: true },
];

describe("the mirror layer", () => {
  it("reproduces the query character for character", () => {
    for (const q of [
      "部署",
      "harness:codex is:comment 部署",
      '-label:"kind:bug",area:web 慢',
      "status:",
      'ab"cd"',
      "  a\tb  ",
    ]) {
      expect(spans(q).reduce((all, [text]) => all + text, "")).toBe(q);
    }
  });

  it("adds nothing that could take up width", () => {
    // Any padding, margin, border or change of type in here slides the mirror
    // out of step with the input it lies under, and the caret with it.
    const all = [
      ...mirror(
        '-label:"kind:bug",area:web assignee:@me label:nope 慢',
      ).querySelectorAll("span"),
    ];
    expect(all.map(role)).toEqual(
      expect.arrayContaining([
        "punct",
        "key",
        "value:valid",
        "value:special",
        "value:invalid",
      ]),
    );
    for (const span of all.filter((s) => s.hasAttribute("data-slot")))
      for (const looks of LOOKS)
        for (const property of METRICS)
          expect(
            partCascaded(span, property, looks),
            `${role(span)} ${property} ${JSON.stringify(looks)}`,
          ).toBeUndefined();
  });

  it("colours the key, the punctuation and the value apart", () => {
    expect(spans("harness:codex")).toEqual([
      ["harness", "key"],
      [":", "punct"],
      ["codex", "value:valid"],
    ]);
    const [key, punct, value] = mirror("harness:codex").children;
    expect(partCascaded(key as Element, "color")).toBe(
      drawn("query-highlight-key", "text-primary-ink", "color"),
    );
    expect(partCascaded(punct as Element, "color")).toBe(
      drawn("query-highlight-punct", "text-muted-foreground", "color"),
    );
    expect(partCascaded(value as Element, "color")).toBe(
      drawn("query-highlight-value", "text-foreground", "color"),
    );
  });

  it("marks a value the project does not have", () => {
    const [, , value] = spans("label:不存在");
    expect(value).toEqual(["不存在", "value:invalid"]);
  });

  it("leaves an unknown key looking like the plain text it is", () => {
    expect(spans("kind:bug")).toEqual([["kind:bug", ""]]);
    expect(spans("https://example.com")).toEqual([["https://example.com", ""]]);
  });
});

describe("value verdicts", () => {
  const verdict = (q: string, known: ValueProviders = KNOWN) =>
    spans(q, known).at(-1)?.[1] ?? "";

  it("resolves a closed set without asking the app", () => {
    expect(verdict("is:comments", {})).toBe("value:valid");
    expect(verdict("is:pr", {})).toBe("value:invalid");
    expect(verdict("state:OPEN", {})).toBe("value:valid");
  });

  it("knows the values that stand for themselves", () => {
    expect(verdict("assignee:@me")).toBe("value:special");
    expect(verdict("harness:none", {})).toBe("value:special");
  });

  it("compares a provided name case-insensitively", () => {
    expect(verdict('status:"in progress"')).toBe("value:valid");
    expect(verdict("label:AREA:WEB")).toBe("value:valid");
    expect(verdict("label:nope")).toBe("value:invalid");
  });

  it("stays quiet while the names are still loading", () => {
    // Flashing every value amber and back as the labels arrive is worse than
    // being briefly non-committal: an unknown value paints as a valid one
    // ("draws each verdict of a value", below).
    expect(verdict("label:anything", {})).toBe("value:unknown");
    expect(verdict("label:anything", { label: { options: undefined } })).toBe(
      "value:unknown",
    );
    // A free-form key has no list to wait for.
    expect(verdict("harness:whatever", {})).toBe("value:valid");
    expect(verdict("session:abc", {})).toBe("value:valid");
  });
});

describe("the look", () => {
  it("draws each verdict of a value", () => {
    // The status list has not arrived: its value is unknown.
    const values = new Map(
      [
        ...mirror(
          "state:open assignee:@me label:nope status:soon",
          todouSchema,
          {
            label: KNOWN.label,
          },
        ).querySelectorAll("[data-slot=query-highlight-value]"),
      ].map((span) => [span.getAttribute("data-verdict"), span]),
    );
    expect([...values.keys()]).toEqual([
      "valid",
      "special",
      "invalid",
      "unknown",
    ]);
    const [valid, special, invalid, unknown] = [...values.values()] as [
      Element,
      Element,
      Element,
      Element,
    ];
    const want = (classes: string, property: string) =>
      drawn("query-highlight-value", classes, property);

    // In the foreground on a tint of the primary, cornered as an item is, 3px at most.
    const TINT = {
      color: want("text-foreground", "color"),
      "background-color": want("bg-primary/12", "background-color"),
      "border-top-left-radius": want(
        "rounded-[min(var(--orz-radius-item),3px)]",
        "border-top-left-radius",
      ),
    };
    for (const [property, value] of Object.entries(TINT)) {
      expect(partCascaded(valid, property), property).toBe(value);
      expect(partCascaded(special, property), property).toBe(value);
    }
    expect(partCascaded(valid, "text-decoration-line")).toBeUndefined();

    // Unknown is drawn as valid, whatever valid draws.
    for (const property of [
      ...Object.keys(TINT),
      "text-decoration-line",
      "text-decoration-style",
    ])
      expect(partCascaded(unknown, property), property).toBe(
        partCascaded(valid, property),
      );

    // Special adds an abbreviation's dotted underline.
    for (const [classes, property] of [
      ["underline", "text-decoration-line"],
      ["decoration-dotted", "text-decoration-style"],
      ["decoration-[1.5px]", "text-decoration-thickness"],
      ["underline-offset-3", "text-underline-offset"],
    ])
      expect(partCascaded(special, property), property).toBe(
        want(classes, property),
      );

    // Invalid: the warning colour, a wave under it, and no tint.
    expect(partCascaded(invalid, "color")).toBe(
      want("text-warning-ink", "color"),
    );
    expect(partCascaded(invalid, "text-decoration-line")).toBe(
      want("underline", "text-decoration-line"),
    );
    expect(partCascaded(invalid, "text-decoration-style")).toBe(
      want("decoration-wavy", "text-decoration-style"),
    );
    expect(partCascaded(invalid, "background-color")).toBeUndefined();
    expect(partCascaded(invalid, "border-top-left-radius")).toBeUndefined();
  });
});

describe("highlightMark", () => {
  it("makes an element of the caller's look as the span highlightQuery draws", () => {
    const [key, , value] = mirror("label:nope").querySelectorAll("span");
    const spans = [
      [key, highlightMark("key")],
      [value, highlightMark("value", "invalid")],
    ] as const;
    for (const [span, mark] of spans) {
      const { container } = render(<mark {...mark}>text</mark>);
      const own = container.firstElementChild as Element;
      expect(own.className).toBe(span?.className);
      expect(own.getAttribute("data-verdict")).toBe(
        span?.getAttribute("data-verdict"),
      );
    }
  });
});

describe("braces", () => {
  it("paints a group as one span in its worst expansion's colour", () => {
    expect(spans("label:{area:web,kind:bug}", KNOWN, bracesSchema)).toEqual([
      ["label", "key"],
      [":", "punct"],
      ["{area:web,kind:bug}", "value:valid"],
    ]);
    const [, , mixed] = spans("assignee:{@me,alice}", KNOWN, bracesSchema);
    expect(mixed?.[1]).toBe("value:special");
    const [, , bad] = spans("label:{area:web,nope}", KNOWN, bracesSchema);
    expect(bad).toEqual(["{area:web,nope}", "value:invalid"]);
  });

  it("marks an expansion over the limit", () => {
    const q = `harness:{a,b,c,d}{a,b,c,d}{a,b,c,d,e}`;
    const [, , value] = spans(q, KNOWN, bracesSchema);
    expect(value).toEqual(["{a,b,c,d}{a,b,c,d}{a,b,c,d,e}", "value:invalid"]);
  });
});

describe("shell mode", () => {
  it("mutes quotes and backslashes inside the value's own span", () => {
    const q = `status:"In Progress",'Todo' label:area\\:web`;
    const top = outer(q, shellSchema);
    expect(top.map(([text]) => text)).toEqual([
      "status",
      ":",
      '"In Progress"',
      ",",
      "'Todo'",
      " ",
      "label",
      ":",
      "area\\:web",
    ]);
    expect(top[2]?.[1]).toBe("value:valid");
    expect(top[8]?.[1]).toBe("value:valid");

    const inner = (index: number) =>
      [...(mirror(q, shellSchema).children[index]?.children ?? [])].map((s) => [
        s.textContent,
        role(s),
      ]);
    expect(inner(2)).toEqual([
      ['"', "punct"],
      ["In Progress", ""],
      ['"', "punct"],
    ]);
    expect(inner(8)).toEqual([
      ["area", ""],
      ["\\", "punct"],
      [":web", ""],
    ]);
  });

  it("mutes the backslashes a double-quoted value spends on escapes", () => {
    const q = `harness:"a\\"b"`;
    const value = mirror(q, shellSchema).children[2];
    expect(
      [...(value?.children ?? [])].map((s) => [s.textContent, role(s)]),
    ).toEqual([
      ['"', "punct"],
      ["a", ""],
      ["\\", "punct"],
      ['"b', ""],
      ['"', "punct"],
    ]);
  });
});

describe("tiling", () => {
  it("concatenates back to the input for a mixed corpus in every mode", () => {
    const corpus = [
      "",
      "部署 失败",
      'label:"kind:bug",area:web -state:closed "部署 失败"',
      "label:{area:web,kind:bug},@me x{a,b}",
      "label:{a, b} {,}",
      "status:'In Progress' don\\'t \"unclosed",
      `harness:"a\\"b",c\\,d label:'open`,
      "assignee:,, -meta:ns/key=v https://example.com 12:30",
      "  \t ",
      'C:\\temp ab"cd ef"gh',
    ];
    for (const schema of [todouSchema, bracesSchema, shellSchema]) {
      for (const q of corpus) {
        expect(mirror(q, schema).textContent).toBe(q);
        expect(
          outer(q, schema)
            .map(([text]) => text)
            .join(""),
        ).toBe(q);
      }
    }
  });
});

describe("highlightCommand", () => {
  function commandSpans(line: string): Array<[string, string]> | null {
    const nodes = highlightCommand(line, LOOK, LOOK_PROVIDERS);
    if (nodes === null) return null;
    const { container } = render(<div>{nodes}</div>);
    const root = container.firstElementChild as HTMLElement;
    expect(root.textContent).toBe(line);
    return [...root.children].map((s) => [s.textContent ?? "", role(s)]);
  }

  it("draws the name as a key and a valid argument as a value", () => {
    const spans = commandSpans("/theme dracula") ?? [];
    expect(spans.map(([text]) => text)).toEqual(["/theme", " ", "dracula"]);
    expect(spans[0]?.[1]).toBe("key");
    expect(spans[1]?.[1]).toBe("");
    expect(spans[2]?.[1]).toBe("value:valid");
  });

  it("draws an argument that names nothing as a wrong value", () => {
    const spans = commandSpans("/theme drakula") ?? [];
    expect(spans[2]?.[0]).toBe("drakula");
    expect(spans[2]?.[1]).toBe("value:invalid");
    expect(commandSpans("/mode dim")?.[2]?.[1]).toBe("value:invalid");
  });

  it("draws a known name on its own while its argument is still to come", () => {
    expect(commandSpans("/theme ")).toEqual([
      ["/theme", "key"],
      [" ", ""],
    ]);
    expect(commandSpans("/dark")).toEqual([["/dark", "key"]]);
  });

  it("is null for a line that names no command", () => {
    expect(highlightCommand("/thme dracula", LOOK)).toBeNull();
    expect(highlightCommand("/the", LOOK)).toBeNull();
    expect(highlightCommand("dark", LOOK)).toBeNull();
    expect(highlightCommand("", LOOK)).toBeNull();
  });
});
