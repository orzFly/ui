import { NOW } from "@orz/fixtures/workspace.ts";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { UnsavedChangesDialog } from "@orz/ui/components/unsaved-changes-dialog";
import { useEffect, useReducer, useRef, useState } from "react";
import { toast } from "sonner";
import { type Place, useAdminPlace } from "./location.ts";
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
  /** Settings' name as typed and not saved, and the workspace it is for. */
  const [draft, setDraft] = useState<{ workspace: string; name: string }>();
  const [leavingTo, setLeavingTo] = useState<Place | null>(null);
  const dirty = draft !== undefined;

  useEffect(() => {
    if (!dirty) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", onUnload);
    return () => removeEventListener("beforeunload", onUnload);
  }, [dirty]);

  const act = (action: Action, message: string) => {
    const undo = undoOf(latest.current, action);
    dispatch(action);
    toast(
      message,
      undo && { action: { label: "Undo", onClick: () => dispatch(undo) } },
    );
  };

  /** Goes to `next`, asking first when that leaves Settings with its name unsaved. */
  const guardedGo = (next: Place) => {
    const leaving =
      next.section !== "settings" || next.workspace !== place.workspace;
    if (dirty && draft.workspace === place.workspace && leaving) {
      setLeavingTo(next);
    } else go(next);
  };

  const value: AdminContextValue = {
    state,
    place,
    workspace: state[place.workspace],
    go: guardedGo,
    act,
    dispatch,
  };

  return (
    <TimestampProvider now={NOW}>
      <AdminContext.Provider value={value}>
        <div className="flex h-full min-h-0 flex-col text-ui">
          <TopBar />
          <Page
            draft={draft?.workspace === place.workspace ? draft.name : null}
            onDraft={(name) =>
              setDraft(
                name === null
                  ? undefined
                  : { workspace: place.workspace, name },
              )
            }
          />
        </div>
        <UnsavedChangesDialog
          open={leavingTo !== null}
          onStay={() => setLeavingTo(null)}
          onProceed={() => {
            setDraft(undefined);
            if (leavingTo) go(leavingTo);
            setLeavingTo(null);
          }}
        />
      </AdminContext.Provider>
    </TimestampProvider>
  );
}
