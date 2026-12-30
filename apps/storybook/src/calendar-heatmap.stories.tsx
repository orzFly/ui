import { NOW, signInYear } from "@orz/fixtures/series.ts";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import {
  CalendarHeatmap,
  type CalendarHeatmapProps,
} from "@orz/ui-chart/calendar-heatmap";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { withWidth } from "./decorators.tsx";

/** The fixtures' now, so this year's dates go without a year whenever the page is opened. */
const withFixtureNow: Decorator = (Story) => (
  <TimestampProvider now={NOW}>
    <Story />
  </TimestampProvider>
);

/**
 * The heatmaps here are named by `aria-label`, which a story of several gives each, and hold what is
 * read and selected themselves: Storybook's types take one of a union's shapes.
 */
type Props = Extract<
  CalendarHeatmapProps,
  { "aria-label": string; link?: undefined; onSelectedChange?: undefined }
>;

/** Five weeks: a day not known, days of none, and each of the four shades. */
const MATRIX_DAYS = signInYear.slice(-35).map((day, i) => ({
  ...day,
  count: i === 5 ? null : i % 5,
}));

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
} satisfies Meta<Props>;

export default meta;
type Story = StoryObj<Meta<Props>>;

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

/**
 * Every part once, for a computed-style probe: each shade, a day of none and one not known, a day
 * read, days and none while loading, and no days at all.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { data: MATRIX_DAYS },
  render: (args) => (
    <div className="grid gap-12 pt-12">
      <CalendarHeatmap {...args} aria-label="Read" active={9} />
      <CalendarHeatmap
        {...args}
        aria-label="Loading, with days"
        data={MATRIX_DAYS.slice(-7)}
        loading
      />
      <CalendarHeatmap
        {...args}
        aria-label="Loading, no days"
        data={[]}
        loading
      />
      <CalendarHeatmap {...args} aria-label="Empty" data={[]} />
    </div>
  ),
};
