import { INBOX_THREADS } from "@orz/fixtures/inbox.ts";
import { Button } from "@orz/ui/components/button";
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import { EmptyState } from "@orz/ui/components/empty-state";
import { List, ListItem } from "@orz/ui/components/list";
import { Separator } from "@orz/ui/components/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import { sel } from "@orz/ui/names";
import { ArchiveIcon, Trash2Icon } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";

type Folder = "inbox" | "archive" | "trash" | "gone";
type Move = "archive" | "trash";

const THREADS = INBOX_THREADS.filter(({ folder }) => folder === undefined)
  .slice(0, 4)
  .map(({ id, subject }) => ({ id, subject, folder: "inbox" as Folder }));

const MOVED = { archive: "archived", trash: "moved to Trash" };

const conversations = (n: number) =>
  n === 1 ? "Conversation" : `${n} conversations`;

export function DeleteWithUndo() {
  const [threads, setThreads] = useState(THREADS);
  const [confirming, setConfirming] = useState(false);
  // Kept apart from `confirming` so the dialog keeps its title while it fades out.
  const [deleting, setDeleting] = useState<typeof THREADS>([]);
  const inbox = threads.filter(({ folder }) => folder === "inbox");
  const trash = threads.filter(({ folder }) => folder === "trash");
  // A row's button goes with its row, focus and all: the same button on the row now in its
  // place takes the focus, else the one on the row before it, else the empty inbox.
  const inboxList = useRef<HTMLDivElement>(null);
  const place = useRef<{ row: number; action: Move } | null>(null);
  useLayoutEffect(() => {
    const kept = place.current;
    place.current = null;
    if (!kept || !inboxList.current) return;
    const rows = inboxList.current.querySelectorAll("li");
    const row = rows[Math.min(kept.row, rows.length - 1)];
    const target = row
      ? row.querySelector<HTMLElement>(`[data-action=${kept.action}]`)
      : inboxList.current.querySelector<HTMLElement>(sel("orz-empty-state"));
    target?.focus();
  });
  const fileAs = (id: string, folder: Folder) =>
    setThreads((list) =>
      list.map((thread) => (thread.id === id ? { ...thread, folder } : thread)),
    );
  const move = (id: string, to: Move, button: HTMLElement) => {
    if (document.activeElement === button) {
      place.current = {
        row: inbox.findIndex((thread) => thread.id === id),
        action: to,
      };
    }
    fileAs(id, to);
    toast(`Conversation ${MOVED[to]}`, {
      action: { label: "Undo", onClick: () => fileAs(id, "inbox") },
    });
  };
  const one = deleting.length === 1;
  return (
    <TooltipProvider>
      <div className="grid grid-cols-1 gap-3">
        <List ref={inboxList} variant="collection" framed={inbox.length > 0}>
          {inbox.length > 0 ? (
            <ul>
              {inbox.map(({ id, subject }) => (
                <ListItem key={id} asChild>
                  <li className="flex min-h-row items-center gap-1 pr-1 pl-2.5 touch:min-h-touch">
                    <span className="min-w-0 flex-1 truncate text-ui">
                      {subject}
                    </span>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Archive “${subject}”`}
                          data-action="archive"
                          onClick={(event) =>
                            move(id, "archive", event.currentTarget)
                          }
                        >
                          <ArchiveIcon />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Archive</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Delete “${subject}”`}
                          data-action="trash"
                          onClick={(event) =>
                            move(id, "trash", event.currentTarget)
                          }
                        >
                          <Trash2Icon />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Delete</TooltipContent>
                    </Tooltip>
                  </li>
                </ListItem>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Nothing in Inbox"
              tabIndex={-1}
              className="outline-none"
            >
              New mail lands here. Archive what you have dealt with.
            </EmptyState>
          )}
        </List>
        <Separator />
        <div className="flex items-center gap-2">
          <span className="flex-1 text-muted-foreground text-ui">
            Trash:{" "}
            {trash.length === 0
              ? "empty"
              : conversations(trash.length).toLowerCase()}
          </span>
          <Button
            variant="outline"
            intent="danger"
            size="sm"
            disabled={trash.length === 0}
            onClick={() => {
              setDeleting(trash);
              setConfirming(true);
            }}
          >
            Delete forever…
          </Button>
        </div>
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title={
            one
              ? `Delete “${deleting[0]?.subject}” forever?`
              : `Delete ${deleting.length} conversations forever?`
          }
          description={
            one
              ? "It cannot be restored. To keep it, move it back to the inbox instead."
              : "They cannot be restored. To keep them, move them back to the inbox instead."
          }
          confirmLabel={
            one ? "Delete forever" : `Delete ${deleting.length} conversations`
          }
          destructive
          onConfirm={() => {
            setThreads((list) =>
              list.map((thread) =>
                deleting.some(({ id }) => id === thread.id)
                  ? { ...thread, folder: "gone" }
                  : thread,
              ),
            );
            setConfirming(false);
            // Their Undo would bring back conversations that no longer exist.
            toast.dismiss();
            toast(`${conversations(deleting.length)} deleted forever`);
          }}
        />
      </div>
    </TooltipProvider>
  );
}
