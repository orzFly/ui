import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { Timestamp } from "@orz/ui/components/timestamp";
import {
  Toolbar,
  ToolbarOverflow,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import { isPlainClick } from "@orz/ui/lib/link";
import { useKeepClear } from "@orz/ui/lib/toast-clearance";
import {
  MarkdownEditor,
  type MarkdownEditorHandle,
} from "@orz/ui-codemirror/components/markdown-editor";
import { Markdown } from "@orz/ui-markdown";
import { clsx } from "clsx";
import {
  ArchiveIcon,
  ArrowLeftIcon,
  ForwardIcon,
  InboxIcon,
  LinkIcon,
  MailIcon,
  SendIcon,
  StarIcon,
  TagIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";
import { type Ref, useImperativeHandle, useRef, useState } from "react";
import { ActionButton } from "./keys.tsx";
import { mailHref } from "./location.ts";
import {
  folderOf,
  INBOX_LABEL_COLORS,
  INBOX_LABELS,
  type InboxMessage,
  type InboxThread,
} from "./mailbox.ts";
import { Face, nameOf } from "./people.tsx";

/**
 * One letter, a card with its writer's face beside it. On a phone the card has the whole width, and
 * the face stands in its head.
 */
function Message({ message }: { message: InboxMessage }) {
  return (
    <li className="grid md:grid-cols-[1.875rem_minmax(0,1fr)] md:gap-x-2.5">
      <Face
        login={message.from}
        className="mt-2 justify-self-center max-md:hidden"
      />
      <Card className="min-w-0 gap-1 pb-3.5">
        <CardHeader className="md:px-4 md:pt-2">
          <Face login={message.from} className="md:hidden" />
          <CardTitle>{nameOf(message.from)}</CardTitle>
          {message.to && message.to.length > 0 && (
            <span>to {message.to.map(nameOf).join(", ")}</span>
          )}
          <Timestamp value={message.at} />
        </CardHeader>
        <CardContent className="md:px-4">
          <Markdown className="min-w-0 max-w-2xl text-ui">
            {message.body}
          </Markdown>
        </CardContent>
      </Card>
    </li>
  );
}

/** What the reply box lets the thread around it do. */
export interface ComposerHandle {
  focus: () => void;
}

/**
 * The reply box, one line to write on that holds its own button, pinned to the bottom of the
 * thread while it scrolls: what goes under it fades into the page. On a phone the on-screen
 * keyboard shrinks only the visual viewport, so `bottom` follows `--orz-vv-bottom`, which
 * `useVisualViewportInsets` writes on the box because it is marked `data-vv-follow`, or the box
 * would sit behind the keyboard it raised.
 */
function Composer({
  onSend,
  ref,
}: {
  onSend: (body: string) => void;
  ref: Ref<ComposerHandle>;
}) {
  const editor = useRef<MarkdownEditorHandle>(null);
  useImperativeHandle(ref, () => ({ focus: () => editor.current?.focus() }));
  // The thread scrolls in a box of its own, so no `useScrollInsets` tells the toasts of it.
  const [box, setBox] = useState<HTMLElement | null>(null);
  useKeepClear(box);
  // Send is never greyed out unexplained: with nothing written it lands on the box, whose
  // placeholder says what goes there.
  const send = (value: string) => {
    if (value.trim() === "") {
      editor.current?.focus();
      return;
    }
    onSend(value.trim());
    editor.current?.setValue("");
    editor.current?.focus();
  };
  return (
    <form
      aria-label="Reply"
      onSubmit={(event) => {
        event.preventDefault();
        send(editor.current?.getValue() ?? "");
      }}
      data-vv-follow=""
      className="sticky z-10 mt-auto bg-linear-to-t from-[calc(100%-0.875rem)] from-background to-transparent pt-4 pb-3 md:mt-0 md:pb-5 md:pl-10"
      style={{ bottom: "var(--orz-vv-bottom, 0px)" }}
    >
      <div
        ref={setBox}
        className="flex items-end gap-2 rounded-[calc(var(--orz-radius-control)+0.375rem)] bg-groove p-1.5 shadow-groove has-[[contenteditable]:focus]:focus-ring forced-colors:border"
      >
        <MarkdownEditor
          ref={editor}
          ariaLabel="Reply"
          placeholder="Reply in markdown…"
          onSubmit={send}
          variant="document"
          className="max-h-[30dvh] min-w-0 flex-1 overflow-y-auto"
        />
        {/* Level with a single line, and with the last of several. */}
        <Button type="submit" className="my-0.5">
          <SendIcon />
          Send
        </Button>
      </div>
    </form>
  );
}

/** What can be done to the open thread; each is undone from the toast it ends in. */
export interface ThreadActions {
  onBack: () => void;
  onArchive: () => void;
  onTrash: () => void;
  onRestore: () => void;
  /** The one action that is not undone from a toast: it asks first. */
  onDeleteForever: () => void;
  onUnread: () => void;
  onStar: () => void;
  onLabel: (label: string, on: boolean) => void;
  onForward: () => void;
  onCopyLink: () => void;
}

/** Back to the list, which closes the thread: a link, so it opens in a tab of its own too. */
function BackLink({ onBack }: { onBack: () => void }) {
  return (
    <ActionButton label="Back to inbox" action="back" asChild>
      <a
        href={mailHref({ thread: null })}
        onClick={(event) => {
          if (!isPlainClick(event)) return;
          event.preventDefault();
          onBack();
        }}
      >
        <ArrowLeftIcon />
      </a>
    </ActionButton>
  );
}

/** The labels a thread wears, and the menu that puts them on and takes them off. */
function ThreadLabels({
  thread,
  onLabel,
}: {
  thread: InboxThread;
  onLabel: ThreadActions["onLabel"];
}) {
  // While the menu is open its button stands still, as the menu hangs from it: a label ticked
  // joins the row once the menu closes.
  const [held, setHeld] = useState<readonly string[] | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {(held ?? thread.labels).map((label) => (
        <Badge key={label} variant="marker" color={INBOX_LABEL_COLORS[label]}>
          {label}
        </Badge>
      ))}
      <DropdownMenu
        onOpenChange={(open) => setHeld(open ? thread.labels : null)}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Labels">
                <TagIcon />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>Labels</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="start" className="w-44">
          <DropdownMenuLabel>Labels</DropdownMenuLabel>
          {INBOX_LABELS.map((label) => (
            <DropdownMenuCheckboxItem
              key={label}
              checked={thread.labels.includes(label)}
              onCheckedChange={(on) => onLabel(label, on)}
              // A reader ticks several in a row; the menu stays open for the next.
              onSelect={(event) => event.preventDefault()}
            >
              <Badge variant="marker" color={INBOX_LABEL_COLORS[label]}>
                {label}
              </Badge>
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function ThreadToolbar({
  thread,
  actions,
  className,
}: {
  thread: InboxThread;
  actions: ThreadActions;
  className?: string;
}) {
  const folder = folderOf(thread);
  return (
    <Toolbar aria-label="Thread actions" className={clsx("-mx-1", className)}>
      {/* Beside the subject the commands stand together at the end; on a row of their own, Star and
          what follows it keep the far end. */}
      <ToolbarSpacer className="hidden @min-[34rem]/reader:block" />
      {folder === "archive" || folder === "trash" ? (
        <ActionButton label="Move to Inbox" onClick={actions.onRestore}>
          {folder === "trash" ? <Undo2Icon /> : <InboxIcon />}
        </ActionButton>
      ) : (
        <ActionButton
          label="Archive"
          action="archive"
          onClick={actions.onArchive}
        >
          <ArchiveIcon />
        </ActionButton>
      )}
      {folder !== "trash" && (
        <ActionButton label="Delete" action="trash" onClick={actions.onTrash}>
          <Trash2Icon />
        </ActionButton>
      )}
      <ActionButton
        label="Mark as unread"
        action="unread"
        onClick={actions.onUnread}
      >
        <MailIcon />
      </ActionButton>
      <ToolbarSpacer className="@min-[34rem]/reader:hidden" />
      <ActionButton
        // A toggle keeps one name and says its state as pressed; "Unstar" would read as pressed Unstar.
        label="Star"
        action="star"
        aria-pressed={thread.starred}
        onClick={actions.onStar}
      >
        <StarIcon className={thread.starred ? "fill-current" : undefined} />
      </ActionButton>
      <ToolbarOverflow contentClassName="w-44">
        <DropdownMenuItem onSelect={actions.onForward}>
          <ForwardIcon />
          Forward
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={actions.onCopyLink}>
          <LinkIcon />
          Copy link
        </DropdownMenuItem>
        {folder === "trash" && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={actions.onDeleteForever}
            >
              <Trash2Icon />
              Delete forever…
            </DropdownMenuItem>
          </>
        )}
      </ToolbarOverflow>
    </Toolbar>
  );
}

/**
 * One conversation: its subject and what can be done to it on one line with the way back to the
 * list, then its labels, the letters and the reply box. Where the pane is narrow the subject takes
 * a line of its own. On a phone it replaces the list, its commands on the app's shell and the
 * conversation on a sheet under them.
 */
export function Thread({
  thread,
  actions,
  onSend,
  composerRef,
  scrollRef,
}: {
  thread: InboxThread;
  actions: ThreadActions;
  onSend: (body: string) => void;
  composerRef: Ref<ComposerHandle>;
  scrollRef: Ref<HTMLDivElement>;
}) {
  // A thread in the bin is read, not answered: Move to Inbox first.
  const canReply = folderOf(thread) !== "trash";
  return (
    <article
      aria-labelledby="inbox-subject"
      className="@container/reader flex min-w-0 flex-1 flex-col"
    >
      <header className="grid max-w-225 shrink-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 md:min-h-12.5 md:pr-6 md:pl-3 @min-[34rem]/reader:grid-cols-[auto_minmax(0,1fr)_12.5rem]">
        <span className="max-md:pl-2">
          <BackLink onBack={actions.onBack} />
        </span>
        <h2
          id="inbox-subject"
          className="col-span-2 row-start-2 text-balance font-semibold text-heading-3 leading-snug max-md:rounded-t-(--orz-radius-paper) max-md:bg-background max-md:px-4 max-md:pt-3.5 max-md:pb-0.5 max-md:shadow-seam @min-[34rem]/reader:col-span-1 @min-[34rem]/reader:col-start-2 @min-[34rem]/reader:row-start-1 md:@min-[34rem]/reader:py-2.5"
        >
          {thread.subject}
        </h2>
        <ThreadToolbar
          thread={thread}
          actions={actions}
          className="col-start-2 row-start-1 py-2.5 max-md:pr-3 md:py-2.25 @min-[34rem]/reader:col-start-3"
        />
      </header>
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto max-md:bg-background"
      >
        <div className="flex min-h-full max-w-225 flex-col px-2 pt-1 md:pr-6 md:pl-3">
          <div className="pb-3 max-md:pl-2 @min-[34rem]/reader:pl-10">
            <ThreadLabels thread={thread} onLabel={actions.onLabel} />
          </div>
          <ol className="grid gap-2.5">
            {thread.messages.map((message) => (
              <Message
                key={`${message.from}-${message.at}`}
                message={message}
              />
            ))}
          </ol>
          {canReply ? (
            <Composer key={thread.id} ref={composerRef} onSend={onSend} />
          ) : (
            <div className="h-5" />
          )}
        </div>
      </div>
    </article>
  );
}
