import { Label } from "@orz/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";
import { withRtl } from "./decorators.tsx";

const DENSITIES = [
  ["compact", "Compact"],
  ["comfortable", "Comfortable"],
  ["spacious", "Spacious"],
] as const;

const meta = {
  title: "ui/Primitives/RadioGroup",
  component: RadioGroup,
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
  args: {
    "aria-label": "Density",
    defaultValue: "comfortable",
    onValueChange: fn(),
  },
  render: (args) => (
    <RadioGroup {...args}>
      {DENSITIES.map(([value, label]) => (
        <div key={value} className="flex items-center gap-2">
          <RadioGroupItem value={value} id={`density-${value}`} />
          <Label htmlFor={`density-${value}`}>{label}</Label>
        </div>
      ))}
    </RadioGroup>
  ),
} satisfies Meta<typeof RadioGroup>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A short row of options reads across, with the arrow keys still moving between them. */
export const Horizontal: Story = {
  args: { orientation: "horizontal", className: "flex gap-4" },
  render: (args) => (
    <RadioGroup {...args}>
      {DENSITIES.map(([value, label]) => (
        <div key={value} className="flex items-center gap-2">
          <RadioGroupItem value={value} id={`horizontal-${value}`} />
          <Label htmlFor={`horizontal-${value}`}>{label}</Label>
        </div>
      ))}
    </RadioGroup>
  ),
};

/** One option out of reach, and then the whole group. */
export const Disabled: Story = {
  render: (args) => (
    <div className="flex gap-12">
      {[false, true].map((all) => (
        <RadioGroup {...args} key={String(all)} disabled={all}>
          {DENSITIES.map(([value, label]) => (
            <div key={value} className="flex items-center gap-2">
              <RadioGroupItem
                value={value}
                id={`disabled-${all}-${value}`}
                disabled={value === "spacious"}
              />
              <Label htmlFor={`disabled-${all}-${value}`}>{label}</Label>
            </div>
          ))}
        </RadioGroup>
      ))}
    </div>
  ),
};

export const Invalid: Story = {
  args: { defaultValue: undefined },
  render: (args) => (
    <RadioGroup {...args}>
      {DENSITIES.map(([value, label]) => (
        <div key={value} className="flex items-center gap-2">
          <RadioGroupItem value={value} id={`invalid-${value}`} aria-invalid />
          <Label htmlFor={`invalid-${value}`}>{label}</Label>
        </div>
      ))}
    </RadioGroup>
  ),
};

/** Every option state, each under a name of its own, for the computed-style probe. */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { defaultValue: "comfortable" },
  render: (args) => (
    <div className="flex gap-12">
      {(["plain", "invalid"] as const).map((kind) => (
        <RadioGroup {...args} key={kind} aria-label={`Density, ${kind}`}>
          {DENSITIES.map(([value, label]) => (
            <div key={value} className="flex items-center gap-2">
              <RadioGroupItem
                value={value}
                id={`matrix-${kind}-${value}`}
                aria-invalid={kind === "invalid" || undefined}
                disabled={value === "spacious"}
              />
              <Label htmlFor={`matrix-${kind}-${value}`}>
                {`${label}, ${kind}`}
              </Label>
            </div>
          ))}
        </RadioGroup>
      ))}
    </div>
  ),
};

/** `Matrix` in a part of the page read from the right, and what it opens with it. */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  args: Matrix.args,
  render: Matrix.render,
  decorators: [withRtl],
};
