import { Meter } from "@orz/ui/components/meter";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/Meter",
  component: Meter,
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
  args: {
    "aria-label": "Seats",
    "aria-valuetext": "14 of 20 seats",
    value: 14,
    min: 0,
    max: 20,
  },
  argTypes: {
    intent: { control: "select", options: ["warning", "danger"] },
  },
  decorators: [withWidth("w-64")],
} satisfies Meta<typeof Meter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** The filled part in a status colour: storage nearly full, then full. */
export const Intent: Story = {
  render: (args) => (
    <div className="grid gap-4">
      <Meter {...args} aria-label="Seats" />
      <Meter
        {...args}
        aria-label="Storage"
        aria-valuetext="17 of 20 GB"
        value={17}
        intent="warning"
      />
      <Meter
        {...args}
        aria-label="Builds this month"
        aria-valuetext="20 of 20 builds"
        value={20}
        intent="danger"
      />
    </div>
  ),
};
