import { diffArrays } from "diff";
import { describe, expect, it } from "vitest";
import {
  editPath,
  isWithin,
  MAX_EDITS,
  replaced,
  type Stretch,
} from "../src/edit-path.ts";

/** Numbers in [0, 1) from a seed, the same each run. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Two token lists over a small alphabet: the second an edit of the first, or its own. */
function pair(next: () => number): [string[], string[]] {
  const letters = 1 + Math.floor(next() * 10);
  const token = () => `t${Math.floor(next() * letters)}`;
  const list = () => Array.from({ length: Math.floor(next() * 24) }, token);
  const before = list();
  if (next() < 0.4) return [before, list()];
  const after = before.flatMap((each) => {
    const roll = next();
    if (roll < 0.15) return [];
    return roll < 0.3 ? [each, token()] : [each];
  });
  return [before, after];
}

const written = (path: Stretch[] | null) =>
  path?.map(({ kind, count }) => `${kind} ${count}`).join(", ");

const jsdiff = (
  before: string[],
  after: string[],
  maxEditLength = Number.POSITIVE_INFINITY,
) =>
  diffArrays(before, after, { maxEditLength })
    ?.map(
      ({ added, removed, count }) =>
        `${added ? "added" : removed ? "removed" : "same"} ${count}`,
    )
    .join(", ");

const cpu = (run: () => void) => {
  const start = process.threadCpuUsage();
  run();
  const { user, system } = process.threadCpuUsage(start);
  return (user + system) / 1000;
};

/** `count` lines of their own to each side, in an order that lines nothing up. */
function shuffled(count: number, seed: number): string[] {
  const next = random(seed);
  return Array.from({ length: count }, (_, i) => ({ i, at: next() }))
    .sort((a, b) => a.at - b.at)
    .map(({ i }) => `line ${i}`);
}

describe("editPath", () => {
  it("is jsdiff's path, of several as short the very one", () => {
    const next = random(550);
    for (let i = 0; i < 4000; i++) {
      const [before, after] = pair(next);
      const path = written(editPath(before, after, Number.POSITIVE_INFINITY));
      expect(path, JSON.stringify([before, after])).toBe(jsdiff(before, after));
    }
  });

  it("gives up where jsdiff's own limit does, and isWithin says the same", () => {
    const next = random(551);
    for (let i = 0; i < 2000; i++) {
      const [before, after] = pair(next);
      const most = Math.floor(next() * 12);
      const path = editPath(before, after, most);
      const label = JSON.stringify([most, before, after]);
      expect(path === null, label).toBe(
        jsdiff(before, after, most) === undefined,
      );
      expect(isWithin(before, after, most), label).toBe(path !== null);
    }
  });

  it("costs no more for texts further apart than the limit", () => {
    const [before, after] = [shuffled(40_000, 1), shuffled(40_000, 2)];
    let path: Stretch[] | null = [];
    const spent = cpu(() => {
      path = editPath(before, after, MAX_EDITS);
    });
    expect(path).toBeNull();
    // 0.1 s here; without the limit it runs for minutes.
    expect(spent).toBeLessThan(2000);
  });
});

describe("replaced", () => {
  it("keeps what both sides open and close with, and replaces the rest", () => {
    const [before, after] = [
      ["a", "b", "x", "k", "y", "z"],
      ["a", "b", "1", "k", "z"],
    ];
    expect(written(replaced(before, after))).toBe(
      "same 2, removed 3, added 2, same 1",
    );
  });

  it("counts a token once when the two ends meet", () => {
    expect(written(replaced(["a", "a"], ["a", "a", "a"]))).toBe(
      "same 2, added 1",
    );
    expect(written(replaced(["a"], []))).toBe("removed 1");
    expect(written(replaced([], ["a"]))).toBe("added 1");
  });
});
