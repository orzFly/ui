import { describe, expect, it } from "vitest";
import { parseJson } from "../src/parse.ts";
import {
  ancestorsOf,
  BUCKET_SIZE,
  bucketKey,
  bucketSpan,
  bucketsOf,
  chainAt,
  childPath,
  expandLevels,
  type FlattenResult,
  flatten,
  isInBucket,
  type JsonBucketRow,
  type JsonNodeRow,
  type JsonRow,
  keysOf,
  keysToOpen,
  PREVIEW_LIMIT,
  pathSegments,
  ROW_BUDGET,
  readBucketKey,
  reflatten,
  resolvePath,
  revealKeys,
  rewalk,
  SEARCH_BUDGET,
  searchPaths,
  type Toggled,
  type Walked,
  WRAP_PREVIEW_LIMIT,
} from "../src/tree.ts";
import type { JsonDocument } from "../src/types.ts";
import { readYaml } from "../src/yaml-reader.ts";

const none = new Set<string>();
const paths = (rows: JsonRow[]) => rows.map((row) => row.path);
const node = (rows: JsonRow[], path: string) =>
  rows.find((row) => row.path === path) as JsonNodeRow;

function doc(text: string): JsonDocument {
  const result = parseJson(text, { dialect: "jsonc" });
  if (!result.ok) throw new Error(result.error.message);
  return result.document;
}

describe("flatten", () => {
  it("hides a non-empty root container and starts its members at depth 0", () => {
    const { rows } = flatten({ a: 1, b: [1, 2] }, { expanded: none });
    expect(paths(rows)).toEqual(["$.a", "$.b"]);
    expect(rows.map((row) => row.depth)).toEqual([0, 0]);
    expect(node(rows, "$.b").preview).toBe("[2 items]");
  });

  it("shows a scalar or empty root as one row", () => {
    expect(paths(flatten(42, { expanded: none }).rows)).toEqual(["$"]);
    const empty = flatten({}, { expanded: none }).rows;
    expect(node(empty, "$").preview).toBe("{}");
  });

  it("lists an expanded container's children, and drops `{…}` once it is open", () => {
    const value = { o: { x: 1, "odd key": [true] } };
    const { rows } = flatten(value, {
      expanded: new Set(["$.o", '$.o["odd key"]']),
    });
    expect(paths(rows)).toEqual([
      "$.o",
      "$.o.x",
      '$.o["odd key"]',
      '$.o["odd key"][0]',
    ]);
    expect(node(rows, "$.o").preview).toBe("");
    expect(node(rows, '$.o["odd key"][0]').depth).toBe(2);
  });

  it("names a collapsed array's length through the items label", () => {
    const { rows } = flatten(
      { list: [1, 2, 3] },
      { expanded: none, items: (n) => `[${n} 项]` },
    );
    expect(node(rows, "$.list").preview).toBe("[3 项]");
  });

  it("cuts long strings at 160, or 1000 under wrap, never inside a surrogate pair", () => {
    const long = "a".repeat(2000);
    const { rows } = flatten({ s: long }, { expanded: none });
    const row = node(rows, "$.s");
    expect(row.truncated).toBe(true);
    expect(row.preview).toBe(`${"a".repeat(PREVIEW_LIMIT)}…`);
    const wrapped = node(
      flatten({ s: long }, { expanded: none, previewLimit: WRAP_PREVIEW_LIMIT })
        .rows,
      "$.s",
    );
    expect(wrapped.preview.length).toBe(WRAP_PREVIEW_LIMIT + 1);

    const split = `${"a".repeat(PREVIEW_LIMIT - 1)}😀tail`;
    const cut = node(flatten({ s: split }, { expanded: none }).rows, "$.s");
    expect(cut.preview).toBe(`${"a".repeat(PREVIEW_LIMIT - 1)}…`);
  });

  it("stops at the row budget and says so", () => {
    const value = Array.from({ length: ROW_BUDGET + 10 }, (_, i) => i);
    const every = new Set(
      bucketsOf(0, value.length - 1).map(([a, b]) => bucketKey("$", a, b)),
    );
    const result = flatten(value, { expanded: every });
    expect(result.limited).toBe(true);
    expect(result.rows.length).toBe(ROW_BUDGET);
  });

  it("shows a literal in place of the value's own text", () => {
    const parsed = parseJson("{n: 0x1F, s: 'q'}", { dialect: "json5" });
    if (!parsed.ok) throw new Error();
    const { rows } = flatten(parsed.document.value, {
      expanded: none,
      facts: parsed.document.facts,
    });
    expect(node(rows, "$.n").preview).toBe("0x1F");
    expect(node(rows, "$.s").preview).toBe("'q'");
  });

  it("calls the summary on collapsed non-empty objects only", () => {
    const seen: unknown[] = [];
    const summary = (record: Record<string, unknown>) => {
      seen.push(record);
      return {
        tags: [{ key: "type", text: "x" }],
        name: null,
        args: null,
        text: null,
      };
    };
    const value = { a: { type: "x" }, b: {}, c: { type: "y" } };
    const { rows } = flatten(value, { expanded: new Set(["$.c"]), summary });
    expect(seen).toEqual([value.a]);
    expect(node(rows, "$.a").summary?.tags[0]?.text).toBe("x");
    expect(node(rows, "$.c").summary).toBeNull();
  });

  describe("comment rows", () => {
    const document = doc(`// head
{
  // about a
  "a": 1, // trailing
  "b": {
    /* two
       lines */
    "c": 2
    // end of b
  }
}`);

    it("puts leading comments before their member and dangling ones after the last child", () => {
      const { rows } = flatten(document.value, {
        expanded: new Set(["$.b"]),
        facts: document.facts,
      });
      expect(
        rows.map((row) =>
          row.kind === "comment"
            ? `${row.depth} ${row.text}`
            : `${row.depth} ${row.path}`,
        ),
      ).toEqual([
        "0 // head",
        "0 // about a",
        "0 $.a",
        "0 $.b",
        "1 /* two",
        "1 lines */",
        "1 $.b.c",
        "1 // end of b",
      ]);
      expect(rows[1]?.path).toBe("$.a#c0");
      expect(rows[4]).toMatchObject({ path: "$.b.c#c0", member: "$.b.c" });
      expect(rows[7]).toMatchObject({ path: "$.b#c0", member: "$.b" });
      expect(node(rows, "$.a").trailing).toBe("// trailing");
    });

    it("folds a container's comments away with it", () => {
      const { rows } = flatten(document.value, {
        expanded: none,
        facts: document.facts,
      });
      expect(paths(rows)).toEqual(["$#c0", "$.a#c0", "$.a", "$.b"]);
    });

    it("gives each member its comments as a note, and keeps the hidden root's for a reader", () => {
      const { rows } = flatten(document.value, {
        expanded: new Set(["$.b"]),
        facts: document.facts,
      });
      expect(node(rows, "$.a").note).toBe("// about a // trailing");
      expect(node(rows, "$.b").note).toBe("// end of b");
      expect(node(rows, "$.b.c").note).toBe("/* two lines */");
      const described = (path: string) =>
        rows.find((row) => row.path === path)?.kind === "comment" &&
        (rows.find((row) => row.path === path) as { described: boolean })
          .described;
      expect(described("$#c0")).toBe(false);
      expect(described("$.a#c0")).toBe(true);
      expect(described("$.b#c0")).toBe(true);
    });
  });

  it("counts each row's siblings and its place among them", () => {
    const { rows } = flatten(
      { a: 1, b: [10, 20, 30] },
      { expanded: new Set(["$.b"]) },
    );
    expect(node(rows, "$.a")).toMatchObject({ setSize: 2, posInSet: 1 });
    expect(node(rows, "$.b")).toMatchObject({ setSize: 2, posInSet: 2 });
    expect(node(rows, "$.b[2]")).toMatchObject({ setSize: 3, posInSet: 3 });
    expect(node(flatten(7, { expanded: none }).rows, "$")).toMatchObject({
      setSize: 1,
      posInSet: 1,
    });
  });
});

const bucket = (rows: JsonRow[], path: string) =>
  rows.find((row) => row.path === path) as JsonBucketRow;

describe("buckets", () => {
  it("splits a run over 1000 members into buckets of a power of 1000, no more than 1000 a level", () => {
    expect(bucketsOf(0, 999)).toEqual([]);
    expect(bucketsOf(0, 1000)).toEqual([
      [0, 999],
      [1000, 1000],
    ]);
    expect(bucketsOf(0, 99999)).toHaveLength(100);
    expect(bucketsOf(0, 999999)).toHaveLength(1000);
    expect(bucketSpan(1000000)).toBe(1000);
    expect(bucketsOf(0, 1000000)).toEqual([
      [0, 999999],
      [1000000, 1000000],
    ]);
    expect(bucketsOf(0, 999999)[999]).toEqual([999000, 999999]);
  });

  it("reads a bucket's key back, and finds the buckets a position sits in", () => {
    expect(readBucketKey('$["a#b"]#b1000-1999')).toEqual({
      container: '$["a#b"]',
      from: 1000,
      to: 1999,
    });
    expect(readBucketKey("$.items[3]")).toBeNull();
    expect(readBucketKey("$.items#c0")).toBeNull();
    expect(chainAt("$", 1000001, 1500)).toEqual([
      "$#b0-999999",
      "$#b1000-1999",
    ]);
    expect(chainAt("$", 1000001, 1000000)).toEqual(["$#b1000000-1000000"]);
    expect(chainAt("$", 500, 3)).toEqual([]);
  });

  it("reads an object's keys once", () => {
    const record = { a: 1, b: 2 };
    expect(keysOf(record)).toBe(keysOf(record));
    expect(keysOf(record)).toEqual(["a", "b"]);
  });

  it("lists a million items as a thousand buckets, the open one's items under it", () => {
    const value = Array.from({ length: 1000000 }, (_, i) => i);
    const { rows, limited } = flatten(value, {
      expanded: new Set(["$#b0-999"]),
    });
    expect(limited).toBe(false);
    expect(rows).toHaveLength(2000);
    expect(bucket(rows, "$#b0-999")).toMatchObject({
      kind: "bucket",
      label: "[0 … 999]",
      container: "$",
      first: "$[0]",
      last: "$[999]",
      keys: null,
      depth: 0,
      expanded: true,
      setSize: 1000,
      posInSet: 1,
    });
    expect(rows[1]).toMatchObject({ path: "$[0]", depth: 1 });
    expect(node(rows, "$[999]")).toMatchObject({
      setSize: 1000,
      posInSet: 1000,
    });
    expect(rows[1001]).toMatchObject({
      path: "$#b1000-1999",
      expanded: false,
      posInSet: 2,
    });
    expect(rows.at(-1)?.path).toBe("$#b999000-999999");
  });

  it("buckets the buckets of more than a million, each key its own", () => {
    const value = Array.from({ length: 1000001 }, () => 0);
    const { rows } = flatten(value, {
      expanded: new Set(["$#b0-999999"]),
    });
    expect(rows).toHaveLength(1002);
    expect(paths(rows).slice(0, 3)).toEqual([
      "$#b0-999999",
      "$#b0-999",
      "$#b1000-1999",
    ]);
    expect(bucket(rows, "$#b0-999")).toMatchObject({
      depth: 1,
      setSize: 1000,
    });
    expect(rows.at(-1)).toMatchObject({
      path: "$#b1000000-1000000",
      label: "[1000000 … 1000000]",
      setSize: 2,
      posInSet: 2,
    });
    expect(new Set(paths(rows)).size).toBe(rows.length);
  });

  it("labels an object's buckets with their first and last keys, cut short", () => {
    const value: Record<string, number> = {};
    const long = `k${"x".repeat(40)}`;
    value[long] = 0;
    for (let i = 1; i < 1500; i++) value[`u${String(i).padStart(6, "0")}`] = i;
    const { rows } = flatten(
      { data: value },
      { expanded: new Set(["$.data", "$.data#b0-999"]) },
    );
    const first = bucket(rows, "$.data#b0-999");
    expect(first.label).toBe(`k${"x".repeat(23)}… … u000999`);
    expect(first.keys).toEqual([long, "u000999"]);
    expect(first.first).toBe(`$.data.${long}`);
    expect(first.depth).toBe(1);
    expect(node(rows, "$.data.u000001")).toMatchObject({
      depth: 2,
      setSize: 1000,
      posInSet: 2,
    });
    expect(bucket(rows, "$.data#b1000-1499").label).toBe("u001000 … u001499");
  });

  it("keeps a container's trailing comments after its last bucket", () => {
    const items = Array.from({ length: 1001 }, (_, i) => i).join(",");
    const document = doc(`{"list": [${items}\n// the end\n]}`);
    const { rows } = flatten(document.value, {
      expanded: new Set(["$.list"]),
      facts: document.facts,
    });
    expect(paths(rows)).toEqual([
      "$.list",
      "$.list#b0-999",
      "$.list#b1000-1000",
      "$.list#c0",
    ]);
    expect(rows[3]?.depth).toBe(1);
  });

  it("tells what lies in a bucket", () => {
    const list = Array.from({ length: 3000 }, () => ({ x: [1] }));
    const range = { container: "$.list", from: 1000, to: 1999 };
    expect(isInBucket(list, "$.list[1500]", range)).toBe(true);
    expect(isInBucket(list, "$.list[1500].x", range)).toBe(true);
    expect(isInBucket(list, "$.list[2000]", range)).toBe(false);
    expect(isInBucket(list, "$.list#b1000-1999", range)).toBe(false);
    expect(isInBucket(list, "$.list[1500].x#b0-999", range)).toBe(true);
    const nested = { container: "$", from: 0, to: 999999 };
    expect(isInBucket(list, "$#b1000-1999", nested)).toBe(true);
  });

  it("opens the buckets on the way to a path", () => {
    const value = { list: Array.from({ length: 2500 }, () => ({ k: 1 })) };
    expect(revealKeys(value, "$.list[1200].k")).toEqual([
      "$",
      "$.list",
      "$.list#b1000-1999",
      "$.list[1200]",
    ]);
  });

  it("walks a million items in a few milliseconds", () => {
    const value = Array.from({ length: 1000000 }, (_, i) => ({
      id: i,
      ok: true,
    }));
    const expanded = new Set(["$#b0-999"]);
    // The least of a few walks. What else falls to this thread meanwhile only adds to one: the
    // first is compiled as it runs, one may collect the million items just made, and on a busy
    // machine each shares its core's caches. A walk through every item is slow each time.
    const walks = Array.from({ length: 5 }, () =>
      cpuMs(() => flatten(value, { expanded })),
    );
    expect(walks[0]?.[0].rows).toHaveLength(2000);
    expect(Math.min(...walks.map(([, elapsed]) => elapsed))).toBeLessThan(50);
  });
});

describe("reflatten and rewalk", () => {
  /** Opens or closes a row's keys in the set as JsonView's toggle does, and says what changed. */
  function toggle(
    value: unknown,
    expanded: Set<string>,
    row: JsonNodeRow | JsonBucketRow,
  ): Toggled {
    const keys: string[] = [];
    if (!expanded.has(row.path)) {
      for (const key of keysToOpen(row)) {
        if (!expanded.has(key)) keys.push(key);
        expanded.add(key);
      }
      return {
        path: row.path,
        opened: true,
        keys: row.kind === "bucket" ? null : keys,
      };
    }
    const bucket = readBucketKey(row.path);
    const found = bucket ? resolvePath(value, bucket.container) : null;
    const holder = found?.found ? (found.value as object) : null;
    for (const key of [...expanded]) {
      const inside =
        bucket && holder
          ? isInBucket(holder, key, bucket)
          : readBucketKey(key)?.container === row.path;
      if (key === row.path || inside) {
        expanded.delete(key);
        keys.push(key);
      }
    }
    return {
      path: row.path,
      opened: false,
      keys: row.kind === "bucket" ? null : keys,
    };
  }

  // Rows are compared field by field: a step compares thousands of them twice, and writing them
  // out as text took most of this test's time. A value is held by reference, so it is the same one.
  const sameField = (field: string, a: unknown, b: unknown) =>
    Object.is(a, b) ||
    (field !== "value" &&
      typeof a === "object" &&
      typeof b === "object" &&
      JSON.stringify(a) === JSON.stringify(b));
  function sameRow(a: JsonRow, b: JsonRow) {
    const fields = Object.keys(b);
    return (
      Object.keys(a).length === fields.length &&
      fields.every(
        (field) =>
          Object.hasOwn(a, field) &&
          sameField(
            field,
            a[field as keyof JsonRow],
            b[field as keyof JsonRow],
          ),
      )
    );
  }
  // `checked` is a walk already held to the same `whole`: a row it shares is not compared again.
  function expectRows(
    actual: FlattenResult | null,
    whole: FlattenResult,
    checked: FlattenResult | null = null,
  ) {
    const rows = actual?.rows ?? [];
    const at = whole.rows.findIndex((row, i) => {
      const other = rows[i];
      if (other === undefined) return true;
      return other !== checked?.rows[i] && !sameRow(other, row);
    });
    // The first row that differs, shown whole; the line after fails even if it prints the same.
    if (at >= 0) expect(rows[at]).toEqual(whole.rows[at]);
    expect(at, "the first row that differs").toBe(-1);
    expect(rows.length).toBe(whole.rows.length);
    expect(actual?.limited).toBe(whole.limited);
  }

  const summary = (record: Record<string, unknown>) =>
    "id" in record
      ? { tags: [], name: String(record.id), args: null, text: null }
      : null;

  function opened(document: JsonDocument) {
    const { value, facts } = document;
    const { open } = expandLevels(value, {
      from: "$",
      depth: 3,
      expanded: none,
      facts,
      baseRows: flatten(value, { expanded: none, facts }).rows.length,
    });
    return new Set(open);
  }

  // Toggles rows picked by a fixed seed, now and then opens a row's levels instead, and holds
  // every walk to a whole walk of the same set: a toggle's walk of one row's subtree, spliced
  // into the rows before, and a container's rows kept from its closing for its opening again.
  function agrees(document: JsonDocument, steps: number) {
    const { value, facts } = document;
    const expanded = opened(document);
    const options = { expanded, facts, summary };
    const inputs = [value, facts, summary];
    let walked = rewalk(null, null, value, options, inputs);
    let seed = 7;
    const pick = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    let reused = 0;
    for (let step = 0; step < steps; step++) {
      const previous = walked.result;
      const all = previous.rows.filter(
        (row): row is JsonNodeRow | JsonBucketRow =>
          row.kind === "bucket" || (row.kind !== "comment" && row.expandable),
      );
      // Every other pick is a bucket or a top-level row, which a thousand records would bury,
      // and a row just closed is often opened again straight away.
      const shallow = all.filter(
        (row) => row.kind === "bucket" || row.depth < 1,
      );
      const closed = walked.closed?.path;
      const again = all.find((row) => row.path === closed);
      const row =
        again && step % 3 === 0
          ? again
          : ((step % 2 === 0 && shallow.length > 0 ? shallow : all)[
              pick(
                step % 2 === 0 && shallow.length > 0
                  ? shallow.length
                  : all.length,
              )
            ] as JsonNodeRow | JsonBucketRow);
      let toggled: Toggled | null;
      if (step % 7 === 6) {
        // Any other change to the set: the levels under a row.
        const { open } = expandLevels(value, {
          from: row.kind === "bucket" ? row.container : row.path,
          depth: 2,
          expanded,
          facts,
          baseRows: previous.rows.length,
        });
        for (const key of open) expanded.add(key);
        toggled = null;
      } else {
        toggled = toggle(value, expanded, row);
      }
      const at = previous.rows.indexOf(row);
      const whole = flatten(value, options);
      let next: FlattenResult | null = null;
      if (toggled !== null) {
        next = reflatten(value, previous, at, options);
        expectRows(next, whole);
        // What lies before the row is kept as it was, but for the row's own comments.
        const remade = previous.rows
          .slice(0, at)
          .filter(
            (kept, i) => kept.kind !== "comment" && next?.rows[i] !== kept,
          );
        expect(remade).toEqual([]);
      }
      const kept = walked.closed;
      walked = rewalk(walked, toggled, value, options, inputs);
      expectRows(walked.result, whole, next);
      if (kept && toggled?.opened && kept.path === toggled.path) {
        if (walked.result.rows.includes(kept.rows.at(-1) as JsonRow)) reused++;
      }
    }
    return reused;
  }

  it("walks again only the row that opened or closed, as a whole walk would", () => {
    const records = Array.from({ length: 1001 }, (_, i) =>
      i % 100 === 0 ? `{"id": ${i}, "tags": [{"b": [${i}]}]}` : `{"id": ${i}}`,
    ).join(",");
    const keyed = Array.from({ length: 1001 }, (_, i) => `"k${i}": ${i}`).join(
      ",",
    );
    const reused = agrees(
      doc(
        `// head\n{\n  // about meta\n  "meta": {"name": "x", "deep": {"k": [1, 2]}}, // after meta\n  "items": [${records}\n  // last\n  ],\n  "big": {${keyed}},\n  "after": [1, {"z": null}]\n  // end\n}`,
      ),
      60,
    );
    expect(reused).toBeGreaterThan(0);
  });

  it("walks a YAML document's aliases and comments as a whole walk would", () => {
    const result = readYaml(
      "# head\nbase: &b\n  x: 1\n  y: [1, 2] # ys\nuse: *b\nlist:\n  # first\n  - *b\n  - {z: [3, 4]}\n",
    );
    if (!result.ok) throw new Error(result.error.message);
    agrees(result.document, 40);
  });

  it("gives a container that opens again the rows its closing took out", () => {
    const value = {
      meta: { name: "events" },
      items: Array.from({ length: 2500 }, (_, i) => ({ id: i, ok: true })),
    };
    const expanded = opened({ value });
    const options = { expanded };
    const step = (last: Walked, path: string) =>
      rewalk(
        last,
        toggle(value, expanded, node(last.result.rows, path)),
        value,
        options,
        [value],
      );
    const before = rewalk(null, null, value, options, [value]);
    const at = before.result.rows.findIndex((row) => row.path === "$.items");
    // A container opening elsewhere in between keeps the closed one's rows.
    const metaShut = step(before, "$.meta");
    const bothShut = step(metaShut, "$.items");
    expect(paths(bothShut.result.rows)).toEqual(["$.meta", "$.items"]);
    const metaOpen = step(bothShut, "$.meta");
    const again = step(metaOpen, "$.items");
    expect(again.result).toEqual(before.result);
    const remade = again.result.rows
      .slice(at)
      .filter((row, i) => row !== before.result.rows[at + i]);
    expect(remade).toEqual([]);
    // Any other change to the set walks it again.
    const shutAgain = step(again, "$.items");
    expect(shutAgain.closed?.path).toBe("$.items");
    expanded.add("$.items[3]");
    expect(rewalk(shutAgain, null, value, options, [value]).closed).toBeNull();
  });

  it("leaves a search, and a walk past the row budget, to a whole walk", () => {
    const wide = Object.fromEntries(
      Array.from({ length: 900 }, (_, i) => [`k${i}`, i]),
    );
    const value = Array.from({ length: 25 }, () => ({ ...wide }));
    const expanded = new Set(Array.from({ length: 22 }, (_, i) => `$[${i}]`));
    const previous = flatten(value, { expanded });
    expect(previous.limited).toBe(false);
    const row = node(previous.rows, "$[22]");
    expanded.add(row.path);
    const at = previous.rows.indexOf(row);
    expect(reflatten(value, previous, at, { expanded })).toBeNull();
    expect(flatten(value, { expanded }).limited).toBe(true);
    expect(
      reflatten(value, previous, at, { expanded, visible: new Set() }),
    ).toBeNull();
  });
});

// This thread's CPU time, in ms: a loaded machine stretches the wall clock, not the work.
function cpuMs<T>(work: () => T): [T, number] {
  const start = process.threadCpuUsage();
  const result = work();
  const { user, system } = process.threadCpuUsage(start);
  return [result, (user + system) / 1000];
}

describe("searchPaths", () => {
  const value = {
    messages: [
      { role: "user", text: "hello" },
      { role: "bot", text: "bye" },
    ],
    meta: { owner: "claude-agent" },
  };

  it("keeps matches and their ancestors, and drops the rest", () => {
    const result = searchPaths(value, "bye");
    expect([...result.matched]).toEqual(["$.messages[1].text"]);
    const { rows } = flatten(value, {
      expanded: none,
      visible: result.visible,
    });
    expect(paths(rows)).toEqual([
      "$.messages",
      "$.messages[1]",
      "$.messages[1].text",
    ]);
  });

  it("keeps a matched container's whole subtree", () => {
    const result = searchPaths(value, "meta");
    const { rows } = flatten(value, {
      expanded: none,
      visible: result.visible,
    });
    expect(paths(rows)).toEqual(["$.meta", "$.meta.owner"]);
  });

  it("reads comments, and shows the line that matched", () => {
    const document = doc('{"a": 1, // keep me\n// find me\n"b": 2, "c": 3}');
    const result = searchPaths(document.value, "find", {
      facts: document.facts,
    });
    const { rows } = flatten(document.value, {
      expanded: none,
      visible: result.visible,
      facts: document.facts,
    });
    expect(paths(rows)).toEqual(["$.b#c0", "$.b"]);
    const trailing = searchPaths(document.value, "keep", {
      facts: document.facts,
    });
    expect(trailing.visible.has("$.a")).toBe(true);
    expect(trailing.matched.has("$.a#t")).toBe(true);
  });

  it("stops at its budget", () => {
    const big = Array.from({ length: 50 }, () => 0);
    expect(searchPaths(big, "x", { budget: 10 }).limited).toBe(true);
    expect(searchPaths(big, "x").limited).toBe(false);
    expect(SEARCH_BUDGET).toBeGreaterThan(ROW_BUDGET);
  });

  it("still lists what it found, and the way to it, when the budget stops it", () => {
    const list = {
      groups: [
        { name: "a", items: ["retry", "ok", "retry", "ok", "ok", "ok"] },
        { name: "b", items: ["retry"] },
      ],
    };
    const result = searchPaths(list, "retry", { budget: 8 });
    expect(result.limited).toBe(true);
    expect([...result.matched]).toEqual([
      "$.groups[0].items[0]",
      "$.groups[0].items[2]",
    ]);
    for (const path of ["$", "$.groups", "$.groups[0]", "$.groups[0].items"]) {
      expect(result.visible.has(path)).toBe(true);
    }
    const { rows } = flatten(list, {
      expanded: none,
      visible: result.visible,
      shown: result.shown,
    });
    expect(paths(rows)).toEqual([
      "$.groups",
      "$.groups[0]",
      "$.groups[0].items",
      "$.groups[0].items[0]",
      "$.groups[0].items[2]",
    ]);
  });

  it("lists, in a bucketed container, only the buckets with something to show", () => {
    const list = Array.from({ length: 5000 }, (_, i) =>
      i === 1500 || i === 4100 || i === 4200 ? "needle" : "hay",
    );
    const result = searchPaths(list, "needle");
    expect(result.shown.get("$")).toEqual([1500, 4100, 4200]);
    const { rows } = flatten(list, {
      expanded: none,
      visible: result.visible,
      shown: result.shown,
    });
    expect(paths(rows)).toEqual([
      "$#b1000-1999",
      "$[1500]",
      "$#b4000-4999",
      "$[4100]",
      "$[4200]",
    ]);
    // A row's count is the data's, not the filter's.
    expect(bucket(rows, "$#b4000-4999")).toMatchObject({
      expanded: true,
      setSize: 5,
      posInSet: 5,
    });
    expect(node(rows, "$[4200]")).toMatchObject({
      setSize: 1000,
      posInSet: 201,
    });
    // The same rows come out without the table, the slow way.
    expect(
      paths(flatten(list, { expanded: none, visible: result.visible }).rows),
    ).toEqual(paths(rows));
  });
});

describe("paths", () => {
  it("names ancestors without being fooled by quoted keys", () => {
    const path = childPath(childPath("$", 'a.b["c"', null), "d", null);
    expect(path).toBe('$["a.b[\\"c\\""].d');
    expect(ancestorsOf(path)).toEqual(["$", '$["a.b[\\"c\\""]']);
    expect(ancestorsOf("$.list[3].x")).toEqual(["$", "$.list", "$.list[3]"]);
  });

  it("reads a path back into its segments and resolves it", () => {
    expect(pathSegments('$.a[2]["b c"]')).toEqual(["a", 2, "b c"]);
    const value = { a: [0, 1, { "b c": "x" }] };
    expect(resolvePath(value, '$.a[2]["b c"]')).toMatchObject({
      found: true,
      value: "x",
      key: "b c",
    });
    expect(resolvePath(value, "$.a[9]").found).toBe(false);
    expect(resolvePath(value, "$.nope").found).toBe(false);
  });
});

describe("expandLevels", () => {
  const value = { a: { b: { c: [1] } }, d: [1, [2]], e: {} };
  const levels = (depth: number, from = "$", expanded = none) =>
    expandLevels(value, { from, depth, expanded, baseRows: 0 });

  it("opens levels breadth first, the root the first", () => {
    expect(levels(1)).toEqual({ open: ["$"], limited: false });
    expect(levels(2).open).toEqual(["$", "$.a", "$.d"]);
    expect(levels(3).open).toEqual(["$", "$.a", "$.d", "$.a.b", "$.d[1]"]);
    expect(levels(Infinity).open).toEqual([
      "$",
      "$.a",
      "$.d",
      "$.a.b",
      "$.d[1]",
      "$.a.b.c",
    ]);
    expect(levels(0).open).toEqual(["$"]);
    expect(levels(Number.NaN).open).toEqual(["$"]);
    expect(levels(Infinity, "$.a").open).toEqual(["$.a", "$.a.b", "$.a.b.c"]);
  });

  it("leaves a level closed whole when it would pass the budget", () => {
    const wide = {
      list: Array.from({ length: 10 }, () => ({ x: 1, y: 2, z: 3 })),
    };
    const run = (budget: number) =>
      expandLevels(wide, {
        from: "$",
        depth: Infinity,
        expanded: none,
        baseRows: 1,
        budget,
      });
    // The root's one row, then 10 items, then 30 fields.
    expect(run(100)).toEqual({
      open: ["$", "$.list", ...wide.list.map((_, i) => `$.list[${i}]`)],
      limited: false,
    });
    expect(run(30)).toEqual({ open: ["$", "$.list"], limited: true });
  });

  it("opens a container's first bucket with it, and counts no bucket as a level", () => {
    const big = Array.from({ length: 100000 }, (_, i) => ({ id: i, tags: [] }));
    const { open, limited } = expandLevels(big, {
      from: "$",
      depth: 2,
      expanded: none,
      baseRows: 100,
    });
    expect(limited).toBe(false);
    expect(open.slice(0, 3)).toEqual(["$", "$#b0-999", "$[0]"]);
    expect(open).toHaveLength(2 + BUCKET_SIZE);
    expect(open.at(-1)).toBe("$[999]");
  });

  it("adds to what is open, into the buckets the user opened but no other", () => {
    const big = {
      list: Array.from({ length: 3000 }, (_, i) => ({ id: i })),
    };
    const expanded = new Set(["$", "$.list", "$.list#b2000-2999"]);
    const { open } = expandLevels(big, {
      from: "$",
      depth: Infinity,
      expanded,
      baseRows: 1004,
    });
    expect(open).toHaveLength(1000);
    expect(open[0]).toBe("$.list[2000]");
    expect(open).not.toContain("$.list#b0-999");
    expect(
      expandLevels(big, {
        from: "$.list#b1000-1999",
        depth: Infinity,
        expanded,
        baseRows: 1004,
      }).open.slice(0, 2),
    ).toEqual(["$.list#b1000-1999", "$.list[1000]"]);
  });

  it("counts only the first bucket's rows for the hidden root, whose buckets show already", () => {
    const big = Array.from({ length: 30000 }, () => 0);
    expect(
      expandLevels(big, {
        from: "$",
        depth: 1,
        expanded: none,
        baseRows: 30,
        budget: 1031,
      }),
    ).toEqual({ open: ["$", "$#b0-999"], limited: false });
  });
});

describe("YAML", () => {
  function yaml(text: string): JsonDocument {
    const result = readYaml(text);
    if (!result.ok) throw new Error(result.error.message);
    return result.document;
  }
  const recursive = yaml("a: &x [1, *x]\nb: *x\n");

  it("draws a recursive alias as a leaf in every walk", () => {
    const { value, facts } = recursive;
    const { rows } = flatten(value, {
      expanded: new Set(["$.a", "$.b"]),
      facts,
    });
    expect(paths(rows)).toEqual([
      "$.a",
      "$.a[0]",
      "$.a[1]",
      "$.b",
      "$.b[0]",
      "$.b[1]",
    ]);
    expect(node(rows, "$.a[1]")).toMatchObject({
      expandable: false,
      mark: "*x",
      anchorPath: "$.a",
    });
    expect(node(rows, "$.b").expandable).toBe(true);

    expect(
      expandLevels(value, {
        from: "$",
        depth: Infinity,
        expanded: none,
        facts,
        baseRows: 0,
      }).open,
    ).toEqual(["$", "$.a", "$.b"]);

    const search = searchPaths(value, "1", { facts });
    expect(search.limited).toBe(false);
    expect([...search.matched].sort()).toEqual(
      ["$.a[0]", "$.a[1]", "$.b[0]", "$.b[1]"].sort(),
    );
  });

  it("writes each row's marks as YAML does", () => {
    const { value, facts } = yaml(
      "base: &defaults\n  k: v\nsum: &s !!binary aGk=\nthing: !thing x\nuse: *defaults\nplain: 1\n",
    );
    const { rows } = flatten(value, { expanded: none, facts });
    const mark = (path: string) => node(rows, path).mark;
    expect(mark("$.base")).toBe("&defaults");
    expect(mark("$.sum")).toBe("&s !!binary");
    expect(mark("$.thing")).toBe("!thing");
    expect(mark("$.use")).toBe("*defaults");
    expect(mark("$.plain")).toBeNull();
    expect(node(rows, "$.use").anchorPath).toBe("$.base");
    expect(node(rows, "$.base").anchorPath).toBeNull();
  });

  it("finds a mark as it finds a literal, on a container too", () => {
    const { value, facts } = yaml(
      "defaults: &defaults\n  k: v\nbuild:\n  <<: *defaults\nother: 1\n",
    );
    const { matched } = searchPaths(value, "defaults", { facts });
    expect(matched.has("$.defaults")).toBe(true);
    expect(matched.has('$.build["<<"]')).toBe(true);
    expect(matched.has("$.other")).toBe(false);
  });
});
