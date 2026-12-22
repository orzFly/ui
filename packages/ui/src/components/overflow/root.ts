import * as React from "react";
import { useLayoutRead } from "../../lib/read-layout.ts";
import type { OverflowResult, OverflowStore, PartMeta } from "./store.ts";

/**
 * Solves the row after every commit of the component that draws it, and, once a new layout is
 * drawn, hands on the focus it took away: to the ⋯ when the part that held it has gone into the
 * menu or the ⋯ that held it is drawn anew, and to a part back from the menu (`rescueTarget`)
 * when the ⋯ that held it has gone. The ⋯ menu, closing, does the same for the focus it held
 * (`OverflowMenu`).
 *
 * It draws nothing. A row that measures beside others is rendered once more for it
 * (`useLayoutRead`), and here that is this, not the bar and its menus.
 */
function OverflowSolver<M extends PartMeta>({
  store,
  drawn,
}: {
  store: OverflowStore<M, OverflowResult>;
  /** The result this commit draws. */
  drawn: OverflowResult;
}) {
  useLayoutRead(() => {
    const draw = store.propose();
    if (draw !== undefined) {
      return () => {
        draw();
        if (store.result === drawn) store.handFocus();
      };
    }
    // A layout solved just now is drawn in the next commit, which hands it on.
    return store.owesFocus && store.result === drawn
      ? () => store.handFocus()
      : undefined;
  });
  return null;
}

/**
 * Connects the store once mounted, and solves the row through `solver`, which the component draws
 * after the row. `hydrated` turns true in the commit that mounts the row, before it is first
 * painted on a client render.
 */
export function useOverflowRoot<M extends PartMeta>(
  store: OverflowStore<M, OverflowResult>,
): { hydrated: boolean; solver: React.ReactElement } {
  // Each new layout commits here too, so the focus is handed on in it.
  const drawn = React.useSyncExternalStore(
    store.subscribe,
    store.getResult,
    store.getResult,
  );
  const [hydrated, setHydrated] = React.useState(false);
  React.useLayoutEffect(() => {
    setHydrated(true);
    return store.connect();
  }, [store]);
  return {
    hydrated,
    solver: React.createElement(OverflowSolver<M>, { store, drawn }),
  };
}
