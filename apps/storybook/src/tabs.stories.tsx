import { Card } from "@orz/ui/components/card";
import { FrameBar } from "@orz/ui/components/frame";
import { Pane as PaneView } from "@orz/ui/components/pane";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";
import {
  ToolbarButton,
  ToolbarLabel,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { DownloadIcon, RotateCcwIcon } from "lucide-react";
import { withResizable, withWidth } from "./decorators.tsx";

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
  <PaneView purpose="app" className="flex h-96 flex-col">
    <PaneView purpose="panel" className="flex min-h-0 flex-1 flex-col">
      <p className="px-3 pt-2.5 pb-2 font-semibold text-title">
        Release v2.48.1
      </p>
      <Story />
    </PaneView>
  </PaneView>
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
 * `variant="line"` underlines the current tab on a frame's lid too, where a strip otherwise cuts
 * it out into the panel. Off a lid every strip is a line, as the Playground is.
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
