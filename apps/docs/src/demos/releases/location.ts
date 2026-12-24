import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { hrefOf } from "../../routes.ts";
import { isView, type View } from "./data.ts";

// Absolute, so a prerendered link carries the base. Spelled out rather than read from the router,
// which would pull every page's meta into this demo's tests.
const PAGE = hrefOf("/demos/releases/", import.meta.env.BASE_URL);

/** Fired on `window` when this module changes the URL; `pushState` fires nothing itself. */
const CHANGE = "orz-docs:releases";
/** Fired by the page round the console when it changes its own part of the URL, `?look=` say. */
const PAGE_CHANGE = "orz-docs:demo-page";

export type Section = "releases" | "services" | "incidents";

const SECTIONS: readonly Section[] = ["releases", "services", "incidents"];

/** Where the reader is in the console: what the address of the demo page names. */
export interface Place {
  /** The open release; none names the one the console opens on. */
  release?: string;
  section: Section;
  /** The sidebar's place: an environment or a saved view. */
  view: View;
  /** The search, as typed. */
  q: string;
}

export const HOME: Place = { section: "releases", view: "all", q: "" };

// `@` and `:` read as they are in a release's id and a qualifier, and need no escaping in a query.
const encode = (value: string) =>
  encodeURIComponent(value).replace(/%40/g, "@").replace(/%3A/g, ":");

/** The parameters of `search` that name no place, which the page round the console keeps there. */
function othersIn(search: string): string {
  const params = new URLSearchParams(search);
  for (const name of ["release", "section", "view", "q"]) params.delete(name);
  return params.toString();
}

/**
 * The demo page's address for `place`, whichever page the console is drawn on. `others` stay in it
 * as they are.
 */
export function placeHref(place: Place, others = ""): string {
  const parts: string[] = [];
  if (place.release) parts.push(`release=${encode(place.release)}`);
  if (place.section !== "releases") parts.push(`section=${place.section}`);
  if (place.view !== "all") parts.push(`view=${place.view}`);
  if (place.q !== "") parts.push(`q=${encode(place.q)}`);
  if (others !== "") parts.push(others);
  return parts.length === 0 ? PAGE : `${PAGE}?${parts.join("&")}`;
}

function parse(search: string): Place {
  const params = new URLSearchParams(search);
  const section = params.get("section") ?? "";
  const view = params.get("view") ?? "";
  return {
    release: params.get("release") ?? undefined,
    section: (SECTIONS as readonly string[]).includes(section)
      ? (section as Section)
      : "releases",
    view: isView(view) ? view : "all",
    q: params.get("q") ?? "",
  };
}

function subscribe(onChange: () => void) {
  const events = ["popstate", CHANGE, PAGE_CHANGE];
  for (const event of events) addEventListener(event, onChange);
  return () => {
    for (const event of events) removeEventListener(event, onChange);
  };
}

const noSubscribe = () => () => {};

/**
 * The console's place. On its own page it lives in the address, so Back steps through it and a
 * place can be linked; embedded in another page it lives in the component alone, and that page's
 * address and history stay its own. Either way `hrefOf` gives the demo page's address for a place,
 * which every link to one carries.
 */
export function useReleasesPlace(embedded: boolean) {
  const search = useSyncExternalStore(
    embedded ? noSubscribe : subscribe,
    () => (embedded ? "" : location.search),
    () => "",
  );
  const fromAddress = useMemo(() => parse(search), [search]);
  const [own, setOwn] = useState<Place>(HOME);
  const go = useCallback(
    (next: Place) => {
      if (embedded) {
        setOwn(next);
        return;
      }
      const href = placeHref(next, othersIn(location.search));
      // A link to where the reader already is adds no second step for Back.
      if (href === location.pathname + location.search) return;
      history.pushState(null, "", href);
      dispatchEvent(new Event(CHANGE));
    },
    [embedded],
  );
  const hrefOf = useCallback(
    (to: Place) => placeHref(to, othersIn(search)),
    [search],
  );
  return { place: embedded ? own : fromAddress, hrefOf, go };
}
