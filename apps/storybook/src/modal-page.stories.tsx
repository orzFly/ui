import { INBOX_PEOPLE, INBOX_THREADS } from "@orz/fixtures/inbox.ts";
import { TASKS, type Task } from "@orz/fixtures/tasks.ts";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { Banner } from "@orz/ui/components/banner";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ModuleGrid,
} from "@orz/ui/components/card";
import {
  DescriptionItem,
  DescriptionList,
} from "@orz/ui/components/description-list";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { Input } from "@orz/ui/components/input";
import { List, ListItem } from "@orz/ui/components/list";
import { Masthead } from "@orz/ui/components/masthead";
import {
  ModalPage,
  ModalPageBehind,
  ModalPageCloseButton,
  ModalPageContent,
  ModalPageTitle,
} from "@orz/ui/components/modal-page";
import { NavList, NavListItem, NavListLink } from "@orz/ui/components/nav-list";
import { Pane, PaneGroup } from "@orz/ui/components/pane";
import { SearchInput } from "@orz/ui/components/search-input";
import {
  StickyTitle,
  StickyTitleActions,
  StickyTitleText,
  StickyTitleTop,
} from "@orz/ui/components/sticky-title";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import { Textarea } from "@orz/ui/components/textarea";
import {
  holdRevealed,
  landAtBottom,
  revealBlock,
  useOwnHold,
  useScrollInsets,
} from "@orz/ui/hooks/scroll-insets";
import { isPlainClick } from "@orz/ui/lib/link";
import { MarkdownEditor } from "@orz/ui-codemirror/components/markdown-editor";
import { Markdown } from "@orz/ui-markdown";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { EllipsisIcon, SettingsIcon, SunIcon } from "lucide-react";
import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useRef,
  useState,
} from "react";
import { fn } from "storybook/test";
import { argsUpdater } from "./args.ts";

const USAGE = `import {
  ModalPage,
  ModalPageBehind,
  ModalPageCloseButton,
  ModalPageContent,
  ModalPageTitle,
} from "@orz/ui/components/modal-page";

<div className="flex min-h-dvh flex-col">
  <Masthead asChild className="sticky top-0 z-40 h-14 print:static">
    <header>…</header>
  </Masthead>
  <ModalPage
    open={task !== null}
    onOpenChange={(open) => {
      if (!open) goTo("#tasks");
    }}
    closeHref="#tasks"
  >
    <ModalPageBehind className="flex-1">
      <Sidebar />
      <TaskList />
    </ModalPageBehind>
    <ModalPageContent className="max-w-[66rem]">
      {task && <TaskPage task={task} />}
    </ModalPageContent>
  </ModalPage>
</div>

function TaskPage({ task }) {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <>
      <StickyTitle watch={heading} className="top-14">
        <StickyTitleText>{task.title}</StickyTitleText>
        <StickyTitleActions>
          <StickyTitleTop />
          <ModalPageCloseButton />
        </StickyTitleActions>
      </StickyTitle>
      {/* The first row is the title's; the corner X stands at its end. */}
      <ModalPageTitle asChild>
        <h1 ref={heading} className="py-1.5 pe-10 ps-5 font-semibold text-heading-3">
          {task.title}
        </h1>
      </ModalPageTitle>
      …
    </>
  );
}`;

type ModalPageArgs = ComponentProps<typeof ModalPage> &
  Pick<ComponentProps<typeof ModalPageContent>, "showCloseButton">;

const STATUS: Record<Task["status"], string> = {
  todo: "Todo",
  "in-progress": "In progress",
  review: "In review",
  closed: "Closed",
};

const PROJECTS = ["Tasks", "Docs", "Releases", "Design", "Website"];

const MESSAGES = INBOX_THREADS.flatMap((thread) => thread.messages);

const FIRST = TASKS[2] ?? (TASKS[0] as Task);

const taskOf = (id: number) => TASKS.find((task) => task.id === id) ?? FIRST;

/** The app's header, which stays in reach over an open page. */
function header(ref?: RefObject<HTMLDivElement | null>): ReactNode {
  return (
    <Masthead ref={ref} asChild className="sticky top-0 z-40 h-14 print:static">
      <header className="flex items-center gap-2 px-3 md:gap-6 md:px-5">
        <span className="font-semibold text-ui">Tasks</span>
        <TabNav aria-label="Views" className="hidden md:flex">
          <TabNavLink href="#list" current>
            List
          </TabNavLink>
          <TabNavLink href="#board">Board</TabNavLink>
        </TabNav>
        <div className="ms-auto flex items-center gap-1 md:gap-2">
          <SearchInput
            aria-label="Search tasks"
            placeholder="Search"
            className="hidden w-56 md:flex"
          />
          <Button variant="ghost" size="icon" aria-label="Theme">
            <SunIcon />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Settings">
            <SettingsIcon />
          </Button>
        </div>
      </header>
    </Masthead>
  );
}

/** Each task a link to its page, which a plain click opens over the list. */
function taskRows(
  tasks: readonly Task[],
  current: number | null,
  open: (id: number) => void,
): ReactNode {
  return (
    <List variant="listbox" className="p-1">
      <ul>
        {tasks.map((task) => (
          <li key={task.id}>
            <ListItem asChild current={task.id === current}>
              <a
                href={`#task-${task.id}`}
                className="flex items-center gap-3 px-3 py-1.5"
                onClick={(event) => {
                  if (!isPlainClick(event)) return;
                  event.preventDefault();
                  open(task.id);
                }}
              >
                <span className="font-mono text-muted-foreground text-ui-sm">
                  T-{task.id}
                </span>
                <span className="min-w-0 flex-1 truncate">{task.title}</span>
                <Badge variant="outline">{STATUS[task.status]}</Badge>
              </a>
            </ListItem>
          </li>
        ))}
      </ul>
    </List>
  );
}

/** A sidebar and the list beside it, each as tall as the window under the header and scrolling on its own. */
function panes(current: number | null, open: (id: number) => void): ReactNode {
  return (
    <PaneGroup className="sticky top-14 flex h-[calc(100dvh-3.5rem)]">
      <Pane
        variant="sidebar"
        className="hidden w-56 shrink-0 overflow-y-auto py-2 md:block"
      >
        <NavList aria-label="Projects">
          {PROJECTS.map((name, i) => (
            <NavListItem key={name}>
              <NavListLink href={`#${name.toLowerCase()}`} current={i === 0}>
                {name}
              </NavListLink>
            </NavListItem>
          ))}
        </NavList>
      </Pane>
      <Pane className="min-w-0 flex-1 overflow-y-auto">
        {taskRows(TASKS, current, open)}
      </Pane>
    </PaneGroup>
  );
}

/**
 * A task's page: its title row first, the corner X at its end, and a
 * `StickyTitle` that takes over once the row has scrolled away, a close
 * button last among its actions; then the task, its comments, a composer
 * stuck to the window's foot and its details beside.
 */
function taskPage({
  task,
  heading,
  comments = 6,
  composer,
  tools,
}: {
  task: Task;
  heading: RefObject<HTMLHeadingElement | null>;
  comments?: number;
  composer?: RefObject<HTMLDivElement | null>;
  tools?: ReactNode;
}): ReactNode {
  return (
    <>
      <StickyTitle watch={heading} className="top-14" barClassName="pe-2 ps-5">
        <StickyTitleText>{task.title}</StickyTitleText>
        <StickyTitleActions>
          <StickyTitleTop />
          <ModalPageCloseButton />
        </StickyTitleActions>
      </StickyTitle>
      <ModalPageTitle asChild>
        <h1
          ref={heading}
          className="py-1.5 pe-10 ps-5 font-semibold text-heading-3"
        >
          {task.title}
        </h1>
      </ModalPageTitle>
      <div className="flex flex-wrap items-center gap-2 px-5">
        <span className="font-mono text-muted-foreground text-ui-sm">
          T-{task.id}
        </span>
        <Badge variant="outline">{STATUS[task.status]}</Badge>
        {tools}
      </div>
      <div className="grid md:grid-cols-[minmax(0,1fr)_14rem]">
        <ModuleGrid>
          <Card>
            <CardContent>
              <p className="text-ui">{task.body || "No description."}</p>
            </CardContent>
          </Card>
          {MESSAGES.slice(0, comments).map((message, i) => {
            const name = INBOX_PEOPLE[message.from] ?? message.from;
            return (
              <Card
                key={`${message.at}-${message.from}`}
                id={`comment-${i + 1}`}
              >
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Avatar className="size-6">
                      <AvatarFallback>{name.slice(0, 1)}</AvatarFallback>
                    </Avatar>
                    {name}
                    <span className="font-normal text-muted-foreground text-ui-sm">
                      #{i + 1}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Markdown>{message.body}</Markdown>
                </CardContent>
              </Card>
            );
          })}
          <div
            ref={composer}
            className="sticky bottom-0 z-10 -mx-2 bg-background px-2 pt-2 pb-2"
          >
            <Card>
              <CardContent className="flex items-end gap-2">
                <Textarea
                  aria-label="Comment"
                  placeholder="Write a comment…"
                  className="min-h-10"
                />
                <Button>Comment</Button>
              </CardContent>
            </Card>
          </div>
        </ModuleGrid>
        <aside className="hidden p-2 md:block">
          <DescriptionList className="sticky top-26">
            <DescriptionItem term="Status">
              {STATUS[task.status]}
            </DescriptionItem>
            <DescriptionItem term="Assignee">
              {task.assignee ?? "Nobody"}
            </DescriptionItem>
            <DescriptionItem term="Labels">
              {task.labels.join(", ") || "None"}
            </DescriptionItem>
          </DescriptionList>
        </aside>
      </div>
    </>
  );
}

const meta = {
  title: "ui/Primitives/ModalPage",
  component: ModalPage,
  parameters: {
    layout: "fullscreen",
    guidelines: "/guidelines/patterns/overlays/",
    // It holds the window and scrolls with it: drawn inline, it would take
    // over the docs page.
    docs: {
      story: { inline: false, iframeHeight: 560 },
      source: { code: USAGE, language: "tsx" },
    },
  },
  args: {
    open: false,
    closeHref: "#tasks",
    showCloseButton: true,
    onOpenChange: fn(),
  },
  argTypes: { defaultOpen: { control: false } },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    const [current, setCurrent] = useState(FIRST.id);
    const heading = useRef<HTMLHeadingElement>(null);
    const { showCloseButton, onOpenChange, ...root } = args;
    const open = (id: number) => {
      setCurrent(id);
      update({ open: true });
    };
    return (
      <div className="flex min-h-dvh flex-col">
        {header()}
        <ModalPage
          {...root}
          onOpenChange={(next) => {
            update({ open: next });
            onOpenChange?.(next);
          }}
        >
          <ModalPageBehind className="flex-1">
            {panes(args.open ? current : null, open)}
          </ModalPageBehind>
          <ModalPageContent
            showCloseButton={showCloseButton}
            className="max-w-[66rem]"
          >
            {taskPage({ task: taskOf(current), heading })}
          </ModalPageContent>
        </ModalPage>
      </div>
    );
  },
} satisfies Meta<ModalPageArgs>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Click a task: its page opens over the list, the header still in reach, and scrolls with the
 * window. The title row goes under the header and the sticky title takes over, its close last.
 * Escape, a click on the scrim or the X closes it, and the focus goes back to the task.
 */
export const Playground: Story = {};

/**
 * The list scrolls with the window here, its toolbar stuck under the header. Scroll down and
 * open a task: the list stays where it was under the scrim, toolbar and all, while the page
 * scrolls from its top. Close it, and the window is back where you left the list.
 */
export const ScrolledBehind: Story = {
  render: function Render(args, context) {
    const update = argsUpdater(context);
    const [current, setCurrent] = useState(FIRST.id);
    const heading = useRef<HTMLHeadingElement>(null);
    const { showCloseButton, onOpenChange, ...root } = args;
    return (
      <div className="flex min-h-dvh flex-col">
        {header()}
        <ModalPage
          {...root}
          onOpenChange={(next) => {
            update({ open: next });
            onOpenChange?.(next);
          }}
        >
          <ModalPageBehind className="mx-auto w-full max-w-3xl flex-1">
            <Banner className="sticky top-14 z-10 flex items-center gap-2 px-4 py-2">
              <span className="font-semibold text-ui">All tasks</span>
              <span className="text-muted-foreground text-ui">
                {TASKS.length}
              </span>
            </Banner>
            {taskRows(TASKS, args.open ? current : null, (id) => {
              setCurrent(id);
              update({ open: true });
            })}
          </ModalPageBehind>
          <ModalPageContent
            showCloseButton={showCloseButton}
            className="max-w-[66rem]"
          >
            {taskPage({ task: taskOf(current), heading })}
          </ModalPageContent>
        </ModalPage>
      </div>
    );
  },
};

/**
 * The page declares the header and its composer to `useScrollInsets`, as on any page. **Comment
 * 12** lands that comment between the two, and **The end** lands at the foot, held there as the
 * page keeps arriving until you scroll, as `revealBlock`, `holdRevealed` and `landAtBottom` do on
 * the page itself.
 */
export const ScrollInsets: Story = {
  args: { open: true },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    const top = useRef<HTMLDivElement>(null);
    const composer = useRef<HTMLDivElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const own = useOwnHold();
    useScrollInsets({ top: [top], bottom: [composer] });
    const { showCloseButton, onOpenChange, ...root } = args;
    const tools = (
      <div className="ms-auto flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const comment = document.getElementById("comment-12");
            if (comment === null) return;
            revealBlock(comment, { behavior: "smooth" });
            own(holdRevealed(comment, document.body, "auto", "smooth"));
          }}
        >
          Comment 12
        </Button>
        <Button variant="outline" size="sm" onClick={() => own(landAtBottom())}>
          The end
        </Button>
      </div>
    );
    return (
      <div className="flex min-h-dvh flex-col">
        {header(top)}
        <ModalPage
          {...root}
          onOpenChange={(next) => {
            update({ open: next });
            onOpenChange?.(next);
          }}
        >
          <ModalPageBehind className="flex-1">
            {panes(args.open ? FIRST.id : null, () => update({ open: true }))}
          </ModalPageBehind>
          <ModalPageContent
            showCloseButton={showCloseButton}
            className="max-w-[66rem]"
          >
            {taskPage({
              task: FIRST,
              heading,
              comments: 24,
              composer,
              tools,
            })}
          </ModalPageContent>
        </ModalPage>
      </div>
    );
  },
};

/** Loaded at a task's address: open from the first frame, the list held under it. */
export const OpenOnLoad: Story = {
  tags: ["edge", "!autodocs"],
  args: { open: true },
};

/** The same on a phone, below `md`: the page runs from edge to edge, with no frame round it. */
export const OnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  args: { open: true },
};

/**
 * Escape belongs to what has the focus first. In the title field or the editor the first one
 * takes the focus out to the page, the draft kept, and the second closes it; with the ⋯ menu
 * open it closes the menu; in the header's search it stays the search's.
 */
export const EscapeInFields: Story = {
  tags: ["edge", "!autodocs"],
  args: { open: true },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    const heading = useRef<HTMLHeadingElement>(null);
    const { showCloseButton, onOpenChange, ...root } = args;
    const tools = (
      <div className="ms-auto flex items-center gap-2">
        <Input aria-label="Title" defaultValue={FIRST.title} className="w-64" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="More">
              <EllipsisIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem>Watch</DropdownMenuItem>
            <DropdownMenuItem>Copy link</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
    return (
      <div className="flex min-h-dvh flex-col">
        {header()}
        <ModalPage
          {...root}
          onOpenChange={(next) => {
            update({ open: next });
            onOpenChange?.(next);
          }}
        >
          <ModalPageBehind className="flex-1">
            {panes(args.open ? FIRST.id : null, () => update({ open: true }))}
          </ModalPageBehind>
          <ModalPageContent
            showCloseButton={showCloseButton}
            className="max-w-[66rem]"
          >
            {taskPage({ task: FIRST, heading, comments: 2, tools })}
            <div className="px-2 pb-2">
              <MarkdownEditor
                ariaLabel="Reply"
                initialValue="A draft that Escape keeps."
              />
            </div>
          </ModalPageContent>
        </ModalPage>
      </div>
    );
  },
};
