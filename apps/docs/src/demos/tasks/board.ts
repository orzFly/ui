import {
  TASK_LABEL_COLORS,
  TASK_PEOPLE,
  type Task,
  type TaskStatus,
} from "@orz/fixtures/tasks.ts";
import { autoTagColor } from "@orz/ui/lib/tag-color";

export const STATUSES: readonly { value: TaskStatus; label: string }[] = [
  { value: "todo", label: "To do" },
  { value: "in-progress", label: "In progress" },
  { value: "review", label: "In review" },
  { value: "closed", label: "Closed" },
];

export const statusLabel = (status: TaskStatus) =>
  STATUSES.find((each) => each.value === status)?.label ?? status;

export const isOpen = (task: Task) => task.status !== "closed";

export const taskKey = (id: number) => `T-${id}`;

export const personOf = (login: string) =>
  TASK_PEOPLE.find((person) => person.login === login);

/** A label made on the board has no stored colour, so it takes the one its name picks. */
export const labelColor = (label: string) =>
  TASK_LABEL_COLORS[label] ?? autoTagColor(label);

/**
 * What the toolbar narrows the list to. `status` is a group (`open`, `closed`, `any`) or one
 * open stage; `assignee` is `anyone`, `nobody` or a login; `labels` are the labels a task
 * carries every one of, none for any.
 */
export interface Filters {
  status: "open" | "closed" | "any" | Exclude<TaskStatus, "closed">;
  assignee: string;
  labels: readonly string[];
  text: string;
}

export const DEFAULT_FILTERS: Filters = {
  status: "open",
  assignee: "anyone",
  labels: [],
  text: "",
};

export function matches(task: Task, filters: Filters): boolean {
  const { status, assignee, labels } = filters;
  if (status === "open" && !isOpen(task)) return false;
  if (status === "closed" && isOpen(task)) return false;
  if (status !== "open" && status !== "closed" && status !== "any") {
    if (task.status !== status) return false;
  }
  if (assignee === "nobody" && task.assignee !== null) return false;
  if (assignee !== "anyone" && assignee !== "nobody") {
    if (task.assignee !== assignee) return false;
  }
  if (!labels.every((label) => task.labels.includes(label))) return false;
  const text = filters.text.trim().toLowerCase();
  if (text === "") return true;
  return (
    task.title.toLowerCase().includes(text) ||
    taskKey(task.id).toLowerCase() === text ||
    String(task.id) === text
  );
}

/** A column of the board: a status, and the tasks in it that match, in the list's order. */
export interface Column {
  status: TaskStatus;
  tasks: Task[];
}

/**
 * The board's columns: one for each status the status filter lets through, each holding every
 * task in it that the other filters match.
 */
export function boardColumns(
  tasks: readonly Task[],
  filters: Filters,
): Column[] {
  const { status } = filters;
  const shown = STATUSES.filter(({ value }) => {
    if (status === "any") return true;
    if (status === "open") return value !== "closed";
    return value === status;
  });
  const rest: Filters = { ...filters, status: "any" };
  return shown.map(({ value }) => ({
    status: value,
    tasks: tasks.filter((task) => task.status === value && matches(task, rest)),
  }));
}

/** How many rows a page brings. */
export const PAGE_SIZE = 20;

/** One page of matches: their ids, where the next starts, and how many match in all. */
export interface Page {
  ids: number[];
  next: number | null;
  total: number;
}

export function searchTasks(
  tasks: readonly Task[],
  filters: Filters,
  offset = 0,
): Page {
  const all = tasks.filter((task) => matches(task, filters));
  const end = offset + PAGE_SIZE;
  return {
    ids: all.slice(offset, end).map((task) => task.id),
    next: end < all.length ? end : null,
    total: all.length,
  };
}

/** How long a page takes to arrive: long enough to see the button say so. */
export const LATENCY_MS = 600;

/** `searchTasks` as a server answers it, after a round trip. */
export function fetchTasks(
  tasks: readonly Task[],
  filters: Filters,
  offset: number,
): Promise<Page> {
  return new Promise((resolve) =>
    setTimeout(() => resolve(searchTasks(tasks, filters, offset)), LATENCY_MS),
  );
}

export type TaskChange = Partial<Pick<Task, "status" | "assignee">>;

/**
 * `patch` applied to every task in `ids`, and the function that takes it back. The undo restores
 * only the fields the patch touched, so whatever else the reader changed meanwhile stays.
 */
export function changeTasks(
  tasks: readonly Task[],
  ids: readonly number[],
  patch: TaskChange,
): [Task[], (later: readonly Task[]) => Task[]] {
  const keys = Object.keys(patch) as (keyof TaskChange)[];
  const before = new Map<number, TaskChange>();
  const now = new Date().toISOString();
  const next = tasks.map((task) => {
    if (!ids.includes(task.id)) return task;
    before.set(
      task.id,
      Object.fromEntries(keys.map((key) => [key, task[key]])) as TaskChange,
    );
    return { ...task, ...patch, updated: now };
  });
  const undo = (later: readonly Task[]) =>
    later.map((task) => {
      const was = before.get(task.id);
      return was ? { ...task, ...was } : task;
    });
  return [next, undo];
}

/**
 * The tasks in `ids` moved to `status`, standing before the task at `index` among those the
 * column shows under `filters`, or after its last; and the function that takes it back. The
 * board's order within a status is the tasks' own order, which the list follows too. The undo
 * puts back each task's status and place, and leaves alone whatever else changed meanwhile.
 */
export function moveTasks(
  tasks: readonly Task[],
  ids: readonly number[],
  status: TaskStatus,
  index: number,
  filters: Filters,
): [Task[], (later: readonly Task[]) => Task[]] {
  const rest: Filters = { ...filters, status: "any" };
  const now = new Date().toISOString();
  const was = new Map<number, { at: number; status: TaskStatus }>();
  tasks.forEach((task, at) => {
    if (ids.includes(task.id)) was.set(task.id, { at, status: task.status });
  });
  const moving = tasks
    .filter((task) => ids.includes(task.id))
    .map((task) =>
      task.status === status ? task : { ...task, status, updated: now },
    );
  const others = tasks.filter((task) => !ids.includes(task.id));
  const shown = others.filter(
    (task) => task.status === status && matches(task, rest),
  );
  const before = shown[index];
  const after = shown.at(-1);
  const at = before
    ? others.indexOf(before)
    : after
      ? others.indexOf(after) + 1
      : others.length;
  const next = [...others.slice(0, at), ...moving, ...others.slice(at)];
  const undo = (later: readonly Task[]) => {
    const back = later.filter((task) => !was.has(task.id));
    const returning = later
      .filter((task) => was.has(task.id))
      .map((task) => {
        const old = was.get(task.id);
        return old ? { ...task, status: old.status } : task;
      })
      .sort((a, b) => (was.get(a.id)?.at ?? 0) - (was.get(b.id)?.at ?? 0));
    for (const task of returning) {
      const place = Math.min(was.get(task.id)?.at ?? back.length, back.length);
      back.splice(place, 0, task);
    }
    return back;
  };
  return [next, undo];
}

/**
 * The task with `label` put on or taken off. No undo: picking it again in the same menu takes
 * it back.
 */
export const labelTask = (
  tasks: readonly Task[],
  id: number,
  label: string,
  on: boolean,
): Task[] =>
  tasks.map((task) =>
    task.id !== id
      ? task
      : {
          ...task,
          labels: on
            ? [...new Set([...task.labels, label])]
            : task.labels.filter((each) => each !== label),
          updated: new Date().toISOString(),
        },
  );

export const deleteTasks = (tasks: readonly Task[], ids: readonly number[]) =>
  tasks.filter((task) => !ids.includes(task.id));

/** A new task on top of the list, with the next id. */
export function createTask(
  tasks: readonly Task[],
  draft: { title: string; assignee: string | null; label: string | null },
): [Task[], Task] {
  const task: Task = {
    id: Math.max(0, ...tasks.map((each) => each.id)) + 1,
    title: draft.title,
    status: "todo",
    assignee: draft.assignee,
    labels: draft.label ? [draft.label] : [],
    related: [],
    body: "",
    updated: new Date().toISOString(),
  };
  return [[task, ...tasks], task];
}

/** "T-42", or "3 tasks": what a toast or a button names. */
export const tasksNamed = (ids: readonly number[]) =>
  ids.length === 1 ? taskKey(ids[0] ?? 0) : `${ids.length} tasks`;
