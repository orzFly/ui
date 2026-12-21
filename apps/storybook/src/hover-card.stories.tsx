import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@orz/ui/components/hover-card";
import { TextLink } from "@orz/ui/components/text-link";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

const meta = {
  title: "ui/Primitives/HoverCard",
  component: HoverCard,
  parameters: { guidelines: "/guidelines/patterns/overlays/" },
  args: { onOpenChange: fn() },
  render: (args) => (
    <HoverCard {...args}>
      <HoverCardTrigger asChild>
        <TextLink href="#alice">@alice</TextLink>
      </HoverCardTrigger>
      <HoverCardContent>
        <div className="flex gap-3">
          <Avatar>
            <AvatarFallback>AL</AvatarFallback>
          </Avatar>
          <div className="grid gap-1">
            <h3>alice</h3>
            <p>
              Hover cards cap their 28rem width to what the viewport offers.
            </p>
          </div>
        </div>
      </HoverCardContent>
    </HoverCard>
  ),
} satisfies Meta<typeof HoverCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * Open on each side at once; the bottom one holds a part painting the ground
 * it sits on.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="grid gap-48 p-8">
      {(
        [
          ["flex justify-between", ["right", "left"]],
          ["flex justify-center gap-24", ["bottom", "top"]],
        ] as const
      ).map(([row, sides]) => (
        <div key={row} className={row}>
          {sides.map((side) => (
            <HoverCard {...args} key={side} open>
              <HoverCardTrigger asChild>
                <TextLink href={`#${side}`}>{side}</TextLink>
              </HoverCardTrigger>
              <HoverCardContent side={side} avoidCollisions={false}>
                Hover card on the {side}
                {side === "bottom" && (
                  <p className="bg-background p-2">
                    On the hover card's ground
                  </p>
                )}
              </HoverCardContent>
            </HoverCard>
          ))}
        </div>
      ))}
    </div>
  ),
};
