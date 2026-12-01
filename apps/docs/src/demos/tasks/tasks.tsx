import {
  TASK_LABELS,
  TASKS,
  type Task,
  type TaskStatus,
} from "@orz/fixtures/tasks.ts";
import type { BoardMove } from "@orz/ui/components/board";
import { Button } from "@orz/ui/components/button";
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import { EmptyState } from "@orz/ui/components/empty-state";
import { LoadMoreFooter } from "@orz/ui/components/load-more";
import { Pane } from "@orz/ui/components/pane";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { Separator } from "@orz/ui/components/separator";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@orz/ui/components/sheet";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSearch,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import { TooltipProvider } from "@orz/ui/components/tooltip";
import { usePagedAppend } from "@orz/ui/hooks/use-paged-append";
import { useSelection } from "@orz/ui/hooks/use-selection";
import { useSweepSelect } from "@orz/ui/hooks/use-sweep-select";
import { copyToClipboard } from "@orz/ui/lib/clipboard";
import {
  KanbanIcon,
  ListIcon,
  ListTodoIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { toast } from "sonner";
import {
  boardColumns,
  changeTasks,
  createTask,
  DEFAULT_FILTERS,
  deleteTasks,
  type Filters,
  fetchTasks,
  isOpen,
  labelTask,
  matches,
  moveTasks,
  type Page,
  personOf,
  searchTasks,
  statusLabel,
  type TaskChange,
  taskKey,
  tasksNamed,
} from "./board.ts";
import { type DetailActions, TaskDetails } from "./details.tsx";
import { FilterBar } from "./filters.tsx";
import {
  closeTask,
  openTask,
  showView,
  type TaskView,
  taskHref,
  useOpenTask,
  useView,
} from "./location.ts";
import { NewTaskDialog } from "./new-task.tsx";
import { IconButton } from "./parts.tsx";
import { TaskBoard } from "./task-board.tsx";
import { type RowActions, TaskTable } from "./task-table.tsx";

/** Tailwind's `lg`: from here the details sit beside the list, below it they slide over it. */
const WIDE = "(min-width: 1024px)";

function subscribeWide(onChange: () => void) {
  const list = matchMedia(WIDE);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

/** Wide on the server, which renders no details either way. */
const useWide = () =>
  useSyncExternalStore(
    subscribeWide,
    () => matchMedia(WIDE).matches,
    () => true,
  );

/** Where the focus stood among the tasks shown, before a change that may take its row away. */
interface Place {
  /** The tasks shown before the change, in order. */
  order: number[];
  /** Where the first task the change touched stood in `order`. */
  at: number;
  /** Asked through the confirm, which hands the focus on as it closes. */
  confirmed: boolean;
}

/** A search as it was run: the filters, and the tasks as they stood then. */
interface Search {
  filters: Filters;
  tasks: readonly Task[];
  /** Counts runs, so the same filters asked again start over. */
  n: number;
}

/**
 * A task list as an app would write one: a table filtered from its toolbar, a menu on each row,
 * a details pane beside the list on a wide screen and a sheet over it on a narrow one, and bulk
 * actions that undo where they can and ask where they cannot.
 *
 * It fills the box it is given: the page lays the box out, the app only fills it.
 */
export function Tasks() {
  const [tasks, setTasks] = useState<readonly Task[]>(TASKS);
  // The filter, the details and a new task all pick from it, so a label made in one is in all.
  const [labels, setLabels] = useState<readonly string[]>(TASK_LABELS);
  const [search, setSearch] = useState<Search>({
    filters: DEFAULT_FILTERS,
    tasks: TASKS,
    n: 0,
  });
  const [deleting, setDeleting] = useState<number[]>([]);
  // Kept apart from `deleting` so the dialog keeps its wording while it fades out.
  const [confirming, setConfirming] = useState(false);
  const [creating, setCreating] = useState(false);
  const openId = useOpenTask();
  const view = useView();
  const wide = useWide();

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const filters = search.filters;

  const run = (next: Filters) => {
    selection.clear();
    setSearch(({ n }) => ({
      filters: next,
      tasks: tasksRef.current,
      n: n + 1,
    }));
  };
  const filter = (patch: Partial<Filters>) => run({ ...filters, ...patch });

  // Every page is read against the tasks as they were when the search ran, so the next page
  // starts where the last one ended however the list has changed since.
  const first = useMemo(
    () => searchTasks(search.tasks, search.filters),
    [search],
  );
  const paged = usePagedAppend<Page>(String(search.n));
  const pages = [first, ...paged.pages];
  const next = pages.at(-1)?.next ?? null;
  const loaded = pages.reduce((sum, page) => sum + page.ids.length, 0);
  const focusRequested = useRef(false);
  const loadMore = () => {
    if (next === null) return;
    focusRequested.current = true;
    paged.append(() => fetchTasks(search.tasks, search.filters, next));
  };
  // A task that no longer matches leaves the list at once; Undo brings it back to its place.
  const rows = pages
    .flatMap((page) => page.ids)
    .map((id) => tasks.find((task) => task.id === id))
    .filter(
      (task): task is Task => task !== undefined && matches(task, filters),
    );
  // The board holds every match at once, read from the tasks as they stand: a task whose status
  // changes moves to its column there and then.
  const columns = view === "board" ? boardColumns(tasks, filters) : [];
  const boardTasks = columns.flatMap((column) => column.tasks);
  const onBoard = boardTasks.length;
  const shown = view === "board" ? boardTasks : rows;
  // A task that leaves the list or the board leaves the selection with it.
  const selection = useSelection(shown.map((task) => task.id));
  const sweep = useSweepSelect({
    isSelected: selection.isSelected,
    paint: selection.paint,
    parse: Number,
  });

  // A change can take the element that had the focus with it: the row, the row's menu, the bar's
  // buttons, the confirm that asked. The focus goes to the row now in the first changed one's
  // place, else the one before it, else to the empty state that stands in for the list.
  const list = useRef<HTMLElement>(null);
  const place = useRef<Place | null>(null);
  const keepPlace = (ids: number[], confirmed = false) => {
    place.current = null;
    const active = document.activeElement;
    // Focus anywhere else, in the details say, outlives the change.
    const held =
      active !== null &&
      (confirmed ||
        list.current?.contains(active) ||
        active.closest("[role=menu]") !== null);
    if (!held) return;
    const order = shown.map((each) => each.id);
    const at = order.findIndex((id) => ids.includes(id));
    if (at !== -1) place.current = { order, at, confirmed };
  };
  const takePlace = () => {
    const kept = place.current;
    place.current = null;
    const root = list.current;
    if (!kept || !root) return;
    const { order, at } = kept;
    const link = [...order.slice(at), ...order.slice(0, at).reverse()]
      .map((id) => root.querySelector<HTMLElement>(`[data-task="${id}"] a`))
      .find((each) => each !== null);
    const target =
      link ?? root.querySelector<HTMLElement>("[data-slot=empty-state]");
    target?.focus({ preventScroll: true });
  };
  // After the commit that shows the change. Focus that is still somewhere is the user's, and stays.
  useLayoutEffect(() => {
    if (place.current === null || place.current.confirmed) return;
    const active = document.activeElement;
    if (active === null || active === document.body || !active.isConnected) {
      takePlace();
    } else place.current = null;
  });

  const openCounts: Record<string, number> = {};
  for (const task of tasks) {
    if (task.assignee && isOpen(task)) {
      openCounts[task.assignee] = (openCounts[task.assignee] ?? 0) + 1;
    }
  }

  /** Applies `patch`, and says so in a toast whose Undo takes back exactly that. */
  const change = (ids: number[], patch: TaskChange, message: string) => {
    if (ids.length === 0) return;
    const [changed, undo] = changeTasks(tasksRef.current, ids, patch);
    keepPlace(ids);
    setTasks(changed);
    selection.clear();
    toast(message, {
      action: { label: "Undo", onClick: () => setTasks(undo) },
    });
  };
  const close = (ids: number[]) =>
    change(ids, { status: "closed" }, `Closed ${tasksNamed(ids)}`);
  const reopen = (ids: number[]) =>
    change(ids, { status: "todo" }, `Reopened ${tasksNamed(ids)}`);
  const assign = (id: number, login: string | null) =>
    change(
      [id],
      { assignee: login },
      login === null
        ? `Unassigned ${taskKey(id)}`
        : `Assigned ${taskKey(id)} to ${personOf(login)?.name ?? login}`,
    );
  /** A drop or an Alt+arrow on the board: the status changes, and says so where it does. */
  const move = ({ ids, to }: BoardMove) => {
    const moved = ids.map(Number);
    const status = to.column as TaskStatus;
    const leaving = tasksRef.current.some(
      (each) => moved.includes(each.id) && each.status !== status,
    );
    const [next, undo] = moveTasks(
      tasksRef.current,
      moved,
      status,
      to.index,
      filters,
    );
    tasksRef.current = next;
    keepPlace(moved);
    setTasks(next);
    if (!leaving) return;
    toast(`Moved ${tasksNamed(moved)} to ${statusLabel(status)}`, {
      action: { label: "Undo", onClick: () => setTasks(undo) },
    });
  };
  const copyLink = (id: number) => {
    void copyToClipboard(
      new URL(taskHref(id), location.href).href,
      "Link copied",
    );
  };
  const askDelete = (ids: number[]) => {
    if (ids.length === 0) return;
    setDeleting(ids);
    setConfirming(true);
  };
  const confirmDelete = () => {
    keepPlace(deleting, true);
    setConfirming(false);
    if (openId !== null && deleting.includes(openId)) closeTask();
    setTasks(deleteTasks(tasksRef.current, deleting));
    selection.clear();
    toast(`Deleted ${tasksNamed(deleting)}`);
  };

  const actions: RowActions = {
    onOpen: openTask,
    onClose: close,
    onReopen: reopen,
    onAssign: assign,
    onCopyLink: copyLink,
    onDelete: askDelete,
    onShowTheirs: (login) => filter({ assignee: login }),
  };

  const task =
    openId === null ? undefined : tasks.find((each) => each.id === openId);
  const detailActions: DetailActions | undefined = task && {
    onStatus: (status) =>
      change(
        [task.id],
        { status },
        `${taskKey(task.id)} is ${statusLabel(status)}`,
      ),
    onAssign: (login) => assign(task.id, login),
    // No toast, unlike the status: the menu shows the result, and picking it again undoes it.
    onLabel: (label, on) =>
      setTasks((all) => labelTask(all, task.id, label, on)),
    onCreateLabel: (label) => {
      setLabels((all) => [...all, label]);
      setTasks((all) => labelTask(all, task.id, label, true));
    },
    onClose: () => close([task.id]),
    onReopen: () => reopen([task.id]),
    onDelete: () => askDelete([task.id]),
    onOpen: openTask,
  };

  const pickedRows = shown.filter((each) => selection.isSelected(each.id));
  const picked = pickedRows.map((each) => each.id);
  const allClosed =
    pickedRows.length > 0 && pickedRows.every((each) => !isOpen(each));
  const pickedName = picked.length === 1 ? "1 task" : `${picked.length} tasks`;
  const empty = view === "board" ? onBoard === 0 : rows.length === 0;

  return (
    <TooltipProvider>
      {/* Capped at a screen, so in a box with no height of its own the table still scrolls. */}
      <Pane
        purpose="app"
        className="flex h-full max-h-dvh min-h-0 overflow-hidden"
      >
        <Pane purpose="panel" asChild>
          <section
            ref={list}
            aria-labelledby="tasks-title"
            className="flex min-w-0 flex-1 flex-col"
          >
            <Toolbar
              edge="bottom"
              size="sm"
              aria-label="Tasks toolbar"
              className="gap-2 px-2 py-2 md:px-4"
            >
              <h2 id="tasks-title" className="mr-2 font-semibold">
                Tasks
              </h2>
              <SegmentedControl
                aria-label="View"
                value={view}
                onValueChange={(next) => {
                  selection.clear();
                  showView(next as TaskView);
                }}
                priority={1}
                toolbarActive={view !== "list"}
              >
                <SegmentedControlItem value="list">
                  <ListIcon />
                  List
                </SegmentedControlItem>
                <SegmentedControlItem value="board">
                  <KanbanIcon />
                  Board
                </SegmentedControlItem>
              </SegmentedControl>
              <ToolbarSearch
                label="Search tasks"
                placeholder="Search…"
                minWidth={140}
                maxWidth={256}
                value={filters.text}
                onValueChange={(text) => filter({ text })}
              />
              <FilterBar filters={filters} labels={labels} onChange={filter} />
              <ToolbarSpacer />
              <ToolbarButton
                variant="default"
                priority="pin"
                onClick={() => setCreating(true)}
              >
                <PlusIcon />
                New task…
              </ToolbarButton>
            </Toolbar>
            <div className="flex min-h-0 flex-1 flex-col *:data-[slot=table-container]:min-h-0 *:data-[slot=table-container]:flex-1 *:data-[slot=table-container]:overflow-auto">
              {empty ? (
                <Pane purpose="document" className="flex-1 px-4 py-12">
                  <EmptyState
                    icon={ListTodoIcon}
                    title="No tasks match"
                    // Takes the focus when the last task shown goes.
                    tabIndex={-1}
                    className="outline-none"
                    action={
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => run(DEFAULT_FILTERS)}
                      >
                        Clear filters
                      </Button>
                    }
                  >
                    Try another filter, or fewer words.
                  </EmptyState>
                </Pane>
              ) : view === "board" ? (
                <TaskBoard
                  columns={columns}
                  openId={openId}
                  actions={actions}
                  selected={selection.selected}
                  onSelectedChange={(ids) => {
                    selection.clear();
                    selection.paint(ids, true);
                  }}
                  onMove={move}
                />
              ) : (
                <TaskTable
                  tasks={rows}
                  selection={selection}
                  onPointerDownCapture={sweep.onPointerDownCapture}
                  openId={openId}
                  openCounts={openCounts}
                  actions={actions}
                  footer={
                    (next !== null || paged.error) && (
                      <div className="grid justify-items-center gap-1">
                        <LoadMoreFooter
                          pending={paged.pending}
                          error={paged.error}
                          onLoadMore={loadMore}
                          focusRequested={focusRequested}
                        />
                        <span className="text-muted-foreground text-ui-sm tabular-nums">
                          {first.total - loaded} more
                        </span>
                      </div>
                    )
                  }
                />
              )}
            </div>
            {/* The safe area pads below the bar, so a style that tightens the bar keeps clear of it. */}
            <footer className="shrink-0 pb-[max(0px,calc(env(safe-area-inset-bottom)-9.5px))]">
              <Pane
                purpose="toolbar"
                edge="top"
                className="flex items-center gap-2 px-2 py-[9.5px] text-ui md:px-4"
              >
                {picked.length > 0 ? (
                  <>
                    <IconButton
                      label="Clear selection"
                      onClick={selection.clear}
                    >
                      <XIcon />
                    </IconButton>
                    {allClosed ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => reopen(picked)}
                      >
                        Reopen {pickedName}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => close(picked)}
                      >
                        Close {pickedName}
                      </Button>
                    )}
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => askDelete(picked)}
                    >
                      Delete {pickedName}…
                    </Button>
                  </>
                ) : (
                  // As tall as the buttons it stands for, so the bar keeps its height.
                  <span className="flex min-h-control items-center text-muted-foreground tabular-nums">
                    {view === "board"
                      ? `${onBoard} ${onBoard === 1 ? "task" : "tasks"}`
                      : `${rows.length} of ${first.total} tasks`}
                  </span>
                )}
              </Pane>
            </footer>
          </section>
        </Pane>
        {task && detailActions && wide && (
          <Pane purpose="panel" edge="start" asChild>
            <aside
              aria-labelledby="task-details-title"
              className="flex w-96 shrink-0 flex-col"
            >
              <div className="flex items-start gap-2 p-4">
                <div className="grid min-w-0 flex-1 gap-1">
                  <span className="font-mono text-muted-foreground text-ui-sm">
                    {taskKey(task.id)}
                  </span>
                  <h2
                    id="task-details-title"
                    className="font-semibold text-lg leading-snug"
                  >
                    {task.title}
                  </h2>
                </div>
                <IconButton label="Close details" onClick={closeTask}>
                  <XIcon />
                </IconButton>
              </div>
              <Separator />
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                <TaskDetails
                  task={task}
                  tasks={tasks}
                  labels={labels}
                  actions={detailActions}
                />
              </div>
            </aside>
          </Pane>
        )}
      </Pane>
      <Sheet
        open={task !== undefined && !wide}
        onOpenChange={(open) => {
          if (!open) closeTask();
        }}
      >
        <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
          {task && detailActions && (
            <>
              <SheetHeader>
                {/* Clear of the close button, which sits over the header's corner. */}
                <SheetTitle className="pr-8">{task.title}</SheetTitle>
                <SheetDescription className="font-mono text-ui-sm">
                  {taskKey(task.id)}
                </SheetDescription>
              </SheetHeader>
              <Separator />
              <SheetBody className="flex-1 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                <TaskDetails
                  task={task}
                  tasks={tasks}
                  labels={labels}
                  actions={detailActions}
                />
              </SheetBody>
            </>
          )}
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete ${tasksNamed(deleting)}?`}
        description={`${deleting.length === 1 ? "It goes" : "They go"} for good, with ${deleting.length === 1 ? "its" : "their"} description and links. Close ${deleting.length === 1 ? "it" : "them"} instead to keep the history.`}
        confirmLabel={`Delete ${deleting.length === 1 ? "task" : `${deleting.length} tasks`}`}
        destructive
        onConfirm={confirmDelete}
        onCloseAutoFocus={(event) => {
          if (!place.current?.confirmed) return;
          event.preventDefault();
          takePlace();
        }}
      />
      <NewTaskDialog
        labels={labels}
        open={creating}
        onOpenChange={setCreating}
        onCreate={(draft) => {
          const [created, made] = createTask(tasksRef.current, draft);
          tasksRef.current = created;
          setTasks(created);
          setCreating(false);
          run(filters);
          openTask(made.id);
          toast(`Created ${taskKey(made.id)}`);
        }}
      />
    </TooltipProvider>
  );
}
