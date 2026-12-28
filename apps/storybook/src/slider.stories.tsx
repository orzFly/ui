import { Slider } from "@orz/ui/components/slider";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { withRtl, withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/Slider",
  component: Slider,
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
  args: { "aria-label": "Volume" },
  decorators: [withWidth("w-64")],
} satisfies Meta<typeof Slider>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: { defaultValue: [40] },
};

/** A controlled slider on half steps; the `value` control moves the thumb. */
export const Stepped: Story = {
  args: { "aria-label": "Speed", value: [2], min: 0.5, max: 4, step: 0.5 },
  // Local state, not `updateArgs`: a drag must not wait on the round trip.
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    useEffect(() => setValue(args.value), [args.value]);
    return <Slider {...args} value={value} onValueChange={setValue} />;
  },
};

/** Two values, a thumb each, named after the slider and their end: "Range minimum", "Range maximum". */
export const Range: Story = {
  args: { "aria-label": "Range", defaultValue: [20, 80] },
};

export const Disabled: Story = {
  args: { defaultValue: [40], disabled: true },
};

/**
 * Both orientations, one thumb and two, disabled, with something drawn in the track, and an
 * upright one that a caller sizes itself, as media controls' volume does.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-4">
      <Slider {...args} aria-label="Across" defaultValue={[40]} />
      <Slider {...args} aria-label="Across range" defaultValue={[20, 80]} />
      <Slider
        {...args}
        aria-label="Across disabled"
        defaultValue={[40]}
        disabled
      />
      <Slider
        {...args}
        aria-label="Across buffered"
        defaultValue={[40]}
        trackChildren={
          <span className="absolute inset-y-0 start-0 w-3/5 bg-primary/25" />
        }
      />
      <div className="flex h-48 gap-6">
        <Slider
          {...args}
          aria-label="Down"
          orientation="vertical"
          defaultValue={[40]}
        />
        <Slider
          {...args}
          aria-label="Down range"
          orientation="vertical"
          defaultValue={[20, 80]}
        />
        <Slider
          {...args}
          aria-label="Down disabled"
          orientation="vertical"
          defaultValue={[40]}
          disabled
        />
        <Slider
          {...args}
          aria-label="Down sized"
          orientation="vertical"
          defaultValue={[40]}
          className="data-vertical:h-24 data-vertical:min-h-0"
        />
      </div>
    </div>
  ),
};

/** `Matrix` in a part of the page read from the right, and what it opens with it. */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  render: Matrix.render,
  decorators: [withRtl],
};
