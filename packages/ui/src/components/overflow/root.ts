import * as React from "react";
import { useLayoutRead } from "../../lib/read-layout.ts";
import type { OverflowResult, OverflowStore, PartMeta } from "./store.ts";

/**
 * Connects the store once mounted, solves after every commit, and, once a
 * new layout is drawn, hands on the focus it took away: to the ⋯ when the
 * part that held it has gone into the menu or the ⋯ that held it is drawn
 * anew, and to a part back from the menu (`rescueTarget`) when the ⋯ that
 * held it has gone. The ⋯ menu, closing, does the same for the focus it
 * held (`OverflowMenu`). `hydrated` turns true in the commit that mounts
 * the row, before it is first painted on a client render.
 */
export function useOverflowRoot<M extends PartMeta>(
  store: OverflowStore<M, OverflowResult>,
): { hydrated: boolean } {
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
  return { hydrated };
}
