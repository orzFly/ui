import { INBOX_PEOPLE, INBOX_THREADS } from "@orz/fixtures/inbox.ts";
import { NavList, NavListItem, NavListLink } from "@orz/ui/components/nav-list";
import { Pane, PaneGroup as PaneGroupView } from "@orz/ui/components/pane";
import { ToolbarButton, ToolbarSeparator } from "@orz/ui/components/toolbar";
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
          <aside aria-label="Mail" className="flex w-40 shrink-0 flex-col p-2">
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
