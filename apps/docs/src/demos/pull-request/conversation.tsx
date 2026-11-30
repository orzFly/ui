import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import { GroupHeading } from "@orz/ui/components/group-heading";
import { List, ListItem } from "@orz/ui/components/list";
import { Pane } from "@orz/ui/components/pane";
import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "@orz/ui/components/selection-action";
import { Separator } from "@orz/ui/components/separator";
import { Skeleton } from "@orz/ui/components/skeleton";
import { Timestamp } from "@orz/ui/components/timestamp";
import {
  TITLE_KEEP_CHARS,
  ToolbarFocusable,
  ToolbarItem,
  ToolbarItemText,
} from "@orz/ui/components/toolbar";
import {
  MarkdownEditor,
  type MarkdownEditorHandle,
} from "@orz/ui-codemirror/components/markdown-editor";
import { Markdown } from "@orz/ui-markdown";
import {
  CircleXIcon,
  GitCommitHorizontalIcon,
  GitMergeIcon,
  RotateCwIcon,
  TextQuoteIcon,
} from "lucide-react";
import { type RefObject, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { ClientOnly } from "../../hydrated.tsx";
import { StatusIcon, UserAvatar } from "./parts.tsx";
import {
  CI_RUN,
  COMMITS,
  PULL_REQUEST,
  PULL_REQUEST_LABEL_COLORS,
  PULL_REQUEST_ME,
  type PullRequestEvent,
} from "./run.ts";

function Comment({
  author,
  at,
  body,
  verb = "commented",
}: {
  author: string;
  at: string;
  body: string;
  verb?: string;
}) {
  // Text selected in the body, and only there, can be quoted in a reply.
  const region = useSelectionRegion(author);
  const headId = useId();
  return (
    <li className="grid grid-cols-[auto_1fr] gap-3">
      <span className="mt-1">
        <UserAvatar login={author} size="default" />
      </span>
      <Frame asChild>
        <article aria-labelledby={headId} className="min-w-0">
          <FrameBar aria-labelledby={headId}>
            <ToolbarItem flex keepChars={TITLE_KEEP_CHARS}>
              <ToolbarItemText id={headId}>
                <span className="font-medium text-foreground">{author}</span>{" "}
                {verb} <Timestamp value={at} />
              </ToolbarItemText>
            </ToolbarItem>
            {author === PULL_REQUEST.author && (
              <ToolbarItem>
                <Badge variant="outline">Author</Badge>
              </ToolbarItem>
            )}
          </FrameBar>
          <Pane ref={region} purpose="document" className="min-w-0 p-3">
            <Markdown className="text-ui">{body}</Markdown>
          </Pane>
        </article>
      </Frame>
    </li>
  );
}

/** A line between the comments for what happened to the branch: a push, a run. */
function Event({
  event,
  onChecks,
}: {
  event: Exclude<PullRequestEvent, { kind: "comment" }>;
  onChecks(): void;
}) {
  const row =
    "flex flex-wrap items-center gap-x-2 gap-y-1 py-1 pl-2.5 text-muted-foreground text-ui";
  if (event.kind === "push") {
    const commit = COMMITS.find((each) => each.hash === event.commit);
    return (
      <li className={row}>
        <GitCommitHorizontalIcon className="size-4 shrink-0" />
        <span>
          <span className="font-medium text-foreground">{event.author}</span>{" "}
          pushed
        </span>
        <code className="font-mono text-ui-sm">{event.commit}</code>
        <span className="min-w-0 truncate text-foreground">
          {commit?.subject}
        </span>
        <span className="ml-auto text-ui-sm">
          <Timestamp value={event.at} />
        </span>
      </li>
    );
  }
  return (
    <li className={row}>
      <StatusIcon status={event.status} />
      <span>
        {CI_RUN.workflow} #{event.run} {event.status}
      </span>
      <Button
        variant="link"
        size="sm"
        className="h-auto px-0"
        onClick={onChecks}
      >
        Details
      </Button>
      <span className="ml-auto text-ui-sm">
        <Timestamp value={event.at} />
      </span>
    </li>
  );
}

/** How long a re-run takes: long enough to switch to another tab meanwhile. */
const RERUN_MS = 5000;

/** Why the pull request cannot merge yet: each check, and a way into its log. */
function MergeBox({ onJob }: { onJob(id: string): void }) {
  const failing = CI_RUN.jobs.filter((job) => job.status === "failed");
  const failed = failing.length;
  const [rerunning, setRerunning] = useState(false);
  // The run ends wherever the reader has gone meanwhile, so it says so in a toast that leads back.
  const rerun = () => {
    setRerunning(true);
    setTimeout(() => {
      setRerunning(false);
      const [job] = failing;
      if (!job) return;
      toast.error(`${job.name} failed again in ${CI_RUN.workflow}`, {
        action: { label: "Details", onClick: () => onJob(job.id) },
      });
    }, RERUN_MS);
  };
  return (
    <Frame asChild>
      <section aria-labelledby="merge-status" className="ml-11">
        <header className="flex flex-wrap items-start gap-3 p-3">
          <CircleXIcon className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1">
            <h3 id="merge-status" className="font-semibold">
              Some checks were not successful
            </h3>
            <p className="text-muted-foreground text-ui">
              {failed} failing and {CI_RUN.jobs.length - failed} successful
              checks
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={rerunning}
            onClick={rerun}
          >
            <RotateCwIcon className={rerunning ? "animate-spin" : undefined} />
            {rerunning ? "Re-running…" : "Re-run failed jobs"}
          </Button>
        </header>
        <Separator purpose="row" />
        <List purpose="collection" asChild>
          <ul>
            {CI_RUN.jobs.map((job) => (
              <ListItem key={job.id} asChild>
                <li className="flex min-h-10 items-center gap-2 px-3 text-ui">
                  <StatusIcon status={job.status} />
                  <span className="flex-1">
                    {CI_RUN.workflow} / {job.name}
                  </span>
                  <span className="text-muted-foreground text-ui-sm tabular-nums">
                    {job.duration}s
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Details for ${job.name}`}
                    onClick={() => onJob(job.id)}
                  >
                    Details
                  </Button>
                </li>
              </ListItem>
            ))}
          </ul>
        </List>
        <Separator purpose="row" />
        <footer className="flex flex-wrap items-center gap-3 p-3">
          <Button disabled>
            <GitMergeIcon />
            Merge pull request
          </Button>
          <p className="text-muted-foreground text-ui">
            Merging is blocked until every check passes.
          </p>
        </footer>
      </section>
    </Frame>
  );
}

/** The comment box at the end of the timeline; what it posts lives only in this page's memory. */
function CommentForm({
  editor,
  onPost,
}: {
  editor: RefObject<MarkdownEditorHandle | null>;
  onPost(body: string): void;
}) {
  // Comment stays pressable, and says what is missing, rather than greying out unexplained.
  const [missing, setMissing] = useState(false);
  const post = (value: string) => {
    if (value.trim() === "") {
      setMissing(true);
      editor.current?.focus();
      return;
    }
    onPost(value.trim());
    editor.current?.setValue("");
  };
  return (
    <form
      aria-label="Comment"
      onSubmit={(event) => {
        event.preventDefault();
        post(editor.current?.getValue() ?? "");
      }}
      className="grid grid-cols-[auto_1fr] gap-3"
    >
      <span className="mt-1.5">
        <UserAvatar login={PULL_REQUEST_ME} size="default" />
      </span>
      <Frame className="min-w-0">
        <Pane purpose="panel" className="p-2">
          {/* CodeMirror measures the page, which a prerender has none of. */}
          <ClientOnly fallback={<Skeleton className="h-20 w-full" />}>
            <MarkdownEditor
              ref={editor}
              ariaLabel="Comment"
              placeholder="Leave a comment in markdown…"
              onSubmit={post}
              onChange={(value) => {
                if (value.trim() !== "") setMissing(false);
              }}
              className="max-h-[40dvh] min-h-20"
            />
          </ClientOnly>
        </Pane>
        <FrameBar side="bottom" aria-label="Comment">
          <ToolbarItem flex className="justify-end pe-2">
            <ToolbarItemText role="status" className="text-destructive">
              {missing && "Write a comment first."}
            </ToolbarItemText>
          </ToolbarItem>
          <ToolbarItem>
            <ToolbarFocusable>
              <Button type="submit" size="sm">
                Comment
              </Button>
            </ToolbarFocusable>
          </ToolbarItem>
        </FrameBar>
      </Frame>
    </form>
  );
}

function Sidebar() {
  const person = "flex min-h-8 items-center gap-2 text-ui";
  return (
    <aside
      aria-label="Details"
      className="grid content-start gap-4 lg:sticky lg:top-4"
    >
      <section>
        <GroupHeading asChild className="mb-1.5">
          <h3>Reviewers</h3>
        </GroupHeading>
        {PULL_REQUEST.reviewers.map((login) => (
          <p key={login} className={person}>
            <UserAvatar login={login} />
            {login}
          </p>
        ))}
      </section>
      <section>
        <GroupHeading asChild className="mb-1.5">
          <h3>Assignee</h3>
        </GroupHeading>
        <p className={person}>
          <UserAvatar login={PULL_REQUEST.author} />
          {PULL_REQUEST.author}
        </p>
      </section>
      <section>
        <GroupHeading asChild className="mb-1.5">
          <h3>Labels</h3>
        </GroupHeading>
        <p className="flex flex-wrap gap-1">
          {PULL_REQUEST.labels.map((label) => (
            <Badge
              key={label}
              variant="marker"
              color={PULL_REQUEST_LABEL_COLORS[label]}
            >
              {label}
            </Badge>
          ))}
        </p>
      </section>
    </aside>
  );
}

/**
 * The pull request's description and what has happened on it since, the checks blocking the
 * merge, and a box to answer in.
 */
export function Conversation({
  timeline,
  onPost,
  onJob,
}: {
  timeline: PullRequestEvent[];
  onPost(body: string): void;
  /** Opens a job's log on the Checks tab. */
  onJob(id: string): void;
}) {
  const failed =
    CI_RUN.jobs.find((job) => job.status === "failed") ?? CI_RUN.jobs[0];
  const showRun = () => failed && onJob(failed.id);
  const editor = useRef<MarkdownEditorHandle>(null);
  const quote = (author: string, text: string) => {
    const lines = text.trim().split("\n");
    const quoted = lines.map((line) => `> ${line}`.trimEnd()).join("\n");
    const before = editor.current?.getValue().trim() ? "\n\n" : "";
    editor.current?.append(`${before}@${author} wrote:\n${quoted}\n\n`);
    editor.current?.focus();
  };
  return (
    <SelectionActionProvider>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_14rem]">
        <div className="grid min-w-0 content-start gap-4">
          <ol aria-label="Timeline" className="grid gap-3">
            <Comment
              author={PULL_REQUEST.author}
              at={PULL_REQUEST.openedAt}
              body={PULL_REQUEST.body}
              verb="opened this"
            />
            {timeline.map((event) =>
              event.kind === "comment" ? (
                <Comment
                  key={`${event.author}-${event.at}`}
                  author={event.author}
                  at={event.at}
                  body={event.body}
                />
              ) : (
                <Event
                  key={`${event.kind}-${event.at}`}
                  event={event}
                  onChecks={showRun}
                />
              ),
            )}
          </ol>
          <MergeBox onJob={onJob} />
          <CommentForm editor={editor} onPost={onPost} />
        </div>
        <Sidebar />
      </div>
      <SelectionAction<string>>
        {({ text, value, dismiss }) => (
          <Button
            size="sm"
            onClick={() => {
              dismiss();
              quote(value, text);
            }}
          >
            <TextQuoteIcon />
            Quote reply
          </Button>
        )}
      </SelectionAction>
    </SelectionActionProvider>
  );
}
