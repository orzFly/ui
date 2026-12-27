import { useLayoutEffect, useRef, useState } from "react";

/**
 * `actions` as one object that stays the same from render to render, each of its functions
 * running what the last render gave it. A memoised part handed it is left alone by a render that
 * changes nothing the part shows. For handlers alone: a function asked while a part renders has to
 * change when its answer does.
 */
export function useStableActions<T extends object>(actions: T): T {
  const latest = useRef(actions);
  useLayoutEffect(() => {
    latest.current = actions;
  });
  const [stable] = useState(() => {
    const call =
      (name: string) =>
      (...args: unknown[]) =>
        (latest.current as Record<string, (...args: unknown[]) => unknown>)[
          name
        ]?.(...args);
    return Object.fromEntries(
      Object.keys(actions).map((name) => [name, call(name)]),
    ) as T;
  });
  return stable;
}
