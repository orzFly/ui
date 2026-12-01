import { FrameBar } from "@orz/ui/components/frame";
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
import type { Meta, StoryObj } from "@storybook/react-vite";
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
