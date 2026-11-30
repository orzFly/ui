import { FrameBar } from "@orz/ui/components/frame";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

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

/** `variant="line"`, for tabs in a bar whose panel has a surface of its own below. */
export const Line: Story = {
  render: (args) => (
    <Tabs {...args}>
      <TabsList variant="line">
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
