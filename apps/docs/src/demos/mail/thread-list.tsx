import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { EmptyState } from "@orz/ui/components/empty-state";
import {
  List,
  ListItem,
  ListItemSelect,
  ListLabel,
  ListSet,
} from "@orz/ui/components/list";
import { RefreshFailure } from "@orz/ui/components/load-failure";
import { LoadMoreFooter } from "@orz/ui/components/load-more";
import { SelectionBar } from "@orz/ui/components/selection-bar";
import {
  formatTimestamp,
  Timestamp,
  useTimestampOptions,
} from "@orz/ui/components/timestamp";
import {
  ToolbarButton,
  ToolbarItem,
  ToolbarLabel,
} from "@orz/ui/components/toolbar";
import { usePagedAppend } from "@orz/ui/hooks/use-paged-append";
import { useSelection } from "@orz/ui/hooks/use-selection";
import { isPlainClick } from "@orz/ui/lib/link";
import { clsx } from "clsx";
import {
  ArchiveIcon,
  InboxIcon,
  MailIcon,
  MailOpenIcon,
  RefreshCwIcon,
  SquarePenIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import {
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type SetStateAction,
  useMemo,
  useRef,
} from "react";
import { ActionButton } from "./keys.tsx";
import { threadHref } from "./location.ts";
import {
  DEFAULT_QUERY,
  fetchThreads,
  findThread,
  folderOf,
  INBOX_LABEL_COLORS,
  INBOX_ME,
  type InboxThread,
  type MailboxState,
  type Page,
  searchThreads,
} from "./mailbox.ts";
import { Face, nameOf } from "./people.tsx";
import { PLACES, PlaceLink } from "./sidebar.tsx";

/** How long a finger rests on a row before it selects instead of opening. */
const LONG_PRESS_MS = 450;

/** The last message's opening words, its markdown punctuation dropped. */
function snippet(thread: InboxThread): string {
  const body = thread.messages.at(-1)?.body ?? "";
  return body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*(?:[-*+>#]+|\d+\.)\s+/gm, "")
    .replace(/[*_`|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 140);
}

/** Who wrote in a thread, in order, each once; a draft names who it is going to. */
function senders(thread: InboxThread): string {
  if (folderOf(thread) === "drafts" || folderOf(thread) === "sent") {
    const to = thread.messages.at(-1)?.to ?? [];
    return to.length ? `To: ${to.map(nameOf).join(", ")}` : "(no recipient)";
  }
  return [...new Set(thread.messages.map((message) => message.from))]
    .map(nameOf)
    .join(", ");
}

/** Whose face stands for a thread: who started it, or who a message of the reader's went to. */
function faceOf(thread: InboxThread): string {
  const folder = folderOf(thread);
  const first = thread.messages[0];
  const to = thread.messages.at(-1)?.to?.[0];
  if (to !== undefined && (folder === "drafts" || folder === "sent")) return to;
  return first?.from ?? INBOX_ME;
}

/** A run of threads whose last message came on one day, as the reader's clock has it. */
interface Day {
  name: string;
  at: string;
  threads: InboxThread[];
}

function ThreadRow({
  thread,
  open,
  selecting,
  onToggle,
  onOpen,
}: {
  thread: InboxThread;
  open: boolean;
  /** Something is selected: on a touch screen a tap now selects too. */
  selecting: boolean;
  /** Selects the thread, or unselects it, from a long press or a tap. */
  onToggle: () => void;
  onOpen: () => void;
}) {
  const last = thread.messages.at(-1);
  const draft = folderOf(thread) === "drafts";
  const press = useRef<{ timer: number; fired: boolean; touch: boolean }>({
    timer: 0,
    fired: false,
    touch: false,
  });
  const cancelPress = () => clearTimeout(press.current.timer);
  const onPointerDown = (event: ReactPointerEvent) => {
    const touch = event.pointerType === "touch";
    press.current = { timer: 0, fired: false, touch };
    if (!touch) return;
    press.current.timer = window.setTimeout(() => {
      press.current.fired = true;
      onToggle();
      // Not on the page's first press, which Chrome blocks and says so in the console.
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(10);
    }, LONG_PRESS_MS);
  };
  const select = `Select “${thread.subject}”`;
  // Two forms of one row, by the room the list has. In a column it is two lines, and the box
  // stands in for the face; across the page it is one, with room for both.
  return (
    <ListItem asChild current={open} value={thread.id}>
      <li
        data-thread={thread.id}
        className="relative flex items-center gap-2.5 pr-3 pl-3.5 @2xl/list:gap-3 @2xl/list:pl-4.5"
      >
        {/* The dot carries the state for sight; the hidden word for a screen reader. */}
        {thread.unread && (
          <span
            aria-hidden
            className="absolute top-1/2 left-1 size-1.5 -translate-y-1/2 rounded-full bg-primary forced-colors:bg-[CanvasText] @2xl/list:left-1.5"
          />
        )}
        {/* Over the link, which takes a press anywhere else on the row. */}
        <span className="z-1 grid w-6 shrink-0 place-items-center @2xl/list:hidden">
          <ListItemSelect
            icon={<Face login={faceOf(thread)} />}
            aria-label={select}
          />
        </span>
        <span className="z-1 hidden shrink-0 items-center @2xl/list:flex">
          <ListItemSelect aria-label={select} />
        </span>
        <Face login={faceOf(thread)} className="hidden @2xl/list:flex" />
        <a
          href={threadHref(thread.id)}
          aria-current={open ? "true" : undefined}
          onPointerDown={onPointerDown}
          onPointerUp={cancelPress}
          onPointerLeave={cancelPress}
          onPointerCancel={cancelPress}
          onContextMenu={(event) => {
            if (press.current.touch) event.preventDefault();
          }}
          onClick={(event) => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            if (press.current.fired) return;
            if (selecting && press.current.touch) onToggle();
            else onOpen();
          }}
          className="grid min-w-0 flex-1 select-none gap-y-px py-1.5 outline-none [-webkit-touch-callout:none] before:absolute before:inset-0 max-md:py-2.5 @2xl/list:h-10 @2xl/list:grid-cols-[11.875rem_minmax(0,1fr)_auto_4.875rem] @2xl/list:items-center @2xl/list:gap-x-2.5 @2xl/list:py-0"
        >
          <span className="flex min-w-0 items-baseline gap-2 @2xl/list:contents">
            <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
              <span
                className={clsx("truncate", thread.unread && "font-semibold")}
              >
                {thread.unread && <span className="sr-only">Unread: </span>}
                {draft && <span className="mr-1 font-medium">Draft</span>}
                {senders(thread)}
              </span>
              {thread.messages.length > 1 && (
                <span className="text-muted-foreground text-ui-sm tabular-nums">
                  {thread.messages.length}
                </span>
              )}
            </span>
            <span className="flex shrink-0 items-baseline justify-end gap-1 text-muted-foreground text-ui-sm tabular-nums @2xl/list:order-last">
              {thread.starred && (
                <StarIcon
                  aria-label="Starred"
                  className="size-3 self-center fill-current text-foreground"
                />
              )}
              {last && <Timestamp value={last.at} format="time" />}
            </span>
          </span>
          <span className="flex min-w-0 items-baseline gap-2 @2xl/list:contents">
            <span className="min-w-0 flex-1 truncate">
              <span
                data-subject=""
                className={thread.unread ? "font-semibold" : undefined}
              >
                {thread.subject}
              </span>{" "}
              <span className="ml-1 text-muted-foreground text-ui-sm">
                {snippet(thread)}
              </span>
            </span>
            {thread.labels.length > 0 && (
              <>
                <span className="flex shrink-0 gap-1 @2xl/list:hidden">
                  {thread.labels.map((label) => (
                    <Badge
                      key={label}
                      variant="dot"
                      color={INBOX_LABEL_COLORS[label]}
                    >
                      <span className="sr-only">{label}</span>
                    </Badge>
                  ))}
                </span>
                <span className="hidden shrink-0 gap-1.5 @2xl/list:flex">
                  {thread.labels.map((label) => (
                    <Badge
                      key={label}
                      variant="marker"
                      color={INBOX_LABEL_COLORS[label]}
                    >
                      {label}
                    </Badge>
                  ))}
                </span>
              </>
            )}
          </span>
        </a>
      </li>
    </ListItem>
  );
}

/** What the list's toolbar does to the selection. */
export interface BulkActions {
  onArchive: (ids: string[]) => void;
  onTrash: (ids: string[]) => void;
  onRestore: (ids: string[]) => void;
  onRead: (ids: string[], unread: boolean) => void;
  /** Asks before it deletes what is already in the Trash, which cannot be undone. */
  onDeleteForever: (ids: string[]) => void;
}

/** A search as it was submitted: the query, and the mailbox as it stood then. */
export interface Search {
  query: string;
  state: MailboxState;
  /** Counts submissions, so the same query asked again starts over. */
  n: number;
}

/** A check for new mail, as the list's toolbar shows it. */
export interface Refresh {
  pending: boolean;
  /** Why the last check failed; the list stays as it was meanwhile. */
  error: string | undefined;
}

/**
 * The conversations a search found, a groove for each day under one bar. With nothing open it has
 * the whole page and a conversation is one line; beside an open one it is a column and it is two.
 */
export function ThreadList({
  search,
  state,
  open,
  selected,
  onSelected,
  onSearch,
  refresh,
  onRefresh,
  onCompose,
  onOpen,
  bulk,
  visible,
  scrollRef,
}: {
  search: Search;
  state: MailboxState;
  open: string | null;
  selected: ReadonlySet<string>;
  onSelected: Dispatch<SetStateAction<ReadonlySet<string>>>;
  onSearch: (query: string) => void;
  refresh: Refresh;
  onRefresh: () => void;
  onCompose: () => void;
  onOpen: (thread: InboxThread) => void;
  bulk: BulkActions;
  /** Filled with the ids on screen, in order, for the keys that walk them. */
  visible: RefObject<string[]>;
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  // Every page is read against the mailbox as it was when the search ran: a thread read since
  // stays where it was under `is:unread`, and the next page starts where the last one ended.
  const first = useMemo(
    () => searchThreads(search.query, search.state),
    [search],
  );
  const paged = usePagedAppend<Page>(String(search.n));
  const pages = [first, ...paged.pages];
  const next = pages.at(-1)?.next ?? null;
  const focusRequested = useRef(false);
  const loadMore = () => {
    if (next === null) return;
    focusRequested.current = true;
    paged.append(() => fetchThreads(search.query, search.state, next));
  };
  const threads = pages
    .flatMap((page) => page.ids)
    .map((id) => {
      const then = findThread(id, search.state);
      const now = findThread(id, state);
      // One archived, deleted or moved back since leaves the list at once, as in any mail
      // client; one only read stays until the next search.
      if (!then || !now || now.gone || folderOf(then) !== folderOf(now)) {
        return undefined;
      }
      return now;
    })
    .filter((thread) => thread !== undefined);
  visible.current = threads.map((thread) => thread.id);
  // Mail holds the selection rather than the list: its keys act on it too.
  const picked = useMemo(() => [...selected], [selected]);
  const selection = useSelection(visible.current, {
    selected: picked,
    onSelectedChange: (ids) => onSelected(new Set(ids)),
  });

  const shown = threads.filter((thread) => selected.has(thread.id));
  const ids = shown.map((thread) => thread.id);
  const folders = new Set(shown.map(folderOf));
  const allTrash = folders.size === 1 && folders.has("trash");
  const anyUnread = shown.some((thread) => thread.unread);
  const place = PLACES.find((each) => each.query === search.query);

  const clock = useTimestampOptions();
  const days: Day[] = [];
  for (const thread of threads) {
    const at = thread.messages.at(-1)?.at ?? "";
    const name = formatTimestamp(at, "date", clock);
    const day = days.at(-1);
    if (day?.name === name) day.threads.push(thread);
    else days.push({ name, at, threads: [thread] });
  }

  return (
    <>
      <SelectionBar
        count={shown.length}
        total={threads.length}
        onSelectAll={() => onSelected(new Set(visible.current))}
        onClear={() => onSelected(new Set())}
        // On a phone the icons alone, under a finger as well.
        labelCollapse="always"
        // The box on the column of the rows' own.
        className="py-2.25 pr-2 pl-5.25 md:pr-4 md:pl-7.75"
        idle={
          <>
            <ToolbarItem flex minWidth={120}>
              <span className="flex min-w-0 items-baseline gap-2 px-1">
                <h2 className="truncate font-semibold text-title">
                  {place?.title ?? "Search results"}
                </h2>
                <span className="shrink-0 text-muted-foreground text-ui-sm tabular-nums">
                  {threads.length} of {first.total}
                </span>
              </span>
            </ToolbarItem>
            <ActionButton
              label="Refresh"
              disabled={refresh.pending}
              onClick={onRefresh}
            >
              <RefreshCwIcon
                className={refresh.pending ? "animate-spin" : undefined}
              />
            </ActionButton>
          </>
        }
      >
        {folders.has("archive") || folders.has("trash") ? (
          <ActionButton
            label="Move to Inbox"
            variant="secondary"
            onClick={() => bulk.onRestore(ids)}
          >
            <InboxIcon />
            <ToolbarLabel>Move to Inbox</ToolbarLabel>
          </ActionButton>
        ) : (
          <ActionButton
            label="Archive"
            variant="secondary"
            action="archive"
            onClick={() => bulk.onArchive(ids)}
          >
            <ArchiveIcon />
            <ToolbarLabel>Archive</ToolbarLabel>
          </ActionButton>
        )}
        {!folders.has("trash") && (
          <ActionButton
            label="Delete"
            variant="secondary"
            action="trash"
            onClick={() => bulk.onTrash(ids)}
          >
            <Trash2Icon />
            <ToolbarLabel>Delete</ToolbarLabel>
          </ActionButton>
        )}
        <ActionButton
          label={anyUnread ? "Mark as read" : "Mark as unread"}
          variant="secondary"
          action={anyUnread ? "read" : "unread"}
          onClick={() => bulk.onRead(ids, !anyUnread)}
        >
          {anyUnread ? <MailOpenIcon /> : <MailIcon />}
          <ToolbarLabel>
            {anyUnread ? "Mark as read" : "Mark as unread"}
          </ToolbarLabel>
        </ActionButton>
        {allTrash && (
          <ToolbarButton
            intent="danger"
            onClick={() => bulk.onDeleteForever(ids)}
          >
            Delete forever…
          </ToolbarButton>
        )}
      </SelectionBar>
      {refresh.error && (
        <RefreshFailure
          what="the mail"
          detail={refresh.error}
          retrying={refresh.pending}
          onRetry={onRefresh}
          className="px-4 pb-3 md:px-6"
        />
      )}
      {/* From md the room at the sides is for the point an open row has at its end, toward what it opened. */}
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 md:px-4"
      >
        {threads.length === 0 ? (
          place ? (
            <EmptyState
              icon={InboxIcon}
              title={`Nothing in ${place.title}`}
              // Takes the focus when the last thread shown goes.
              tabIndex={-1}
              action={
                (place.query === "in:sent" || place.query === "in:drafts") && (
                  <Button variant="outline" onClick={onCompose}>
                    <SquarePenIcon />
                    Compose
                  </Button>
                )
              }
              className="outline-none"
            >
              {place.empty}
            </EmptyState>
          ) : (
            <EmptyState
              icon={InboxIcon}
              title="No conversations match"
              tabIndex={-1}
              action={
                <Button variant="outline" asChild>
                  <PlaceLink query={DEFAULT_QUERY} onShow={onSearch}>
                    Clear search
                  </PlaceLink>
                </Button>
              }
              className="outline-none"
            >
              Nothing matches <code className="font-mono">{search.query}</code>.
              Try fewer words, or another filter.
            </EmptyState>
          )
        ) : (
          <ListSet selection={selection} className="grid gap-3">
            {days.map((day) => {
              const id = `mail-day-${day.threads[0]?.id}`;
              return (
                <List key={id} variant="listbox" framed beside="md" asChild>
                  <section aria-labelledby={id}>
                    <ListLabel asChild>
                      <h3 className="flex items-baseline gap-2">
                        <Timestamp id={id} value={day.at} format="date" />
                        <span className="font-normal text-muted-foreground tabular-nums">
                          {day.threads.length}
                        </span>
                      </h3>
                    </ListLabel>
                    <ul aria-labelledby={id}>
                      {day.threads.map((thread) => (
                        <ThreadRow
                          key={thread.id}
                          thread={thread}
                          open={thread.id === open}
                          selecting={shown.length > 0}
                          onToggle={() => selection.toggle(thread.id)}
                          onOpen={() => onOpen(thread)}
                        />
                      ))}
                    </ul>
                  </section>
                </List>
              );
            })}
          </ListSet>
        )}
        {(next !== null || paged.error) && (
          <div className="pt-3">
            <LoadMoreFooter
              pending={paged.pending}
              error={paged.error}
              onLoadMore={loadMore}
              focusRequested={focusRequested}
            />
          </div>
        )}
      </div>
    </>
  );
}
