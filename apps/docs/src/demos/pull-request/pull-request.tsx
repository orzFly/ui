import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { Pane } from "@orz/ui/components/pane";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import { logContent } from "@orz/ui-ansi";
import { asciinemaContent } from "@orz/ui-asciinema";
import { codeContent, patchContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import { hexContent } from "@orz/ui-hex/content";
import {
  CircleDotIcon,
  CodeIcon,
  FolderGit2Icon,
  GitPullRequestArrowIcon,
  type LucideIcon,
  PlayIcon,
  SettingsIcon,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { setHash, useHash } from "../demo-state.ts";
import { useViewerHistory } from "../viewer-history.ts";
import { Commits, FilesChanged } from "./changes.tsx";
import { Checks } from "./checks.tsx";
import { Conversation } from "./conversation.tsx";
import {
  commitHref,
  jobHref,
  PANE,
  type PullRequestPage,
  pageHref,
  StatusIcon,
  UserAvatar,
} from "./parts.tsx";
import {
  CI_RUN,
  COMMITS,
  FIRST_JOB,
  findArtifact,
  PULL_REQUEST,
  PULL_REQUEST_ME,
  type PullRequestEvent,
  STATS,
} from "./run.ts";

// In the order the registry tries them: a log before codeContent, which would
// take it as plain text, and hexContent last, for whatever binary is left.
const RENDERERS = [
  logContent,
  asciinemaContent,
  patchContent,
  codeContent,
  hexContent,
];

type Section = "code" | "issues" | "pulls" | "actions" | "settings";

const SECTIONS: {
  id: Section;
  label: string;
  icon: LucideIcon;
  count?: number;
}[] = [
  { id: "code", label: "Code", icon: CodeIcon },
  {
    id: "issues",
    label: "Issues",
    icon: CircleDotIcon,
    count: PULL_REQUEST.openIssues,
  },
  {
    id: "pulls",
    label: "Pull requests",
    icon: GitPullRequestArrowIcon,
    count: PULL_REQUEST.openPulls,
  },
  { id: "actions", label: "Actions", icon: PlayIcon },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

function AppBar() {
  const { owner, name } = PULL_REQUEST.repo;
  return (
    <Pane purpose="panel" edge="bottom" asChild>
      <header className="flex items-center gap-2 px-3 py-2 md:px-4">
        <FolderGit2Icon className="size-5 shrink-0 text-muted-foreground" />
        <p className="min-w-0 truncate">
          <span className="text-muted-foreground">{owner}</span>
          <span className="px-1 text-muted-foreground">/</span>
          <span className="font-semibold">{name}</span>
        </p>
        <p className="ml-auto flex items-center gap-2 text-muted-foreground text-ui">
          <span className="sr-only">Signed in as</span>
          <span className="max-sm:hidden">{PULL_REQUEST_ME}</span>
          <UserAvatar login={PULL_REQUEST_ME} size="default" />
        </p>
      </header>
    </Pane>
  );
}

/** The repository's sections, each a link to its own `#` place. */
function RepoNav({ current }: { current: Section }) {
  return (
    <Pane purpose="toolbar" edge="bottom" className="px-1 md:px-2">
      <TabNav aria-label="Repository">
        {SECTIONS.map(({ id, label, icon: Icon, count }) => (
          <TabNavLink key={id} asChild current={id === current}>
            <a href={`#${id}`}>
              <Icon />
              {label}
              {count !== undefined && (
                <Badge variant="secondary" className="tabular-nums">
                  {count}
                </Badge>
              )}
            </a>
          </TabNavLink>
        ))}
      </TabNav>
    </Pane>
  );
}

/** What a repository tab outside the demo shows: what would be there, and the way back. */
function NotInDemo({ section }: { section: (typeof SECTIONS)[number] }) {
  const Icon = section.icon;
  return (
    <div className="grid flex-1 place-content-center justify-items-center gap-3 px-4 py-16 text-center">
      <Icon className="size-8 text-muted-foreground" />
      <h2 className="font-semibold text-lg">
        {section.label} is not part of this demo
      </h2>
      <p className="max-w-sm text-muted-foreground text-ui">
        The demo is one pull request: its conversation, its commits, the CI run
        on it and the files it changes.
      </p>
      <Button variant="outline" asChild>
        <a href="#pulls">Open pull request #{PULL_REQUEST.number}</a>
      </Button>
    </div>
  );
}

function PullRequestHeader() {
  return (
    <header className="grid gap-2">
      <h2 className="font-semibold text-xl leading-snug md:text-2xl">
        {PULL_REQUEST.title}{" "}
        <span className="font-normal text-muted-foreground">
          #{PULL_REQUEST.number}
        </span>
      </h2>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-ui">
        <Badge variant="success">
          <GitPullRequestArrowIcon />
          Open
        </Badge>
        <span>
          <span className="font-medium text-foreground">
            {PULL_REQUEST.author}
          </span>{" "}
          wants to merge {COMMITS.length} commits into{" "}
          <code className="rounded bg-muted px-1 font-mono text-ui-sm">
            {PULL_REQUEST.base}
          </code>{" "}
          from{" "}
          <code className="rounded bg-muted px-1 font-mono text-ui-sm">
            {PULL_REQUEST.head}
          </code>
        </span>
      </p>
    </header>
  );
}

function Count({ children }: { children: number }) {
  return (
    <Badge variant="secondary" className="tabular-nums">
      {children}
    </Badge>
  );
}

/** The pull request's pages, each a link to its own `#pulls/…` place, and its size beside them. */
function PullRequestNav({
  current,
  comments,
}: {
  current: PullRequestPage;
  comments: number;
}) {
  const pages: { id: PullRequestPage; label: string; mark: ReactNode }[] = [
    {
      id: "conversation",
      label: "Conversation",
      mark: <Count>{comments}</Count>,
    },
    { id: "commits", label: "Commits", mark: <Count>{COMMITS.length}</Count> },
    {
      id: "checks",
      label: "Checks",
      mark: <StatusIcon status={CI_RUN.status} />,
    },
    { id: "files", label: "Files changed", mark: <Count>{STATS.files}</Count> },
  ];
  return (
    <div className="flex min-w-0 items-end gap-x-4 border-b">
      <TabNav aria-label="Pull request">
        {pages.map(({ id, label, mark }) => (
          <TabNavLink key={id} asChild current={id === current}>
            <a href={pageHref(id)}>
              {label}
              {mark}
            </a>
          </TabNavLink>
        ))}
      </TabNav>
      <p className="ml-auto self-center font-mono text-ui-sm tabular-nums max-sm:hidden">
        <span className="diff-addition-text">+{STATS.plus}</span>{" "}
        <span className="diff-deletion-text">−{STATS.minus}</span>
      </p>
    </div>
  );
}

const PAGES: readonly PullRequestPage[] = [
  "conversation",
  "commits",
  "checks",
  "files",
];

/**
 * Goes to a job or a commit picked on its page, replacing the entry: Back leaves the page rather
 * than walking through each one looked at.
 */
const pick = (href: string) => setHash(href.slice(1), { push: false });

/**
 * A pull request in a code-hosting app, as one screen of it: the conversation, the commits, the
 * CI run with its logs, recording and artifacts, and the changed files, each a page of its own.
 * Every file is a `ContentSource`, and `Content` picks the package that draws it.
 */
export function PullRequest() {
  const hash = useHash();
  const [head, sub, leaf] = hash.split("/");
  const section = SECTIONS.find((each) => each.id === head)?.id ?? "pulls";
  const page = PAGES.find((each) => each === sub) ?? "conversation";
  const job = CI_RUN.jobs.find((each) => each.id === leaf)?.id ?? FIRST_JOB;
  const commit =
    COMMITS.find((each) => each.hash === leaf)?.hash ?? COMMITS[0]?.hash ?? "";
  const [timeline, setTimeline] = useState<PullRequestEvent[]>(
    PULL_REQUEST.timeline,
  );
  const comments = timeline.filter((event) => event.kind === "comment").length;
  const openJob = (id: string) => setHash(jobHref(id).slice(1), { push: true });
  const other = SECTIONS.find((each) => each.id === section);
  const viewer = useViewerHistory(findArtifact);
  return (
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewerProvider
        state={viewer.state}
        onStateChange={viewer.onStateChange}
      >
        <div className="flex min-h-full flex-col bg-background text-foreground">
          <AppBar />
          <RepoNav current={section} />
          {section !== "pulls" && other ? (
            <NotInDemo section={other} />
          ) : (
            <div
              style={PANE}
              className="mx-auto grid w-full min-w-0 max-w-7xl flex-1 content-start gap-4 p-3 md:p-6"
            >
              <PullRequestHeader />
              <PullRequestNav current={page} comments={comments} />
              {page === "conversation" ? (
                <Conversation
                  timeline={timeline}
                  onJob={openJob}
                  onPost={(body) =>
                    setTimeline((events) => [
                      ...events,
                      {
                        kind: "comment",
                        author: PULL_REQUEST_ME,
                        at: new Date().toISOString(),
                        body,
                      },
                    ])
                  }
                />
              ) : page === "commits" ? (
                <Commits
                  picked={commit}
                  onPick={(picked) => pick(commitHref(picked))}
                />
              ) : page === "checks" ? (
                <Checks job={job} onJob={(id) => pick(jobHref(id))} />
              ) : (
                <FilesChanged />
              )}
            </div>
          )}
        </div>
      </AttachmentViewerProvider>
    </ContentRenderers>
  );
}
