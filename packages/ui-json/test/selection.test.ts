import { describe, expect, it } from "vitest";
import { parseJson } from "../src/parse.ts";
import {
  bucketHolding,
  type Cursor,
  type DragPoint,
  dragSelection,
  extendPage,
  extendToEnd,
  extendVertical,
  indexRows,
  liftMembers,
  memberCountOf,
  moveLeft,
  movePage,
  moveRight,
  moveToEnd,
  moveVertical,
  type Part,
  selectAll,
  selectionAfterCollapse,
  selectionAfterCollapseAll,
  selectionExists,
  selectionRows,
  selectionSource,
  selectionText,
  selectionTextOf,
} from "../src/selection.ts";
import { readToml } from "../src/toml-reader.ts";
import { flatten } from "../src/tree.ts";
import type { JsonDocument, JsonSelection, NodeFacts } from "../src/types.ts";
import { readYaml } from "../src/yaml-reader.ts";

const value = {
  model: "model-large",
  messages: [
    { role: "user", content: "hi" },
    { role: "assistant", content: [{ type: "text", text: "yo" }] },
  ],
  metadata: { user_id: "claude-agent", trace: null, tier: 2 },
};

const rowsOf = (expanded: string[]) =>
  flatten(value, { expanded: new Set(expanded) }).rows;

const members = (anchor: string, focus = anchor): JsonSelection => ({
  type: "members",
  anchor,
  focus,
});

const at = (
  selection: JsonSelection | null,
  focus: string | null = null,
): Cursor => ({ selection, focus });

describe("liftMembers", () => {
  it("raises both ends to siblings under their deepest common parent", () => {
    expect(
      liftMembers("$.messages[0].role", "$.messages[1].content[0]"),
    ).toEqual(members("$.messages[0]", "$.messages[1]"));
    expect(liftMembers("$.model", "$.metadata.tier")).toEqual(
      members("$.model", "$.metadata"),
    );
  });

  it("makes an ancestor and its descendant the ancestor alone", () => {
    expect(liftMembers("$.messages", "$.messages[1].role")).toEqual(
      members("$.messages"),
    );
    expect(liftMembers("$.metadata.tier", "$.metadata")).toEqual(
      members("$.metadata"),
    );
  });
});

describe("keyboard moves", () => {
  const rows = rowsOf(["$.messages", "$.messages[0]", "$.metadata"]);
  const move = (
    selection: JsonSelection | null,
    delta: 1 | -1,
    focus: string | null = null,
  ) => moveVertical(rows, at(selection, focus), delta);

  it("keeps the key column where a row has a key, and turns it into the value on an item", () => {
    expect(move({ type: "key", path: "$.model" }, 1)).toEqual({
      selection: { type: "key", path: "$.messages" },
      focus: "$.messages",
    });
    expect(move({ type: "key", path: "$.messages" }, 1).selection).toEqual({
      type: "value",
      path: "$.messages[0]",
    });
    expect(move({ type: "value", path: "$.messages[0]" }, 1).selection).toEqual(
      { type: "value", path: "$.messages[0].role" },
    );
  });

  it("moves a range down past its subtree, as the member it lands on", () => {
    expect(move(members("$.messages[0]"), 1).selection).toEqual(
      members("$.messages[1]"),
    );
    expect(move(members("$.messages"), -1).selection).toEqual(
      members("$.model"),
    );
  });

  it("starts at the first row, or the resting focus, and stays put at either end", () => {
    expect(move(null, 1).selection).toEqual({ type: "value", path: "$.model" });
    expect(move(null, 1, "$.model").selection).toEqual({
      type: "value",
      path: "$.messages",
    });
    expect(move({ type: "value", path: "$.model" }, -1).selection).toEqual({
      type: "value",
      path: "$.model",
    });
  });

  it("extends a range among siblings with Shift", () => {
    const once = extendVertical(
      rows,
      at({ type: "value", path: "$.model" }),
      1,
    );
    expect(once).toEqual({
      selection: members("$.model", "$.messages"),
      focus: "$.messages",
    });
    const twice = extendVertical(rows, once, 1);
    expect(twice.selection).toEqual(members("$.model", "$.metadata"));
    expect(extendVertical(rows, at(members("$.messages[1]")), -1)).toEqual({
      selection: members("$.messages[1]", "$.messages[0]"),
      focus: "$.messages[0]",
    });
  });

  it("goes right from a key to its value, and into an open container", () => {
    expect(
      moveRight(rows, at({ type: "key", path: "$.metadata" })).selection,
    ).toEqual({ type: "value", path: "$.metadata" });
    expect(
      moveRight(rows, at({ type: "value", path: "$.metadata" })).selection,
    ).toEqual({ type: "key", path: "$.metadata.user_id" });
    expect(
      moveRight(rows, at({ type: "value", path: "$.messages" })).selection,
    ).toEqual({ type: "value", path: "$.messages[0]" });
  });

  it("goes left from a value to its key, and from a key or item to its parent", () => {
    expect(
      moveLeft(rows, at({ type: "value", path: "$.metadata.tier" })).selection,
    ).toEqual({ type: "key", path: "$.metadata.tier" });
    expect(
      moveLeft(rows, at({ type: "key", path: "$.metadata.tier" })),
    ).toEqual({ selection: members("$.metadata"), focus: "$.metadata" });
    expect(
      moveLeft(rows, at({ type: "value", path: "$.messages[1]" })).selection,
    ).toEqual(members("$.messages"));
    expect(moveLeft(rows, at({ type: "key", path: "$.model" }))).toEqual({
      selection: members("$"),
      focus: "$",
    });
  });

  it("goes to the first and last row, and selects the root", () => {
    expect(
      moveToEnd(rows, at({ type: "key", path: "$.messages" }), "last")
        .selection,
    ).toEqual({ type: "key", path: "$.metadata.tier" });
    expect(moveToEnd(rows, at(null), "first").selection).toEqual({
      type: "value",
      path: "$.model",
    });
    expect(selectAll()).toEqual({ type: "value", path: "$" });
  });

  it("moves a page of rows, held at either end", () => {
    // $.model, $.messages, $.messages[0], .role, .content, $.messages[1], $.metadata, …
    const from = at({ type: "key", path: "$.model" });
    expect(movePage(rows, from, 1, 3).selection).toEqual({
      type: "key",
      path: "$.messages[0].role",
    });
    expect(movePage(rows, from, 1, 100).selection).toEqual({
      type: "key",
      path: "$.metadata.tier",
    });
    expect(movePage(rows, from, -1, 3)).toEqual({
      selection: { type: "key", path: "$.model" },
      focus: "$.model",
    });
  });

  it("extends a page, or to an end, lifted to siblings of the anchor", () => {
    const from = at({ type: "value", path: "$.model" });
    expect(extendPage(rows, from, 1, 3).selection).toEqual(
      members("$.model", "$.messages"),
    );
    expect(extendToEnd(rows, from, "last")).toEqual({
      selection: members("$.model", "$.metadata"),
      focus: "$.metadata",
    });
    expect(
      extendToEnd(rows, at({ type: "value", path: "$.metadata.tier" }), "first")
        .selection,
    ).toEqual(members("$.metadata", "$.model"));
  });
});

describe("selectionRows", () => {
  const rows = rowsOf(["$.messages", "$.metadata"]);
  const row = (path: string) => rows.findIndex((r) => r.path === path);

  it("steps a value block: its own row from the value, then its subtree", () => {
    expect(selectionRows(rows, { type: "value", path: "$.metadata" })).toEqual({
      kind: "value",
      first: row("$.metadata"),
      last: row("$.metadata.tier"),
      depth: 1,
      ownRow: true,
    });
  });

  it("runs a range from its first member to its last member's last descendant", () => {
    expect(selectionRows(rows, members("$.metadata", "$.messages"))).toEqual({
      kind: "members",
      first: row("$.messages"),
      last: row("$.metadata.tier"),
      depth: 0,
      ownRow: false,
    });
  });

  it("covers a member's leading comments", () => {
    const parsed = parseJson('{"a": 1,\n// about b\n"b": 2}', {
      dialect: "jsonc",
    });
    if (!parsed.ok) throw new Error();
    const commented = flatten(parsed.document.value, {
      expanded: new Set(),
      facts: parsed.document.facts,
    }).rows;
    expect(selectionRows(commented, members("$.b"))).toMatchObject({
      first: 1,
      last: 2,
    });
  });

  it("covers every row for the hidden root", () => {
    expect(selectionRows(rows, selectAll())).toMatchObject({
      first: 0,
      last: rows.length - 1,
      ownRow: false,
    });
  });
});

describe("selectionAfterCollapse", () => {
  it("moves a selection inside the collapsed container to its member", () => {
    expect(
      selectionAfterCollapse(
        value,
        at({ type: "key", path: "$.metadata.tier" }, "$.metadata.tier"),
        "$.metadata",
      ),
    ).toEqual({ selection: members("$.metadata"), focus: "$.metadata" });
    const outside = at({ type: "value", path: "$.metadata" }, "$.metadata");
    expect(selectionAfterCollapse(value, outside, "$.metadata")).toBe(outside);
  });
});

describe("buckets", () => {
  // 3500 items: [0 … 999] open, then three closed buckets.
  const list = Array.from({ length: 3500 }, (_, i) => ({ id: i }));
  const big = { first: 1, list, last: 2 };
  const bigRows = (expanded: string[]) =>
    flatten(big, { expanded: new Set(expanded) }).rows;
  const rows = bigRows(["$.list", "$.list#b0-999"]);
  const row = (path: string) => rows.findIndex((r) => r.path === path);
  const B1 = "$.list#b1000-1999";
  const B2 = "$.list#b2000-2999";

  it("selects a bucket's members from its row, and draws them there while it is closed", () => {
    const cursor = moveVertical(rows, at(members("$.list[999]")), 1);
    expect(cursor).toEqual({
      selection: members("$.list[1000]", "$.list[1999]"),
      focus: B1,
    });
    expect(selectionRows(rows, cursor.selection)).toMatchObject({
      kind: "members",
      first: row(B1),
      last: row(B1),
      depth: 1,
    });
    expect(
      selectionRows(rows, members("$.list[1000]", "$.list[2999]")),
    ).toMatchObject({ first: row(B1), last: row(B2) });
    // An end in the middle of a closed bucket is on no row.
    expect(selectionRows(rows, members("$.list[1000]", "$.list[1500]"))).toBe(
      null,
    );
    expect(selectionRows(rows, members("$.list[999]", "$.list[1000]"))).toBe(
      null,
    );
  });

  it("draws an open bucket's selection on its members' rows", () => {
    const open = bigRows(["$.list", B1]);
    expect(
      selectionRows(open, members("$.list[1000]", "$.list[1999]")),
    ).toMatchObject({
      first: open.findIndex((r) => r.path === "$.list[1000]"),
      last: open.findIndex((r) => r.path === "$.list[1999]"),
      depth: 2,
    });
  });

  it("goes into an open bucket from its row with ↓ and →, and out with ←", () => {
    const open = bigRows(["$.list", B1]);
    const onBucket = at(members("$.list[1000]", "$.list[1999]"), B1);
    expect(moveVertical(open, onBucket, 1).focus).toBe("$.list[1000]");
    expect(moveRight(open, onBucket)).toEqual({
      selection: { type: "value", path: "$.list[1000]" },
      focus: "$.list[1000]",
    });
    expect(moveLeft(open, at({ type: "value", path: "$.list[1500]" }))).toEqual(
      onBucket,
    );
    // A closed bucket's ← goes to its container, as a member.
    expect(
      moveLeft(rows, at(members("$.list[1000]", "$.list[1999]"), B1)),
    ).toEqual({ selection: members("$.list"), focus: "$.list" });
    expect(
      moveRight(rows, at(members("$.list[1000]", "$.list[1999]"), B1)),
    ).toEqual(at(members("$.list[1000]", "$.list[1999]"), B1));
  });

  it("extends onto a bucket with the whole of it, past the anchor or before it", () => {
    const down = extendVertical(rows, at(members("$.list[999]")), 1);
    expect(down).toEqual({
      selection: members("$.list[999]", "$.list[1999]"),
      focus: B1,
    });
    const up = extendVertical(
      rows,
      at(members("$.list[2000]", "$.list[2999]"), B2),
      -1,
    );
    expect(up).toEqual({
      selection: members("$.list[2000]", "$.list[1000]"),
      focus: B1,
    });
    // Back onto the anchor's own bucket: the bucket alone.
    expect(extendVertical(rows, up, 1)).toEqual({
      selection: members("$.list[2000]", "$.list[2999]"),
      focus: B2,
    });
  });

  it("moves a selection inside a collapsing bucket to the bucket", () => {
    expect(
      selectionAfterCollapse(
        big,
        at({ type: "key", path: "$.list[1500].id" }, "$.list[1500].id"),
        B1,
      ),
    ).toEqual({
      selection: members("$.list[1000]", "$.list[1999]"),
      focus: B1,
    });
    expect(
      selectionAfterCollapse(
        big,
        at(members("$.list[1200]"), "$.list[1200]"),
        B1,
      ).focus,
    ).toBe(B1);
    const outside = at(members("$.list[2000]"), "$.list[2000]");
    expect(selectionAfterCollapse(big, outside, B1)).toBe(outside);
  });

  it("lifts to the root's buckets on Collapse all", () => {
    const root = Array.from({ length: 2500 }, (_, i) => ({ id: i }));
    expect(
      selectionAfterCollapseAll(
        root,
        at({ type: "value", path: "$[1500].id" }, "$[1500].id"),
      ),
    ).toEqual({
      selection: members("$[1000]", "$[1999]"),
      focus: "$#b1000-1999",
    });
    expect(
      selectionAfterCollapseAll(root, at(members("$[10]", "$[2100]"))),
    ).toEqual({ selection: members("$[0]", "$[2499]"), focus: "$#b2000-2499" });
    expect(
      selectionAfterCollapseAll(
        value,
        at({ type: "key", path: "$.metadata.tier" }),
      ),
    ).toEqual({ selection: members("$.metadata"), focus: "$.metadata" });
  });

  it("finds the collapsed bucket a path is hidden in", () => {
    const index = indexRows(rows);
    expect(bucketHolding(big, rows, index, "$.list[1500].id")).toBe(B1);
    expect(bucketHolding(big, rows, index, "$.list[2000]")).toBe(B2);
    expect(bucketHolding(big, rows, index, "$.list[5]")).toBeNull();
  });

  it("counts a bucket's members without listing them", () => {
    const million = Array.from({ length: 1000000 }, () => 0);
    expect(memberCountOf(million, members("$[0]", "$[999999]"))).toBe(1000000);
    expect(memberCountOf(big, members("$.last", "$.first"))).toBe(3);
    expect(memberCountOf(big, { type: "value", path: "$.list" })).toBe(1);
  });
});

describe("dragSelection", () => {
  const rows = rowsOf(["$.metadata"]);
  const row = (path: string) => rows.findIndex((r) => r.path === path);
  const point = (path: string, part: Part): DragPoint => ({
    index: row(path),
    part,
  });

  it("keeps what the press chose while the pointer stays on its part", () => {
    expect(
      dragSelection(
        rows,
        point("$.metadata.tier", "value"),
        point("$.metadata.tier", "value"),
      ),
    ).toEqual({
      selection: { type: "value", path: "$.metadata.tier" },
      focus: "$.metadata.tier",
    });
    expect(
      dragSelection(
        rows,
        point("$.metadata.tier", "key"),
        point("$.metadata.tier", "key"),
      ).selection,
    ).toEqual({ type: "key", path: "$.metadata.tier" });
    expect(
      dragSelection(
        rows,
        point("$.metadata.tier", "gutter"),
        point("$.metadata.tier", "gutter"),
      ).selection,
    ).toEqual(members("$.metadata.tier"));
  });

  it("takes the member once the pointer moves to another part of the row, and gives it back", () => {
    const pressed = point("$.metadata.tier", "value");
    expect(
      dragSelection(rows, pressed, point("$.metadata.tier", "key")),
    ).toEqual({
      selection: members("$.metadata.tier"),
      focus: "$.metadata.tier",
    });
    expect(
      dragSelection(rows, pressed, point("$.metadata.tier", "gutter"))
        .selection,
    ).toEqual(members("$.metadata.tier"));
    expect(
      dragSelection(rows, pressed, point("$.metadata.tier", "value")).selection,
    ).toEqual({ type: "value", path: "$.metadata.tier" });
  });

  it("lifts a drag across rows to siblings", () => {
    expect(
      dragSelection(
        rows,
        point("$.metadata.tier", "value"),
        point("$.model", "key"),
      ),
    ).toEqual({
      selection: members("$.metadata", "$.model"),
      focus: "$.model",
    });
    expect(
      dragSelection(
        rows,
        point("$.messages", "key"),
        point("$.metadata", "value"),
        "$.model",
      ).selection,
    ).toEqual(members("$.model", "$.metadata"));
  });

  it("starts a drag from a bucket's row at its first member going down and its last going up", () => {
    const list = Array.from({ length: 2500 }, (_, i) => i);
    const bucketed = flatten(list, { expanded: new Set() }).rows;
    // [0 … 999], [1000 … 1999], [2000 … 2499]
    const press = { index: 1, part: "value" as Part };
    expect(dragSelection(bucketed, press, press)).toEqual({
      selection: members("$[1000]", "$[1999]"),
      focus: "$#b1000-1999",
    });
    expect(dragSelection(bucketed, press, { index: 2, part: "key" })).toEqual({
      selection: members("$[1000]", "$[2499]"),
      focus: "$#b2000-2499",
    });
    expect(dragSelection(bucketed, press, { index: 0, part: "key" })).toEqual({
      selection: members("$[1999]", "$[0]"),
      focus: "$#b0-999",
    });
  });
});

describe("selectionExists", () => {
  it("drops a path that names nothing, and a key on an array item", () => {
    expect(selectionExists(value, { type: "value", path: "$.nope" })).toBe(
      false,
    );
    expect(selectionExists(value, { type: "key", path: "$.messages[0]" })).toBe(
      false,
    );
    expect(selectionExists(value, members("$.model", "$.metadata.tier"))).toBe(
      false,
    );
    expect(selectionExists(value, members("$.model", "$.metadata"))).toBe(true);
  });
});

describe("selectionText", () => {
  it("copies a key's text", () => {
    expect(
      selectionText(value, { type: "key", path: "$.metadata.user_id" }),
    ).toBe("user_id");
  });

  it("copies a string value raw and any other value as JSON", () => {
    expect(selectionText(value, { type: "value", path: "$.model" })).toBe(
      "model-large",
    );
    expect(selectionText(value, { type: "value", path: "$.metadata" })).toBe(
      JSON.stringify(value.metadata, null, 2),
    );
    expect(
      selectionText(
        value,
        { type: "value", path: "$.metadata" },
        { compact: true },
      ),
    ).toBe(JSON.stringify(value.metadata));
  });

  it("copies an object's members as key lines", () => {
    expect(
      selectionText(value, members("$.metadata.user_id", "$.metadata.trace")),
    ).toBe('"user_id": "claude-agent",\n"trace": null,');
  });

  it("copies one array item bare and several as item lines", () => {
    expect(selectionText(value, members("$.messages[0]"))).toBe(
      JSON.stringify(value.messages[0], null, 2),
    );
    expect(
      selectionText(value, members("$.messages[1]", "$.messages[0]"), {
        compact: true,
      }),
    ).toBe(
      `${JSON.stringify(value.messages[0])},\n${JSON.stringify(value.messages[1])},`,
    );
  });

  it("copies the whole document for the root", () => {
    expect(selectionText(value, members("$"))).toBe(
      JSON.stringify(value, null, 2),
    );
    expect(
      selectionText({ value, source: "{}" }, selectAll(), { compact: true }),
    ).toBe(JSON.stringify(value));
  });

  it("gives null for what cannot be serialised", () => {
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    expect(
      selectionText({ a: cycle }, { type: "value", path: "$.a" }),
    ).toBeNull();
  });

  it("reads a parser's document as a document", () => {
    const json = parseJson('{"id": 1, "s": "x"}');
    const yaml = readYaml("id: 1\ns: x\n");
    const toml = readToml('id = 1\ns = "x"\n');
    for (const parsed of [json, yaml, toml]) {
      if (!parsed.ok) throw new Error(parsed.error.message);
      const { document } = parsed;
      expect(selectionText(document, { type: "value", path: "$.id" })).toBe(
        "1",
      );
      expect(selectionText(document, { type: "value", path: "$.s" })).toBe("x");
      expect(selectionText(document, selectAll(), { compact: true })).toBe(
        '{"id":1,"s":"x"}',
      );
    }
  });

  it("reads an object with a key no document has as a bare value", () => {
    expect(
      selectionText(
        { value: 1, source: "x", other: true },
        { type: "value", path: "$.value" },
      ),
    ).toBe("1");
  });
});

describe("selectionTextOf over a parsed document", () => {
  const read = (text: string, dialect?: "json5") => {
    const parsed = parseJson(text, dialect ? { dialect } : {});
    if (!parsed.ok) throw new Error(parsed.error.message);
    const { value, facts } = parsed.document;
    return (selection: JsonSelection, compact = false) =>
      selectionTextOf(value, selection, { compact, facts });
  };
  const copy = read(
    '{"id": 1234567890123456789, "big": 1e400, "f": 1.0, "items": [9007199254740993, 2]}',
  );

  it("copies a number as written where that is JSON", () => {
    expect(copy({ type: "value", path: "$.id" })).toBe("1234567890123456789");
    expect(copy({ type: "value", path: "$.big" })).toBe("1e400");
    expect(copy({ type: "value", path: "$.items[0]" })).toBe(
      "9007199254740993",
    );
    expect(copy(members("$.items[0]"))).toBe("9007199254740993");
  });

  it("writes members and the whole document with the numbers as written", () => {
    expect(copy(members("$.id", "$.big"))).toBe(
      '"id": 1234567890123456789,\n"big": 1e400,',
    );
    expect(copy(members("$.items[1]", "$.items[0]"))).toBe(
      "9007199254740993,\n2,",
    );
    expect(copy(members("$"))).toBe(
      '{\n  "id": 1234567890123456789,\n  "big": 1e400,\n  "f": 1.0,\n  "items": [\n    9007199254740993,\n    2\n  ]\n}',
    );
    expect(copy(selectAll(), true)).toBe(
      '{"id":1234567890123456789,"big":1e400,"f":1.0,"items":[9007199254740993,2]}',
    );
  });

  it("writes a number's value where its literal is not JSON, and a string raw", () => {
    const json5 = read("{a: 0x1F, b: .5, c: Infinity, d: 'single'}", "json5");
    expect(json5(members("$.a", "$.c"))).toBe(
      '"a": 31,\n"b": 0.5,\n"c": null,',
    );
    expect(json5({ type: "value", path: "$.d" })).toBe("single");
    expect(json5(selectAll(), true)).toBe(
      '{"a":31,"b":0.5,"c":null,"d":"single"}',
    );
  });

  it("writes what has no literal as JSON.stringify does", () => {
    const plain = read(JSON.stringify(value));
    for (const compact of [false, true]) {
      const json = (of: unknown) =>
        compact ? JSON.stringify(of) : JSON.stringify(of, null, 2);
      expect(plain(selectAll(), compact)).toBe(json(value));
      expect(plain({ type: "value", path: "$.messages" }, compact)).toBe(
        json(value.messages),
      );
      expect(
        plain(members("$.metadata.user_id", "$.metadata.tier"), compact),
      ).toBe(`"user_id": "claude-agent",\n"trace": null,\n"tier": 2,`);
    }
    const empty = read('{"a": [], "o": {}, "n": [{}]}');
    expect(empty(selectAll())).toBe(
      '{\n  "a": [],\n  "o": {},\n  "n": [\n    {}\n  ]\n}',
    );
  });

  it("gives null for a cycle", () => {
    const cycle: Record<string, unknown> = {};
    cycle.self = cycle;
    expect(
      selectionTextOf(
        { a: cycle },
        { type: "value", path: "$.a" },
        { facts: () => undefined },
      ),
    ).toBeNull();
  });
});

describe("selectionSource", () => {
  const text = `{
  // the model
  model: 'model-large', // pinned
  /* the turns */
  turns: [1, 0x2],
  tier: 2,
}`;
  const parsed = parseJson(text, { dialect: "json5" });
  const document = (parsed.ok ? parsed.document : undefined) as JsonDocument;

  it("slices a value as written", () => {
    expect(
      selectionSource(document, { type: "value", path: "$.turns[1]" }),
    ).toBe("0x2");
    expect(selectionSource(document, { type: "value", path: "$" })).toBe(text);
  });

  it("slices a range from its first leading comment, comments kept, indent taken off", () => {
    expect(selectionSource(document, members("$.model", "$.turns"))).toBe(
      "// the model\nmodel: 'model-large', // pinned\n/* the turns */\nturns: [1, 0x2]",
    );
  });

  it("takes a JSON member's indent off its later lines", () => {
    const json =
      '{\n  "a": {\n    "b": {\n      "c": 1,\n      "d": [\n        2\n      ]\n    }\n  }\n}';
    const result = parseJson(json);
    const doc = (result.ok ? result.document : undefined) as JsonDocument;
    expect(selectionSource(doc, { type: "value", path: "$.a.b" })).toBe(
      '{\n  "c": 1,\n  "d": [\n    2\n  ]\n}',
    );
    expect(selectionSource(doc, members("$.a.b"))).toBe(
      '"b": {\n  "c": 1,\n  "d": [\n    2\n  ]\n}',
    );
  });

  it("takes a line indented less only what it has", () => {
    const json = '{\n    "a": [1,\n  2,\n\t\t3]\n}';
    const result = parseJson(json);
    const doc = (result.ok ? result.document : undefined) as JsonDocument;
    expect(selectionSource(doc, members("$.a"))).toBe('"a": [1,\n2,\n3]');
  });
});

describe("selectionSource over YAML", () => {
  const text = `root:
  build:
    # the steps
    script: |
      pnpm install
        --frozen
      pnpm build
    env:
      - CI=true
      - key: value
        other: 2
`;
  const parsed = readYaml(text);
  const document = (parsed.ok ? parsed.document : undefined) as JsonDocument;

  it("copies a block member as YAML that pastes at the start of a line", () => {
    expect(selectionSource(document, members("$.root.build"))).toBe(
      "build:\n  # the steps\n  script: |\n    pnpm install\n      --frozen\n    pnpm build\n  env:\n    - CI=true\n    - key: value\n      other: 2",
    );
  });

  it("keeps a block scalar's lines indented relative to its member", () => {
    expect(selectionSource(document, members("$.root.build.script"))).toBe(
      "# the steps\nscript: |\n  pnpm install\n    --frozen\n  pnpm build",
    );
  });

  it("copies a block sequence item from its dash", () => {
    expect(selectionSource(document, members("$.root.build.env[1]"))).toBe(
      "- key: value\n  other: 2",
    );
  });

  it("has nothing without a source, or for a key", () => {
    expect(selectionSource({ value }, members("$.model"))).toBeUndefined();
    expect(
      selectionSource(document, { type: "key", path: "$.model" }),
    ).toBeUndefined();
  });
});

describe("selectionSource over parts", () => {
  const text = `title = "t"

# the server
[server]
port = 1

[log]
level = 2

[server.tls]
on = true
`;
  const span = (snippet: string): [number, number] => {
    const start = text.indexOf(snippet);
    return [start, start + snippet.length];
  };
  const first = span("[server]\nport = 1");
  const second = span("[server.tls]\non = true");
  const server: NodeFacts = {
    range: [first[0], second[1]],
    memberRange: [first[0], second[1]],
    parts: [first, second],
    leading: [
      { text: "# the server", block: false, range: span("# the server") },
    ],
  };
  const root = {
    title: "t",
    server: { port: 1, tls: { on: true } },
    log: { level: 2 },
  };
  const table = new Map<string, NodeFacts>([
    ["title", { range: span('"t"'), memberRange: span('title = "t"') }],
    ["server", server],
    [
      "log",
      {
        range: span("[log]\nlevel = 2"),
        memberRange: span("[log]\nlevel = 2"),
      },
    ],
  ]);
  const document: JsonDocument = {
    value: root,
    source: text,
    facts: (container, key) =>
      container === null
        ? { range: [0, text.length] }
        : container === root
          ? table.get(String(key))
          : undefined,
  };

  it("copies a scattered value's places, a blank line between them", () => {
    expect(selectionSource(document, { type: "value", path: "$.server" })).toBe(
      "[server]\nport = 1\n\n[server.tls]\non = true",
    );
  });

  it("copies a scattered member from its leading comment", () => {
    expect(selectionSource(document, members("$.server"))).toBe(
      "# the server\n[server]\nport = 1\n\n[server.tls]\non = true",
    );
  });

  it("copies a run where one member is scattered, leaving out what lies between", () => {
    // `[log]` stands between `server`'s places and is not in the run.
    expect(selectionSource(document, members("$.title", "$.server"))).toBe(
      'title = "t"\n\n# the server\n[server]\nport = 1\n\n[server.tls]\non = true',
    );
  });

  it("keeps places that touch as one slice, in source order", () => {
    expect(selectionSource(document, members("$.server", "$.log"))).toBe(
      "# the server\n[server]\nport = 1\n\n[log]\nlevel = 2\n\n[server.tls]\non = true",
    );
  });

  it("copies a run without parts as one slice", () => {
    expect(selectionSource(document, members("$.log"))).toBe(
      "[log]\nlevel = 2",
    );
  });
});
