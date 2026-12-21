import { Button } from "@orz/ui/components/button";
import { Kbd } from "@orz/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArchiveIcon, FolderInputIcon, TrashIcon } from "lucide-react";
import { expect, fn, waitFor } from "storybook/test";

/** `TooltipProvider` wraps the app once; the decorator stands in for it. */
const meta = {
  title: "ui/Primitives/Tooltip",
  component: Tooltip,
  parameters: { guidelines: "/guidelines/patterns/overlays/" },
  args: { onOpenChange: fn() },
  decorators: [
    (Story) => (
      <TooltipProvider>
        <Story />
      </TooltipProvider>
    ),
  ],
  render: (args) => (
    <Tooltip {...args}>
      <TooltipTrigger asChild>
        <Button variant="outline">Hover me</Button>
      </TooltipTrigger>
      <TooltipContent>A short hint</TooltipContent>
    </Tooltip>
  ),
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Once one has opened, the next one's opens at once, without the delay. */
export const Neighbours: Story = {
  render: (args) => (
    <div className="flex gap-1">
      {(
        [
          { name: "Archive", Icon: ArchiveIcon },
          { name: "Move to project", Icon: FolderInputIcon },
          { name: "Delete", Icon: TrashIcon },
        ] as const
      ).map(({ name, Icon }) => (
        <Tooltip {...args} key={name}>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={name}>
              <Icon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{name}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  ),
};

/** The content takes the pointer, and stays open while the pointer crosses to it. */
export const HoverableContent: Story = {
  args: { disableHoverableContent: false },
};

export const Sides: Story = {
  render: (args) => (
    <div className="flex gap-2 p-10">
      {(["top", "right", "bottom", "left"] as const).map((side) => (
        <Tooltip {...args} key={side}>
          <TooltipTrigger asChild>
            <Button variant="outline">{side}</Button>
          </TooltipTrigger>
          <TooltipContent side={side}>Tooltip on the {side}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  ),
};

/**
 * Open on each side, one taking the pointer, one holding a key, and one a
 * hover opened after the delay, which Radix marks and animates apart.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="grid gap-24 px-40 py-16">
      <div className="flex gap-40">
        {(["left", "top", "bottom", "right"] as const).map((side) => (
          <Tooltip {...args} key={side} open>
            <TooltipTrigger asChild>
              <Button variant="outline">{side}</Button>
            </TooltipTrigger>
            <TooltipContent side={side} avoidCollisions={false}>
              Tooltip on the {side}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
      <div className="flex gap-40">
        <Tooltip {...args} open disableHoverableContent={false}>
          <TooltipTrigger asChild>
            <Button variant="outline">hoverable</Button>
          </TooltipTrigger>
          <TooltipContent>Takes the pointer</TooltipContent>
        </Tooltip>
        <Tooltip {...args} open>
          <TooltipTrigger asChild>
            <Button variant="outline">with a key</Button>
          </TooltipTrigger>
          <TooltipContent>
            Search <Kbd>/</Kbd>
          </TooltipContent>
        </Tooltip>
        <Tooltip {...args}>
          <TooltipTrigger asChild>
            <Button variant="outline">delayed</Button>
          </TooltipTrigger>
          <TooltipContent>Opened after the delay</TooltipContent>
        </Tooltip>
      </div>
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "delayed" });
    await userEvent.hover(trigger);
    await waitFor(() =>
      expect(trigger).toHaveAttribute("data-state", "delayed-open"),
    );
  },
};
