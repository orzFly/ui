import { DropdownMenuCheckboxItem } from "@orz/ui/components/dropdown-menu";
import {
  SegmentedControl,
  SegmentedControlCount,
  SegmentedControlItem,
  SegmentedControlMenu,
} from "@orz/ui/components/segmented-control";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CheckIcon,
  MonitorIcon,
  MoonIcon,
  RotateCcwIcon,
  SunIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { fn } from "storybook/test";
import { argsUpdater } from "./args.ts";

const meta = {
  title: "ui/Primitives/SegmentedControl",
  component: SegmentedControl,
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
  args: {
    "aria-label": "Typing",
    value: "overwrite",
    onValueChange: fn(),
  },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    return (
      <SegmentedControl
        {...args}
        onValueChange={(value) => {
          args.onValueChange?.(value);
          update({ value });
        }}
      >
        <SegmentedControlItem value="overwrite">Overwrite</SegmentedControlItem>
        <SegmentedControlItem value="insert">Insert</SegmentedControlItem>
      </SegmentedControl>
    );
  },
} satisfies Meta<typeof SegmentedControl>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A mode the tool cannot take right now is disabled, and the rest stay pressable. */
export const Disabled: Story = {
  render: (args) => (
    <SegmentedControl {...args}>
      <SegmentedControlItem value="overwrite">Overwrite</SegmentedControlItem>
      <SegmentedControlItem value="insert" disabled>
        Insert
      </SegmentedControlItem>
    </SegmentedControl>
  ),
};

/**
 * A choice that carries a verdict gives each segment an `intent`: its icon
 * takes the status colour, and the chosen one is held in that colour's tint.
 */
export const Intents: Story = {
  args: { "aria-label": "Verdict", value: "changes" },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    return (
      <SegmentedControl
        {...args}
        onValueChange={(value) => {
          args.onValueChange?.(value);
          update({ value });
        }}
      >
        <SegmentedControlItem value="approve" intent="success">
          <CheckIcon /> Approve
        </SegmentedControlItem>
        <SegmentedControlItem value="changes" intent="warning">
          <RotateCcwIcon /> Request changes
        </SegmentedControlItem>
        <SegmentedControlItem value="reject" intent="danger">
          <XIcon /> Reject
        </SegmentedControlItem>
      </SegmentedControl>
    );
  },
};

/**
 * How many each segment leads to, in a `SegmentedControlCount` after its words:
 * muted, and in the words' colour on the pressed segment.
 */
export const Counts: Story = {
  args: { "aria-label": "State", value: "open" },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    return (
      <SegmentedControl
        {...args}
        onValueChange={(value) => {
          args.onValueChange?.(value);
          update({ value });
        }}
      >
        <SegmentedControlItem value="open">
          Open<SegmentedControlCount>12</SegmentedControlCount>
        </SegmentedControlItem>
        <SegmentedControlItem value="closed">
          Closed<SegmentedControlCount>340</SegmentedControlCount>
        </SegmentedControlItem>
      </SegmentedControl>
    );
  },
};

/** `size` takes a `Button`'s text sizes: each is as tall as a button of that size. */
export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col items-start gap-3">
      {(["xs", "sm", "default"] as const).map((size) => (
        <SegmentedControl {...args} key={size} size={size}>
          <SegmentedControlItem value="overwrite">
            Overwrite
          </SegmentedControlItem>
          <SegmentedControlItem value="insert">Insert</SegmentedControlItem>
        </SegmentedControl>
      ))}
    </div>
  ),
};

/**
 * A setting that changes one of the choices rather than being one sits in a
 * `SegmentedControlMenu` at the end of the run: Use AMOLED turns Dark into
 * AMOLED. Its key is held while its menu is open.
 */
export const WithMenu: Story = {
  args: { "aria-label": "Mode", value: "system" },
  render: function Render(args, context) {
    const update = argsUpdater(context);
    const [amoled, setAmoled] = useState(false);
    return (
      <SegmentedControl
        {...args}
        onValueChange={(value) => {
          args.onValueChange?.(value);
          update({ value });
        }}
      >
        <SegmentedControlItem value="system">
          <MonitorIcon /> Auto
        </SegmentedControlItem>
        <SegmentedControlItem value="light">
          <SunIcon /> Light
        </SegmentedControlItem>
        <SegmentedControlItem value="dark">
          <MoonIcon className={amoled ? "fill-current" : undefined} />
          {amoled ? "AMOLED" : "Dark"}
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
    );
  },
};
