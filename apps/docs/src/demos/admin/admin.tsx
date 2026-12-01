import { NOW } from "@orz/fixtures/workspace.ts";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { useReducer, useRef } from "react";
import { toast } from "sonner";
import { useAdminPlace } from "./location.ts";
import { Page } from "./page.tsx";
import { AdminContext, type AdminContextValue } from "./parts.tsx";
import { type Action, initialState, reduce, undoOf } from "./state.ts";
import { TopBar } from "./top-bar.tsx";

/**
 * A workspace's admin: its sections in a bar across the top, each page a title line on the
 * ground over its modules. Three workspaces show a day's work, a new one, and one where the
 * reader is not the owner; the place lives in the address, so every section is a link.
 */
export function Admin() {
  const { place, go } = useAdminPlace();
  const [state, dispatch] = useReducer(reduce, undefined, initialState);
  // The state an Undo is worked out against: the latest, whichever render the toast came from.
  const latest = useRef(state);
  latest.current = state;

  const act = (action: Action, message: string) => {
    const undo = undoOf(latest.current, action);
    dispatch(action);
    toast(
      message,
      undo && { action: { label: "Undo", onClick: () => dispatch(undo) } },
    );
  };

  const value: AdminContextValue = {
    state,
    place,
    workspace: state[place.workspace],
    go,
    act,
  };

  return (
    <TimestampProvider now={NOW}>
      <AdminContext.Provider value={value}>
        <div className="flex h-full min-h-0 flex-col">
          <TopBar />
          <Page />
        </div>
      </AdminContext.Provider>
    </TimestampProvider>
  );
}
