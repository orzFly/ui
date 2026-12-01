import { useSyncExternalStore } from "react";
import { hrefOf } from "../../routes.ts";

// Absolute, so a prerendered link carries the base. Spelled out rather than read from the router,
// which would pull every page's meta into this demo's tests.
const PAGE = hrefOf("/demos/tasks/", import.meta.env.BASE_URL);

const TASK = "task";
const VIEW = "view";
/** Fired on `window` when this module changes the URL; `pushState` fires nothing itself. */
const CHANGE = "orz-docs:tasks";

/** How the tasks are laid out: a table, or a column for each status. */
export type TaskView = "list" | "board";

/**
 * A task's own address, for its title's link and Copy link; from the board, the board's, so a
 * task opened in a new tab opens beside the board it was picked from.
 */
export const taskHref = (id: number, view: TaskView = "list") =>
  view === "list"
    ? `${PAGE}?${TASK}=${id}`
    : `${PAGE}?${VIEW}=${view}&${TASK}=${id}`;

function subscribe(onChange: () => void) {
  addEventListener("popstate", onChange);
  addEventListener(CHANGE, onChange);
  return () => {
    removeEventListener("popstate", onChange);
    removeEventListener(CHANGE, onChange);
  };
}

function readTask(): number | null {
  const id = Number(new URLSearchParams(location.search).get(TASK));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * The task whose details show, kept in the URL as `?task=<id>`: Back closes them, and a task can
 * be linked. Null on the server, which prerenders the list alone.
 */
export function useOpenTask(): number | null {
  return useSyncExternalStore(subscribe, readTask, () => null);
}

function readView(): TaskView {
  return new URLSearchParams(location.search).get(VIEW) === "board"
    ? "board"
    : "list";
}

/**
 * The view, kept in the URL as `?view=board` so a reload or a link keeps it; the list without
 * one. The list on the server, which prerenders it.
 */
export function useView(): TaskView {
  return useSyncExternalStore(subscribe, readView, () => "list");
}

/** Switch the view in place: the same entry, since Back should leave the page, not the view. */
export function showView(view: TaskView) {
  if (readView() === view) return;
  const url = new URL(location.href);
  if (view === "list") url.searchParams.delete(VIEW);
  else url.searchParams.set(VIEW, view);
  history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  dispatchEvent(new Event(CHANGE));
}

/** Marks the history entry this module pushed, so closing the details can step back over it. */
interface Pushed {
  tasksDetails: true;
}

function hrefWith(id: number | null) {
  const url = new URL(location.href);
  if (id === null) url.searchParams.delete(TASK);
  else url.searchParams.set(TASK, String(id));
  return url.pathname + url.search + url.hash;
}

/**
 * Show `id`'s details. From the list it pushes an entry, which Back pops; from another task's
 * details it replaces the entry, so Back never walks through every task the reader glanced at.
 */
export function openTask(id: number) {
  const from = readTask();
  if (from === id) return;
  if (from === null) {
    history.pushState(
      { tasksDetails: true } satisfies Pushed,
      "",
      hrefWith(id),
    );
  } else {
    history.replaceState(history.state, "", hrefWith(id));
  }
  dispatchEvent(new Event(CHANGE));
}

/** Close the details: the browser's Back where this page pushed them, else in place. */
export function closeTask() {
  if ((history.state as Partial<Pushed> | null)?.tasksDetails) {
    history.back();
    return;
  }
  history.replaceState(history.state, "", hrefWith(null));
  dispatchEvent(new Event(CHANGE));
}
