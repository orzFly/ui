import { Label } from "@orz/ui/components/label";
import { Switch } from "@orz/ui/components/switch";
import type { Meta, StoryObj } from "@storybook/react-vite";

const meta = {
  title: "ui/Primitives/Label",
  component: Label,
  parameters: { guidelines: "/guidelines/patterns/forms/" },
} satisfies Meta<typeof Label>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: { children: "Email notifications" },
};

export const WithControl: Story = {
  args: { children: "Email notifications" },
  render: (args) => (
    <div className="flex items-center gap-2">
      <Switch id="label-on" />
      <Label {...args} htmlFor="label-on" />
    </div>
  ),
};

export const DisabledPeer: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      <Switch id="label-off" disabled className="peer" />
      <Label {...args} htmlFor="label-off">
        Dims with a disabled peer
      </Label>
    </div>
  ),
};

/** A label beside an enabled peer, a disabled peer, and in a disabled group, for the computed-style probe. */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-3">
      <div className="flex items-center gap-2">
        <Switch id="label-matrix-on" className="peer" />
        <Label {...args} htmlFor="label-matrix-on">
          Enabled peer
        </Label>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="label-matrix-off" disabled className="peer" />
        <Label {...args} htmlFor="label-matrix-off">
          Disabled peer
        </Label>
      </div>
      <div className="group flex items-center gap-2" data-disabled="true">
        <Label {...args}>In a disabled group</Label>
      </div>
    </div>
  ),
};
