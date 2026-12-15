import type { CompletionValue } from "@orz/query";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import { EmptyState } from "@orz/ui/components/empty-state";
import { List, ListItem, ListItemSelect } from "@orz/ui/components/list";
import { RefreshFailure } from "@orz/ui/components/load-failure";
import { LoadMoreFooter } from "@orz/ui/components/load-more";
import { Pane } from "@orz/ui/components/pane";
import { QueryBox, type ValueRowContent } from "@orz/ui/components/query-box";
import { SelectionBar } from "@orz/ui/components/selection-bar";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@orz/ui/components/sheet";
import { Timestamp } from "@orz/ui/components/timestamp";
import { ToolbarButton, ToolbarItem } from "@orz/ui/components/toolbar";
import { TooltipProvider } from "@orz/ui/components/tooltip";
import { usePagedAppend } from "@orz/ui/hooks/use-paged-append";
import { useQueryHistory } from "@orz/ui/hooks/use-query-history";
import { useSelection } from "@orz/ui/hooks/use-selection";
import { useVisualViewportInsets } from "@orz/ui/hooks/viewport-chrome";
import { copyToClipboard } from "@orz/ui/lib/clipboard";
import { isPlainClick } from "@orz/ui/lib/link";
import { cn } from "@orz/ui/lib/utils";
import { codeContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";
import {
  ArchiveIcon,
  InboxIcon,
  MailIcon,
  MailOpenIcon,
  PanelLeftIcon,
  RefreshCwIcon,
  SearchIcon,
  SquarePenIcon,
  StarIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import {
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type SetStateAction,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { Compose } from "./compose.tsx";
import {
  ActionButton,
  type KeyAction,
  KeysDialog,
  useMailKeys,
} from "./keys.tsx";
import {
  closeThread,
  openThread,
  placeHref,
  showQuery,
  threadHref,
  useOpenThread,
  useQuery,
} from "./location.ts";
import {
  changeThreads,
  checkMail,
  DEFAULT_QUERY,
  type Draft,
  draftCount,
  draftOf,
  EMPTY_STATE,
  fetchThreads,
  fileDraft,
  findThread,
  folderOf,
  hasWords,
  INBOX_LABEL_COLORS,
  INBOX_ME,
  type InboxThread,
  type MailboxState,
  newDraft,
  type Page,
  PROVIDERS,
  SCHEMA,
  searchThreads,
  type ThreadChange,
  unreadIn,
} from "./mailbox.ts";
import { PLACES, PlaceLink, Rail, Sidebar } from "./sidebar.tsx";
import { type ComposerHandle, nameOf, Thread } from "./thread.tsx";

// Fenced code in a message is drawn through the content registry.
const RENDERERS = [codeContent];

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

/** Where the focus stood among the threads shown, before a change that may take its row away. */
interface Place {
  /** The threads shown before the change, in order. */
  order: string[];
  /** Where the first thread the change touched stood in `order`. */
  at: number;
  /** Asked through the confirm, which hands the focus on as it closes. */
  confirmed: boolean;
  /** The open thread the change closes: Back closes it a moment later, and shows a phone the list. */
  closing: string | null;
}

/** A search as it was submitted: the query, and the mailbox as it stood then. */
interface Search {
  query: string;
  state: MailboxState;
  /** Counts submissions, so the same query asked again starts over. */
  n: number;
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
      navigator.vibrate?.(10);
    }, LONG_PRESS_MS);
  };
  return (
    <ListItem asChild current={open} value={thread.id}>
      <li data-thread={thread.id} className="group relative flex items-stretch">
        <span className="flex items-center pl-3">
          <ListItemSelect aria-label={`Select “${thread.subject}”`} />
        </span>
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
          className="grid min-w-0 flex-1 select-none grid-cols-[0.5rem_1fr_auto] items-baseline gap-x-2 gap-y-0.5 px-3 py-2.5 outline-none [-webkit-touch-callout:none] focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          {/* The dot carries the state for sight; the hidden word for a screen reader. */}
          <span
            aria-hidden
            className={cn(
              "size-2 self-center rounded-full",
              thread.unread && "bg-primary",
            )}
          />
          <span
            className={cn(
              "truncate text-ui",
              thread.unread ? "font-semibold" : "text-muted-foreground",
            )}
          >
            {thread.unread && <span className="sr-only">Unread: </span>}
            {draft && (
              <span className="mr-1 font-medium text-foreground">Draft</span>
            )}
            {senders(thread)}
            {thread.messages.length > 1 && (
              <span className="ml-1 font-normal text-muted-foreground text-ui-sm">
                {thread.messages.length}
              </span>
            )}
          </span>
          <span className="flex items-center gap-1 text-muted-foreground text-ui-sm tabular-nums">
            {thread.starred && (
              <StarIcon aria-label="Starred" className="size-3 fill-current" />
            )}
            {last && <Timestamp value={last.at} format="date" />}
          </span>
          <span
            className={cn(
              "col-span-2 col-start-2 truncate text-ui",
              thread.unread && "font-medium",
            )}
          >
            {thread.subject}
          </span>
          <span className="col-span-2 col-start-2 line-clamp-2 text-muted-foreground text-ui-sm md:line-clamp-1">
            {thread.labels.map((label) => (
              <Badge
                key={label}
                variant="marker"
                color={INBOX_LABEL_COLORS[label]}
                className="mr-1 h-4 gap-1 px-1 text-ui-xs"
              >
                {label}
              </Badge>
            ))}
            {snippet(thread)}
          </span>
        </a>
      </li>
    </ListItem>
  );
}

/** What the list's toolbar does to the selection. */
interface BulkActions {
  onArchive: (ids: string[]) => void;
  onTrash: (ids: string[]) => void;
  onRestore: (ids: string[]) => void;
  onRead: (ids: string[], unread: boolean) => void;
  /** Asks before it deletes what is already in the Trash, which cannot be undone. */
  onDeleteForever: (ids: string[]) => void;
}

/** A value offered in the search box, drawn as the rest of the mailbox draws it. */
function drawValue({
  option,
  spec,
}: CompletionValue): ValueRowContent | undefined {
  if (spec.kind !== "named") return undefined;
  if (spec.source === "label") {
    return {
      body: (
        <Badge variant="marker" color={INBOX_LABEL_COLORS[option.value]}>
          {option.value}
        </Badge>
      ),
    };
  }
  if (spec.source === "person") {
    return {
      leading: (
        <Avatar size="sm">
          <AvatarFallback>
            {nameOf(option.value).slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
      ),
    };
  }
  return undefined;
}

/** A check for new mail, as the list's toolbar shows it. */
interface Refresh {
  pending: boolean;
  /** Why the last check failed; the list stays as it was meanwhile. */
  error: string | undefined;
}

function ThreadList({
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
  onMenu,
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
  onMenu: () => void;
  bulk: BulkActions;
  /** Filled with the ids on screen, in order, for the keys that walk them. */
  visible: RefObject<string[]>;
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const [value, setValue] = useState(search.query);
  useEffect(() => setValue(search.query), [search.query]);
  const history = useQueryHistory({
    storageKey: "orz-docs-mail-search-history",
    scope: "mail",
  });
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

  return (
    <>
      <Pane
        purpose="toolbar"
        edge="bottom"
        className="flex shrink-0 items-center gap-1 px-2 py-3.5"
      >
        <ActionButton label="Folders" className="md:hidden" onClick={onMenu}>
          <PanelLeftIcon />
        </ActionButton>
        <QueryBox
          schema={SCHEMA}
          providers={PROVIDERS}
          value={value}
          onValueChange={setValue}
          history={history}
          queryHref={placeHref}
          // Recorded here, not in onSearch, which the sidebar's folders call
          // too: opening a folder searches nothing the reader typed.
          onSubmit={(query) => {
            history.record(query);
            onSearch(query);
          }}
          renderSubmitRow={(query, option) => (
            <div {...option}>
              <SearchIcon
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden
              />
              <span className="truncate">
                {query === "" ? "All mail" : `Search for “${query}”`}
              </span>
            </div>
          )}
          renderValue={drawValue}
          listAlign="start"
          leading={<SearchIcon />}
          inputProps={{
            "aria-label": "Search mail",
            placeholder: "Search, or try is:unread…",
          }}
          className="min-w-0 flex-1"
        />
        {search.query !== DEFAULT_QUERY && (
          <ActionButton label="Clear search" asChild>
            <PlaceLink query={DEFAULT_QUERY} onShow={onSearch}>
              <XIcon />
            </PlaceLink>
          </ActionButton>
        )}
      </Pane>
      <SelectionBar
        edge="bottom"
        count={shown.length}
        total={threads.length}
        onSelectAll={() => onSelected(new Set(visible.current))}
        onClear={() => onSelected(new Set())}
        idle={
          <>
            <ActionButton
              label="Refresh"
              disabled={refresh.pending}
              onClick={onRefresh}
            >
              <RefreshCwIcon
                className={refresh.pending ? "animate-spin" : undefined}
              />
            </ActionButton>
            <ToolbarItem flex minWidth={80}>
              <span className="truncate px-1 font-medium">
                {place?.title ?? "Search results"}
              </span>
            </ToolbarItem>
            <ToolbarItem>
              <span className="px-2 text-muted-foreground text-ui-sm tabular-nums">
                {threads.length} of {first.total}
              </span>
            </ToolbarItem>
          </>
        }
      >
        {folders.has("archive") || folders.has("trash") ? (
          <ActionButton
            label="Move to Inbox"
            onClick={() => bulk.onRestore(ids)}
          >
            <InboxIcon />
          </ActionButton>
        ) : (
          <ActionButton
            label="Archive"
            action="archive"
            onClick={() => bulk.onArchive(ids)}
          >
            <ArchiveIcon />
          </ActionButton>
        )}
        {!folders.has("trash") && (
          <ActionButton
            label="Delete"
            action="trash"
            onClick={() => bulk.onTrash(ids)}
          >
            <Trash2Icon />
          </ActionButton>
        )}
        <ActionButton
          label={anyUnread ? "Mark as read" : "Mark as unread"}
          action={anyUnread ? "read" : "unread"}
          onClick={() => bulk.onRead(ids, !anyUnread)}
        >
          {anyUnread ? <MailOpenIcon /> : <MailIcon />}
        </ActionButton>
        {allTrash && (
          <ToolbarButton
            variant="destructive"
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
          className="border-b px-3 py-2"
        />
      )}
      {/* Room under the last row for the phone's Compose button. */}
      <List
        purpose="listbox"
        selection={selection}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto max-md:pb-20"
        >
          {threads.length === 0 ? (
            place ? (
              <EmptyState
                icon={InboxIcon}
                title={`Nothing in ${place.title}`}
                // Takes the focus when the last thread shown goes.
                tabIndex={-1}
                action={
                  (place.query === "in:sent" ||
                    place.query === "in:drafts") && (
                    <Button variant="outline" onClick={onCompose}>
                      <SquarePenIcon />
                      Compose
                    </Button>
                  )
                }
                className="px-4 py-12 outline-none"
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
                className="px-4 py-12 outline-none"
              >
                Nothing matches{" "}
                <code className="font-mono">{search.query}</code>. Try fewer
                words, or another filter.
              </EmptyState>
            )
          ) : (
            <ul aria-label="Conversations" className="divide-y">
              {threads.map((thread) => (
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
          )}
          {(next !== null || paged.error) && (
            <div className="border-t p-3">
              <LoadMoreFooter
                pending={paged.pending}
                error={paged.error}
                onLoadMore={loadMore}
                focusRequested={focusRequested}
              />
            </div>
          )}
        </div>
      </List>
    </>
  );
}

/** The verb a toast uses for a move into `folder`. */
const MOVED: Record<string, string> = {
  archive: "archived",
  trash: "moved to Trash",
  inbox: "moved to Inbox",
};

const conversations = (n: number) =>
  n === 1 ? "Conversation" : `${n} conversations`;

/**
 * A mail client: folders and labels in a sidebar, the conversations under a search box that
 * takes filters, and the open one beside them, with a compose window docked over the corner.
 * The sidebar folds to a rail where the screen is narrower; below `md` one pane shows at a time,
 * the folders slide in from the left, and a conversation or a new message takes the whole app.
 *
 * It fills the box it is given: the page lays the box out, the app only fills it.
 */
export function Mail() {
  // Once, at the app's root: the reply box, marked `data-vv-follow`, rides `--vv-bottom`.
  useVisualViewportInsets();
  const open = useOpenThread();
  const query = useQuery();
  const [state, setState] = useState<MailboxState>(EMPTY_STATE);
  const [search, setSearch] = useState<Search>({
    query,
    state: EMPTY_STATE,
    n: 0,
  });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [menu, setMenu] = useState(false);
  const [keys, setKeys] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [refresh, setRefresh] = useState<Refresh>({
    pending: false,
    error: undefined,
  });
  const [deleting, setDeleting] = useState<string[]>([]);
  // Kept apart from `deleting` so the dialog keeps its title while it fades out.
  const [confirming, setConfirming] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const visible = useRef<string[]>([]);
  const listScroll = useRef<HTMLDivElement>(null);
  const threadScroll = useRef<HTMLDivElement>(null);
  const composer = useRef<ComposerHandle>(null);

  const rerun = (q: string) => {
    setSelected(new Set());
    setSearch(({ n }) => ({ query: q, state: stateRef.current, n: n + 1 }));
  };
  // The URL leads: a folder picked, a search submitted, or Back, all land here.
  useEffect(() => {
    if (query !== search.query) rerun(query);
  });
  const onSearch = (q: string) => {
    if (q === search.query) rerun(q);
    else showQuery(q);
    setMenu(false);
  };

  const thread = open === null ? undefined : findThread(open, state);

  useEffect(() => {
    if (open === null || !findThread(open, stateRef.current)?.unread) return;
    setState((was) => changeThreads(was, [open], { unread: false })[0]);
  }, [open]);

  // On a phone the list is hidden while a thread is open, and a hidden box forgets its scroll.
  const listScrollTop = useRef(0);
  const shownThread = useRef(open);
  useLayoutEffect(() => {
    const was = shownThread.current;
    shownThread.current = open;
    if (was === open) return;
    threadScroll.current?.scrollTo(0, 0);
    if (open === null && listScroll.current) {
      listScroll.current.scrollTop = listScrollTop.current;
    }
  }, [open]);
  const openRow = (row: InboxThread) => {
    if (folderOf(row) === "drafts") {
      setDraft(draftOf(row));
      return;
    }
    listScrollTop.current = listScroll.current?.scrollTop ?? 0;
    openThread(row.id);
  };

  const focusRow = (id: string) =>
    document
      .querySelector<HTMLElement>(`[data-thread="${CSS.escape(id)}"] a`)
      ?.focus();
  // A key, the open thread's own buttons, or a confirmed delete can take the element that had the
  // focus with the thread: its row, its pane, the dialog. The focus goes to the row now in the
  // first one's place, else the one before it, else to the empty state that stands in for the
  // list. The selection bar's own moves hand its focus to its checkbox, so they note no place.
  const place = useRef<Place | null>(null);
  const keepPlace = (ids: string[], confirmed = false) => {
    const order = [...visible.current];
    const at = order.findIndex((id) => ids.includes(id));
    const closing = open !== null && ids.includes(open) ? open : null;
    place.current = at === -1 ? null : { order, at, confirmed, closing };
  };
  const stillOpen = (kept: Place) =>
    kept.closing !== null && kept.closing === open;
  const takePlace = () => {
    const kept = place.current;
    place.current = null;
    if (!kept) return;
    const { order, at } = kept;
    const now = new Set(visible.current);
    const id = [...order.slice(at), ...order.slice(0, at).reverse()].find(
      (each) => now.has(each),
    );
    if (id !== undefined) focusRow(id);
    else {
      listScroll.current
        ?.querySelector<HTMLElement>("[data-slot=empty-state]")
        ?.focus({ preventScroll: true });
    }
  };
  // After the commit that shows the change, and the thread it closes closed. Focus that is still
  // somewhere then is the user's, and stays.
  useLayoutEffect(() => {
    const kept = place.current;
    if (kept === null || kept.confirmed || stillOpen(kept)) return;
    const active = document.activeElement;
    if (active === null || active === document.body || !active.isConnected) {
      takePlace();
    } else place.current = null;
  });

  /** Applies `patch`, and says so in a toast whose Undo takes back exactly that. */
  const act = (ids: string[], patch: ThreadChange, message: string) => {
    if (ids.length === 0) return;
    const [next, undo] = changeThreads(stateRef.current, ids, patch);
    setState(next);
    setSelected(new Set());
    toast(message, {
      action: { label: "Undo", onClick: () => setState(undo) },
    });
  };
  const move = (ids: string[], folder: "archive" | "trash" | "inbox") => {
    if (open !== null && ids.includes(open)) closeThread();
    act(ids, { folder }, `${conversations(ids.length)} ${MOVED[folder]}`);
  };
  const markRead = (ids: string[], unread: boolean) => {
    if (unread && open !== null && ids.includes(open)) closeThread();
    act(
      ids,
      { unread },
      `${conversations(ids.length)} marked as ${unread ? "unread" : "read"}`,
    );
  };
  const askDeleteForever = (ids: string[]) => {
    if (ids.length === 0) return;
    setDeleting(ids);
    setConfirming(true);
  };
  const deleteForever = () => {
    keepPlace(deleting, true);
    if (open !== null && deleting.includes(open)) closeThread();
    setState((was) => changeThreads(was, deleting, { gone: true })[0]);
    setSelected(new Set());
    setConfirming(false);
    toast(`${conversations(deleting.length)} deleted forever`);
  };
  const checkForMail = () => {
    setRefresh((was) => ({ ...was, pending: true }));
    checkMail().then(
      () => {
        setRefresh({ pending: false, error: undefined });
        rerun(search.query);
      },
      (error: Error) => setRefresh({ pending: false, error: error.message }),
    );
  };
  const star = (id: string) => {
    const was = findThread(id, stateRef.current);
    if (!was) return;
    setState((s) => changeThreads(s, [id], { starred: !was.starred })[0]);
  };

  const bulk: BulkActions = {
    onArchive: (ids) => move(ids, "archive"),
    onTrash: (ids) => move(ids, "trash"),
    onRestore: (ids) => move(ids, "inbox"),
    onRead: markRead,
    onDeleteForever: askDeleteForever,
  };

  const reply = (body: string) => {
    if (open === null) return;
    setState((was) => ({
      ...was,
      replies: {
        ...was.replies,
        [open]: [
          ...(was.replies[open] ?? []),
          { from: INBOX_ME, at: new Date().toISOString(), body },
        ],
      },
    }));
    // After the commit that adds it: the new message lands above the reply box. A scroll of
    // the script's own is not covered by the stylesheet's reduced motion, so it asks first.
    requestAnimationFrame(() => {
      const pane = threadScroll.current;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      pane?.scrollTo({
        top: pane.scrollHeight,
        behavior: still ? "auto" : "smooth",
      });
    });
  };

  const compose = (from?: Draft) => {
    setMenu(false);
    setDraft(from ?? newDraft());
  };
  // A list showing drafts or sent mail has to be asked again to show what just went there.
  const refile = (next: MailboxState) => {
    stateRef.current = next;
    setState(next);
    rerun(search.query);
  };
  const closeCompose = (closing: Draft) => {
    setDraft(null);
    if (!hasWords(closing)) return;
    const before = stateRef.current;
    refile(fileDraft(before, closing, "drafts"));
    toast("Saved to Drafts", {
      action: {
        label: "Undo",
        onClick: () => {
          refile(before);
          setDraft(closing);
        },
      },
    });
  };
  const discard = (closing: Draft) => {
    setDraft(null);
    const before = stateRef.current;
    if (!findThread(closing.id, before)) {
      if (!hasWords(closing)) return;
      toast("Message discarded", {
        action: { label: "Undo", onClick: () => setDraft(closing) },
      });
      return;
    }
    refile(changeThreads(before, [closing.id], { gone: true })[0]);
    toast("Draft discarded", {
      action: { label: "Undo", onClick: () => refile(before) },
    });
  };
  const send = (sending: Draft) => {
    setDraft(null);
    const before = stateRef.current;
    refile(fileDraft(before, sending, "sent"));
    toast("Message sent", {
      action: {
        label: "Undo",
        onClick: () => {
          refile(before);
          setDraft(sending);
        },
      },
    });
  };
  const forward = () => {
    if (!thread) return;
    const last = thread.messages.at(-1);
    setDraft({
      ...newDraft(),
      subject: `Fwd: ${thread.subject}`,
      body: last
        ? `\n\n> From ${nameOf(last.from)}:\n>\n${last.body.replace(/^/gm, "> ")}`
        : "",
    });
  };
  const copyLink = () => {
    if (open === null) return;
    void copyToClipboard(
      new URL(threadHref(open), location.href).href,
      "Link copied",
    );
  };

  /** What a key acts on: the open thread, else the selection, else the focused row. */
  const targets = (): string[] => {
    if (open !== null) return [open];
    if (selected.size > 0) return [...selected];
    const row = document.activeElement?.closest<HTMLElement>("[data-thread]");
    return row?.dataset.thread ? [row.dataset.thread] : [];
  };
  const step = (by: 1 | -1) => {
    const ids = visible.current;
    const at = open ?? targets()[0];
    const i = at === undefined ? -1 : ids.indexOf(at);
    const to = ids[Math.max(0, Math.min(ids.length - 1, i + by))];
    if (to === undefined) return;
    if (open !== null) openThread(to);
    else focusRow(to);
  };
  useMailKeys((action: KeyAction) => {
    if (draft !== null && action !== "help") return;
    const ids = targets();
    const one = ids[0] === undefined ? undefined : findThread(ids[0], state);
    switch (action) {
      case "next":
        return step(1);
      case "previous":
        return step(-1);
      case "open":
        if (one && open === null) openRow(one);
        return;
      case "back":
        if (open !== null) closeThread();
        return;
      case "select":
        if (one && open === null) {
          const next = new Set(selected);
          if (next.has(one.id)) next.delete(one.id);
          else next.add(one.id);
          setSelected(next);
        }
        return;
      case "archive":
        keepPlace(ids);
        return move(ids, "archive");
      case "trash":
        if (one && folderOf(one) === "trash") return askDeleteForever(ids);
        keepPlace(ids);
        return move(ids, "trash");
      case "star":
        if (one) star(one.id);
        return;
      case "unread":
        keepPlace(ids);
        return markRead(ids, true);
      case "read":
        return markRead(ids, false);
      case "compose":
        return compose();
      case "reply":
        composer.current?.focus();
        return;
      case "help":
        setKeys(true);
    }
  });

  const counts: Record<string, number> = {
    "in:inbox": unreadIn("inbox", state),
    "in:drafts": draftCount(state),
  };
  const side = {
    query: search.query,
    counts,
    onShow: onSearch,
    onCompose: () => compose(),
    onKeys: () => {
      setMenu(false);
      setKeys(true);
    },
  };

  return (
    <TooltipProvider>
      <ContentRenderers renderers={RENDERERS}>
        {/* Capped at a screen, so in a box with no height of its own the panes still scroll. */}
        <Pane
          purpose="app"
          className="relative flex h-full max-h-dvh min-h-0 overflow-hidden"
        >
          <Pane purpose="sidebar" edge="end" asChild>
            <aside
              aria-label="Mail"
              data-width="wide"
              className="w-60 shrink-0 max-xl:hidden"
            >
              <Sidebar {...side} />
            </aside>
          </Pane>
          <Pane purpose="sidebar" edge="end" asChild>
            <aside
              aria-label="Mail"
              className="w-14 shrink-0 max-md:hidden xl:hidden"
            >
              <Rail {...side} />
            </aside>
          </Pane>
          <Pane purpose="panel" edge={{ md: "end" }} asChild>
            <section
              aria-label="Mail list"
              className={cn(
                "flex min-w-0 flex-col max-md:flex-1 md:w-80 md:shrink-0 lg:w-96",
                thread && "max-md:hidden",
              )}
            >
              <ThreadList
                search={search}
                state={state}
                open={open}
                selected={selected}
                onSelected={setSelected}
                onSearch={onSearch}
                refresh={refresh}
                onRefresh={checkForMail}
                onCompose={() => compose()}
                onOpen={openRow}
                onMenu={() => setMenu(true)}
                bulk={bulk}
                visible={visible}
                scrollRef={listScroll}
              />
              {/* The phone's Compose sits under the thumb; a wide screen's is in the sidebar. */}
              <Button
                size="lg"
                onClick={() => compose()}
                className="absolute right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-20 rounded-2xl shadow-lg md:hidden"
              >
                <SquarePenIcon />
                Compose
              </Button>
            </section>
          </Pane>
          <div
            className={cn(
              "flex min-w-0 flex-1 flex-col",
              !thread && "max-md:hidden",
            )}
          >
            {thread ? (
              <Thread
                thread={thread}
                onSend={reply}
                composerRef={composer}
                scrollRef={threadScroll}
                actions={{
                  onBack: closeThread,
                  onArchive: () => {
                    keepPlace([thread.id]);
                    move([thread.id], "archive");
                  },
                  onTrash: () => {
                    keepPlace([thread.id]);
                    move([thread.id], "trash");
                  },
                  onRestore: () => {
                    keepPlace([thread.id]);
                    move([thread.id], "inbox");
                  },
                  onDeleteForever: () => askDeleteForever([thread.id]),
                  onUnread: () => {
                    keepPlace([thread.id]);
                    markRead([thread.id], true);
                  },
                  onStar: () => star(thread.id),
                  onLabel: (label, on) =>
                    setState(
                      (s) =>
                        changeThreads(s, [thread.id], {
                          labels: on
                            ? [...thread.labels, label]
                            : thread.labels.filter((each) => each !== label),
                        })[0],
                    ),
                  onForward: forward,
                  onCopyLink: copyLink,
                }}
              />
            ) : (
              <Pane
                purpose="document"
                className="grid flex-1 place-content-center justify-items-center gap-2 p-8 text-center"
              >
                <InboxIcon
                  className="size-8 text-muted-foreground"
                  aria-hidden
                />
                <p className="text-muted-foreground">
                  Pick a conversation to read it.
                </p>
              </Pane>
            )}
          </div>
          {draft && (
            <Compose
              key={draft.id}
              draft={draft}
              onClose={closeCompose}
              onDiscard={discard}
              onSend={send}
            />
          )}
        </Pane>
        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetContent side="left" className="w-72 gap-0 p-0">
            <SheetTitle className="sr-only">Folders</SheetTitle>
            <SheetDescription className="sr-only">
              Mail's folders and labels
            </SheetDescription>
            <Sidebar {...side} />
          </SheetContent>
        </Sheet>
        <KeysDialog open={keys} onOpenChange={setKeys} />
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={
            deleting.length === 1
              ? `Delete “${findThread(deleting[0] ?? "", state)?.subject}” forever?`
              : `Delete ${deleting.length} conversations forever?`
          }
          description={
            deleting.length === 1
              ? "It cannot be restored. To keep it, move it back to the inbox instead."
              : "They cannot be restored. To keep them, move them back to the inbox instead."
          }
          confirmLabel={
            deleting.length === 1
              ? "Delete forever"
              : `Delete ${deleting.length} conversations`
          }
          destructive
          onConfirm={deleteForever}
          onCloseAutoFocus={(event) => {
            const kept = place.current;
            if (!kept?.confirmed) return;
            event.preventDefault();
            // Left to the effect above while the thread it closes is still open.
            kept.confirmed = false;
            if (!stillOpen(kept)) takePlace();
          }}
        />
      </ContentRenderers>
    </TooltipProvider>
  );
}
