import { requestHours, signInDays } from "@orz/fixtures/series.ts";
import {
  DescriptionItem,
  DescriptionList,
} from "@orz/ui/components/description-list";
import { Sparkline } from "@orz/ui-chart/sparkline";
import type { Meta, StoryObj } from "@storybook/react-vite";

/** A value of none, one not known, and two still counting, the first of them not known. */
const MATRIX_DAYS = [3, 0, null, 2, 5, null, 4].map((signIns, i) => ({
  start: signInDays[i]?.start ?? "",
  partial: i > 4,
  signIns,
}));

const meta = {
  title: "ui-chart/Sparkline",
  component: Sparkline,
  parameters: { guidelines: "/guidelines/patterns/charts/" },
  args: {
    "aria-label": "Sign-ins a day, last 14 days",
    data: signInDays,
    value: "signIns",
  },
  argTypes: {
    data: { control: false },
    mark: { control: "inline-radio", options: ["line", "bar"] },
  },
} satisfies Meta<typeof Sparkline<(typeof signInDays)[number]>>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Counts as bars from 0, today's still counting outlined. */
export const Bars: Story = {
  args: { mark: "bar" },
};

/** Beside the figures it trends, each a line tall in the figure's own type. */
export const InFigures: Story = {
  render: (args) => (
    <DescriptionList variant="figures">
      <DescriptionItem term="Sign-ins, last 14 days">
        <span className="inline-flex items-center gap-2">
          120
          <Sparkline {...args} />
        </span>
      </DescriptionItem>
      <DescriptionItem term="Requests, last 48 hours">
        <span className="inline-flex items-center gap-2">
          62,118
          <Sparkline
            aria-label="Requests an hour, last 48 hours"
            data={requestHours}
            value="requests"
            mark="bar"
          />
        </span>
      </DescriptionItem>
    </DescriptionList>
  ),
};

/**
 * Every part once, for a computed-style probe: a line and bars, each with a value of none, one not
 * known and one still counting, and a line whose last stretch is still counting.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid justify-items-start gap-4">
      <Sparkline {...args} aria-label="A line" data={signInDays} />
      <Sparkline
        {...args}
        aria-label="A line with a gap"
        data={MATRIX_DAYS as typeof signInDays}
      />
      <Sparkline
        {...args}
        aria-label="Bars"
        mark="bar"
        data={MATRIX_DAYS as typeof signInDays}
      />
    </div>
  ),
};
