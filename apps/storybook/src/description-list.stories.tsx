import { Badge } from "@orz/ui/components/badge";
import {
  DescriptionItem,
  DescriptionList,
} from "@orz/ui/components/description-list";
import { InlineCode } from "@orz/ui/components/inline-code";
import { Kbd } from "@orz/ui/components/kbd";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { Timestamp } from "@orz/ui/components/timestamp";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/DescriptionList",
  component: DescriptionList,
  subcomponents: { DescriptionItem },
  parameters: { guidelines: "/guidelines/foundations/surfaces/" },
  args: { purpose: "facts" },
  decorators: [withWidth("max-w-sm")],
  render: (args) => (
    <DescriptionList {...args}>
      <DescriptionItem term="Shipped by">alice</DescriptionItem>
      <DescriptionItem term="Started">
        <Timestamp value="2026-01-15T09:30:00Z" />
      </DescriptionItem>
      <DescriptionItem term="To">production</DescriptionItem>
      <DescriptionItem term="Commit">
        <InlineCode>9f2c1e4</InlineCode>
      </DescriptionItem>
    </DescriptionList>
  ),
} satisfies Meta<typeof DescriptionList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** What each key does, its keys at the far end. */
export const Keys: Story = {
  args: { purpose: "keys" },
  render: (args) => (
    <DescriptionList {...args}>
      <DescriptionItem term="Search">
        <Kbd>/</Kbd>
      </DescriptionItem>
      <DescriptionItem term="Next release">
        <Kbd>J</Kbd>
      </DescriptionItem>
      <DescriptionItem term="Previous release">
        <Kbd>K</Kbd>
      </DescriptionItem>
      <DescriptionItem term="Settings">
        <Kbd>,</Kbd>
      </DescriptionItem>
    </DescriptionList>
  ),
};

/** Numbers read at a glance, each large under its term, side by side. */
export const Figures: Story = {
  args: { purpose: "figures" },
  render: (args) => (
    <DescriptionList {...args}>
      <DescriptionItem term="Open">38</DescriptionItem>
      <DescriptionItem term="Closed this week">112</DescriptionItem>
      <DescriptionItem term="Oldest open">41 days</DescriptionItem>
    </DescriptionList>
  ),
};

/** A value that is a control takes its term as its label. */
export const WithControls: Story = {
  render: (args) => (
    <DescriptionList {...args}>
      <DescriptionItem term="Status" htmlFor="dl-status">
        <Select defaultValue="open">
          <SelectTrigger id="dl-status" size="sm" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="done">Done</SelectItem>
          </SelectContent>
        </Select>
      </DescriptionItem>
      <DescriptionItem term="Labels">
        <span className="flex flex-wrap gap-1">
          <Badge variant="marker" color="blue">
            design
          </Badge>
          <Badge variant="marker" color="green">
            ci
          </Badge>
        </span>
      </DescriptionItem>
      <DescriptionItem term="Updated">
        <Timestamp value="2026-01-14T16:05:00Z" />
      </DescriptionItem>
    </DescriptionList>
  ),
};

/** A long value runs onto more lines in its own column. */
export const LongValue: Story = {
  render: (args) => (
    <DescriptionList {...args}>
      <DescriptionItem term="Title">
        Retry a failed fetch once before giving up, and say so in the log when
        the retry is what saved it
      </DescriptionItem>
      <DescriptionItem term="To">production</DescriptionItem>
    </DescriptionList>
  ),
};
