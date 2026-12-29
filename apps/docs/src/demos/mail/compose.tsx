import { Button } from "@orz/ui/components/button";
import { Input } from "@orz/ui/components/input";
import { Window, WindowTitleBar } from "@orz/ui/components/window";
import {
  MarkdownEditor,
  type MarkdownEditorHandle,
} from "@orz/ui-codemirror/components/markdown-editor";
import { clsx } from "clsx";
import {
  Maximize2Icon,
  Minimize2Icon,
  MinusIcon,
  SendIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { ActionButton } from "./keys.tsx";
import { type Draft, INBOX_ME, INBOX_PEOPLE, recipientsOf } from "./mailbox.ts";

/** How the window sits: docked at the foot of the sheet, folded to its title, or grown. */
type Size = "docked" | "minimised" | "expanded";

/** Why `to` cannot be sent to, or null when it can. */
function recipientError(to: string): string | null {
  const logins = recipientsOf(to);
  if (logins.length === 0) return "Add at least one recipient.";
  const unknown = logins.filter(
    (login) => !(login in INBOX_PEOPLE) || login === INBOX_ME,
  );
  if (unknown.length === 0) return null;
  return `No one here is called ${unknown.join(", ")}. Try ${Object.keys(
    INBOX_PEOPLE,
  )
    .filter((login) => login !== INBOX_ME)
    .slice(0, 3)
    .join(", ")}.`;
}

/**
 * A new message, in a window docked at the foot of the sheet: at its end while the list has the
 * whole of it, and over the list's column while a conversation is open, so never over the letter
 * being read. On a phone it takes the whole app. Closing it keeps what was written as a draft, and
 * Discard throws it away; the owner decides what each leaves behind.
 *
 * Its lines lie in the window's groove as blocks, so the window has no lip of its own.
 */
export function Compose({
  draft,
  reading,
  onClose,
  onDiscard,
  onSend,
}: {
  /** Read once, at mount: key the window by the draft's id to open another. */
  draft: Draft;
  /** A conversation is open beside the list. */
  reading: boolean;
  onClose: (draft: Draft) => void;
  onDiscard: (draft: Draft) => void;
  onSend: (draft: Draft) => void;
}) {
  const [size, setSize] = useState<Size>("docked");
  const [to, setTo] = useState(draft.to);
  const [subject, setSubject] = useState(draft.subject);
  const [error, setError] = useState<string | null>(null);
  const editor = useRef<MarkdownEditorHandle>(null);
  const current = (): Draft => ({
    id: draft.id,
    to,
    subject,
    body: editor.current?.getValue() ?? draft.body,
  });
  const send = () => {
    const problem = recipientError(to);
    setError(problem);
    if (problem) {
      document.getElementById("compose-to")?.focus();
      return;
    }
    onSend(current());
  };

  return (
    <Window
      docked={{ initial: "fill", md: size === "expanded" ? "none" : "bottom" }}
      asChild
    >
      <section
        aria-labelledby="compose-title"
        data-vv-follow=""
        className={clsx(
          "absolute z-30 flex flex-col overflow-hidden border-0 bg-none forced-colors:border",
          // A phone has room for nothing beside it, and its foot stays over the on-screen keyboard.
          "max-md:inset-x-0 max-md:top-0 max-md:bottom-(--orz-vv-bottom,0px)",
          size !== "expanded" && "md:bottom-0",
          size === "docked" && "md:h-[min(30rem,calc(100%-3.125rem))]",
          size !== "expanded" &&
            (reading
              ? "md:left-2.5 md:w-[calc(var(--mail-column)-1.25rem)]"
              : size === "docked"
                ? "md:right-4 md:w-[30rem]"
                : "md:right-4 md:w-72"),
          size === "expanded" &&
            "md:top-4 md:right-4 md:bottom-4 md:left-4 md:max-w-3xl",
        )}
      >
        <WindowTitleBar asChild>
          <header className="flex h-13 shrink-0 items-center gap-0.5 pr-1.5 pl-3.5 md:h-10">
            <h2
              id="compose-title"
              className="min-w-0 flex-1 truncate font-semibold text-ui"
            >
              {subject.trim() || "New message"}
            </h2>
            <span className="contents max-md:hidden">
              <ActionButton
                label={size === "minimised" ? "Restore" : "Minimise"}
                size="icon-sm"
                onClick={() =>
                  setSize(size === "minimised" ? "docked" : "minimised")
                }
              >
                <MinusIcon />
              </ActionButton>
              <ActionButton
                label={size === "expanded" ? "Shrink" : "Expand"}
                size="icon-sm"
                onClick={() =>
                  setSize(size === "expanded" ? "docked" : "expanded")
                }
              >
                {size === "expanded" ? <Minimize2Icon /> : <Maximize2Icon />}
              </ActionButton>
            </span>
            <ActionButton
              label="Close and keep as a draft"
              size="icon-sm"
              onClick={() => onClose(current())}
            >
              <XIcon />
            </ActionButton>
          </header>
        </WindowTitleBar>
        <form
          aria-label="New message"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            send();
          }}
          className={clsx(
            "flex min-h-0 flex-1 flex-col gap-px px-lip",
            size === "minimised" && "md:hidden",
          )}
        >
          <div className="rounded-t-frame rounded-b-[2px] bg-card">
            <div className="flex min-h-9.5 items-center px-2.5">
              <label
                htmlFor="compose-to"
                className="w-14 text-muted-foreground text-ui"
              >
                To
              </label>
              <Input
                id="compose-to"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                list="compose-people"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="alice, newcomer"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "compose-to-error" : undefined}
                flush
              />
            </div>
            {error && (
              <p
                id="compose-to-error"
                className="px-2.5 pb-2 text-destructive-ink text-ui-sm"
              >
                {error}
              </p>
            )}
            <datalist id="compose-people">
              {Object.entries(INBOX_PEOPLE)
                .filter(([login]) => login !== INBOX_ME)
                .map(([login, name]) => (
                  <option key={login} value={login}>
                    {name}
                  </option>
                ))}
            </datalist>
          </div>
          <div className="flex min-h-9.5 items-center rounded-[2px] bg-card px-2.5">
            <label
              htmlFor="compose-subject"
              className="w-14 text-muted-foreground text-ui"
            >
              Subject
            </label>
            <Input
              id="compose-subject"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              flush
            />
          </div>
          <MarkdownEditor
            ref={editor}
            ariaLabel="Message"
            placeholder="Write in markdown…"
            initialValue={draft.body}
            onSubmit={send}
            variant="document"
            className="min-h-0 flex-1 overflow-y-auto rounded-t-[2px] rounded-b-frame bg-card px-0.5"
          />
          <div className="flex items-center justify-between py-2 pr-1 pl-0.5">
            <ActionButton label="Discard" onClick={() => onDiscard(current())}>
              <Trash2Icon />
            </ActionButton>
            <Button type="submit">
              <SendIcon />
              Send
            </Button>
          </div>
        </form>
      </section>
    </Window>
  );
}
