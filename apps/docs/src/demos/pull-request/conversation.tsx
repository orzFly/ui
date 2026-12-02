import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { GroupHeading } from "@orz/ui/components/group-heading";
import { List, ListItem } from "@orz/ui/components/list";
import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "@orz/ui/components/selection-action";
import { Separator } from "@orz/ui/components/separator";
import { Skeleton } from "@orz/ui/components/skeleton";
import { Timestamp } from "@orz/ui/components/timestamp";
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
import { inPlace, jobHref, StatusIcon, UserAvatar } from "./parts.tsx";
import {
  CI_RUN,
  COMMITS,
  FIRST_JOB,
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
      <span className="mt-0.5">
        <UserAvatar login={author} size="default" />
      </span>
      <div className="relative min-w-0">
        <Card
          role="article"
          aria-labelledby={headId}
          className="[--card-header-h:--spacing(9)]"
        >
          <CardHeader>
            <CardTitle
              id={headId}
              className="flex min-w-0 items-baseline gap-x-1.5 text-ui"
            >
              {author}
              {verb !== "commented" && (
                <span className="font-normal text-muted-foreground text-ui-sm">
                  {verb}
                </span>
              )}
            </CardTitle>
            {/* In the action, a header part, so a style that runs the card's
                frame through the header breaks it around the badge; out of
                the title, which names the article, so the name reads alone. */}
            <CardAction className="gap-2 text-muted-foreground text-ui-sm">
              {author === PULL_REQUEST.author && (
                <Badge variant="outline">Author</Badge>
              )}
              <Timestamp value={at} />
            </CardAction>
          </CardHeader>
          <CardContent ref={region}>
            <Markdown className="text-ui">{body}</Markdown>
          </CardContent>
        </Card>
        <SpeechNotch />
      </div>
    </li>
  );
}

/**
 * The notch that points a comment's card at its author's avatar, at the
 * middle of the card's header. A square of the card's colour turned a quarter
 * edge-on, edged on the two sides that face out, laid over the card's own
 * edge so that the two read as one outline; outside the card, which clips.
 */
function SpeechNotch() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-[13px] -left-[5px] size-2.5 rotate-45 border-b border-l bg-card"
    />
  );
}

/** A line between the comments for what happened to the branch: a push, a run. */
function Event({
  event,
  job,
  onJob,
}: {
  event: Exclude<PullRequestEvent, { kind: "comment" }>;
  /** The job a run's Details opens. */
  job: string;
  onJob(id: string): void;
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
      <Button variant="link" size="sm" className="h-auto px-0" asChild>
        <a href={jobHref(job)} onClick={inPlace(() => onJob(job))}>
          Details
        </a>
      </Button>
      <span className="ml-auto text-ui-sm">
        <Timestamp value={event.at} />
      </span>
    </li>
  );
}

/** How long a re-run takes: long enough to go to another page meanwhile. */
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
    <Card
      role="region"
      aria-labelledby="merge-status"
      className="ml-11 gap-0 py-0"
    >
      <header className="flex flex-wrap items-start gap-3 p-3">
        <CircleXIcon className="mt-0.5 size-5 shrink-0 text-destructive" />
        <div className="min-w-0 flex-1">
          <h3 id="merge-status" className="font-semibold">
            Some checks were not successful
          </h3>
          <p className="text-muted-foreground text-ui">
            {failed} failing and {CI_RUN.jobs.length - failed} successful checks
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
                <Button variant="ghost" size="sm" asChild>
                  <a
                    href={jobHref(job.id)}
                    aria-label={`Details for ${job.name}`}
                    onClick={inPlace(() => onJob(job.id))}
                  >
                    Details
                  </a>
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
    </Card>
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
      <span className="mt-0.5">
        <UserAvatar login={PULL_REQUEST_ME} size="default" />
      </span>
      <div className="relative min-w-0">
        <Card className="min-w-0 gap-0 py-0">
          <CardContent className="p-2">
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
          </CardContent>
          <CardFooter className="justify-end gap-3">
            <p role="status" className="text-destructive text-ui-sm">
              {missing && "Write a comment first."}
            </p>
            <Button type="submit" size="sm">
              Comment
            </Button>
          </CardFooter>
        </Card>
        <SpeechNotch />
      </div>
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
  /** Opens a job's log on the Checks page. */
  onJob(id: string): void;
}) {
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
                  job={FIRST_JOB}
                  onJob={onJob}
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
