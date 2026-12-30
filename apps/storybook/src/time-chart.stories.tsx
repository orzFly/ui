import {
  balanceDays,
  burnDays,
  burnDaysWithGaps,
  clockChangeHours,
  cpuSamples,
  FLOW_STATUSES,
  flowDays,
  NOW,
  requestHours,
  requestMonth,
  signInDays,
  signInDaysWithGap,
} from "@orz/fixtures/series.ts";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import {
  TimeChart,
  type TimeChartProps,
  type TimeChartRow,
} from "@orz/ui-chart/time-chart";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { argsUpdater } from "./args.ts";
import { withWidth } from "./decorators.tsx";

/** Every field the fixtures' rows hold a value in. */
type Row = TimeChartRow &
  Partial<
    Record<
      | "signIns"
      | "backlog"
      | "todo"
      | "inProgress"
      | "review"
      | "ready"
      | "remaining"
      | "scope"
      | "completed"
      | "completedWeek"
      | "user"
      | "system"
      | "requests"
      | "jobs"
      | "balance",
      number | null
    >
  >;

/**
 * The charts here are named by `aria-label`, which a story of several gives each, and hold what is
 * read and selected themselves: Storybook's types take one of a union's shapes.
 */
type Props = Extract<
  TimeChartProps<Row>,
  { "aria-label": string; link?: undefined; onSelectedChange?: undefined }
>;

/**
 * The fixtures count their days at midnight UTC, so the charts read them in UTC, and from the
 * fixtures' now, so this year's dates go without a year whenever the page is opened. A story
 * may name another zone in `parameters.timeZone`.
 */
const withFixtureTime: Decorator = (Story, { parameters }) => (
  <TimestampProvider timeZone={parameters.timeZone ?? "UTC"} now={NOW}>
    <Story />
  </TimestampProvider>
);

const percent = (value: number) => `${value}%`;

/** Each of a stack's segments, 0, below 0, and each of those still counting. */
const MATRIX_STACKS: Row[] = [
  [4, 3, 2],
  [0, 3, null],
  [3, -2, null],
  [-1, -2, null],
  [-2, null, null],
  [3, 0, null],
  [4, 3, 2],
].map(([todo = null, review = null, ready = null], i) => ({
  start: signInDays[i]?.start ?? "",
  end: signInDays[i]?.end,
  partial: i > 3,
  todo,
  review,
  ready,
}));

/** A value not known in the middle, and today still counting. */
const MATRIX_DAYS: Row[] = [3, null, 2, 5, 4].map((user, i) => ({
  start: signInDays[i]?.start ?? "",
  end: signInDays[i]?.end,
  partial: i === 4,
  user,
  system: 1,
}));

const BURN_LINES = [
  { key: "scope", label: "Scope", mark: "line", curve: "step" },
  { key: "completed", label: "Completed", mark: "line", curve: "step" },
] as const satisfies TimeChartProps<Row>["series"];

const REMAINING = {
  key: "remaining",
  label: "Remaining",
  mark: "band",
  between: ["completed", "scope"],
} as const satisfies TimeChartProps<Row>["series"][number];

/** A band by what its rows hold, and by the lines and the marks about it. */
const BAND_CASES: {
  name: string;
  data: Row[];
  series: TimeChartProps<Row>["series"];
  min?: number | "auto";
  max?: number;
  stack?: boolean;
  loading?: boolean;
}[] = [
  {
    name: "Days not known",
    data: burnDaysWithGaps,
    series: [...BURN_LINES, REMAINING],
  },
  {
    name: "One line not known for longer than the other",
    data: burnDays.map((day, i) => ({
      ...day,
      scope: i > 7 && i < 13 ? null : day.scope,
      completed: i > 10 && i < 17 ? null : day.completed,
    })),
    series: [...BURN_LINES, REMAINING],
  },
  {
    name: "Joined middle to middle",
    data: burnDaysWithGaps,
    series: [
      { ...BURN_LINES[0], curve: "linear" },
      { ...BURN_LINES[1], curve: "linear" },
      REMAINING,
    ],
  },
  {
    name: "Lines that cross",
    data: burnDays.map((day, i) => ({
      ...day,
      scope: 900 + i * 4,
      completed: 840 + i * 9,
    })),
    series: [
      { key: "scope", label: "Planned", mark: "line" },
      { key: "completed", label: "Done", mark: "line" },
      {
        key: "remaining",
        label: "Apart",
        mark: "band",
        between: ["scope", "completed"],
      },
    ],
  },
  {
    name: "Out of 100, a line inside",
    data: cpuSamples.map((at) => ({
      ...at,
      review: at.user === null ? null : at.user + 12,
      ready: at.user === null ? null : at.user - 9,
    })),
    max: 100,
    series: [
      { key: "review", label: "Highest", mark: "line" },
      { key: "user", label: "Average", mark: "line" },
      { key: "ready", label: "Lowest", mark: "line" },
      {
        key: "system",
        label: "Spread",
        mark: "band",
        between: ["ready", "review"],
      },
    ],
  },
  {
    name: "Over stacked bars",
    data: flowDays.map((day) => ({ ...day, scope: 8, jobs: 14, balance: 6 })),
    stack: true,
    min: 0,
    series: [
      { key: "todo", label: "Todo" },
      { key: "review", label: "Review" },
      {
        key: "balance",
        label: "Usual",
        mark: "band",
        between: ["scope", "jobs"],
      },
    ],
  },
  {
    name: "Cut off at 1000",
    data: burnDays,
    min: 1000,
    series: [...BURN_LINES, REMAINING],
  },
  {
    name: "On its way",
    data: burnDays,
    loading: true,
    series: [...BURN_LINES, REMAINING],
  },
];

/** The burn days with other counts, `[scope, completed]` by the day's place. */
const burnAs = (counts: (i: number) => [number, number]): Row[] =>
  burnDays.map((day, i) => {
    const [scope, completed] = counts(i);
    return { ...day, scope, completed, remaining: scope - completed };
  });

/** What `min="auto"` starts at, by what the rows hold. */
const MIN_CASES: {
  name: string;
  data: Row[];
  min?: number | "auto";
  series?: TimeChartProps<Row>["series"];
}[] = [
  {
    name: "From a project's first day: from 0",
    data: burnAs((i) => [
      Math.round(1235 * (i / 29) ** 1.4),
      Math.round(1210 * (i / 29) ** 1.6),
    ]),
  },
  { name: "No change, 25 left", data: burnAs(() => [1250, 1225]) },
  { name: "No change, none left", data: burnAs(() => [1250, 1250]) },
  {
    name: "A card or two: from 0",
    data: burnAs((i) => (i < 15 ? [1, 0] : [2, 1])),
  },
  {
    name: "None left on any day",
    data: burnDays.map((day) => ({ ...day, completed: day.scope })),
  },
  { name: "Days not known", data: burnDaysWithGaps },
  {
    name: "One line and a bar: from 0",
    data: burnDays,
    series: [BURN_LINES[0], { key: "remaining", label: "Remaining" }],
  },
  { name: "From 1000, lines cut off", data: burnDays, min: 1000 },
  {
    name: "From 1000, an area cut off",
    data: burnDays,
    min: 1000,
    series: [
      { key: "completed", label: "Completed", mark: "area", curve: "step" },
    ],
  },
  {
    name: "From 1000, bars cut off",
    data: burnDays,
    min: 1000,
    series: [{ key: "completed", label: "Completed" }],
  },
];

const meta = {
  title: "ui-chart/TimeChart",
  component: TimeChart,
  parameters: { guidelines: "/guidelines/patterns/charts/" },
  args: {
    "aria-label": "Sign-ins a day, last 14 days",
    data: signInDays,
    series: [{ key: "signIns", label: "Sign-ins" }],
    stack: false,
    legend: false,
    loading: false,
    empty: "No sign-ins in these 14 days",
  },
  argTypes: {
    data: { control: false },
    series: { control: false },
    max: { control: "number" },
    min: { control: "select", options: ["auto", 0, 5] },
    axisWidth: { control: "number" },
    active: { control: "number" },
  },
  decorators: [withFixtureTime, withWidth("w-full max-w-2xl")],
} satisfies Meta<Props>;

export default meta;
type Story = StoryObj<Meta<Props>>;

export const Playground: Story = {};

/** Requests an hour over two days: the hours run together, a midnight written as its date. */
export const Bars: Story = {
  args: {
    "aria-label": "Requests an hour, last 48 hours",
    data: requestHours,
    series: [{ key: "requests", label: "Requests" }],
  },
};

/**
 * CPU every ten minutes, two lines out of 100%: each sample joined to the next, the line broken
 * where 40 minutes went unreported.
 */
export const Lines: Story = {
  args: {
    "aria-label": "CPU, last 24 hours",
    data: cpuSamples,
    series: [
      { key: "user", label: "User", mark: "line" },
      { key: "system", label: "System", mark: "line" },
    ],
    max: 100,
    formatValue: percent,
  },
};

/**
 * Cards remaining at each day's end, a stock held through its day: `curve="step"` draws each
 * value across its whole bucket, the first and last too.
 */
export const StepLine: Story = {
  args: {
    "aria-label": "Cards remaining, last 30 days",
    data: flowDays,
    series: [
      { key: "remaining", label: "Remaining", mark: "line", curve: "step" },
    ],
  },
};

/** The cards in each status, stacked into the whole: the first status at the bottom. */
export const StackedAreas: Story = {
  args: {
    "aria-label": "Cards by status, last 30 days",
    data: flowDays,
    series: FLOW_STATUSES.map((status) => ({
      ...status,
      mark: "area" as const,
      curve: "step" as const,
    })),
    stack: true,
  },
};

/**
 * Lines whose values are large and change by little: `min="auto"` starts the value axis at the
 * gridline under the lowest of them. With a bar or an area in the chart it still starts at 0.
 */
export const AutoMin: Story = {
  args: {
    "aria-label": "Cards in scope and completed, last 30 days",
    data: burnDays,
    series: BURN_LINES,
    legend: true,
    min: "auto",
  },
};

/**
 * What is left between two lines: a `band` fills it, named by its own `key` and broken where either
 * of the lines is. It has no edge of its own, and takes the curve of the lines it lies `between`.
 */
export const Band: Story = {
  args: {
    "aria-label": "Cards in scope, completed and remaining, last 30 days",
    data: burnDays,
    series: [...BURN_LINES, REMAINING],
    legend: true,
    min: "auto",
  },
};

/** Cards completed a day, and the week's average a day over them, in the same unit. */
export const BarsAndLine: Story = {
  args: {
    "aria-label": "Cards completed a day, last 30 days",
    data: flowDays,
    series: [
      { key: "completed", label: "Completed" },
      { key: "completedWeek", label: "7-day average", mark: "line" },
    ],
  },
};

/**
 * Today still counting, in each mark: a bar outlined and hatched, a line's last stretch dashed,
 * an area's last stretch paler. The readout and the table write "so far".
 */
export const Partial: Story = {
  render: (args) => (
    <div className="grid gap-6">
      <TimeChart {...args} />
      <TimeChart
        {...args}
        aria-label="Sign-ins a day, last 14 days, as a line"
        series={[{ key: "signIns", label: "Sign-ins", mark: "line" }]}
      />
      <TimeChart
        {...args}
        aria-label="Sign-ins a day, last 14 days, as an area"
        series={[{ key: "signIns", label: "Sign-ins", mark: "area" }]}
      />
    </div>
  ),
};

/** A day of none is a 2px stub; a day not known (`null`) draws nothing, and reads "No data". */
export const Gaps: Story = {
  args: { data: signInDaysWithGap },
};

/** No rows: the 0 line and the `empty` words. */
export const Empty: Story = {
  args: { data: [] },
};

/**
 * On its way: no rows yet is a placeholder that shows only past half a second; rows already
 * there stay, faded.
 */
export const Loading: Story = {
  args: { loading: true },
  render: (args) => (
    <div className="grid gap-6">
      <TimeChart {...args} data={[]} />
      <TimeChart {...args} />
    </div>
  ),
};

/**
 * Two charts of the same days read one bucket: each passes the app's `active` and asks to
 * change it. Point at either, or tab to it and use the arrow keys.
 */
export const Controlled: Story = {
  args: { data: flowDays, active: null },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <div className="grid gap-6">
        <TimeChart
          {...args}
          aria-label="Cards remaining, last 30 days"
          series={[
            {
              key: "remaining",
              label: "Remaining",
              mark: "line",
              curve: "step",
            },
          ]}
          onActiveChange={(active) => updateArgs({ active })}
        />
        <TimeChart
          {...args}
          aria-label="Cards completed a day, last 30 days"
          series={[{ key: "completed", label: "Completed" }]}
          onActiveChange={(active) => updateArgs({ active })}
        />
      </div>
    );
  },
};

const ALIGNED = `const [active, setActive] = useState<number | null>(null);

<TimeChart aria-label="Cards remaining" data={days} axisWidth={32} legend
  series={[{ key: "remaining", label: "Remaining", mark: "line", curve: "step" }]}
  active={active} onActiveChange={setActive} />
<TimeChart aria-label="Cards completed" data={days} axisWidth={32} legend
  series={[{ key: "completed", label: "Completed" }]}
  active={active} onActiveChange={setActive} />`;

/**
 * Two quantities, two charts, one over the other: the same `axisWidth` lines their plots up, and
 * `legend` names each, the one series of either included.
 */
export const Aligned: Story = {
  args: { data: flowDays, active: null, axisWidth: 32, legend: true },
  parameters: { docs: { source: { code: ALIGNED, language: "tsx" } } },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <div className="grid gap-4">
        <TimeChart
          {...args}
          aria-label="Cards remaining, last 30 days"
          series={[
            {
              key: "remaining",
              label: "Remaining",
              mark: "line",
              curve: "step",
            },
          ]}
          onActiveChange={(active) => updateArgs({ active })}
        />
        <TimeChart
          {...args}
          aria-label="Cards completed a day, last 30 days"
          series={[{ key: "completed", label: "Completed" }]}
          onActiveChange={(active) => updateArgs({ active })}
        />
      </div>
    );
  },
};

/**
 * With `selected` and `onSelectedChange` a reader selects buckets: a drag over them, a click on one,
 * a finger held, or Shift with the arrow keys. The app holds the stretch, and hears of it once.
 */
export const Selecting: Story = {
  args: {
    selected: { start: "2026-11-21T00:00:00Z", end: "2026-11-26T00:00:00Z" },
  },
  render: (args, context) => {
    const updateArgs = argsUpdater(context);
    return (
      <TimeChart
        {...args}
        selected={args.selected ?? null}
        onSelectedChange={(selected) => updateArgs({ selected })}
      />
    );
  },
};

/** 720 hourly buckets: a month of hours, its bars a pixel apart. */
export const MonthOfHours: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    "aria-label": "Requests an hour, last 30 days",
    data: requestMonth,
    series: [{ key: "requests", label: "Requests" }],
  },
};

/** One bucket: its label under its middle. */
export const OneBucket: Story = {
  tags: ["edge", "!autodocs"],
  args: { data: signInDays.slice(-1) },
};

/** Every value not known: the times along the axis, the 0 line, and the `empty` words. */
export const NothingKnown: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    data: signInDays.map((day) => ({ ...day, signIns: null })),
  },
};

/** Below zero: the value axis takes in the lowest value, 0 among its lines. */
export const Negative: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    "aria-label": "Balance a day, last 14 days",
    data: balanceDays,
    series: [{ key: "balance", label: "Balance" }],
  },
};

/**
 * Where `min="auto"` starts the axis: under the lowest value, at 0 where 0 is near or a series is
 * read by its height, and about the middle where nothing changes; and a number, which cuts off
 * what lies under it.
 */
export const MinCases: Story = {
  tags: ["edge", "!autodocs"],
  args: { min: "auto", legend: true },
  decorators: [withWidth("w-full")],
  render: (args) => (
    <div className="grid gap-6 md:grid-cols-2">
      {MIN_CASES.map(({ name, ...each }) => (
        <TimeChart
          {...args}
          key={name}
          aria-label={name}
          series={BURN_LINES}
          {...each}
        />
      ))}
    </div>
  ),
};

/**
 * A band where its lines break, cross, are joined middle to middle or run inside it, and beside a
 * stack, which it keeps out of.
 */
export const BandCases: Story = {
  tags: ["edge", "!autodocs"],
  args: { min: "auto", legend: true },
  decorators: [withWidth("w-full")],
  render: (args) => (
    <div className="grid gap-6 md:grid-cols-2">
      {BAND_CASES.map(({ name, ...each }) => (
        <TimeChart {...args} key={name} aria-label={name} {...each} />
      ))}
    </div>
  ),
};

/** The day New York's clocks went forward: 23 hours, ticked at 6 AM, noon and 6 PM there. */
export const ClockChange: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { timeZone: "America/New_York" },
  args: {
    "aria-label": "Jobs an hour, Mar 8",
    data: clockChangeHours,
    series: [{ key: "jobs", label: "Jobs" }],
  },
};

/** Read in Kolkata, half an hour off UTC: the ticks fall on its own hours. */
export const HalfHourZone: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { timeZone: "Asia/Kolkata" },
  args: {
    "aria-label": "CPU, last 24 hours",
    data: cpuSamples,
    series: [{ key: "user", label: "User", mark: "line" }],
    max: 100,
    formatValue: percent,
  },
};

/** Six series: past the fifth, a series takes a `color` of its own, here a tag colour. */
export const SixSeries: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    "aria-label": "Cards by status, last 30 days",
    data: flowDays,
    series: [
      ...FLOW_STATUSES.map((status) => ({
        ...status,
        mark: "area" as const,
        curve: "step" as const,
      })),
      { key: "completed", label: "Completed", mark: "area", color: "teal" },
    ],
    stack: true,
  },
};

/**
 * Every part once, for a computed-style probe: each segment of a stack, read, each mark with a
 * value not known and one still counting, rows and none while loading, and no rows at all.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { data: MATRIX_DAYS, stack: true, legend: true, active: 4 },
  render: (args) => (
    <div className="grid grid-cols-2 gap-4">
      <TimeChart
        {...args}
        aria-label="Stacked bars"
        data={MATRIX_STACKS}
        active={6}
        series={[
          { key: "todo", label: "To do" },
          { key: "review", label: "Review" },
          { key: "ready", label: "Ready" },
        ]}
      />
      <TimeChart
        {...args}
        aria-label="Lines"
        series={[{ key: "user", label: "User", mark: "line" }]}
      />
      <TimeChart
        {...args}
        aria-label="Stacked areas"
        series={[
          { key: "user", label: "User", mark: "area" },
          { key: "system", label: "System", mark: "area" },
        ]}
      />
      <TimeChart
        {...args}
        aria-label="An area"
        stack={false}
        series={[{ key: "user", label: "User", mark: "area" }]}
      />
      <TimeChart
        {...args}
        aria-label="Loading, with rows"
        active={null}
        loading
        series={[{ key: "system", label: "System" }]}
      />
      <TimeChart {...args} aria-label="Loading, no rows" data={[]} loading />
      <TimeChart {...args} aria-label="Empty" data={[]} />
      <TimeChart
        {...args}
        aria-label="A band"
        series={[
          { key: "system", label: "System", mark: "line" },
          {
            key: "user",
            label: "User",
            mark: "band",
            between: ["system", "user"],
          },
        ]}
      />
    </div>
  ),
};
