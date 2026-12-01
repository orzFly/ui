import { ROLES, type Role } from "@orz/fixtures/workspace.ts";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { hrefOf } from "../../routes.ts";

// Absolute, so a prerendered link carries the base. Spelled out rather than read from the router,
// which would pull every page's meta into this demo's tests.
const PAGE = hrefOf("/demos/admin/", import.meta.env.BASE_URL);

/** Fired on `window` when this module changes the URL; `pushState` fires nothing itself. */
const CHANGE = "orz-docs:admin";

export const DEFAULT_WORKSPACE = "platform-team";
export const DEFAULT_SECTION = "overview";

export const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "members", label: "Members" },
  { id: "usage", label: "Usage and billing" },
  { id: "audit-log", label: "Audit log" },
  { id: "settings", label: "Settings" },
] as const;

export type MembersTab = "people" | "invitations";

export type TwoStepFilter = "on" | "off";

/**
 * Where the reader is in the admin: what the address of the demo page names. `workspace` and
 * `section` are kept as written, so one that names nothing reaches the page, which says so.
 */
export interface Place {
  workspace: string;
  section: string;
  /** Members narrowed to one role. */
  role?: Role;
  /** Members narrowed to who signs in with a second step, or without. */
  twoStep?: TwoStepFilter;
  /** Members' tab; People unless set. */
  tab?: MembersTab;
}

export const HOME: Place = {
  workspace: DEFAULT_WORKSPACE,
  section: DEFAULT_SECTION,
};

/** The demo page's address for `place`, its defaults left out. */
export function placeHref(place: Place): string {
  const params = new URLSearchParams();
  if (place.workspace !== DEFAULT_WORKSPACE) {
    params.set("workspace", place.workspace);
  }
  if (place.section !== DEFAULT_SECTION) params.set("section", place.section);
  if (place.role) params.set("role", place.role);
  if (place.twoStep) params.set("two-step", place.twoStep);
  if (place.tab === "invitations") params.set("tab", place.tab);
  const query = params.toString();
  return query === "" ? PAGE : `${PAGE}?${query}`;
}

export function parsePlace(search: string): Place {
  const params = new URLSearchParams(search);
  const role = params.get("role");
  const twoStep = params.get("two-step");
  return {
    workspace: params.get("workspace") ?? DEFAULT_WORKSPACE,
    section: params.get("section") ?? DEFAULT_SECTION,
    ...((ROLES as readonly string[]).includes(role ?? "") && {
      role: role as Role,
    }),
    ...((twoStep === "on" || twoStep === "off") && { twoStep }),
    ...(params.get("tab") === "invitations" && {
      tab: "invitations" as const,
    }),
  };
}

function subscribe(onChange: () => void) {
  addEventListener("popstate", onChange);
  addEventListener(CHANGE, onChange);
  return () => {
    removeEventListener("popstate", onChange);
    removeEventListener(CHANGE, onChange);
  };
}

/**
 * The admin's place, kept in the address, so Back steps through it and any place can be linked.
 * The server reads no address, and prerenders Platform team's Overview.
 */
export function useAdminPlace() {
  const search = useSyncExternalStore(
    subscribe,
    () => location.search,
    () => "",
  );
  const place = useMemo(() => parsePlace(search), [search]);
  const go = useCallback((next: Place) => {
    history.pushState(null, "", placeHref(next));
    dispatchEvent(new Event(CHANGE));
  }, []);
  return { place, go };
}
