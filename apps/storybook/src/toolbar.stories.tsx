import { TASK_LABELS, TASK_PEOPLE } from "@orz/fixtures/tasks.ts";
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@orz/ui/components/dropdown-menu";
import { FilterMenu } from "@orz/ui/components/filter-menu";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import { Kbd } from "@orz/ui/components/kbd";
import { MatchedText, matchText } from "@orz/ui/components/matched-text";
import {
  SegmentedControl,
  SegmentedControlCount,
  SegmentedControlItem,
  SegmentedControlMenu,
} from "@orz/ui/components/segmented-control";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "@orz/ui/components/split-button";
import {
  TITLE_KEEP_CHARS,
  Toolbar,
  ToolbarButton,
  ToolbarCount,
  ToolbarFocusable,
  ToolbarGroup,
  ToolbarItem,
  ToolbarItemText,
  ToolbarLabel,
  ToolbarMenu,
  ToolbarMenuButton,
  ToolbarOverflow,
  ToolbarSearch,
  ToolbarSeparator,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  ArchiveIcon,
  ArrowDownUpIcon,
  ArrowLeftIcon,
  BellOffIcon,
  BoldIcon,
  CheckIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  CircleDotIcon,
  CodeIcon,
  CopyIcon,
  FlagIcon,
  ForwardIcon,
  GavelIcon,
  GitMergeIcon,
  ImageIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  MailIcon,
  MonitorIcon,
  MoonIcon,
  PinIcon,
  PlusIcon,
  ReplyAllIcon,
  ReplyIcon,
  RocketIcon,
  RotateCcwIcon,
  Rows3Icon,
  SendIcon,
  StarIcon,
  SunIcon,
  TableIcon,
  TagIcon,
  Trash2Icon,
  UserIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { within } from "storybook/test";
import { withResizable, withRtl } from "./decorators.tsx";

const meta = {
  title: "ui/Toolbar",
  component: Toolbar,
  parameters: { guidelines: "/guidelines/patterns/toolbars/" },
  args: {
    "aria-label": "Formatting",
    edge: "bottom",
    children: (
      <>
        <ToolbarGroup
          label="Text style"
          selection="multiple"
          defaultValue={["bold"]}
        >
          <ToolbarButton value="bold" aria-label="Bold" shortcut="Ctrl B">
            <BoldIcon />
          </ToolbarButton>
          <ToolbarButton value="italic" aria-label="Italic" shortcut="Ctrl I">
            <ItalicIcon />
          </ToolbarButton>
          <ToolbarButton value="code" aria-label="Code">
            <CodeIcon />
          </ToolbarButton>
        </ToolbarGroup>
        <ToolbarSeparator />
        <ToolbarGroup label="Alignment" selection="single" defaultValue="left">
          <ToolbarButton value="left" aria-label="Align left">
            <AlignLeftIcon />
          </ToolbarButton>
          <ToolbarButton value="center" aria-label="Align center">
            <AlignCenterIcon />
          </ToolbarButton>
          <ToolbarButton value="right" aria-label="Align right">
            <AlignRightIcon />
          </ToolbarButton>
        </ToolbarGroup>
        <ToolbarSeparator />
        <ToolbarButton>
          <LinkIcon />
          <ToolbarLabel>Link</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton>
          <ImageIcon />
          <ToolbarLabel>Image</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton>
          <TableIcon />
          <ToolbarLabel>Table</ToolbarLabel>
        </ToolbarButton>
      </>
    ),
  },
  argTypes: {
    children: { control: false },
    size: { control: "inline-radio", options: ["xs", "sm", "default"] },
    labelCollapse: { control: "inline-radio", options: ["auto", "never"] },
    overflowAlign: { control: "inline-radio", options: ["start", "end"] },
  },
} satisfies Meta<typeof Toolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = { decorators: [withResizable(560)] };

/**
 * A `ToolbarSpacer` splits the bar into two clusters: the one before it gives
 * up its parts first, from its end, and the ⋯ stands where it ended, so the
 * cluster at the far end keeps its place. A `ToolbarMenu` follows its
 * command into the ⋯ menu as a submenu.
 */
export const SplitAlignment: Story = {
  args: {
    "aria-label": "Thread actions",
    children: (
      <>
        <ToolbarButton aria-label="Archive">
          <ArchiveIcon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Trash2Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Mark as unread">
          <MailIcon />
        </ToolbarButton>
        <ToolbarMenu icon={<TagIcon />} label="Labels" iconOnly>
          <DropdownMenuLabel>Labels</DropdownMenuLabel>
          <DropdownMenuCheckboxItem checked>design</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem>docs</DropdownMenuCheckboxItem>
        </ToolbarMenu>
        <ToolbarSpacer />
        <ToolbarButton aria-label="Star" aria-pressed>
          <StarIcon className="fill-current" />
        </ToolbarButton>
        <ToolbarButton variant="default">
          <ReplyIcon />
          <ToolbarLabel>Reply</ToolbarLabel>
        </ToolbarButton>
      </>
    ),
  },
  decorators: [withResizable(420)],
};

/**
 * On a fine pointer the words of commands with an icon hide before any
 * command moves, the lowest `priority` first, each priority all at once;
 * their tooltips say them. A primary command keeps its words. On a coarse
 * pointer, where no tooltip shows, nothing hides: commands move into the ⋯
 * menu, words and all.
 */
export const LabelCollapse: Story = {
  args: {
    "aria-label": "Message",
    children: (
      <>
        <ToolbarButton shortcut="R">
          <ReplyIcon />
          <ToolbarLabel>Reply</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton>
          <ReplyAllIcon />
          <ToolbarLabel>Reply all</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton priority={-1}>
          <ForwardIcon />
          <ToolbarLabel>Forward</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton priority={-1}>
          <ArchiveIcon />
          <ToolbarLabel>Archive</ToolbarLabel>
        </ToolbarButton>
        <ToolbarSpacer />
        <ToolbarButton variant="default">
          <SendIcon />
          <ToolbarLabel>Send</ToolbarLabel>
        </ToolbarButton>
      </>
    ),
  },
  decorators: [withResizable(480)],
};

/**
 * A search narrows first, then, while empty, gives way to its icon; pressed,
 * it opens again and other parts make room. Filters set away from their
 * defaults go into the ⋯ menu last, and are counted on it while they are
 * there.
 */
export const SearchAndFilters: Story = {
  render: function Render(args) {
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("open");
    const [owner, setOwner] = useState("anyone");
    return (
      <Toolbar {...args}>
        <ToolbarSearch
          label="Search issues"
          placeholder="Search…"
          value={query}
          onValueChange={setQuery}
        />
        <ToolbarMenu
          icon={<CircleDotIcon />}
          label="Status"
          value={status === "open" ? "Open" : "Closed"}
          active={status !== "open"}
        >
          <DropdownMenuRadioGroup value={status} onValueChange={setStatus}>
            <DropdownMenuRadioItem value="open">Open</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="closed">Closed</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </ToolbarMenu>
        <ToolbarMenu
          icon={<UserIcon />}
          label="Owner"
          value={owner === "anyone" ? "Anyone" : "Me"}
          active={owner !== "anyone"}
        >
          <DropdownMenuRadioGroup value={owner} onValueChange={setOwner}>
            <DropdownMenuRadioItem value="anyone">Anyone</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="me">Me</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </ToolbarMenu>
        <ToolbarSpacer />
        <ToolbarButton variant="default" priority="pin">
          <PlusIcon />
          <ToolbarLabel>New issue</ToolbarLabel>
        </ToolbarButton>
      </Toolbar>
    );
  },
  args: { "aria-label": "Issues", size: "sm" },
  decorators: [withResizable(640)],
};

/**
 * Both filters set away from their defaults and in the ⋯ menu: the ⋯ counts
 * them, and their rows in the menu are marked before their values.
 */
export const ActiveInOverflow: Story = {
  render: function Render(args) {
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("closed");
    const [owner, setOwner] = useState("me");
    return (
      <Toolbar {...args}>
        <ToolbarSearch
          label="Search issues"
          placeholder="Search…"
          value={query}
          onValueChange={setQuery}
        />
        <ToolbarMenu
          icon={<CircleDotIcon />}
          label="Status"
          value={status === "open" ? "Open" : "Closed"}
          active={status !== "open"}
        >
          <DropdownMenuRadioGroup value={status} onValueChange={setStatus}>
            <DropdownMenuRadioItem value="open">Open</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="closed">Closed</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </ToolbarMenu>
        <ToolbarMenu
          icon={<UserIcon />}
          label="Owner"
          value={owner === "anyone" ? "Anyone" : "Me"}
          active={owner !== "anyone"}
        >
          <DropdownMenuRadioGroup value={owner} onValueChange={setOwner}>
            <DropdownMenuRadioItem value="anyone">Anyone</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="me">Me</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </ToolbarMenu>
        <ToolbarSpacer />
        <ToolbarButton variant="default" priority="pin">
          <PlusIcon />
          <ToolbarLabel>New issue</ToolbarLabel>
        </ToolbarButton>
      </Toolbar>
    );
  },
  args: { "aria-label": "Issues", size: "sm" },
  decorators: [withResizable(200)],
};

/**
 * Two ways to choose one of a few: a `SegmentedControl` becomes a dropdown of
 * its value before anything moves, then radio items in the ⋯ menu; a
 * `ToolbarGroup` with `selection="single"` stays a row of toggles until it
 * moves into the menu whole.
 */
export const SegmentedAndGroups: Story = {
  render: function Render(args) {
    const [view, setView] = useState("list");
    const [align, setAlign] = useState("left");
    return (
      <Toolbar {...args}>
        <SegmentedControl
          aria-label="View"
          value={view}
          onValueChange={setView}
          toolbarActive={view !== "list"}
        >
          <SegmentedControlItem value="list">List</SegmentedControlItem>
          <SegmentedControlItem value="board">Board</SegmentedControlItem>
          <SegmentedControlItem value="calendar">Calendar</SegmentedControlItem>
        </SegmentedControl>
        <ToolbarSeparator />
        <ToolbarGroup
          label="Alignment"
          selection="single"
          value={align}
          onValueChange={setAlign}
        >
          <ToolbarButton value="left" aria-label="Align left">
            <AlignLeftIcon />
          </ToolbarButton>
          <ToolbarButton value="center" aria-label="Align center">
            <AlignCenterIcon />
          </ToolbarButton>
          <ToolbarButton value="right" aria-label="Align right">
            <AlignRightIcon />
          </ToolbarButton>
        </ToolbarGroup>
        <ToolbarButton aria-label="List">
          <ListIcon />
        </ToolbarButton>
      </Toolbar>
    );
  },
  args: { "aria-label": "Layout" },
  decorators: [withResizable(400)],
};

/**
 * How many a segment or a command leads to, after its words: a
 * `SegmentedControlCount` and a `ToolbarCount`. Narrow the bar: Muted's count
 * stays beside its icon as the words hide, and the counts follow the segments
 * into the dropdown and the ⋯ menu.
 */
export const Counts: Story = {
  render: function Render(args) {
    const [state, setState] = useState("open");
    const [starred, setStarred] = useState(false);
    return (
      <Toolbar {...args}>
        <SegmentedControl
          aria-label="State"
          value={state}
          onValueChange={setState}
        >
          <SegmentedControlItem value="open">
            Open<SegmentedControlCount>12</SegmentedControlCount>
          </SegmentedControlItem>
          <SegmentedControlItem value="closed">
            Closed<SegmentedControlCount>340</SegmentedControlCount>
          </SegmentedControlItem>
        </SegmentedControl>
        <ToolbarSpacer />
        <ToolbarButton
          aria-pressed={starred}
          onClick={() => setStarred((on) => !on)}
        >
          <StarIcon />
          <ToolbarLabel>Starred</ToolbarLabel>
          <ToolbarCount>5</ToolbarCount>
        </ToolbarButton>
        <ToolbarButton>
          <BellOffIcon />
          <ToolbarLabel>Muted</ToolbarLabel>
          <ToolbarCount>3</ToolbarCount>
        </ToolbarButton>
      </Toolbar>
    );
  },
  args: { "aria-label": "Issues" },
  decorators: [withResizable(480)],
};

/**
 * A `SplitButton` on the bar is flat as its commands are; in the ⋯ menu its
 * command is an item and its variants a submenu.
 */
export const SplitButtons: Story = {
  args: {
    "aria-label": "Pull request",
    children: (
      <>
        <ToolbarButton aria-label="Back">
          <ArrowLeftIcon />
        </ToolbarButton>
        <ToolbarSpacer />
        <ToolbarButton>
          <CodeIcon />
          <ToolbarLabel>Files</ToolbarLabel>
        </ToolbarButton>
        <SplitButton>
          <SplitButtonAction>
            <GitMergeIcon />
            <ToolbarLabel>Merge</ToolbarLabel>
          </SplitButtonAction>
          <SplitButtonMenu triggerLabel="Merge options">
            <DropdownMenuItem>Squash and merge</DropdownMenuItem>
            <DropdownMenuItem>Rebase and merge</DropdownMenuItem>
          </SplitButtonMenu>
        </SplitButton>
      </>
    ),
  },
  decorators: [withResizable(360)],
};

/**
 * A command's `intent` stands a status colour in for the primary: on the bar
 * its icon takes the colour and its words the colour's ink, and in the ⋯ menu
 * its item is drawn in the same colour. A segment's `intent` follows it into
 * the dropdown and the menu the same way.
 */
export const Intents: Story = {
  render: function Render(args) {
    const [verdict, setVerdict] = useState("changes");
    return (
      <Toolbar {...args}>
        <SegmentedControl
          aria-label="Verdict"
          value={verdict}
          onValueChange={setVerdict}
        >
          <SegmentedControlItem value="approve" intent="success">
            <CheckIcon />
            Approve
          </SegmentedControlItem>
          <SegmentedControlItem value="changes" intent="warning">
            <RotateCcwIcon />
            Request changes
          </SegmentedControlItem>
          <SegmentedControlItem value="reject" intent="danger">
            <XIcon />
            Reject
          </SegmentedControlItem>
        </SegmentedControl>
        <ToolbarSpacer />
        <ToolbarButton intent="success">
          <GitMergeIcon />
          <ToolbarLabel>Merge</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton intent="warning">
          <RotateCcwIcon />
          <ToolbarLabel>Re-run failed jobs</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton intent="danger">
          <Trash2Icon />
          <ToolbarLabel>Delete branch</ToolbarLabel>
        </ToolbarButton>
      </Toolbar>
    );
  },
  args: { "aria-label": "Pull request" },
  decorators: [withResizable(720)],
};

/**
 * A disabled `SegmentedControl` keeps its `SegmentedControlMenu`'s settings
 * disabled in the ⋯, beside its disabled choices, and so does a
 * `SegmentedControlMenu` disabled on its own. The bar starts too narrow for
 * either: open the ⋯, or widen it until each is a dropdown.
 */
export const DisabledInOverflow: Story = {
  render: function Render(args) {
    const [mode, setMode] = useState("system");
    const [amoled, setAmoled] = useState(false);
    const [numbers, setNumbers] = useState(true);
    return (
      <Toolbar {...args}>
        <SegmentedControl
          aria-label="Mode"
          value={mode}
          onValueChange={setMode}
          collapse="overflow"
          disabled
        >
          <SegmentedControlItem value="system">
            <MonitorIcon />
            Auto
          </SegmentedControlItem>
          <SegmentedControlItem value="light">
            <SunIcon />
            Light
          </SegmentedControlItem>
          <SegmentedControlItem value="dark">
            <MoonIcon />
            Dark
          </SegmentedControlItem>
          <SegmentedControlMenu aria-label="Mode options">
            <DropdownMenuCheckboxItem
              checked={amoled}
              onCheckedChange={setAmoled}
            >
              Use AMOLED
            </DropdownMenuCheckboxItem>
          </SegmentedControlMenu>
        </SegmentedControl>
        <SegmentedControl aria-label="Long lines" defaultValue="wrap">
          <SegmentedControlItem value="wrap">Wrap</SegmentedControlItem>
          <SegmentedControlItem value="scroll">Scroll</SegmentedControlItem>
          <SegmentedControlMenu aria-label="Line options" disabled>
            <DropdownMenuCheckboxItem
              checked={numbers}
              onCheckedChange={setNumbers}
            >
              Line numbers
            </DropdownMenuCheckboxItem>
          </SegmentedControlMenu>
        </SegmentedControl>
      </Toolbar>
    );
  },
  args: { "aria-label": "View" },
  tags: ["edge", "!autodocs"],
  decorators: [withResizable(160)],
};

/**
 * A `ToolbarOverflow` with items of its own shows the ⋯ always; what the bar
 * moves into it goes above them.
 */
export const PermanentOverflow: Story = {
  args: {
    "aria-label": "Thread actions",
    children: (
      <>
        <ToolbarButton aria-label="Archive">
          <ArchiveIcon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Trash2Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Mark as unread">
          <MailIcon />
        </ToolbarButton>
        <ToolbarSpacer />
        <ToolbarButton aria-label="Star">
          <StarIcon />
        </ToolbarButton>
        <ToolbarOverflow>
          <DropdownMenuItem>
            <ForwardIcon />
            Forward
          </DropdownMenuItem>
          <DropdownMenuItem>
            <LinkIcon />
            Copy link
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive">
            <Trash2Icon />
            Delete forever…
          </DropdownMenuItem>
        </ToolbarOverflow>
      </>
    ),
  },
  decorators: [withResizable(320)],
};

/**
 * A command in the ⋯ menu that opens a dialog: the menu goes, its item with
 * it, as the dialog opens, and the dialog, closed, hands the focus back to
 * the ⋯.
 */
export const OverflowOpensDialog: Story = {
  render: function Render(args) {
    const [confirming, setConfirming] = useState(false);
    return (
      <>
        <Toolbar {...args}>
          <ToolbarButton aria-label="Archive">
            <ArchiveIcon />
          </ToolbarButton>
          <ToolbarSpacer />
          <ToolbarOverflow>
            <DropdownMenuItem>
              <ForwardIcon />
              Forward
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setConfirming(true)}
            >
              <Trash2Icon />
              Delete forever…
            </DropdownMenuItem>
          </ToolbarOverflow>
        </Toolbar>
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="Delete this conversation forever?"
          confirmLabel="Delete forever"
          destructive
          onConfirm={() => setConfirming(false)}
        />
      </>
    );
  },
  args: { "aria-label": "Thread actions" },
  tags: ["edge", "!autodocs"],
};

/**
 * Anything else goes in a `ToolbarItem`: given `overflow`, it has a form in
 * the ⋯ menu; without one it stays on the bar. A `flex` item takes the room
 * left, down to its `minWidth`.
 */
export const CustomItems: Story = {
  args: {
    "aria-label": "Editor",
    children: (
      <>
        <ToolbarButton aria-label="Bold">
          <BoldIcon />
        </ToolbarButton>
        <ToolbarItem
          flex
          minWidth={80}
          className="truncate px-2 text-muted-foreground text-ui-sm"
        >
          Saved 2 minutes ago
        </ToolbarItem>
        <ToolbarItem
          overflow={
            <DropdownMenuItem>
              Shortcuts
              <Kbd className="ms-auto">?</Kbd>
            </DropdownMenuItem>
          }
          className="gap-1 px-1 text-ui-sm"
        >
          Shortcuts <Kbd>?</Kbd>
        </ToolbarItem>
      </>
    ),
  },
  decorators: [withResizable(420)],
};

/**
 * A title that takes the room left: a `flex` item with `keepChars`, its text in a
 * `ToolbarItemText`, keeps that many of its first characters, the commands going into the ⋯
 * first. A link or button the item draws itself joins the arrow keys through
 * `ToolbarFocusable`.
 */
export const TitleItem: Story = {
  args: {
    "aria-label": "Document",
    children: (
      <>
        <ToolbarItem flex keepChars={TITLE_KEEP_CHARS} className="px-1">
          <ToolbarItemText className="font-medium">
            <ToolbarFocusable link>
              <a href="#retry-rollout" className="hover:underline">
                2026-11-27 retry rollout notes.md
              </a>
            </ToolbarFocusable>
          </ToolbarItemText>
        </ToolbarItem>
        <ToolbarButton>
          <ReplyIcon />
          <ToolbarLabel>Reply</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton aria-label="Star">
          <StarIcon />
        </ToolbarButton>
        <ToolbarButton aria-label="Archive">
          <ArchiveIcon />
        </ToolbarButton>
      </>
    ),
  },
  decorators: [withResizable(480)],
};

/**
 * A `flex` title beside a search, as a viewer's title bar holds them: the
 * search narrows to its `minWidth` before the title gets narrower than its
 * `keepChars`, and the commands go into the ⋯ before either does.
 */
export const TitleBesideSearch: Story = {
  args: {
    "aria-label": "Document",
    size: "sm",
    children: (
      <>
        <ToolbarItem flex keepChars={TITLE_KEEP_CHARS} className="px-1">
          <ToolbarItemText className="font-medium">
            2026-11-27 retry rollout notes.md
          </ToolbarItemText>
        </ToolbarItem>
        <ToolbarSearch label="Search the notes" placeholder="Search…" />
        <ToolbarButton aria-label="Expand all">
          <ChevronsUpDownIcon />
        </ToolbarButton>
        <ToolbarButton aria-label="Collapse all">
          <ChevronsDownUpIcon />
        </ToolbarButton>
        <ToolbarButton aria-label="Copy">
          <CopyIcon />
        </ToolbarButton>
      </>
    ),
  },
  tags: ["edge", "!autodocs"],
  decorators: [withResizable(560)],
};

/** At 320px: every part that may move is in the ⋯ menu, and nothing is cut in half. */
export const Narrow: Story = {
  ...SearchAndFilters,
  tags: ["edge", "!autodocs"],
  decorators: [withResizable(320)],
};

/**
 * Pinned parts with no form in the menu that do not fit even alone: the bar
 * scrolls rather than cut them off, and warns in development.
 */
export const PinnedTooWide: Story = {
  args: {
    "aria-label": "Pinned",
    children: (
      <>
        <ToolbarItem className="px-2">A long title that stays</ToolbarItem>
        <ToolbarItem className="px-2">Another that stays too</ToolbarItem>
        <ToolbarButton aria-label="Archive">
          <ArchiveIcon />
        </ToolbarButton>
      </>
    ),
  },
  tags: ["edge", "!autodocs"],
  decorators: [withResizable(240)],
};

/**
 * Filters at two priorities, one of them a `FilterMenu` whose trigger is a
 * `ToolbarMenuButton`, drawn as the `ToolbarMenu`s beside it are: the sort
 * and grouping drop their words first, then the three filters at once, each
 * keeping its value and its ▾. A width gets the same
 * layout whether the bar grew or shrank to it, on first drawing too, and
 * opening a filter moves nothing.
 */
export const LabelsByPriority: Story = {
  render: function Render(args) {
    const [status, setStatus] = useState("open");
    const [label, setLabel] = useState("any");
    const [query, setQuery] = useState("");
    const [assignees, setAssignees] = useState<string[]>([]);
    const [sort, setSort] = useState("updated");
    const [group, setGroup] = useState("status");
    const assigned =
      assignees.length === 0
        ? "Anyone"
        : assignees.length === 1
          ? TASK_PEOPLE.find((person) => person.login === assignees[0])?.name
          : `${assignees.length} people`;
    return (
      <Toolbar {...args}>
        <ToolbarMenu
          icon={<CircleDotIcon />}
          label="Status"
          value={status === "open" ? "Open" : "Closed"}
          active={status !== "open"}
          priority={3}
        >
          <DropdownMenuRadioGroup value={status} onValueChange={setStatus}>
            <DropdownMenuRadioItem value="open">Open</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="closed">Closed</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </ToolbarMenu>
        <ToolbarMenu
          icon={<TagIcon />}
          label="Labels"
          value={label === "any" ? "Any" : label}
          active={label !== "any"}
          priority={3}
        >
          <DropdownMenuRadioGroup value={label} onValueChange={setLabel}>
            <DropdownMenuRadioItem value="any">Any</DropdownMenuRadioItem>
            {TASK_LABELS.map((each) => (
              <DropdownMenuRadioItem key={each} value={each}>
                {each}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </ToolbarMenu>
        <FilterMenu
          selection="multiple"
          selectedIds={assignees}
          query={query}
          onQueryChange={setQuery}
          sections={[
            {
              id: "people",
              rows: TASK_PEOPLE.filter((person) =>
                matchText(person.name, query),
              ).map((person) => ({ id: person.login, label: person.name })),
            },
          ]}
          renderRow={(row, state) => (
            <MatchedText text={row.label} query={state.query} />
          )}
          onSelect={(row, event) =>
            setAssignees((ids) =>
              event.selected
                ? [...ids, row.id]
                : ids.filter((id) => id !== row.id),
            )
          }
          listLabel="Assignee"
          toolbarActive={assignees.length > 0}
          toolbarValue={assigned}
          priority={3}
        >
          <ToolbarMenuButton
            icon={<UserIcon />}
            label="Assignee"
            value={assigned}
          />
        </FilterMenu>
        <ToolbarSeparator />
        <ToolbarMenu
          icon={<ArrowDownUpIcon />}
          label="Sort"
          value={sort === "updated" ? "Recently updated" : "Newest"}
          active={sort !== "updated"}
          priority={2}
        >
          <DropdownMenuRadioGroup value={sort} onValueChange={setSort}>
            <DropdownMenuRadioItem value="updated">
              Recently updated
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="newest">Newest</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </ToolbarMenu>
        <ToolbarMenu
          icon={<Rows3Icon />}
          label="Grouped"
          value={group === "status" ? "By status" : "Not grouped"}
          active={group !== "status"}
          priority={2}
        >
          <DropdownMenuRadioGroup value={group} onValueChange={setGroup}>
            <DropdownMenuRadioItem value="status">
              By status
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="none">
              Not grouped
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </ToolbarMenu>
        <ToolbarSpacer />
        <ToolbarButton variant="default" priority="pin">
          <PlusIcon />
          <ToolbarLabel>New issue</ToolbarLabel>
        </ToolbarButton>
      </Toolbar>
    );
  },
  args: { "aria-label": "Issues", size: "sm" },
  tags: ["edge", "!autodocs"],
  decorators: [withResizable(860)],
};

/**
 * A `SegmentedControl` beside a menu, a command with words and one with an
 * icon, on a bar of each size: its track is as tall as their boxes, and its
 * words are as large as theirs.
 */
export const SegmentedBesideCommands: Story = {
  render: (args) => (
    <div className="grid justify-items-start gap-4">
      {(["xs", "sm", "default"] as const).map((size) => (
        <Toolbar key={size} {...args} size={size}>
          <SegmentedControl
            aria-label="State"
            defaultValue="open"
            collapse="never"
          >
            <SegmentedControlItem value="open">Open</SegmentedControlItem>
            <SegmentedControlItem value="closed">Closed</SegmentedControlItem>
            <SegmentedControlItem value="all">All</SegmentedControlItem>
          </SegmentedControl>
          <ToolbarMenu icon={<CircleDotIcon />} label="Status" value="Open">
            <DropdownMenuItem>Open</DropdownMenuItem>
            <DropdownMenuItem>Closed</DropdownMenuItem>
          </ToolbarMenu>
          <ToolbarButton>
            <UserIcon />
            <ToolbarLabel>Assignee</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton aria-label="Archive">
            <ArchiveIcon />
          </ToolbarButton>
        </Toolbar>
      ))}
    </div>
  ),
  args: { "aria-label": "Issues", fit: true },
  tags: ["edge", "!autodocs"],
};

/**
 * A `ToolbarSearch`, one empty and one holding a query, beside a command with
 * words and one with an icon, on a bar of each size: its field is as tall as
 * their boxes, its clear button inside it.
 */
export const SearchBesideCommands: Story = {
  render: (args) => (
    <div className="grid justify-items-start gap-4">
      {(["xs", "sm", "default"] as const).map((size) => (
        <Toolbar key={size} {...args} size={size}>
          <ToolbarSearch label="Search issues" placeholder="Search…" />
          <ToolbarSearch label="Filter labels" defaultValue="bug" />
          <ToolbarButton>
            <UserIcon />
            <ToolbarLabel>Assignee</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton aria-label="Archive">
            <ArchiveIcon />
          </ToolbarButton>
        </Toolbar>
      ))}
    </div>
  ),
  args: { "aria-label": "Issues", fit: true },
  tags: ["edge", "!autodocs"],
};

const SIZES = ["xs", "sm", "default"] as const;

const VERDICTS = [
  { id: "approved", label: "Approved" },
  { id: "changes", label: "Changes requested" },
  { id: "rejected", label: "Rejected" },
];

const FLAGS = Array.from({ length: 12 }, (_, index) => index + 1);

/**
 * Every part of a bar at each size, each under a name of its own: commands in
 * each look and state, toggles on and off, menus holding a value (one in an
 * intent) and one without, counts, a title, a search empty and one holding a
 * query, and a ⋯ with items of its own; narrow bars whose search has given
 * way to its icon and whose ⋯ counts two parts, and ten; a bar as wide as its
 * parts and one off a pane; and a lid in each intent holding toggles that are
 * on and a command in an intent of its own.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: function Render(args) {
    const [query, setQuery] = useState("");
    return (
      <div className="grid gap-4">
        {SIZES.map((size) => (
          <div key={size} className="grid gap-4">
            <Toolbar {...args} size={size} aria-label={`Commands (${size})`}>
              <ToolbarButton aria-label={`Archive (${size})`}>
                <ArchiveIcon />
              </ToolbarButton>
              <ToolbarButton>
                <ReplyIcon />
                <ToolbarLabel>{`Reply (${size})`}</ToolbarLabel>
              </ToolbarButton>
              <ToolbarButton aria-label={`Star (${size})`} aria-pressed>
                <StarIcon />
              </ToolbarButton>
              <ToolbarButton disabled>
                <ForwardIcon />
                <ToolbarLabel>{`Forward (${size})`}</ToolbarLabel>
              </ToolbarButton>
              <ToolbarSeparator />
              <ToolbarButton variant="outline">
                <LinkIcon />
                <ToolbarLabel>{`Link (${size})`}</ToolbarLabel>
              </ToolbarButton>
              <ToolbarButton variant="default">
                <SendIcon />
                <ToolbarLabel>{`Send (${size})`}</ToolbarLabel>
              </ToolbarButton>
              <ToolbarButton intent="danger">
                <Trash2Icon />
                <ToolbarLabel>{`Delete (${size})`}</ToolbarLabel>
              </ToolbarButton>
              <ToolbarSpacer />
              <ToolbarGroup
                label={`Alignment (${size})`}
                selection="single"
                defaultValue="left"
              >
                <ToolbarButton value="left" aria-label={`Align left (${size})`}>
                  <AlignLeftIcon />
                </ToolbarButton>
                <ToolbarButton
                  value="center"
                  aria-label={`Align center (${size})`}
                >
                  <AlignCenterIcon />
                </ToolbarButton>
              </ToolbarGroup>
              <ToolbarSeparator />
              <ToolbarGroup
                label={`Text style (${size})`}
                selection="multiple"
                defaultValue={["bold"]}
              >
                <ToolbarButton value="bold" aria-label={`Bold (${size})`}>
                  <BoldIcon />
                </ToolbarButton>
                <ToolbarButton value="italic" aria-label={`Italic (${size})`}>
                  <ItalicIcon />
                </ToolbarButton>
              </ToolbarGroup>
            </Toolbar>
            <Toolbar {...args} size={size} aria-label={`Menus (${size})`}>
              <ToolbarMenu
                icon={<CircleDotIcon />}
                label={`Status (${size})`}
                value="Open"
              >
                <DropdownMenuItem>Open</DropdownMenuItem>
                <DropdownMenuItem>Closed</DropdownMenuItem>
              </ToolbarMenu>
              <ToolbarMenu
                icon={<UserIcon />}
                label={`Owner (${size})`}
                value="Alice"
                variant="outline"
                active
              >
                <DropdownMenuItem>Anyone</DropdownMenuItem>
                <DropdownMenuItem>Alice</DropdownMenuItem>
              </ToolbarMenu>
              <ToolbarMenu
                icon={<TagIcon />}
                label={`Labels (${size})`}
                variant="outline"
                iconOnly
              >
                <DropdownMenuCheckboxItem checked>
                  design
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem>docs</DropdownMenuCheckboxItem>
              </ToolbarMenu>
              <ToolbarMenu icon={<ArrowDownUpIcon />} label={`Sort (${size})`}>
                <DropdownMenuItem>Recently updated</DropdownMenuItem>
                <DropdownMenuItem>Newest</DropdownMenuItem>
              </ToolbarMenu>
              <FilterMenu
                query={query}
                onQueryChange={setQuery}
                sections={[
                  {
                    id: "verdicts",
                    rows: VERDICTS.filter((row) => matchText(row.label, query)),
                  },
                ]}
                renderRow={(row, state) => (
                  <MatchedText text={row.label} query={state.query} />
                )}
                selectedId="rejected"
                listLabel={`Verdict (${size})`}
                toolbarValue="Rejected"
                align="start"
              >
                <ToolbarMenuButton
                  icon={<GavelIcon />}
                  label={`Verdict (${size})`}
                  value="Rejected"
                  intent="danger"
                />
              </FilterMenu>
            </Toolbar>
            <Toolbar {...args} size={size} aria-label={`Counts (${size})`}>
              <ToolbarButton>
                <BellOffIcon />
                <ToolbarLabel>{`Muted (${size})`}</ToolbarLabel>
                <ToolbarCount>3</ToolbarCount>
              </ToolbarButton>
              <ToolbarButton aria-pressed>
                <StarIcon />
                <ToolbarLabel>{`Starred (${size})`}</ToolbarLabel>
                <ToolbarCount>5</ToolbarCount>
              </ToolbarButton>
              <ToolbarButton disabled>
                <MailIcon />
                <ToolbarLabel>{`Unread (${size})`}</ToolbarLabel>
                <ToolbarCount>12</ToolbarCount>
              </ToolbarButton>
            </Toolbar>
            <Toolbar
              {...args}
              size={size}
              aria-label={`Title and search (${size})`}
              overflowLabel={`More actions (${size})`}
            >
              <ToolbarItem flex keepChars={TITLE_KEEP_CHARS}>
                <ToolbarItemText>
                  {`2026-11-27 retry rollout notes.md (${size})`}
                </ToolbarItemText>
              </ToolbarItem>
              <ToolbarItem>
                <ToolbarItemText>{`Saved (${size})`}</ToolbarItemText>
              </ToolbarItem>
              <ToolbarSpacer />
              <ToolbarSearch
                label={`Search notes (${size})`}
                placeholder="Search…"
              />
              <ToolbarSearch
                label={`Filter labels (${size})`}
                defaultValue="bug"
              />
              <ToolbarOverflow>
                <DropdownMenuItem>
                  <LinkIcon />
                  Copy link
                </DropdownMenuItem>
              </ToolbarOverflow>
            </Toolbar>
            <div className="flex flex-wrap items-start gap-4">
              <Toolbar
                {...args}
                size={size}
                className="w-32"
                aria-label={`Two active (${size})`}
                overflowActiveLabel={(count) =>
                  `More actions (${size}, ${count} active)`
                }
              >
                <ToolbarSearch
                  label={`Search threads (${size})`}
                  placeholder="Search…"
                />
                <ToolbarMenu
                  icon={<CircleDotIcon />}
                  label={`Status, narrow (${size})`}
                  value="Closed"
                  active
                >
                  <DropdownMenuItem>Open</DropdownMenuItem>
                  <DropdownMenuItem>Closed</DropdownMenuItem>
                </ToolbarMenu>
                <ToolbarMenu
                  icon={<UserIcon />}
                  label={`Owner, narrow (${size})`}
                  value="Alice"
                  active
                >
                  <DropdownMenuItem>Anyone</DropdownMenuItem>
                  <DropdownMenuItem>Alice</DropdownMenuItem>
                </ToolbarMenu>
                <ToolbarButton aria-label={`Archive, narrow (${size})`}>
                  <ArchiveIcon />
                </ToolbarButton>
                <ToolbarButton aria-label={`Delete, narrow (${size})`}>
                  <Trash2Icon />
                </ToolbarButton>
              </Toolbar>
              <Toolbar
                {...args}
                size={size}
                className="w-20"
                aria-label={`Ten active (${size})`}
                overflowActiveLabel={(count) =>
                  `More actions (${size}, ${count} flagged)`
                }
              >
                {FLAGS.map((flag) => (
                  <ToolbarButton
                    key={flag}
                    aria-label={`Flag ${flag} (${size})`}
                    aria-pressed
                  >
                    <FlagIcon />
                  </ToolbarButton>
                ))}
              </Toolbar>
            </div>
          </div>
        ))}
        <Toolbar {...args} fit aria-label="As wide as its parts">
          <ToolbarButton aria-label="Archive (fit)">
            <ArchiveIcon />
          </ToolbarButton>
          <ToolbarButton>
            <ReplyIcon />
            <ToolbarLabel>Reply (fit)</ToolbarLabel>
          </ToolbarButton>
        </Toolbar>
        <Toolbar {...args} pane={false} aria-label="Off a pane">
          <ToolbarButton aria-label="Archive (off a pane)">
            <ArchiveIcon />
          </ToolbarButton>
          <ToolbarButton>
            <ReplyIcon />
            <ToolbarLabel>Reply (off a pane)</ToolbarLabel>
          </ToolbarButton>
        </Toolbar>
        {(["success", "warning", "danger"] as const).map((intent) => (
          <Frame key={intent} intent={intent}>
            <FrameBar aria-label={`Lid (${intent})`}>
              <ToolbarItem flex keepChars={TITLE_KEEP_CHARS}>
                <ToolbarItemText>{`Lid (${intent})`}</ToolbarItemText>
              </ToolbarItem>
              <ToolbarButton aria-label={`Pin (${intent})`} aria-pressed>
                <PinIcon />
              </ToolbarButton>
              <ToolbarButton intent="danger" aria-label={`Discard (${intent})`}>
                <Trash2Icon />
              </ToolbarButton>
              <ToolbarGroup
                label={`View (${intent})`}
                selection="single"
                defaultValue="rendered"
              >
                <ToolbarButton value="rendered">{`Rendered (${intent})`}</ToolbarButton>
                <ToolbarButton value="source">{`Source (${intent})`}</ToolbarButton>
              </ToolbarGroup>
              <ToolbarGroup
                label={`Lines (${intent})`}
                selection="single"
                defaultValue="wrap"
              >
                <ToolbarButton value="wrap" variant="outline">
                  {`Wrap (${intent})`}
                </ToolbarButton>
                <ToolbarButton value="scroll" variant="outline">
                  {`Scroll (${intent})`}
                </ToolbarButton>
              </ToolbarGroup>
            </FrameBar>
            <p className="p-3 text-ui">{`The ${intent} frame's content.`}</p>
          </Frame>
        ))}
      </div>
    );
  },
};

/** `Matrix` in a part of the page read from the right, and what it opens with it. */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  render: Matrix.render,
  decorators: [withRtl],
};

/**
 * A search opened from its icon on a bar too narrow to hold it beside
 * anything else, at each size: it takes the bar, with a way back, and every
 * other part of the row is hidden.
 */
export const MatrixTakeover: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="grid gap-4">
      {SIZES.map((size) => (
        <Toolbar
          {...args}
          key={size}
          size={size}
          className="w-44"
          aria-label={`Takeover (${size})`}
        >
          <ToolbarItem>
            <ToolbarItemText>{`Draft (${size})`}</ToolbarItemText>
          </ToolbarItem>
          <ToolbarSearch label={`Search (${size})`} placeholder="Search…" />
          <ToolbarButton aria-label={`Archive (${size})`}>
            <ArchiveIcon />
          </ToolbarButton>
          <ToolbarSeparator />
          <ToolbarGroup
            label={`Alignment (${size})`}
            selection="single"
            defaultValue="left"
          >
            <ToolbarButton value="left" aria-label={`Align left (${size})`}>
              <AlignLeftIcon />
            </ToolbarButton>
            <ToolbarButton value="center" aria-label={`Align center (${size})`}>
              <AlignCenterIcon />
            </ToolbarButton>
          </ToolbarGroup>
          <SegmentedControl aria-label={`View (${size})`} defaultValue="list">
            <SegmentedControlItem value="list">List</SegmentedControlItem>
            <SegmentedControlItem value="board">Board</SegmentedControlItem>
          </SegmentedControl>
          <SplitButton>
            <SplitButtonAction>
              <GitMergeIcon />
              <ToolbarLabel>{`Merge (${size})`}</ToolbarLabel>
            </SplitButtonAction>
            <SplitButtonMenu triggerLabel={`Merge options (${size})`}>
              <DropdownMenuItem>Squash and merge</DropdownMenuItem>
            </SplitButtonMenu>
          </SplitButton>
        </Toolbar>
      ))}
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    for (const size of SIZES) {
      await userEvent.click(
        await canvas.findByRole("button", { name: `Search (${size})` }),
      );
      // A query holds the search open once the next one takes the focus.
      await userEvent.type(
        await canvas.findByRole("searchbox", { name: `Search (${size})` }),
        "bug",
      );
    }
  },
};

/**
 * The ⋯ of a bar too narrow for any of its parts, opened: commands, one
 * pressed with a count, a group's toggles under its heading and another's as
 * check items, menus with a value and without, set away from their defaults
 * and not, a filter, a segmented control set away from its default under its
 * marked heading, split buttons with their variants in a submenu and after
 * their command, and the ⋯'s own item.
 */
export const MatrixOverflowOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { "aria-label": "Thread", className: "w-16" },
  render: function Render(args) {
    const [query, setQuery] = useState("");
    return (
      <Toolbar {...args}>
        <ToolbarButton aria-label="Archive">
          <ArchiveIcon />
        </ToolbarButton>
        <ToolbarButton aria-pressed>
          <StarIcon />
          <ToolbarLabel>Starred</ToolbarLabel>
          <ToolbarCount>5</ToolbarCount>
        </ToolbarButton>
        <ToolbarSeparator />
        <ToolbarGroup label="Alignment" selection="single" defaultValue="left">
          <ToolbarButton value="left" aria-label="Align left">
            <AlignLeftIcon />
          </ToolbarButton>
          <ToolbarButton value="center" aria-label="Align center">
            <AlignCenterIcon />
          </ToolbarButton>
        </ToolbarGroup>
        <ToolbarGroup
          label="Text style"
          selection="multiple"
          defaultValue={["bold"]}
        >
          <ToolbarButton value="bold" aria-label="Bold">
            <BoldIcon />
          </ToolbarButton>
          <ToolbarButton value="italic" aria-label="Italic">
            <ItalicIcon />
          </ToolbarButton>
        </ToolbarGroup>
        <ToolbarSeparator />
        <ToolbarMenu icon={<CircleDotIcon />} label="Status" value="Open">
          <DropdownMenuItem>Open</DropdownMenuItem>
          <DropdownMenuItem>Closed</DropdownMenuItem>
        </ToolbarMenu>
        <ToolbarMenu icon={<UserIcon />} label="Owner" value="Alice" active>
          <DropdownMenuItem>Anyone</DropdownMenuItem>
          <DropdownMenuItem>Alice</DropdownMenuItem>
        </ToolbarMenu>
        <ToolbarMenu icon={<TagIcon />} label="Labels" active>
          <DropdownMenuCheckboxItem checked>design</DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem>docs</DropdownMenuCheckboxItem>
        </ToolbarMenu>
        <FilterMenu
          query={query}
          onQueryChange={setQuery}
          sections={[
            {
              id: "people",
              rows: TASK_PEOPLE.filter((person) =>
                matchText(person.name, query),
              ).map((person) => ({ id: person.login, label: person.name })),
            },
          ]}
          renderRow={(row, state) => (
            <MatchedText text={row.label} query={state.query} />
          )}
          listLabel="Assignee"
          toolbarValue="Anyone"
        >
          <ToolbarMenuButton
            icon={<UserIcon />}
            label="Assignee"
            value="Anyone"
          />
        </FilterMenu>
        <SegmentedControl aria-label="View" defaultValue="board" toolbarActive>
          <SegmentedControlItem value="list">List</SegmentedControlItem>
          <SegmentedControlItem value="board">Board</SegmentedControlItem>
        </SegmentedControl>
        <SplitButton>
          <SplitButtonAction>
            <GitMergeIcon />
            <ToolbarLabel>Merge</ToolbarLabel>
          </SplitButtonAction>
          <SplitButtonMenu triggerLabel="Merge options">
            <DropdownMenuItem>Squash and merge</DropdownMenuItem>
            <DropdownMenuItem>Rebase and merge</DropdownMenuItem>
          </SplitButtonMenu>
        </SplitButton>
        <SplitButton overflow="group">
          <SplitButtonAction>
            <RocketIcon />
            <ToolbarLabel>Deploy</ToolbarLabel>
          </SplitButtonAction>
          <SplitButtonMenu triggerLabel="Deploy options">
            <DropdownMenuItem>Deploy to staging</DropdownMenuItem>
          </SplitButtonMenu>
        </SplitButton>
        <ToolbarOverflow>
          <DropdownMenuItem>
            <LinkIcon />
            Copy link
          </DropdownMenuItem>
        </ToolbarOverflow>
      </Toolbar>
    );
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", { name: /^More actions/ }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

/** The same ⋯ on a phone, where it rises as a sheet the screen's width. */
export const MatrixOverflowOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { docs: { story: { inline: false } } },
  args: MatrixOverflowOpen.args,
  render: MatrixOverflowOpen.render,
  play: MatrixOverflowOpen.play,
};
