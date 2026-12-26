import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import { Pane, PaneGroup } from "@orz/ui/components/pane";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@orz/ui/components/sheet";
import { TooltipProvider } from "@orz/ui/components/tooltip";
import { useVisualViewportInsets } from "@orz/ui/hooks/viewport-chrome";
import { copyToClipboard } from "@orz/ui/lib/clipboard";
import { sel } from "@orz/ui/names";
import { codeContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";
import { clsx } from "clsx";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Account, Brand, MailBar } from "./bar.tsx";
import { Compose } from "./compose.tsx";
import { type KeyAction, KeysDialog, useMailKeys } from "./keys.tsx";
import {
  closeThread,
  openThread,
  showQuery,
  threadHref,
  useOpenThread,
  useQuery,
} from "./location.ts";
import {
  changeThreads,
  checkMail,
  type Draft,
  draftCount,
  draftOf,
  EMPTY_STATE,
  fileDraft,
  findThread,
  folderOf,
  hasWords,
  INBOX_ME,
  type InboxThread,
  type MailboxState,
  newDraft,
  type ThreadChange,
  unreadIn,
} from "./mailbox.ts";
import { nameOf } from "./people.tsx";
import { Rail, Sidebar } from "./sidebar.tsx";
import { type ComposerHandle, Thread } from "./thread.tsx";
import {
  type BulkActions,
  type Refresh,
  type Search,
  ThreadList,
} from "./thread-list.tsx";

// Fenced code in a message is drawn through the content registry.
const RENDERERS = [codeContent];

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

const rowOf = (id: string, root: ParentNode) =>
  root.querySelector<HTMLElement>(`[data-thread="${CSS.escape(id)}"]`);

const focusRow = (id: string) =>
  rowOf(id, document)?.querySelector("a")?.focus();

/** How far under the list's top edge a row stands; undefined while the list is hidden. */
function rowTop(id: string, list: HTMLElement | null) {
  const row = list && rowOf(id, list);
  if (!list?.clientHeight || !row) return undefined;
  return row.getBoundingClientRect().top - list.getBoundingClientRect().top;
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
 * A mail client: a bar with the search and Compose over the folders and labels in a sidebar, and
 * the conversations on one sheet of paper. With none open they have the sheet to themselves; an
 * open one stands beside them, and they fold into a column. The sidebar folds to a rail where the
 * screen is narrower; below `md` one pane shows at a time, the folders slide in from the left, and
 * a conversation or a new message takes the whole app.
 *
 * It fills the box it is given: the page lays the box out, the app only fills it.
 */
export function Mail() {
  // Once, at the app's root: the reply box, marked `data-vv-follow`, rides `--orz-vv-bottom`.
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
  // Beside one it folds to a column, and its rows change height.
  const listScrollTop = useRef(0);
  const openedAt = useRef<number>(undefined);
  const place = useRef<Place | null>(null);
  const shownThread = useRef(open);
  useLayoutEffect(() => {
    const was = shownThread.current;
    shownThread.current = open;
    if (was === open) return;
    threadScroll.current?.scrollTo(0, 0);
    const box = listScroll.current;
    const id = open ?? was;
    if (!box || id === null) return;
    // Back goes with the pane it closes: the focus returns to the row of what was read last, from
    // an earlier one too, unless what closed the thread took that row away.
    if (open === null && place.current === null) {
      const active = document.activeElement;
      if (
        active === null ||
        active === document.body ||
        active.closest("[data-thread]")
      )
        focusRow(id);
    }
    if (open === null) box.scrollTop = listScrollTop.current;
    // In a list scrolled down the row pressed stays under the pointer. From its top the list keeps
    // to it, and the row only comes into sight, as one reached by a key or left does.
    const from = box.scrollTop > 0 ? openedAt.current : undefined;
    openedAt.current = undefined;
    const top = rowTop(id, box);
    if (top === undefined) return;
    if (from !== undefined) box.scrollTop += top - from;
    else if (top < 0) box.scrollTop += top - 8;
    else {
      const room = box.clientHeight - 64;
      if (top > room) box.scrollTop += top - room;
    }
  }, [open]);
  const openRow = (row: InboxThread) => {
    if (folderOf(row) === "drafts") {
      setDraft(draftOf(row));
      return;
    }
    if (open === null)
      listScrollTop.current = listScroll.current?.scrollTop ?? 0;
    openedAt.current = rowTop(row.id, listScroll.current);
    openThread(row.id);
  };

  // A key, the open thread's own buttons, or a confirmed delete can take the element that had the
  // focus with the thread: its row, its pane, the dialog. The focus goes to the row now in the
  // first one's place, else the one before it, else to the empty state that stands in for the
  // list. The selection bar's own moves hand its focus to its checkbox, so they note no place.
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
        ?.querySelector<HTMLElement>(sel("orz-empty-state"))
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
  const side = { query: search.query, counts, onShow: onSearch };
  const showKeys = () => {
    setMenu(false);
    setKeys(true);
  };

  return (
    <TooltipProvider>
      <ContentRenderers renderers={RENDERERS}>
        {/* Capped at a screen, so in a box with no height of its own the panes still scroll. The
            two widths line the bar up with what stands under it. */}
        <div className="relative flex h-full max-h-dvh min-h-0 flex-col overflow-hidden bg-sidebar text-ui [--mail-column:20rem] [--mail-side:3.5rem] lg:[--mail-column:22.5rem] xl:[--mail-column:27.5rem] xl:[--mail-side:13.25rem] 2xl:[--mail-column:31.25rem]">
          <MailBar
            query={search.query}
            onSearch={onSearch}
            onCompose={() => compose()}
            onKeys={showKeys}
            onMenu={() => setMenu(true)}
            // A conversation takes a phone's whole screen, its own bar on top.
            className={thread && "max-md:hidden"}
          />
          <PaneGroup className="flex min-h-0 flex-1 max-md:bg-transparent">
            <Pane variant="sidebar" edge="end" asChild>
              <aside
                aria-label="Mail"
                data-width="wide"
                className="flex w-(--mail-side) shrink-0 flex-col max-xl:hidden"
              >
                <Sidebar {...side} />
              </aside>
            </Pane>
            <Pane variant="sidebar" edge="end" asChild>
              <aside
                aria-label="Mail"
                className="w-(--mail-side) shrink-0 max-md:hidden xl:hidden"
              >
                <Rail {...side} />
              </aside>
            </Pane>
            <Pane className="flex min-w-0 flex-1 md:relative">
              <section
                aria-label="Mail list"
                className={clsx(
                  "@container/list flex min-w-0 flex-1 flex-col max-md:rounded-t-(--orz-radius-paper) max-md:bg-background max-md:shadow-seam",
                  thread && "max-md:hidden md:w-(--mail-column) md:flex-none",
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
                  bulk={bulk}
                  visible={visible}
                  scrollRef={listScroll}
                />
              </section>
              {thread && (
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
              )}
              {draft && (
                <Compose
                  key={draft.id}
                  draft={draft}
                  reading={thread !== undefined}
                  onClose={closeCompose}
                  onDiscard={discard}
                  onSend={send}
                />
              )}
            </Pane>
          </PaneGroup>
        </div>
        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetContent
            side="left"
            className="gap-0"
            // On the place on screen, which the sheet's own pick, its first button, comes after.
            onOpenAutoFocus={(event) => {
              const here = (event.target as HTMLElement).querySelector(
                "[aria-current=page]",
              );
              if (!(here instanceof HTMLElement)) return;
              event.preventDefault();
              here.focus();
            }}
          >
            <SheetTitle className="sr-only">Folders</SheetTitle>
            <SheetDescription className="sr-only">
              Mail's folders and labels
            </SheetDescription>
            <Brand className="px-4 pt-4.5 pb-2" />
            <Sidebar {...side} />
            <div className="flex flex-row-reverse items-center justify-between px-4 pt-2">
              <Account onKeys={showKeys} />
            </div>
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
