import { Badge } from "@orz/ui/components/badge";
import { Card } from "@orz/ui/components/card";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import { Masthead } from "@orz/ui/components/masthead";
import { PaneGroup, Pane as PaneView } from "@orz/ui/components/pane";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
  ToolbarSearch,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import {
  ArchiveIcon,
  DownloadIcon,
  HammerIcon,
  MessageSquareIcon,
  PlusIcon,
  RotateCcwIcon,
  ShieldAlertIcon,
  UsersIcon,
} from "lucide-react";
import { within } from "storybook/test";
import { withResizable, withRtl, withWidth } from "./decorators.tsx";

const SEVEN = [
  "Summary",
  "Changes",
  "Builds",
  "Tests",
  "Artifacts",
  "Logs",
  "Settings",
];

/** More builds than the pane is tall, so the panel scrolls. */
const BUILDS = Array.from({ length: 24 }, (_, i) => `Build ${140 - i}`);

/** A details pane of an app's frame, the item's title above the set. */
const withDetailsPane: Decorator = (Story) => (
  <PaneGroup className="flex h-96 flex-col">
    <PaneView className="flex min-h-0 flex-1 flex-col">
      <p className="px-3 pt-2.5 pb-2 font-semibold text-title">
        Release v2.48.1
      </p>
      <Story />
    </PaneView>
  </PaneGroup>
);

const meta = {
  title: "ui/Primitives/Tabs",
  component: Tabs,
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
  args: { defaultValue: "overview" },
  decorators: [withWidth("max-w-md")],
  render: (args) => (
    <Tabs {...args}>
      <TabsList>
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="activity">Activity</TabsTrigger>
        <TabsTrigger value="settings" disabled>
          Settings
        </TabsTrigger>
      </TabsList>
      <TabsContent value="overview">The overview panel.</TabsContent>
      <TabsContent value="activity">The activity panel.</TabsContent>
      <TabsContent value="settings">The settings panel.</TabsContent>
    </Tabs>
  ),
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * `variant="line"` on a frame's lid, for a skin that draws a line apart from a lid's own strip.
 * Off a lid every strip is a line, as the Playground is.
 */
export const Line: Story = {
  args: { variant: "framed" },
  render: (args) => (
    <Tabs {...args}>
      <FrameBar>
        <TabsList variant="line">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="settings" disabled>
            Settings
          </TabsTrigger>
        </TabsList>
      </FrameBar>
      <TabsContent value="overview" className="p-4">
        The overview panel.
      </TabsContent>
      <TabsContent value="activity" className="p-4">
        The activity panel.
      </TabsContent>
      <TabsContent value="settings" className="p-4">
        The settings panel.
      </TabsContent>
    </Tabs>
  ),
};

/**
 * Seven tabs in a set too narrow for them: drag the corner. The ones that do not fit go into a
 * ⋯ at the strip's end, from the last; the current one stays, its name cut short, and goes last.
 */
export const Narrow: Story = {
  args: { variant: "framed", defaultValue: "tests" },
  decorators: [withResizable(320)],
  render: (args) => (
    <Tabs {...args}>
      <FrameBar>
        <TabsList>
          {SEVEN.map((name) => (
            <TabsTrigger key={name} value={name.toLowerCase()}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
      </FrameBar>
      {SEVEN.map((name) => (
        <TabsContent key={name} value={name.toLowerCase()} className="p-4">
          The {name.toLowerCase()} panel.
        </TabsContent>
      ))}
    </Tabs>
  ),
};

/** Seven tabs too many for their room off a frame's lid, and as a line on one. */
export const NarrowStrips: Story = {
  args: { defaultValue: "tests" },
  decorators: [withResizable(320)],
  render: (args) => (
    <div className="flex flex-col gap-6">
      <Tabs {...args}>
        <TabsList>
          {SEVEN.map((name) => (
            <TabsTrigger key={name} value={name.toLowerCase()}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {SEVEN.map((name) => (
          <TabsContent key={name} value={name.toLowerCase()}>
            The {name.toLowerCase()} panel.
          </TabsContent>
        ))}
      </Tabs>
      <Tabs {...args} variant="framed">
        <FrameBar>
          <TabsList variant="line">
            {SEVEN.map((name) => (
              <TabsTrigger key={name} value={name.toLowerCase()}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </FrameBar>
        {SEVEN.map((name) => (
          <TabsContent key={name} value={name.toLowerCase()} className="p-4">
            The {name.toLowerCase()} panel.
          </TabsContent>
        ))}
      </Tabs>
    </div>
  ),
  tags: ["edge", "!autodocs"],
};

/**
 * Seven tabs and two commands on one lid: the tabs fold into their ⋯ first, down to the current
 * one, before the bar moves a command into its own.
 */
export const NarrowBesideCommands: Story = {
  args: { variant: "framed", defaultValue: "tests" },
  decorators: [withResizable(480)],
  render: (args) => (
    <Tabs {...args}>
      <FrameBar aria-label="Run">
        <TabsList>
          {SEVEN.map((name) => (
            <TabsTrigger key={name} value={name.toLowerCase()}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        <ToolbarSpacer />
        <ToolbarButton>
          <RotateCcwIcon />
          <ToolbarLabel>Re-run</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton>
          <DownloadIcon />
          <ToolbarLabel>Download</ToolbarLabel>
        </ToolbarButton>
      </FrameBar>
      {SEVEN.map((name) => (
        <TabsContent key={name} value={name.toLowerCase()} className="p-4">
          The {name.toLowerCase()} panel.
        </TabsContent>
      ))}
    </Tabs>
  ),
  tags: ["edge", "!autodocs"],
};

/**
 * `variant="framed"`: the set drawn as one `Frame`, the strip on its lid, a `FrameBar`, which
 * holds whatever sits beside the tabs, and the panels below it.
 */
export const Framed: Story = {
  args: { variant: "framed" },
  render: (args) => (
    <Tabs {...args}>
      <FrameBar>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="settings" disabled>
            Settings
          </TabsTrigger>
        </TabsList>
      </FrameBar>
      <TabsContent value="overview" className="p-4">
        The overview panel.
      </TabsContent>
      <TabsContent value="activity" className="p-4">
        The activity panel.
      </TabsContent>
      <TabsContent value="settings" className="p-4">
        The settings panel.
      </TabsContent>
    </Tabs>
  ),
};

/**
 * `variant="pane"`: tabs that switch what a whole pane shows, under the item's header. The strip
 * runs the pane's row from side to side, the first tab's words in line with the header's, and the
 * current panel fills the rest of the pane and scrolls on its own; what it holds pads itself.
 */
export const Pane: Story = {
  args: { variant: "pane", defaultValue: "builds" },
  decorators: [withDetailsPane],
  render: (args) => (
    <Tabs {...args}>
      <TabsList aria-label="Release views">
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="builds">Builds</TabsTrigger>
        <TabsTrigger value="settings" disabled>
          Settings
        </TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="p-3 text-ui">
        The overview panel.
      </TabsContent>
      <TabsContent value="builds" className="p-3 text-ui">
        <ul className="grid gap-2">
          {BUILDS.map((build) => (
            <li key={build}>{build} passed</li>
          ))}
        </ul>
      </TabsContent>
      <TabsContent value="settings" className="p-3 text-ui">
        The settings panel.
      </TabsContent>
    </Tabs>
  ),
};

/** A module on the page's ground, standing alone. */
const withCardOnGround: Decorator = (Story) => (
  <div className="max-w-md bg-ground p-4">
    <Card>
      <Story />
    </Card>
  </div>
);

const IN_CARD = `<Card>
  <Tabs variant="pane" defaultValue="people">
    <TabsList aria-label="Members">
      <TabsTrigger value="people">People</TabsTrigger>
      <TabsTrigger value="invitations">Invitations</TabsTrigger>
    </TabsList>
    <TabsContent value="people" className="p-3 text-ui">
      Alice, Bob and Carol.
    </TabsContent>
    <TabsContent value="invitations" className="p-3 text-ui">
      Two invitations waiting.
    </TabsContent>
  </Tabs>
</Card>`;

/**
 * `variant="pane"` as a card's whole content: a module whose tabs switch all it shows. The strip
 * is the card's head, the panel the rest of the card.
 */
export const InCard: Story = {
  args: { variant: "pane", defaultValue: "people" },
  decorators: [withCardOnGround],
  parameters: { docs: { source: { code: IN_CARD, language: "tsx" } } },
  render: (args) => (
    <Tabs {...args}>
      <TabsList aria-label="Members">
        <TabsTrigger value="people">People</TabsTrigger>
        <TabsTrigger value="invitations">Invitations</TabsTrigger>
      </TabsList>
      <TabsContent value="people" className="p-3 text-ui">
        Alice, Bob and Carol.
      </TabsContent>
      <TabsContent value="invitations" className="p-3 text-ui">
        Two invitations waiting.
      </TabsContent>
    </Tabs>
  ),
};

/**
 * Line sets off a frame's lid too narrow for their tabs: some folded into the ⋯, the current one
 * cut short beside it, and the current one folded too, the ⋯ wearing its mark.
 */
const LINE_FOLDS = [
  {
    width: "w-64",
    label: "Hosting",
    current: "environments",
    tabs: ["Sources", "Environments", "Variables", "Domains", "Usage"],
  },
  {
    width: "w-28",
    label: "Billing",
    current: "subscriptions",
    tabs: ["Subscriptions", "Invoices"],
  },
  {
    width: "w-16",
    label: "Community",
    current: "contributors",
    tabs: ["Contributors", "Forks"],
  },
] as const;

/** A lid too narrow for its tabs: the last three fold into its ⋯, the current one stays. */
const BAND_FOLDS = ["Overview", "Integrations", "Webhooks", "Secrets", "Audit"];

/**
 * Every set under a name of its own. A line off a frame's lid, a lid's own strip, a line on a lid,
 * and a lid's own in an intent, each with its current tab, one at rest and one disabled, the
 * first two with a tab holding an icon and a count. A line on a toolbar beside a command, and
 * one in a masthead. A pane's set with a default set nested in its panel; one whose panels stand
 * in a box of the caller's; one in a pane too narrow for its current tab, the ⋯ the block in its
 * place. A pane's set as a card's whole content, and a default set standing straight in a card.
 * A set running down. A lid's strip whose last tabs have folded, and lines whose last tabs have folded,
 * whose current tab is cut short, and whose current tab has folded too.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-6">
      <Tabs {...args} defaultValue="inbox">
        <TabsList aria-label="Mail folders" overflowLabel="More mail folders">
          <TabsTrigger value="inbox">Inbox</TabsTrigger>
          <TabsTrigger value="sent">Sent</TabsTrigger>
          <TabsTrigger value="drafts" disabled>
            Drafts
          </TabsTrigger>
          <TabsTrigger value="spam">
            <ShieldAlertIcon />
            Spam <Badge variant="outline">12</Badge>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="inbox">The inbox.</TabsContent>
        <TabsContent value="sent">The sent mail.</TabsContent>
        <TabsContent value="drafts">The drafts.</TabsContent>
        <TabsContent value="spam">The spam.</TabsContent>
      </Tabs>
      <Tabs {...args} variant="framed" defaultValue="summary">
        <FrameBar aria-label="Review">
          <TabsList aria-label="Review views" overflowLabel="More review views">
            <TabsTrigger value="summary">Summary</TabsTrigger>
            <TabsTrigger value="checks">Checks</TabsTrigger>
            <TabsTrigger value="files" disabled>
              Files
            </TabsTrigger>
            <TabsTrigger value="comments">
              <MessageSquareIcon />
              Comments <Badge variant="outline">4</Badge>
            </TabsTrigger>
          </TabsList>
        </FrameBar>
        <TabsContent value="summary" className="p-4">
          The summary.
        </TabsContent>
        <TabsContent value="checks" className="p-4">
          The checks.
        </TabsContent>
        <TabsContent value="files" className="p-4">
          The files.
        </TabsContent>
        <TabsContent value="comments" className="p-4">
          The comments.
        </TabsContent>
      </Tabs>
      <Tabs {...args} variant="framed" defaultValue="output">
        <FrameBar aria-label="Console">
          <TabsList
            variant="line"
            aria-label="Console views"
            overflowLabel="More console views"
          >
            <TabsTrigger value="output">Output</TabsTrigger>
            <TabsTrigger value="problems">Problems</TabsTrigger>
            <TabsTrigger value="terminal" disabled>
              Terminal
            </TabsTrigger>
          </TabsList>
        </FrameBar>
        <TabsContent value="output" className="p-4">
          The output.
        </TabsContent>
        <TabsContent value="problems" className="p-4">
          The problems.
        </TabsContent>
        <TabsContent value="terminal" className="p-4">
          The terminal.
        </TabsContent>
      </Tabs>
      <Frame intent="warning">
        <Tabs {...args} defaultValue="alerts" className="gap-0">
          <FrameBar aria-label="Monitoring">
            <TabsList
              aria-label="Monitoring views"
              overflowLabel="More monitoring views"
            >
              <TabsTrigger value="alerts">Alerts</TabsTrigger>
              <TabsTrigger value="silenced">Silenced</TabsTrigger>
              <TabsTrigger value="rules" disabled>
                Rules
              </TabsTrigger>
            </TabsList>
          </FrameBar>
          <TabsContent value="alerts" className="p-4">
            Three alerts firing.
          </TabsContent>
          <TabsContent value="silenced" className="p-4">
            One alert silenced.
          </TabsContent>
          <TabsContent value="rules" className="p-4">
            The alert rules.
          </TabsContent>
        </Tabs>
      </Frame>
      <Tabs {...args} defaultValue="board">
        <Toolbar edge="bottom" aria-label="Project">
          <TabsList
            aria-label="Project views"
            overflowLabel="More project views"
          >
            <TabsTrigger value="board">Board</TabsTrigger>
            <TabsTrigger value="list">List</TabsTrigger>
            <TabsTrigger value="calendar" disabled>
              Calendar
            </TabsTrigger>
          </TabsList>
          <ToolbarSpacer />
          <ToolbarButton>
            <PlusIcon />
            <ToolbarLabel>New view</ToolbarLabel>
          </ToolbarButton>
        </Toolbar>
        <TabsContent value="board">The board.</TabsContent>
        <TabsContent value="list">The list.</TabsContent>
        <TabsContent value="calendar">The calendar.</TabsContent>
      </Tabs>
      <Tabs {...args} defaultValue="home">
        <Masthead className="flex items-center gap-3 px-3 py-2">
          <span className="font-semibold text-ui">Office</span>
          <TabsList aria-label="Sections" overflowLabel="More sections">
            <TabsTrigger value="home">Home</TabsTrigger>
            <TabsTrigger value="projects">Projects</TabsTrigger>
            <TabsTrigger value="reports" disabled>
              Reports
            </TabsTrigger>
          </TabsList>
        </Masthead>
        <TabsContent value="home">The home page.</TabsContent>
        <TabsContent value="projects">The projects.</TabsContent>
        <TabsContent value="reports">The reports.</TabsContent>
      </Tabs>
      <PaneGroup className="flex h-64 flex-col">
        <PaneView className="flex min-h-0 flex-1 flex-col">
          <Tabs {...args} variant="pane" defaultValue="notes">
            <TabsList
              aria-label="Release views"
              overflowLabel="More release views"
            >
              <TabsTrigger value="notes">Notes</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
              <TabsTrigger value="access" disabled>
                Access
              </TabsTrigger>
              <TabsTrigger value="builds">
                <HammerIcon />
                Builds <Badge variant="outline">24</Badge>
              </TabsTrigger>
            </TabsList>
            <TabsContent value="notes" className="p-3 text-ui">
              <Tabs defaultValue="today">
                <TabsList aria-label="Notes by day" overflowLabel="More days">
                  <TabsTrigger value="today">Today</TabsTrigger>
                  <TabsTrigger value="yesterday">Yesterday</TabsTrigger>
                </TabsList>
                <TabsContent value="today">Today's notes.</TabsContent>
                <TabsContent value="yesterday">Yesterday's notes.</TabsContent>
              </Tabs>
            </TabsContent>
            <TabsContent value="history" className="p-3 text-ui">
              The history.
            </TabsContent>
            <TabsContent value="access" className="p-3 text-ui">
              Who has access.
            </TabsContent>
            <TabsContent value="builds" className="p-3 text-ui">
              The builds.
            </TabsContent>
          </Tabs>
        </PaneView>
      </PaneGroup>
      <PaneGroup className="flex h-40 flex-col">
        <PaneView className="flex min-h-0 flex-1 flex-col">
          <Tabs {...args} variant="pane" defaultValue="requests">
            <TabsList
              aria-label="Access requests"
              overflowLabel="More access requests"
            >
              <TabsTrigger value="requests">Requests</TabsTrigger>
              <TabsTrigger value="approvals">Approvals</TabsTrigger>
            </TabsList>
            <div className="flex min-h-0 flex-1 flex-col">
              <TabsContent value="requests" className="p-3 text-ui">
                Two requests waiting.
              </TabsContent>
              <TabsContent value="approvals" className="p-3 text-ui">
                Nothing approved yet.
              </TabsContent>
            </div>
          </Tabs>
        </PaneView>
      </PaneGroup>
      <PaneGroup className="flex h-40 w-20 flex-col">
        <PaneView className="flex min-h-0 flex-1 flex-col">
          <Tabs {...args} variant="pane" defaultValue="pipelines">
            <TabsList aria-label="Delivery" overflowLabel="More delivery tabs">
              <TabsTrigger value="pipelines">Pipelines</TabsTrigger>
              <TabsTrigger value="runners">Runners</TabsTrigger>
            </TabsList>
            <TabsContent value="pipelines" className="p-3 text-ui">
              Two running.
            </TabsContent>
            <TabsContent value="runners" className="p-3 text-ui">
              Four idle.
            </TabsContent>
          </Tabs>
        </PaneView>
      </PaneGroup>
      <Card>
        <Tabs {...args} variant="pane" defaultValue="people">
          <TabsList aria-label="Members" overflowLabel="More member tabs">
            <TabsTrigger value="people">
              <UsersIcon />
              People <Badge variant="outline">3</Badge>
            </TabsTrigger>
            <TabsTrigger value="invitations">
              Invitations <Badge variant="outline">2</Badge>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="people" className="p-3 text-ui">
            Alice, Bob and Carol.
          </TabsContent>
          <TabsContent value="invitations" className="p-3 text-ui">
            Two invitations waiting.
          </TabsContent>
        </Tabs>
      </Card>
      <Card>
        <Tabs {...args} defaultValue="daily">
          <TabsList aria-label="Report period" overflowLabel="More periods">
            <TabsTrigger value="daily">Daily</TabsTrigger>
            <TabsTrigger value="weekly">Weekly</TabsTrigger>
          </TabsList>
          <TabsContent value="daily">The daily report.</TabsContent>
          <TabsContent value="weekly">The weekly report.</TabsContent>
        </Tabs>
      </Card>
      <Tabs {...args} orientation="vertical" defaultValue="profile">
        <TabsList aria-label="Account">
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="sessions" disabled>
            Sessions
          </TabsTrigger>
        </TabsList>
        <TabsContent value="profile">The profile.</TabsContent>
        <TabsContent value="security">The security settings.</TabsContent>
        <TabsContent value="sessions">The sessions.</TabsContent>
      </Tabs>
      <Tabs
        {...args}
        variant="framed"
        defaultValue="integrations"
        className="w-64"
      >
        <FrameBar aria-label="Project settings">
          <TabsList
            aria-label="Settings sections"
            overflowLabel="More settings sections"
          >
            {BAND_FOLDS.map((name) => (
              <TabsTrigger key={name} value={name.toLowerCase()}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </FrameBar>
        {BAND_FOLDS.map((name) => (
          <TabsContent key={name} value={name.toLowerCase()} className="p-4">
            The {name.toLowerCase()}.
          </TabsContent>
        ))}
      </Tabs>
      {LINE_FOLDS.map(({ width, label, current, tabs }) => (
        <Tabs {...args} key={label} defaultValue={current} className={width}>
          <TabsList
            aria-label={label}
            overflowLabel={`More ${label.toLowerCase()} tabs`}
          >
            {tabs.map((name) => (
              <TabsTrigger key={name} value={name.toLowerCase()}>
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map((name) => (
            <TabsContent key={name} value={name.toLowerCase()}>
              The {name.toLowerCase()}.
            </TabsContent>
          ))}
        </Tabs>
      ))}
    </div>
  ),
};

/** `Matrix` in a part of the page read from the right, and what it opens with it. */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  render: Matrix.render,
  decorators: [withRtl],
};

/**
 * A search opened from its icon on a toolbar and on a frame's lid, each too narrow to hold it
 * beside the tabs: it takes the bar, and the tabs' strip is hidden with the rest of the row.
 */
export const MatrixTakeover: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="grid gap-6">
      <Tabs {...args} defaultValue="open">
        <Toolbar edge="bottom" className="w-44" aria-label="Issues">
          <TabsList aria-label="Issue states" overflowLabel="More issue states">
            <TabsTrigger value="open">Open</TabsTrigger>
            <TabsTrigger value="closed">Closed</TabsTrigger>
          </TabsList>
          <ToolbarSearch label="Search issues" placeholder="Search…" />
          <ToolbarButton aria-label="Archive issues">
            <ArchiveIcon />
          </ToolbarButton>
        </Toolbar>
        <TabsContent value="open">The open issues.</TabsContent>
        <TabsContent value="closed">The closed issues.</TabsContent>
      </Tabs>
      <Tabs {...args} variant="framed" defaultValue="ready" className="w-44">
        <FrameBar aria-label="Pull requests">
          <TabsList
            aria-label="Pull request states"
            overflowLabel="More pull request states"
          >
            <TabsTrigger value="ready">Ready</TabsTrigger>
            <TabsTrigger value="drafts">Drafts</TabsTrigger>
          </TabsList>
          <ToolbarSearch label="Search pull requests" placeholder="Search…" />
          <ToolbarButton aria-label="Archive pull requests">
            <ArchiveIcon />
          </ToolbarButton>
        </FrameBar>
        <TabsContent value="ready" className="p-4">
          The pull requests ready for review.
        </TabsContent>
        <TabsContent value="drafts" className="p-4">
          The draft pull requests.
        </TabsContent>
      </Tabs>
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    for (const label of ["Search issues", "Search pull requests"]) {
      await userEvent.click(await canvas.findByRole("button", { name: label }));
      // A query holds the search open once the next one takes the focus.
      await userEvent.type(
        await canvas.findByRole("searchbox", { name: label }),
        "bug",
      );
    }
  },
};

/** A repository's views, one disabled, too many for a lid: the last three fold. */
const REPOSITORY = ["Activity", "Releases", "Branches", "Tags", "Wiki"];

/** A plan's views, one disabled, too many for a line: every one folds, the current one too. */
const PLANNING = ["Milestones", "Labels", "Projects"];

/**
 * A strip on a frame's lid whose last three tabs, one disabled, have folded, its ⋯ opened: the
 * menu holds them as choices; beside it a line whose every tab has folded, the ⋯ wearing the
 * current mark.
 */
export const MatrixOverflowOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="grid gap-6">
      <Tabs {...args} variant="framed" defaultValue="releases" className="w-64">
        <FrameBar aria-label="Repository">
          <TabsList
            aria-label="Repository views"
            overflowLabel="More repository views"
          >
            {REPOSITORY.map((name) => (
              <TabsTrigger
                key={name}
                value={name.toLowerCase()}
                disabled={name === "Branches"}
              >
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </FrameBar>
        {REPOSITORY.map((name) => (
          <TabsContent key={name} value={name.toLowerCase()} className="p-4">
            The {name.toLowerCase()}.
          </TabsContent>
        ))}
      </Tabs>
      <Tabs {...args} defaultValue="milestones" className="w-16">
        <TabsList
          aria-label="Planning views"
          overflowLabel="More planning views"
        >
          {PLANNING.map((name) => (
            <TabsTrigger
              key={name}
              value={name.toLowerCase()}
              disabled={name === "Projects"}
            >
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
        {PLANNING.map((name) => (
          <TabsContent key={name} value={name.toLowerCase()}>
            The {name.toLowerCase()}.
          </TabsContent>
        ))}
      </Tabs>
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", { name: "More repository views" }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

/**
 * The same sets on a phone, the lid's tabs a field's height, and the line's ⋯ opened: it
 * rises as a sheet the screen's width, the current tab checked in it.
 */
export const MatrixOverflowOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { docs: { story: { inline: false } } },
  render: MatrixOverflowOpen.render,
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(
      await canvas.findByRole("button", {
        name: "More tabs (current: Milestones)",
      }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};
