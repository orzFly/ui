// Ported from PicoTera (BSD-3-Clause); see NOTICE.
/**
 * The tree model behind `JsonView`.
 *
 * The view never renders a component tree: it flattens the *currently visible* nodes into one
 * array and hands that to a virtualizer, so the work is bounded by the number of expanded nodes
 * and the rows on screen, never by the payload size. A collapsed container costs exactly one row
 * no matter how large its subtree is, and a string's preview is escaped from a bounded slice
 * rather than the whole value, so a multi-megabyte string never gets stringified to fill one row.
 */

import { ROOT_KEY } from "./parse.ts";
import type { JsonDocument, JsonSummary, NodeFacts } from "./types.ts";

export type JsonKind =
  | "object"
  | "array"
  | "string"
  | "number"
  | "boolean"
  | "null";

/** A row for a node. `path` doubles as the identity key. */
export interface JsonNodeRow {
  kind: JsonKind;
  /** Stable display path, e.g. `$.messages[0].role`. Also the virtualizer key. */
  path: string;
  key: string | null;
  /** 0-based array index, `null` for object members and the root. */
  index: number | null;
  depth: number;
  /** The raw value, held by reference, never a copy. */
  value: unknown;
  /** Object/array member count; string length for strings; 0 otherwise. */
  size: number;
  /** One-line preview: escaped string body (truncated), primitive text, or a container placeholder. */
  preview: string;
  /** True when `preview` was cut short by the preview limit. */
  truncated: boolean;
  /** Set on a collapsed, non-empty object when a summary function finds something to say. */
  summary: JsonSummary | null;
  expandable: boolean;
  expanded: boolean;
  /** A comment after the value on the member's line, in one line. */
  trailing: string | null;
  /** YAML's marks before the value, as written: `&defaults`, `&defaults !!binary`, `*defaults`. */
  mark: string | null;
  /** An alias's anchor's path, for Go to anchor. */
  anchorPath: string | null;
  /** Siblings under the row's parent row, a container or a bucket, and the row's place among them. */
  setSize: number;
  posInSet: number;
  /** The member's comments in one line, read out as the row's description. */
  note: string | null;
}

/**
 * A run of a large container's members, shown as one row in their place, as a browser's
 * developer tools group a long array. It is the view's structure, not data: its key never enters
 * a path, and the paths of the members it holds are their own.
 */
export interface JsonBucketRow {
  kind: "bucket";
  /** `<container path>#b<from>-<to>`: the row's identity and its key in the expanded set. */
  path: string;
  container: string;
  /** The members' positions in the container, both ends included. */
  from: number;
  to: number;
  /** The paths of its first and last member. */
  first: string;
  last: string;
  /** In an object, its first and last member's keys, uncut. */
  keys: [string, string] | null;
  /** `[1000 … 1999]`, or the first and last keys, each cut short. */
  label: string;
  depth: number;
  expanded: boolean;
  setSize: number;
  posInSet: number;
}

/** One source line of a comment, on a row of its own. */
export interface JsonCommentRow {
  kind: "comment";
  /** `<member path>#c<n>`. */
  path: string;
  /** The path of the member the comment belongs to: before it, or, in a container, after its last child. */
  member: string;
  depth: number;
  text: string;
  /**
   * Its member's row reads it out as its description. The hidden root has no row, so its
   * comments stay rows a screen reader reaches.
   */
  described: boolean;
}

export type JsonRow = JsonNodeRow | JsonBucketRow | JsonCommentRow;

type Facts = JsonDocument["facts"];

const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Characters shown before a string preview is cut. */
export const PREVIEW_LIMIT = 160;

/**
 * The cut in soft-wrap mode: a wrapped row has room for more than one line, but still stays a few
 * lines tall rather than a screenful.
 */
export const WRAP_PREVIEW_LIMIT = 1000;

/** Rows the walk will produce before it gives up, so a pathological payload cannot freeze the tab. */
export const ROW_BUDGET = 20000;

/** Nodes `searchPaths` will visit before giving up. */
export const SEARCH_BUDGET = 300000;

/**
 * A container with more members than this shows them in buckets, and no level holds more
 * buckets than this. Windowing makes a bucket of a thousand rows cost what one of a hundred does,
 * so a hundred thousand items take one level of buckets rather than the developer tools' two.
 */
export const BUCKET_SIZE = 1000;

/** Characters of a key an object's bucket label shows. */
const BUCKET_KEY_LIMIT = 24;

const KEYS = new WeakMap<object, string[]>();

/**
 * An object's keys, read once: a bucket names its first and last key and takes members by
 * position, and a collapsed row's size is read on every walk.
 */
export function keysOf(record: object): string[] {
  let keys = KEYS.get(record);
  if (!keys) {
    keys = Object.keys(record);
    KEYS.set(record, keys);
  }
  return keys;
}

const POSITIONS = new WeakMap<object, Map<string, number>>();

/** A member's place in its container, or -1. */
export function positionOf(container: object, key: string | number): number {
  if (Array.isArray(container)) {
    return typeof key === "number" && key < container.length ? key : -1;
  }
  if (typeof key !== "string") return -1;
  const keys = keysOf(container);
  if (keys.length <= BUCKET_SIZE) return keys.indexOf(key);
  // Only a bucketed object gets a table, built on the first look-up.
  let table = POSITIONS.get(container);
  if (!table) {
    table = new Map();
    for (let i = 0; i < keys.length; i++) table.set(keys[i] as string, i);
    POSITIONS.set(container, table);
  }
  return table.get(key) ?? -1;
}

/** The members a bucket of `count` holds: the least power of 1000 that leaves at most 1000 buckets. */
export function bucketSpan(count: number): number {
  let span = BUCKET_SIZE;
  while (Math.ceil(count / span) > BUCKET_SIZE) span *= BUCKET_SIZE;
  return span;
}

/** The buckets a run of members splits into, `[from, to]` each; none when it is listed as it is. */
export function bucketsOf(from: number, to: number): [number, number][] {
  const count = to - from + 1;
  if (count <= BUCKET_SIZE) return [];
  const span = bucketSpan(count);
  const out: [number, number][] = [];
  for (let start = from; start <= to; start += span) {
    out.push([start, Math.min(to, start + span - 1)]);
  }
  return out;
}

export const bucketKey = (container: string, from: number, to: number) =>
  `${container}#b${from}-${to}`;

// A path ends in an identifier, a `]` or `$`, so only a bucket's key ends this way.
const BUCKET_KEY_RE = /#b(\d+)-(\d+)$/;

export interface BucketRef {
  container: string;
  from: number;
  to: number;
}

/** A bucket's container and range, read back from its key; `null` for any other key. */
export function readBucketKey(key: string): BucketRef | null {
  const match = BUCKET_KEY_RE.exec(key);
  if (!match) return null;
  return {
    container: key.slice(0, match.index),
    from: Number(match[1]),
    to: Number(match[2]),
  };
}

export const isBucketKey = (key: string) => BUCKET_KEY_RE.test(key);

/** The bucket keys that open with a run of members: its first bucket, that one's first, and on to the members. */
export function firstChain(
  container: string,
  from: number,
  to: number,
): string[] {
  const out: string[] = [];
  let buckets = bucketsOf(from, to);
  while (buckets.length > 0) {
    const [a, b] = buckets[0] as [number, number];
    out.push(bucketKey(container, a, b));
    buckets = bucketsOf(a, b);
  }
  return out;
}

/** The bucket keys, outermost first, that a member at `position` sits in. */
export function chainAt(
  container: string,
  count: number,
  position: number,
): string[] {
  const out: string[] = [];
  let from = 0;
  let to = count - 1;
  while (to - from + 1 > BUCKET_SIZE) {
    const span = bucketSpan(to - from + 1);
    const start = from + Math.floor((position - from) / span) * span;
    from = start;
    to = Math.min(to, start + span - 1);
    out.push(bucketKey(container, from, to));
  }
  return out;
}

/** What opening a container's row or a bucket's row adds to the expanded set. */
export function keysToOpen(row: JsonNodeRow | JsonBucketRow): string[] {
  if (row.kind === "bucket") {
    return [row.path, ...firstChain(row.container, row.from, row.to)];
  }
  return [row.path, ...firstChain(row.path, 0, row.size - 1)];
}

/**
 * The keys that put `path` on a row: each container on the way and, in a bucketed one, the
 * buckets the next step sits in.
 */
export function revealKeys(value: unknown, path: string): string[] {
  const segments = pathSegments(path);
  if (!segments) return [];
  const out: string[] = [];
  let node = value;
  let at = "$";
  for (const segment of segments) {
    if (node === null || typeof node !== "object") break;
    out.push(at);
    const size = Array.isArray(node) ? node.length : keysOf(node).length;
    if (size > BUCKET_SIZE) {
      const position = positionOf(node, segment);
      if (position >= 0) out.push(...chainAt(at, size, position));
    }
    at =
      typeof segment === "number"
        ? childPath(at, String(segment), segment)
        : childPath(at, segment, null);
    node = (node as Record<string | number, unknown>)[segment];
  }
  return out;
}

/** Whether `path` lies strictly under `ancestor`, a node's path or a bucket's key. */
export function isInside(path: string, ancestor: string): boolean {
  if (path.length <= ancestor.length || !path.startsWith(ancestor)) {
    return false;
  }
  const next = path[ancestor.length];
  return next === "." || next === "[" || next === "#";
}

/**
 * The place, in `holder` at `container`, of the member that `path` is or lies under; -1 when it
 * lies under no member of it.
 */
export function memberPositionOf(
  holder: object,
  container: string,
  path: string,
): number {
  if (!isInside(path, container) || path[container.length] === "#") return -1;
  const chain = [...ancestorsOf(path), path];
  const child = chain[chain.indexOf(container) + 1];
  if (child === undefined) return -1;
  const segment = pathSegments(child)?.at(-1);
  return segment === undefined ? -1 : positionOf(holder, segment);
}

/**
 * Whether an expanded key lies inside a bucket: a bucket within it, or a member it holds, or
 * anything under one.
 */
export function isInBucket(
  holder: object,
  key: string,
  bucket: BucketRef,
): boolean {
  const inner = readBucketKey(key);
  if (inner && inner.container === bucket.container) {
    return (
      inner.from >= bucket.from &&
      inner.to <= bucket.to &&
      (inner.from !== bucket.from || inner.to !== bucket.to)
    );
  }
  const position = memberPositionOf(
    holder,
    bucket.container,
    inner ? inner.container : key,
  );
  return position >= bucket.from && position <= bucket.to;
}

export function kindOf(value: unknown): JsonKind {
  if (value === null || value === undefined) return "null";
  if (Array.isArray(value)) return "array";
  switch (typeof value) {
    case "object":
      return "object";
    case "number":
    case "bigint":
      return "number";
    case "boolean":
      return "boolean";
    default:
      return "string";
  }
}

export function isContainer(kind: JsonKind | "comment"): boolean {
  return kind === "object" || kind === "array";
}

/**
 * `$.a.b`, `$["odd key"]`, `$.list[3]`: a JS/JSONPath-flavoured accessor. A key that is not a
 * plain identifier is bracket-quoted, so a key holding brackets, dots or quotes can never be
 * confused with an index. Every child path extends its parent string, which is what makes the
 * ancestor scan in `ancestorsOf` sound.
 */
export function childPath(
  parent: string,
  key: string,
  index: number | null,
): string {
  if (index !== null) return `${parent}[${index}]`;
  if (IDENT_RE.test(key)) return `${parent}.${key}`;
  return `${parent}[${JSON.stringify(key)}]`;
}

/** Member count, computed without materialising children. */
function sizeOf(value: unknown, kind: JsonKind): number {
  if (kind === "array") return (value as unknown[]).length;
  if (kind === "object") return keysOf(value as object).length;
  if (kind === "string") return (value as string).length;
  return 0;
}

/** Cut to `limit` UTF-16 units without splitting a surrogate pair. */
export function cutText(text: string, limit: number): string {
  let chunk = text.slice(0, limit);
  const last = chunk.charCodeAt(chunk.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) chunk = chunk.slice(0, -1);
  return chunk;
}

/**
 * Escape a bounded slice instead of the whole value: `JSON.stringify` over a multi-megabyte
 * string, just to show 160 characters of it, is the most expensive thing a naive viewer does.
 */
function stringPreview(
  text: string,
  limit: number,
): { preview: string; truncated: boolean } {
  if (text.length <= limit) {
    return { preview: JSON.stringify(text), truncated: false };
  }
  const chunk = cutText(text, limit);
  return { preview: `${JSON.stringify(chunk).slice(1, -1)}…`, truncated: true };
}

function literalPreview(
  literal: string,
  limit: number,
): { preview: string; truncated: boolean } {
  if (literal.length <= limit) return { preview: literal, truncated: false };
  return { preview: `${cutText(literal, limit)}…`, truncated: true };
}

function previewOf(
  kind: JsonKind,
  value: unknown,
  size: number,
  limit: number,
  items: (n: number) => string,
  literal: string | undefined,
): { preview: string; truncated: boolean } {
  switch (kind) {
    case "object":
    case "array":
      if (size === 0)
        return { preview: kind === "array" ? "[]" : "{}", truncated: false };
      // An array's length says something about the data; an object's key count mostly
      // doesn't, and the keys show up as soon as it is expanded.
      return {
        preview: kind === "array" ? items(size) : "{…}",
        truncated: false,
      };
    case "null":
      return { preview: literal ?? "null", truncated: false };
    case "string":
      if (literal !== undefined) return literalPreview(literal, limit);
      return size === 0
        ? { preview: '""', truncated: false }
        : stringPreview(value as string, limit);
    default:
      return { preview: literal ?? String(value), truncated: false };
  }
}

/** A comment's text as rows: one per source line, indentation trimmed. */
export function commentLines(text: string): string[] {
  return text.split(/\r\n|[\n\r\u2028\u2029]/).map((line) => line.trim());
}

/** The anchor and tag a member is written with, or the alias it is. */
export function markOf(facts: NodeFacts | undefined): string | null {
  if (!facts) return null;
  if (facts.alias) return `*${facts.alias.name}`;
  const parts: string[] = [];
  if (facts.anchor !== undefined) parts.push(`&${facts.anchor}`);
  if (facts.tag !== undefined) parts.push(facts.tag);
  return parts.length > 0 ? parts.join(" ") : null;
}

/** An alias inside the node it names: its value holds itself, so no walk goes into it. */
export const isRecursive = (facts: NodeFacts | undefined) =>
  facts?.alias?.recursive === true;

/** A trailing comment drawn on its member's row, its lines run together. */
function oneLine(text: string): string {
  return text.replace(/\s*(?:\r\n|[\n\r\u2028\u2029])\s*/g, " ");
}

const NO_COMMENTS: { leading: string[]; dangling: string[] } = Object.freeze({
  leading: Object.freeze([]) as unknown as string[],
  dangling: Object.freeze([]) as unknown as string[],
});

/** The lines of a member's leading comments, and of a container's dangling ones. */
function commentRowsOf(facts: NodeFacts | undefined): {
  leading: string[];
  dangling: string[];
} {
  // Most members have none: the walk asks for every row it makes.
  if (!facts?.leading && !facts?.dangling) return NO_COMMENTS;
  const leading: string[] = [];
  const dangling: string[] = [];
  for (const comment of facts?.leading ?? [])
    leading.push(...commentLines(comment.text));
  for (const comment of facts?.dangling ?? [])
    dangling.push(...commentLines(comment.text));
  return { leading, dangling };
}

/**
 * What a row reads out besides its name: the member's leading and trailing comments and, on a
 * container, the ones after its last child, run together, since its comment rows are hidden from
 * a screen reader.
 */
function noteOf(facts: NodeFacts | undefined): string | null {
  if (!facts) return null;
  const lines: string[] = [];
  const add = (text: string) => {
    for (const line of commentLines(text)) if (line !== "") lines.push(line);
  };
  for (const comment of facts.leading ?? []) add(comment.text);
  if (facts.trailing) add(facts.trailing.text);
  for (const comment of facts.dangling ?? []) add(comment.text);
  return lines.length > 0 ? lines.join(" ") : null;
}

const commentKey = (member: string, n: number) => `${member}#c${n}`;

/** A key in a bucket's label, cut short. */
/** A key as a bucket's range names it, cut short. */
export const labelKey = (key: string) =>
  key.length > BUCKET_KEY_LIMIT ? `${cutText(key, BUCKET_KEY_LIMIT)}…` : key;

const memberPath = (
  container: string,
  keys: readonly string[] | null,
  position: number,
) =>
  keys === null
    ? `${container}[${position}]`
    : childPath(container, keys[position] as string, null);

/** The first index in a sorted list at or past `value`. */
function lowerBound(list: readonly number[], value: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((list[mid] as number) < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const NO_ITEMS = (n: number) => `[${n} items]`;

export interface FlattenResult {
  rows: JsonRow[];
  /** The walk hit `ROW_BUDGET`; the list is a prefix of the real one. */
  limited: boolean;
}

export interface FlattenOptions {
  expanded: ReadonlySet<string>;
  /**
   * When set (search mode), only these paths are listed, and every container on the way to a
   * match renders expanded regardless of `expanded`.
   */
  visible?: ReadonlySet<string> | null;
  /**
   * In search mode, `SearchResult.shown`: which members of each container are listed, so a
   * bucketed container is never scanned member by member.
   */
  shown?: ReadonlyMap<string, readonly number[]> | null;
  /** Characters of a string shown before its preview is cut. */
  previewLimit?: number;
  facts?: Facts;
  summary?: ((record: Record<string, unknown>) => JsonSummary | null) | null;
  /** A collapsed array's placeholder, given its length. */
  items?: (n: number) => string;
}

const NONE: readonly number[] = [];

interface NodeFrame {
  type: "node";
  key: string | null;
  index: number | null;
  depth: number;
  path: string;
  value: unknown;
  kind: JsonKind;
  facts: NodeFacts | undefined;
  setSize: number;
  posInSet: number;
}

interface BucketFrame {
  type: "bucket";
  container: string;
  holder: object;
  keys: readonly string[] | null;
  from: number;
  to: number;
  depth: number;
  setSize: number;
  posInSet: number;
  /** In search mode, the positions listed in it; `null` lists them all. */
  positions: readonly number[] | null;
}

type Frame =
  | NodeFrame
  | BucketFrame
  | {
      type: "dangling";
      lines: string[];
      from: number;
      depth: number;
      path: string;
    };

/**
 * Walk the value depth-first, emitting a row per visible node, per bucket of a large container's
 * members, and per line of each visible comment.
 *
 * Iterative rather than recursive: JSON nested a few thousand levels deep is a legal payload,
 * and a recursive walk would blow the call stack on it. A container of more than `BUCKET_SIZE`
 * members pushes its buckets, never its members, and only an open bucket pushes what it holds,
 * so the walk costs what is open, however large the containers are.
 */
export function flatten(
  value: unknown,
  options: FlattenOptions,
): FlattenResult {
  const rootKind = kindOf(value);
  return walk(
    value,
    options,
    {
      type: "node",
      key: null,
      index: null,
      depth: isRootHidden(value) ? -1 : 0,
      path: "$",
      value,
      kind: rootKind,
      facts: options.facts?.(null, ROOT_KEY),
      setSize: 1,
      posInSet: 1,
    },
    ROW_BUDGET,
  );
}

/**
 * A non-empty root container gets no row of its own: it is always open, so a row for it would
 * only add a blank first line and a level of indentation. Its members start at depth 0. A scalar
 * or empty root still shows as one row.
 */
function isRootHidden(value: unknown): boolean {
  const kind = kindOf(value);
  return isContainer(kind) && sizeOf(value, kind) > 0;
}

/**
 * The rows after one row opened or closed, from the rows before: only what the row shows and
 * holds is walked again, and every other row is the same object as before. `at` is the row's
 * place in `previous`, whose walk had the same options but for that row's state in `expanded`.
 * `null` where a whole walk is needed instead: under a search, or over the row budget.
 */
export function reflatten(
  value: unknown,
  previous: FlattenResult,
  at: number,
  options: FlattenOptions,
): FlattenResult | null {
  if (previous.limited || options.visible) return null;
  const rows = previous.rows;
  const row = rows[at];
  if (row === undefined || row.kind === "comment") return null;
  let first: Frame;
  if (row.kind === "bucket") {
    const found = resolvePath(value, row.container);
    if (!found.found || found.value === null || typeof found.value !== "object")
      return null;
    const holder = found.value;
    first = {
      type: "bucket",
      container: row.container,
      holder,
      keys: Array.isArray(holder) ? null : keysOf(holder),
      from: row.from,
      to: row.to,
      depth: row.depth,
      setSize: row.setSize,
      posInSet: row.posInSet,
      positions: null,
    };
  } else {
    const found = resolvePath(value, row.path);
    if (!found.found) return null;
    first = {
      type: "node",
      key: row.key,
      index: row.index,
      depth: row.depth,
      path: row.path,
      value: found.value,
      kind: row.kind,
      facts: options.facts?.(found.parent, found.key),
      setSize: row.setSize,
      posInSet: row.posInSet,
    };
  }
  const [start, end] = rowSpan(rows, at);
  const kept = start + rows.length - end;
  const walked = walk(value, options, first, ROW_BUDGET - kept);
  if (walked.limited) return null;
  return {
    rows: rows.slice(0, start).concat(walked.rows, rows.slice(end)),
    limited: false,
  };
}

/** One row opening or closing, as a view's toggle changes the open set. */
export interface Toggled {
  path: string;
  opened: boolean;
  /**
   * The keys the toggle added to the set or took out of it; `null` for a bucket, whose closing
   * forgets what was open inside it.
   */
  keys: string[] | null;
}

/** A walk, what it was walked with besides the open set, and the rows a closing took out. */
export interface Walked {
  result: FlattenResult;
  inputs: readonly unknown[];
  closed: { path: string; rows: JsonRow[]; keys: string[] } | null;
}

const sameKeys = (a: readonly string[], b: readonly string[]) => {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((key) => set.has(key));
};

/**
 * The rows after the open set changed since `last`, walked with `options`; `inputs` are what
 * else the walk depends on, so a change in any of them walks the whole value. When the change
 * is one row's toggle, only that row is walked again (`reflatten`), and a container that opens
 * again with the keys its closing took out gets back the very rows that closing took out.
 */
export function rewalk(
  last: Walked | null,
  toggled: Toggled | null,
  value: unknown,
  options: FlattenOptions,
  inputs: readonly unknown[],
): Walked {
  const whole = (): Walked => ({
    result: flatten(value, options),
    inputs,
    closed: null,
  });
  if (
    last === null ||
    toggled === null ||
    last.result.limited ||
    inputs.length !== last.inputs.length ||
    !inputs.every((input, i) => Object.is(input, last.inputs[i]))
  ) {
    return whole();
  }
  const rows = last.result.rows;
  const at = rows.findIndex((row) => row.path === toggled.path);
  if (at < 0) return whole();
  const [start, end] = rowSpan(rows, at);
  const kept = last.closed;
  if (
    toggled.opened &&
    toggled.keys !== null &&
    kept?.path === toggled.path &&
    sameKeys(kept.keys, toggled.keys) &&
    rows.length - (end - start) + kept.rows.length < ROW_BUDGET
  ) {
    return {
      result: {
        rows: rows.slice(0, start).concat(kept.rows, rows.slice(end)),
        limited: false,
      },
      inputs,
      closed: null,
    };
  }
  const result = reflatten(value, last.result, at, options);
  if (result === null) return whole();
  let closed: Walked["closed"] = null;
  if (toggled.keys !== null && !toggled.opened) {
    closed = {
      path: toggled.path,
      rows: rows.slice(start, end),
      keys: toggled.keys,
    };
  } else if (toggled.keys !== null && kept?.path !== toggled.path) {
    // Another container opening leaves what was open inside a closed one alone.
    closed = kept;
  }
  return { result, inputs, closed };
}

/**
 * The rows a row stands for, `[start, end)`: its leading comments, rows of their own before it,
 * the row, and what it holds after it, deeper, its dangling comments included.
 */
function rowSpan(rows: readonly JsonRow[], at: number): [number, number] {
  const row = rows[at] as JsonRow;
  let start = at;
  while (start > 0) {
    const before = rows[start - 1] as JsonRow;
    if (before.kind !== "comment" || before.member !== row.path) break;
    start--;
  }
  let end = at + 1;
  while (end < rows.length && (rows[end] as JsonRow).depth > row.depth) end++;
  return [start, end];
}

/** The walk behind `flatten` and `reflatten`, from `first`, stopping at `budget` rows. */
function walk(
  value: unknown,
  options: FlattenOptions,
  first: Frame,
  budget: number,
): FlattenResult {
  const {
    expanded,
    visible = null,
    shown = null,
    previewLimit = PREVIEW_LIMIT,
    facts,
    summary,
    items = NO_ITEMS,
  } = options;
  const searchMode = visible !== null;

  const rows: JsonRow[] = [];
  let limited = false;

  const rootHidden = isRootHidden(value);
  const stack: Frame[] = [first];

  const push = (row: JsonRow) => {
    rows.push(row);
    if (rows.length >= budget) limited = true;
    return limited;
  };

  const pushComments = (
    lines: string[],
    from: number,
    member: string,
    depth: number,
  ) => {
    const described = member !== "$" || !rootHidden;
    for (let i = 0; i < lines.length; i++) {
      const path = commentKey(member, from + i);
      if (searchMode && !visible.has(path)) continue;
      if (
        push({
          kind: "comment",
          path,
          member,
          depth,
          text: lines[i] as string,
          described,
        })
      ) {
        return true;
      }
    }
    return false;
  };

  const memberFrame = (
    container: string,
    holder: object,
    keys: readonly string[] | null,
    position: number,
    depth: number,
    setSize: number,
    posInSet: number,
  ): NodeFrame => {
    const key = keys === null ? position : (keys[position] as string);
    const item = (holder as Record<string | number, unknown>)[key];
    return {
      type: "node",
      key: String(key),
      index: keys === null ? position : null,
      depth,
      path: memberPath(container, keys, position),
      value: item,
      kind: kindOf(item),
      facts: facts?.(holder, key),
      setSize,
      posInSet,
    };
  };

  /**
   * Pushes what a run of a container's members shows as, last first: its buckets when it has more
   * than `BUCKET_SIZE`, otherwise the members. In search mode only buckets holding a listed
   * member are pushed, and in them only the listed members; a run without `positions` is
   * filtered as each frame pops.
   */
  const pushRun = (
    container: string,
    holder: object,
    keys: readonly string[] | null,
    from: number,
    to: number,
    depth: number,
    positions: readonly number[] | null,
  ) => {
    const buckets = bucketsOf(from, to);
    if (buckets.length > 0) {
      for (let j = buckets.length - 1; j >= 0; j--) {
        const [a, b] = buckets[j] as [number, number];
        let inside: readonly number[] | null = null;
        if (positions !== null) {
          const lo = lowerBound(positions, a);
          const hi = lowerBound(positions, b + 1);
          if (lo === hi) continue;
          inside = positions.slice(lo, hi);
        }
        stack.push({
          type: "bucket",
          container,
          holder,
          keys,
          from: a,
          to: b,
          depth,
          setSize: buckets.length,
          posInSet: j + 1,
          positions: inside,
        });
      }
      return;
    }
    const setSize = to - from + 1;
    if (positions !== null) {
      for (let j = positions.length - 1; j >= 0; j--) {
        const i = positions[j] as number;
        stack.push(
          memberFrame(container, holder, keys, i, depth, setSize, i - from + 1),
        );
      }
      return;
    }
    for (let i = to; i >= from; i--) {
      stack.push(
        memberFrame(container, holder, keys, i, depth, setSize, i - from + 1),
      );
    }
  };

  /** In search mode, which members of a container are listed. */
  const positionsIn = (
    path: string,
    keys: readonly string[] | null,
    size: number,
  ): readonly number[] | null => {
    if (!searchMode) return null;
    if (shown) return shown.get(path) ?? NONE;
    // Without the table a small container is filtered as its frames pop; a bucketed one is
    // scanned here once.
    if (size <= BUCKET_SIZE) return null;
    const out: number[] = [];
    for (let i = 0; i < size; i++) {
      if (visible.has(memberPath(path, keys, i))) out.push(i);
    }
    return out;
  };

  while (stack.length > 0 && !limited) {
    const frame = stack.pop() as Frame;
    if (frame.type === "dangling") {
      pushComments(frame.lines, frame.from, frame.path, frame.depth);
      continue;
    }
    if (frame.type === "bucket") {
      const { container, keys, from, to } = frame;
      const key = bucketKey(container, from, to);
      const open = searchMode || expanded.has(key);
      const first = memberPath(container, keys, from);
      const last = memberPath(container, keys, to);
      const ends: [string, string] | null =
        keys === null ? null : [keys[from] as string, keys[to] as string];
      if (
        push({
          kind: "bucket",
          path: key,
          container,
          from,
          to,
          first,
          last,
          keys: ends,
          label:
            ends === null
              ? `[${from} … ${to}]`
              : `${labelKey(ends[0])} … ${labelKey(ends[1])}`,
          depth: frame.depth,
          expanded: open,
          setSize: frame.setSize,
          posInSet: frame.posInSet,
        })
      ) {
        break;
      }
      if (open) {
        pushRun(
          container,
          frame.holder,
          keys,
          from,
          to,
          frame.depth + 1,
          frame.positions,
        );
      }
      continue;
    }
    if (searchMode && !visible.has(frame.path)) continue;

    const { kind } = frame;
    const size = sizeOf(frame.value, kind);
    const expandable =
      isContainer(kind) && size > 0 && !isRecursive(frame.facts);
    const preview = previewOf(
      kind,
      frame.value,
      size,
      previewLimit,
      items,
      frame.facts?.literal,
    );
    const hidden = rootHidden && frame.path === "$";
    // Under a search term every surviving container opens, so a match nested deeper than the
    // user's expand state is actually reachable.
    const expandedHere =
      expandable && (hidden || searchMode || expanded.has(frame.path));
    const comments = commentRowsOf(frame.facts);
    const rowDepth = hidden ? 0 : frame.depth;

    if (pushComments(comments.leading, 0, frame.path, rowDepth)) break;

    if (!hidden) {
      const trailing = frame.facts?.trailing;
      const pushed = push({
        kind,
        path: frame.path,
        key: frame.key,
        index: frame.index,
        depth: frame.depth,
        value: frame.value,
        size,
        // `{…}` only stands in for hidden members; once they are listed below it says
        // nothing. An array keeps its count, since the length still helps.
        preview: expandedHere && kind === "object" ? "" : preview.preview,
        truncated: preview.truncated,
        summary:
          summary && kind === "object" && expandable && !expandedHere
            ? summary(frame.value as Record<string, unknown>)
            : null,
        expandable,
        expanded: expandedHere,
        trailing: trailing ? oneLine(trailing.text) : null,
        mark: markOf(frame.facts),
        anchorPath: frame.facts?.alias?.path ?? null,
        setSize: frame.setSize,
        posInSet: frame.posInSet,
        note: noteOf(frame.facts),
      });
      if (pushed) break;
    }

    // Dangling comments sit inside the container, after its last child, so they fold with
    // it; the root's, which are also the comments after the root value, always show.
    if (comments.dangling.length > 0 && (expandedHere || frame.path === "$")) {
      stack.push({
        type: "dangling",
        lines: comments.dangling,
        from: comments.leading.length,
        depth:
          frame.path === "$" && !hidden && !expandedHere
            ? frame.depth
            : frame.depth + 1,
        path: frame.path,
      });
    }

    if (!expandedHere) continue;

    const holder = frame.value as object;
    const keys = kind === "array" ? null : keysOf(holder);
    pushRun(
      frame.path,
      holder,
      keys,
      0,
      size - 1,
      frame.depth + 1,
      positionsIn(frame.path, keys, size),
    );
  }

  return { rows, limited };
}

/**
 * Every proper prefix of a path that ends on a segment boundary: the string form of "this
 * node's ancestors", derived without keeping parent pointers. Outermost first, so the *parent*
 * is the last entry and the node itself is never included. A quoted segment is skipped over so
 * a key holding `.` or `[` cannot produce a phantom ancestor.
 */
export function ancestorsOf(path: string): string[] {
  const out: string[] = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < path.length; i++) {
    const ch = path[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "." || ch === "[") out.push(path.slice(0, i));
  }
  return out;
}

/** The parent path of `path`, or `null` for the root. */
export function parentPathOf(path: string): string | null {
  return ancestorsOf(path).at(-1) ?? null;
}

/** The keys and indexes a path names, outermost first: `$.a[2]["b c"]` is `["a", 2, "b c"]`. */
export function pathSegments(path: string): (string | number)[] | null {
  if (!path.startsWith("$")) return null;
  const out: (string | number)[] = [];
  let i = 1;
  while (i < path.length) {
    const ch = path[i];
    if (ch === ".") {
      const match = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(path.slice(i + 1));
      if (!match) return null;
      out.push(match[0]);
      i += 1 + match[0].length;
    } else if (ch === "[" && path[i + 1] === '"') {
      let j = i + 2;
      while (j < path.length && path[j] !== '"') j += path[j] === "\\" ? 2 : 1;
      try {
        out.push(JSON.parse(path.slice(i + 1, j + 1)) as string);
      } catch {
        return null;
      }
      if (path[j + 1] !== "]") return null;
      i = j + 2;
    } else if (ch === "[") {
      const match = /^\[(\d+)\]/.exec(path.slice(i));
      if (!match) return null;
      out.push(Number(match[1]));
      i += match[0].length;
    } else {
      return null;
    }
  }
  return out;
}

/** What a path names in `value`: the node, and the container and key it sits under. */
export function resolvePath(
  value: unknown,
  path: string,
):
  | { found: true; value: unknown; parent: object | null; key: string | number }
  | { found: false } {
  const segments = pathSegments(path);
  if (!segments) return { found: false };
  let node = value;
  let parent: object | null = null;
  let key: string | number = ROOT_KEY;
  for (const segment of segments) {
    if (node === null || typeof node !== "object") return { found: false };
    if (Array.isArray(node) !== (typeof segment === "number")) {
      return { found: false };
    }
    if (!Object.hasOwn(node, segment)) return { found: false };
    parent = node;
    key = segment;
    node = (node as Record<string | number, unknown>)[segment];
  }
  return { found: true, value: node, parent, key };
}

export interface SearchResult {
  /** Matches, their ancestors, everything *inside* a matched container, and comment rows shown. */
  visible: Set<string>;
  /** Matched nodes and comment rows. */
  matched: Set<string>;
  /** Each container's visible members, by their places in it, in order. */
  shown: Map<string, number[]>;
  /** The scan stopped at `SEARCH_BUDGET` visited nodes; matches may be missing. */
  limited: boolean;
}

/**
 * Full-depth scan for keys, leaf values and comments containing `query`.
 *
 * Unlike `flatten` this cannot stop early (a match may sit under a collapsed subtree), so it is
 * bounded by a visited-node budget instead. Visibility is decided on the way *out* of each node,
 * so a container survives exactly when it matched or something below it did, and a matched
 * container keeps its subtree. A scan cut short by the budget still leaves every node it was
 * inside, so the matches it found are reachable from the root.
 */
export function searchPaths(
  value: unknown,
  query: string,
  options: { facts?: Facts; budget?: number } = {},
): SearchResult {
  const { facts, budget = SEARCH_BUDGET } = options;
  const needle = query.trim().toLowerCase();
  const visible = new Set<string>();
  const matched = new Set<string>();
  const shown = new Map<string, number[]>();
  let limited = false;
  let visited = 0;

  interface Node {
    key: string | null;
    index: number | null;
    /** Its place in its container. */
    position: number;
    path: string;
    value: unknown;
    kind: JsonKind;
    facts: NodeFacts | undefined;
    parent: Node | null;
    /** An ancestor matched, so this whole subtree is on show. */
    underMatch: boolean;
    selfMatch: boolean;
    childHit: boolean;
  }

  const root: Node = {
    key: null,
    index: null,
    position: 0,
    path: "$",
    value,
    kind: kindOf(value),
    facts: facts?.(null, ROOT_KEY),
    parent: null,
    underMatch: false,
    selfMatch: false,
    childHit: false,
  };

  const hits = (text: string) => text.toLowerCase().includes(needle);

  // A comment row shows when its own line matches, or when the node it belongs to is on show
  // whole; a line that matches makes its node lead to a match.
  const scanComments = (
    node: Node,
    lines: string[],
    from: number,
    whole: boolean,
  ) => {
    for (let i = 0; i < lines.length; i++) {
      const key = commentKey(node.path, from + i);
      if (hits(lines[i] as string)) {
        matched.add(key);
        visible.add(key);
        node.childHit = true;
      } else if (whole) {
        visible.add(key);
      }
    }
  };

  // Visible when it matched, when it leads to a match, or when an ancestor matched. A container
  // nobody under matched drops out with its children. Members leave in order, so each
  // container's list of visible places comes out sorted.
  const exit = (node: Node) => {
    if (!node.selfMatch && !node.childHit && !node.underMatch) return;
    visible.add(node.path);
    const parent = node.parent;
    if (!parent) return;
    if (!parent.selfMatch) parent.childHit = true;
    const list = shown.get(parent.path);
    if (list) list.push(node.position);
    else shown.set(parent.path, [node.position]);
  };

  // Enter/exit markers give the post-order decision without recursion.
  type Step = { enter: boolean; node: Node };
  const stack: Step[] = [{ enter: true, node: root }];

  while (stack.length > 0) {
    const step = stack.pop() as Step;
    const node = step.node;

    if (!step.enter) {
      exit(node);
      continue;
    }

    if (visited++ >= budget) {
      limited = true;
      // The nodes still open leave as they would have, innermost first, so the matches found
      // so far keep the way to them, the root included.
      for (let i = stack.length - 1; i >= 0; i--) {
        const left = stack[i] as Step;
        if (!left.enter) exit(left.node);
      }
      break;
    }

    if (node.key !== null) node.selfMatch = hits(node.key);
    if (!node.selfMatch && node.index !== null) {
      node.selfMatch = String(node.index).includes(needle);
    }
    const container = isContainer(node.kind);
    if (!node.selfMatch && !container) {
      const literal = node.facts?.literal;
      const text =
        node.kind === "string" ? (node.value as string) : String(node.value);
      node.selfMatch = hits(text) || (literal !== undefined && hits(literal));
    }
    if (!node.selfMatch) {
      const mark = markOf(node.facts);
      node.selfMatch = mark !== null && hits(mark);
    }
    if (node.selfMatch) {
      matched.add(node.path);
      if (container) visible.add(node.path);
    }
    const comments = commentRowsOf(node.facts);
    scanComments(node, comments.leading, 0, node.underMatch);
    scanComments(
      node,
      comments.dangling,
      comments.leading.length,
      node.underMatch || node.selfMatch,
    );
    const trailing = node.facts?.trailing;
    if (trailing && hits(trailing.text)) {
      matched.add(`${node.path}#t`);
      node.childHit = true;
    }

    stack.push({ enter: false, node });
    if (!container || isRecursive(node.facts)) continue;

    const underMatch = node.underMatch || node.selfMatch;
    const holder = node.value as object;
    const make = (
      key: string | null,
      index: number | null,
      position: number,
      path: string,
      child: unknown,
    ): Node => ({
      key,
      index,
      position,
      path,
      value: child,
      kind: kindOf(child),
      facts: facts?.(holder, index ?? (key as string)),
      parent: node,
      underMatch,
      selfMatch: false,
      childHit: false,
    });

    if (node.kind === "array") {
      const list = node.value as unknown[];
      for (let i = list.length - 1; i >= 0; i--) {
        stack.push({
          enter: true,
          node: make(String(i), i, i, `${node.path}[${i}]`, list[i]),
        });
      }
    } else {
      const record = node.value as Record<string, unknown>;
      const keys = keysOf(record);
      for (let i = keys.length - 1; i >= 0; i--) {
        const k = keys[i] as string;
        stack.push({
          enter: true,
          node: make(k, null, i, childPath(node.path, k, null), record[k]),
        });
      }
    }
  }

  return { visible, matched, shown, limited };
}

export interface ExpandLevelsOptions {
  /** Where the levels start, the first of them: a node's path or a bucket's key. */
  from: string;
  /** How many levels open; under 1, and `NaN`, count as 1, and `Infinity` opens to the bottom. */
  depth: number;
  expanded: ReadonlySet<string>;
  facts?: Facts;
  /** Rows the view may come to hold. Default `ROW_BUDGET`. */
  budget?: number;
  /** Rows on show before anything here opens. */
  baseRows: number;
}

/**
 * The keys that open `depth` levels from `from`, breadth first, on top of `expanded`. Each level
 * opens whole or not at all: one that would take the rows past the budget stays closed, with
 * every level under it, rather than opening its first containers and leaving the rest, which
 * would read as broken. A container opens with its first bucket, down to members, and buckets
 * are no level: the next level is found among the members its open buckets show. Only node and
 * bucket rows are counted; comment rows over the budget are `flatten`'s to cut.
 */
export function expandLevels(
  value: unknown,
  options: ExpandLevelsOptions,
): { open: string[]; limited: boolean } {
  const { from, expanded, facts, budget = ROW_BUDGET, baseRows } = options;
  const levels =
    Number.isNaN(options.depth) || options.depth < 1 ? 1 : options.depth;
  const open: string[] = [];
  const added = new Set<string>();
  const isOpen = (key: string) => expanded.has(key) || added.has(key);

  /** A run of members that opens: a container's, or a bucket's. */
  interface Target {
    key: string;
    container: string;
    holder: object;
    keys: readonly string[] | null;
    from: number;
    to: number;
    /** The hidden root, whose members, or buckets, are on show already. */
    hiddenRoot: boolean;
  }

  const targetOf = (
    key: string,
    container: string,
    holder: unknown,
    range?: [number, number],
  ): Target | null => {
    const kind = kindOf(holder);
    if (!isContainer(kind)) return null;
    const size = sizeOf(holder, kind);
    if (size === 0) return null;
    return {
      key,
      container,
      holder: holder as object,
      keys: kind === "array" ? null : keysOf(holder as object),
      from: range ? range[0] : 0,
      to: range ? range[1] : size - 1,
      hiddenRoot: key === "$",
    };
  };

  const start = (() => {
    const bucket = readBucketKey(from);
    if (bucket) {
      const found = resolvePath(value, bucket.container);
      if (!found.found) return null;
      return targetOf(from, bucket.container, found.value, [
        bucket.from,
        bucket.to,
      ]);
    }
    const found = resolvePath(value, from);
    return found.found ? targetOf(from, from, found.value) : null;
  })();

  /** Rows a run shows once open: its members, or its buckets and its first bucket's rows. */
  const runRows = (a: number, b: number): number => {
    const buckets = bucketsOf(a, b);
    const first = buckets[0];
    if (!first) return b - a + 1;
    return buckets.length + runRows(first[0], first[1]);
  };
  const costOf = (target: Target) => {
    const rows = runRows(target.from, target.to);
    if (!target.hiddenRoot) return rows;
    const top = bucketsOf(target.from, target.to).length;
    return rows - (top > 0 ? top : target.to - target.from + 1);
  };

  /** The containers among the members an open run shows. */
  const collect = (
    container: string,
    holder: object,
    keys: readonly string[] | null,
    a: number,
    b: number,
    out: Target[],
  ) => {
    const buckets = bucketsOf(a, b);
    if (buckets.length > 0) {
      for (const [c, d] of buckets) {
        if (isOpen(bucketKey(container, c, d))) {
          collect(container, holder, keys, c, d, out);
        }
      }
      return;
    }
    for (let i = a; i <= b; i++) {
      const key = keys === null ? i : (keys[i] as string);
      if (isRecursive(facts?.(holder, key))) continue;
      const path = memberPath(container, keys, i);
      const target = targetOf(
        path,
        path,
        (holder as Record<string | number, unknown>)[key],
      );
      if (target) out.push(target);
    }
  };

  let level: Target[] = start ? [start] : [];
  let rows = baseRows;
  let limited = false;
  for (let n = 1; n <= levels && level.length > 0; n++) {
    let cost = 0;
    const keys: string[] = [];
    for (const target of level) {
      if (isOpen(target.key)) continue;
      cost += costOf(target);
      keys.push(
        target.key,
        ...firstChain(target.container, target.from, target.to),
      );
    }
    // Reaching the budget is already over it: `flatten` cuts the list at its last row.
    if (rows + cost >= budget) {
      limited = true;
      break;
    }
    rows += cost;
    for (const key of keys) {
      if (isOpen(key)) continue;
      added.add(key);
      open.push(key);
    }
    if (n === levels) break;
    const next: Target[] = [];
    for (const target of level) {
      collect(
        target.container,
        target.holder,
        target.keys,
        target.from,
        target.to,
        next,
      );
    }
    level = next;
  }
  return { open, limited };
}

/**
 * Text a value copies as: the bare string for a string, compact JSON for anything else.
 * Containers are rebuilt from the live value, so this is only ever called on demand.
 */
export function rawTextOf(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "undefined";
  return compactJsonOf(value) ?? String(value);
}

/** Pretty-printed JSON, or `null` when the value cannot be serialised (a cycle, a BigInt, a function). */
export function prettyJsonOf(value: unknown, indent = 2): string | null {
  try {
    const text = JSON.stringify(value, null, indent);
    return text === undefined ? null : text;
  } catch {
    return null;
  }
}

/** Compact one-line JSON, or `null` when the value cannot be serialised. */
export function compactJsonOf(value: unknown): string | null {
  try {
    const text = JSON.stringify(value);
    return text === undefined ? null : text;
  } catch {
    return null;
  }
}

const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/**
 * `JSON.stringify(value, null, 2)`, or on one line when `compact`, but a number whose facts carry
 * a literal that is itself JSON is written as that literal, as its row shows it. `own` is the
 * value's own facts, read from its container. `null` when the value cannot be serialised (a
 * cycle, a BigInt).
 */
export function jsonTextOf(
  value: unknown,
  options: {
    compact?: boolean;
    facts?: JsonDocument["facts"];
    own?: NodeFacts;
  } = {},
): string | null {
  const { compact = false, facts } = options;
  if (!facts) return compact ? compactJsonOf(value) : prettyJsonOf(value, 2);
  // JSON.stringify can only write the parsed double, which past 2^53 or past a double's range is
  // not the number written; JSON.rawJSON, which could write the literal, is missing from some
  // browsers.
  const open = new Set<object>();
  const write = (
    node: unknown,
    key: string,
    at: NodeFacts | undefined,
    indent: string,
  ): string | undefined => {
    let it = node;
    if (it instanceof Number || it instanceof String || it instanceof Boolean) {
      it = it.valueOf();
    }
    if (
      it !== null &&
      typeof it === "object" &&
      typeof (it as { toJSON?: unknown }).toJSON === "function"
    ) {
      it = (it as { toJSON: (key: string) => unknown }).toJSON(key);
    }
    if (typeof it === "number" && at?.literal && JSON_NUMBER.test(at.literal)) {
      return at.literal;
    }
    if (it === null || typeof it !== "object") return JSON.stringify(it);
    if (open.has(it)) throw new TypeError("A cycle has no JSON");
    open.add(it);
    const inner = compact ? "" : `${indent}  `;
    const parts: string[] = [];
    if (Array.isArray(it)) {
      for (let i = 0; i < it.length; i++) {
        parts.push(write(it[i], String(i), facts(it, i), inner) ?? "null");
      }
    } else {
      for (const k of Object.keys(it)) {
        const text = write(
          (it as Record<string, unknown>)[k],
          k,
          facts(it, k),
          inner,
        );
        if (text !== undefined) {
          parts.push(`${JSON.stringify(k)}:${compact ? "" : " "}${text}`);
        }
      }
    }
    open.delete(it);
    const [start, end] = Array.isArray(it) ? ["[", "]"] : ["{", "}"];
    if (parts.length === 0) return `${start}${end}`;
    if (compact) return `${start}${parts.join(",")}${end}`;
    return `${start}\n${inner}${parts.join(`,\n${inner}`)}\n${indent}${end}`;
  };
  try {
    return write(value, "", options.own, "") ?? null;
  } catch {
    return null;
  }
}

/** Whether a string leaf holds a JSON document worth a parsed view; called only when asked for. */
export function parseJsonText(
  text: string,
): { ok: true; value: unknown } | { ok: false } {
  const first = text.trimStart()[0];
  if (first !== "{" && first !== "[") return { ok: false };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

/** A human-readable count: `950`, `12.4k`, `120k`, `5.2M`. */
export function formatChars(count: number): string {
  if (count < 1000) return String(count);
  if (count < 10000) return `${(count / 1000).toFixed(1)}k`;
  if (count < 1000000) return `${Math.round(count / 1000)}k`;
  return `${(count / 1000000).toFixed(1)}M`;
}
