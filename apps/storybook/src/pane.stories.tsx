import { INBOX_PEOPLE, INBOX_THREADS } from "@orz/fixtures/inbox.ts";
import { Banner } from "@orz/ui/components/banner";
import { Masthead } from "@orz/ui/components/masthead";
import { NavList, NavListItem, NavListLink } from "@orz/ui/components/nav-list";
import {
  Pane,
  type PaneEdge,
  PaneGroup as PaneGroupView,
  type PaneResponsive,
  type PaneVariant,
} from "@orz/ui/components/pane";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
  ToolbarSeparator,
} from "@orz/ui/components/toolbar";
import { Window } from "@orz/ui/components/window";
import { Markdown } from "@orz/ui-markdown";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  ArchiveIcon,
  FileTextIcon,
  InboxIcon,
  MailIcon,
  ReplyIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";

const VARIANTS = ["sidebar", "toolbar", "statusbar"] as const;

const FOLDERS = [
  { title: "Inbox", Icon: InboxIcon },
  { title: "Sent", Icon: SendIcon },
  { title: "Drafts", Icon: FileTextIcon },
];

const THREAD = INBOX_THREADS.find(({ id }) => id === "touch-sizes");

const EDGES = ["none", "top", "bottom", "start", "end"] as const;

const KINDS: readonly (readonly [string, PaneVariant | undefined])[] = [
  ["Pane", undefined],
  ["Sidebar", "sidebar"],
  ["Toolbar", "toolbar"],
  ["Status bar", "statusbar"],
];

/** Edges that move as the width grows, each named for where it lies from which breakpoint. */
const MOVING: readonly (readonly [string, PaneResponsive<PaneEdge>])[] = [
  ["bottom, end from sm", { initial: "bottom", sm: "end" }],
  ["end from md", { md: "end" }],
  ["end, top from lg", { initial: "end", lg: "top" }],
  [
    "bottom, end from md, top from xl",
    { initial: "bottom", md: "end", xl: "top" },
  ],
];

const meta = {
  title: "ui/Primitives/Pane",
  component: Pane,
  parameters: { guidelines: "/guidelines/foundations/composition/" },
  args: {
    className: "max-w-md p-4",
    children: "What is read or written: a message, a diff, an editor.",
  },
  argTypes: {
    variant: { control: "inline-radio", options: VARIANTS },
    edge: {
      control: "inline-radio",
      options: ["none", "top", "bottom", "start", "end"],
    },
  },
} satisfies Meta<typeof Pane>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** An app's frame, each region marked with what it is for. */
export const PaneGroup: Story = {
  render: function Render() {
    const [current, setCurrent] = useState("Inbox");
    return (
      <PaneGroupView className="flex h-80 max-w-2xl overflow-hidden">
        <Pane variant="sidebar" edge="end" asChild>
          <aside aria-label="Mail" className="flex w-40 shrink-0 flex-col py-2">
            <nav
              aria-label="Folders"
              className="min-h-0 flex-1 overflow-y-auto"
            >
              <NavList>
                {FOLDERS.map(({ title, Icon }) => (
                  <NavListItem key={title}>
                    <NavListLink current={title === current} asChild>
                      <button type="button" onClick={() => setCurrent(title)}>
                        <Icon />
                        {title}
                      </button>
                    </NavListLink>
                  </NavListItem>
                ))}
              </NavList>
            </nav>
          </aside>
        </Pane>
        <Pane className="flex min-w-0 flex-1 flex-col">
          <Pane
            variant="toolbar"
            edge="bottom"
            className="flex shrink-0 items-center gap-0.5 px-1.5 py-1.5"
          >
            <ToolbarButton size="sm">
              <ReplyIcon />
              Reply
            </ToolbarButton>
            <ToolbarSeparator />
            <ToolbarButton aria-label="Archive">
              <ArchiveIcon />
            </ToolbarButton>
            <ToolbarButton aria-label="Delete">
              <Trash2Icon />
            </ToolbarButton>
            <ToolbarButton aria-label="Mark as unread">
              <MailIcon />
            </ToolbarButton>
          </Pane>
          <Pane className="flex min-h-0 flex-1 flex-col">
            <article className="min-h-0 flex-1 overflow-y-auto p-4 text-ui">
              <h2 className="font-medium">{THREAD?.subject}</h2>
              <p className="text-muted-foreground text-ui-sm">
                {INBOX_PEOPLE[THREAD?.messages[0]?.from ?? ""]}
              </p>
              <Markdown className="mt-3">
                {THREAD?.messages[0]?.body ?? ""}
              </Markdown>
            </article>
          </Pane>
          <Pane
            variant="statusbar"
            className="flex shrink-0 items-center px-3 py-1.5"
          >
            {current}: 1 of 3 unread
          </Pane>
        </Pane>
      </PaneGroupView>
    );
  },
};

/**
 * Every variant on every edge; edges that move with the width, plain and on a sidebar, and a
 * status bar's; and a group holding one of each kind of region it tiles or leaves as it is.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { className: "p-3" },
  render: (args) => (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {KINDS.flatMap(([kind, variant]) =>
          EDGES.map((edge) => (
            <Pane
              {...args}
              key={`${kind} ${edge}`}
              variant={variant}
              edge={edge}
              asChild
            >
              <section aria-label={`${kind}, edge ${edge}`}>
                {kind}, edge {edge}
              </section>
            </Pane>
          )),
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {MOVING.flatMap(([at, edge]) =>
          KINDS.slice(0, 2).map(([kind, variant]) => (
            <Pane
              {...args}
              key={`${kind} ${at}`}
              variant={variant}
              edge={edge}
              asChild
            >
              <section aria-label={`${kind}, edge ${at}`}>
                {kind}, edge {at}
              </section>
            </Pane>
          )),
        )}
        <Pane
          {...args}
          variant="statusbar"
          edge={{ initial: "top", md: "bottom" }}
          asChild
        >
          <section aria-label="Status bar, edge top, bottom from md">
            Status bar, edge top, bottom from md
          </section>
        </Pane>
      </div>
      <PaneGroupView asChild className="grid grid-cols-2 md:grid-cols-5">
        <section aria-label="Pane group">
          <Pane {...args} asChild>
            <section aria-label="Pane in a group">Pane in a group</section>
          </Pane>
          <section aria-label="Section in a group" className="p-3">
            Section in a group
          </section>
          <Pane {...args} variant="sidebar" edge="end" asChild>
            <section aria-label="Sidebar in a group">
              Sidebar in a group
            </section>
          </Pane>
          <Pane {...args} variant="toolbar" asChild>
            <section aria-label="Toolbar pane in a group">
              Toolbar pane in a group
            </section>
          </Pane>
          <Toolbar aria-label="Toolbar in a group">
            <ToolbarButton>
              <ReplyIcon />
              <ToolbarLabel>Reply</ToolbarLabel>
            </ToolbarButton>
          </Toolbar>
          <Pane {...args} variant="statusbar" asChild>
            <section aria-label="Status bar in a group">
              Status bar in a group
            </section>
          </Pane>
          <Window asChild className="p-3">
            <section aria-label="Window in a group">Window in a group</section>
          </Window>
          <Masthead asChild className="p-3">
            <section aria-label="Masthead in a group">
              Masthead in a group
            </section>
          </Masthead>
          <Banner asChild className="p-3">
            <section aria-label="Banner in a group">Banner in a group</section>
          </Banner>
          <Pane {...args} edge="end" asChild>
            <section aria-label="Pane with an end edge in a group">
              Pane with an end edge in a group
            </section>
          </Pane>
        </section>
      </PaneGroupView>
    </div>
  ),
};

/** The matrix on a phone, below every breakpoint: each edge's first value, and the group one sheet. */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: { viewport: { value: "mobile2", isRotated: false } },
  args: { className: "p-3" },
  render: Matrix.render,
};

/** The matrix on a tablet, from `md` up to `lg`: the group tiles, and `lg`'s and `xl`'s edges wait. */
export const MatrixOnATablet: Story = {
  tags: ["edge", "!autodocs"],
  globals: { viewport: { value: "tablet", isRotated: false } },
  args: { className: "p-3" },
  render: Matrix.render,
};
