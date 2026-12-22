import {
  type DependencyList,
  useCallback,
  useLayoutEffect,
  useReducer,
  useRef,
} from "react";
import { flushSync } from "react-dom";

// A read of the layout after a write has the browser lay the page out again on the spot. A block
// that measures itself as it mounts, and writes what it found, costs a page of a hundred such
// blocks a hundred layouts of the whole page. So the reads of one commit are taken together here,
// and the writes after them: the page is laid out once.

/** Reads what it needs of the layout, writing nothing, and returns what to do with it. */
export type LayoutRead = () => (() => void) | undefined;

function readAll(reads: Iterable<LayoutRead>): (() => void)[] {
  const writes: (() => void)[] = [];
  for (const read of reads) {
    const write = read();
    if (write !== undefined) writes.push(write);
  }
  return writes;
}

const asked = new Set<LayoutRead>();

/** Something a read led to has been written since the task began: the next read lays out anew. */
let written = false;

function runAll(writes: (() => void)[]) {
  if (writes.length === 0) return;
  if (!written) {
    written = true;
    queueMicrotask(() => {
      written = false;
    });
  }
  for (const write of writes) write();
}

function readAsked() {
  const reads = [...asked];
  asked.clear();
  runAll(readAll(reads));
}

/**
 * A layout effect that measures. The first of a commit reads at once, and does what it returned.
 * The ones after it would each lay the page out again over that, so they ask: once they all have,
 * every one reads before any writes. All of it is over before the commit is painted and before
 * the update that caused it returns. Without `deps` it runs after every commit of the component,
 * as an effect does.
 *
 * To ask costs the component a render of its own, in which the first one to get there reads for
 * all: a component that is dear to render does it from a small one inside it.
 */
export function useLayoutRead(read: LayoutRead, deps?: DependencyList): void {
  const [turn, takeTurn] = useReducer((count: number) => count + 1, 0);
  const latest = useRef(read);
  latest.current = read;
  const taken = useRef(turn);
  const own = useRef<LayoutRead>(() => latest.current());
  useLayoutEffect(
    () => {
      // The render it asked for itself asks for nothing more.
      if (taken.current !== turn) return;
      if (!written) {
        runAll(readAll([own.current]));
        return;
      }
      asked.add(own.current);
      takeTurn();
    },
    // biome-ignore lint/correctness/useExhaustiveDependencies: the caller's own, as an effect's are
    deps,
  );
  useLayoutEffect(() => {
    if (taken.current === turn) return;
    taken.current = turn;
    readAsked();
  });
  useLayoutEffect(() => {
    const mine = own.current;
    return () => {
      asked.delete(mine);
    };
  }, []);
}

/**
 * `useLayoutRead` for an effect that finds out as it runs whether there is anything to read: the
 * function returned asks for `read`, called from a layout effect of the component's own.
 */
export function useAskLayoutRead(): (read: LayoutRead) => void {
  const [turn, takeTurn] = useReducer((count: number) => count + 1, 0);
  const own = useRef(new Set<LayoutRead>());
  useLayoutEffect(() => {
    if (turn > 0) readAsked();
  }, [turn]);
  useLayoutEffect(() => {
    const mine = own.current;
    return () => {
      for (const read of mine) asked.delete(read);
      mine.clear();
    };
  }, []);
  return useCallback((read) => {
    const once = () => {
      own.current.delete(once);
      return read();
    };
    own.current.add(once);
    asked.add(once);
    takeTurn();
  }, []);
}

let queued: Set<LayoutRead> | null = null;

/**
 * Runs `read` in a microtask, with every other read asked for before it, and then what they
 * returned, state included, in one synchronous render: for a measure that no commit of the
 * component's own leads to. Returns a function that takes the read back.
 */
export function readLayoutSoon(read: LayoutRead): () => void {
  if (queued === null) {
    queued = new Set();
    queueMicrotask(() => {
      const writes = readAll(queued ?? []);
      queued = null;
      if (writes.length === 0) return;
      flushSync(() => {
        for (const write of writes) write();
      });
    });
  }
  const queue = queued;
  queue.add(read);
  return () => {
    queue.delete(read);
  };
}
