import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@orz/ui/components/avatar";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { CheckIcon } from "lucide-react";

const SIZES = ["sm", "default", "lg"] as const;
const SHAPES = ["circle", "hexagon", "square"] as const;

const meta = {
  title: "ui/Primitives/Avatar",
  parameters: { guidelines: "/guidelines/foundations/icons/" },
  component: Avatar,
  args: { size: "default", shape: "circle" },
  argTypes: {
    size: { control: "inline-radio", options: SIZES },
    shape: { control: "inline-radio", options: SHAPES },
  },
  render: (args) => (
    <Avatar {...args}>
      <AvatarFallback>AL</AvatarFallback>
    </Avatar>
  ),
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const SizesAndShapes: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      {SHAPES.map((shape) => (
        <div key={shape} className="flex items-center gap-3">
          {SIZES.map((size) => (
            <Avatar {...args} key={size} size={size} shape={shape}>
              <AvatarFallback>{size === "sm" ? "A" : "AL"}</AvatarFallback>
              <AvatarBadge>
                <CheckIcon />
              </AvatarBadge>
            </Avatar>
          ))}
        </div>
      ))}
    </div>
  ),
};

const BOXES = ["size-4", "size-5", "size-7", "size-12", "size-16"] as const;

/**
 * A box of any size, given in `className`: the fallback's letters follow it, and narrow to fit
 * one they are wider than. A hexagon keeps its proportions in a square box.
 */
export const AnySize: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      {["A", "AL", "WWW"].map((initials) => (
        <div key={initials} className="flex items-center gap-3">
          {BOXES.map((box) => (
            <Avatar {...args} key={box} className={box}>
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          ))}
        </div>
      ))}
    </div>
  ),
};

export const WithImage: Story = {
  args: { size: "lg" },
  render: (args) => (
    <Avatar {...args}>
      {/* An unreachable image, so the fallback is what renders offline. */}
      <AvatarImage src="https://avatar.example/alice.png" alt="alice" />
      <AvatarFallback>AL</AvatarFallback>
    </Avatar>
  ),
};

/** People and an agent among them, each cut out of the one before by its own shape. */
export const Group: Story = {
  render: (args) => (
    <div className="flex flex-col gap-3">
      {SIZES.map((size) => (
        <AvatarGroup key={size}>
          {(
            [
              ["AL", "alice"],
              ["CA", "claude-agent, agent"],
              ["BO", "bob"],
              ["NE", "newcomer"],
            ] as const
          ).map(([initials, name]) => (
            <Avatar
              {...args}
              key={initials}
              size={size}
              shape={initials === "CA" ? "hexagon" : args.shape}
              aria-label={name}
            >
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          ))}
          <AvatarGroupCount>+4</AvatarGroupCount>
        </AvatarGroup>
      ))}
    </div>
  ),
};
