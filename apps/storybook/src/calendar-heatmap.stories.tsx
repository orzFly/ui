import { NOW, signInYear } from "@orz/fixtures/series.ts";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { CalendarHeatmap } from "@orz/ui-chart/calendar-heatmap";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

/** The fixtures' now, so this year's dates go without a year whenever the page is opened. */
const withFixtureNow: Decorator = (Story) => (
  <TimestampProvider now={NOW}>
    <Story />
  </TimestampProvider>
);

const meta = {
  title: "ui-chart/CalendarHeatmap",
  component: CalendarHeatmap,
  parameters: { guidelines: "/guidelines/patterns/charts/" },
  args: {
    "aria-label": "Sign-ins a day, last year",
    data: signInYear,
    label: "Sign-ins",
    loading: false,
    empty: "No sign-ins this year",
  },
  argTypes: {
    data: { control: false },
    weekStart: { control: "select", options: [0, 1, 2, 3, 4, 5, 6] },
    active: { control: "number" },
  },
  decorators: [withFixtureNow, withWidth("w-full max-w-3xl")],
} satisfies Meta<typeof CalendarHeatmap>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Three months fit at the widest cells, with nothing to scroll. */
export const Quarter: Story = {
  args: {
    "aria-label": "Sign-ins a day, last three months",
    data: signInYear.slice(-91),
  },
};

/**
 * The week starts on the language's first day, Sunday in the US and Monday in Britain; `weekStart`
 * sets it. Monday, Wednesday and Friday are named wherever it starts.
 */
export const WeekStart: Story = {
  args: { weekStart: 1 },
};

/** Days whose counts were lost (`null`) draw nothing; a day of none is a hollow cell. */
export const Missing: Story = {
  args: {
    "aria-label": "Sign-ins a day, last three months",
    data: signInYear.slice(-91).map((day, i) => ({
      ...day,
      count: i % 9 === 4 ? null : day.count,
    })),
  },
};

/** One day, still counting. */
export const OneDay: Story = {
  tags: ["edge", "!autodocs"],
  args: { data: signInYear.slice(-1) },
};

/** Every day of none: hollow cells, and the legend's 0 alone. */
export const AllZero: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    data: signInYear.slice(-91).map((day) => ({ ...day, count: 0 })),
  },
};
