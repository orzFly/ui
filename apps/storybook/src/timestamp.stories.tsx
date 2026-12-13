import {
  DescriptionItem,
  DescriptionList,
} from "@orz/ui/components/description-list";
import {
  formatTimestamp,
  Timestamp,
  TimestampProvider,
  TimestampRange,
  type TimestampValue,
  useTimestampOptions,
} from "@orz/ui/components/timestamp";
import type { Meta, StoryObj } from "@storybook/react-vite";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// Counted back from the page's clock, so a relative time reads the same whenever it is opened.
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const lastYear = () => {
  const date = new Date(Date.now() - 2 * HOUR);
  date.setFullYear(date.getFullYear() - 1);
  return date.toISOString();
};
// The page's last whole hour, a midnight and a Monday, in the reader's zone.
const thisHour = () => new Date(new Date().setMinutes(0, 0, 0));
const midnight = (days = 0) => {
  const date = new Date(new Date().setHours(0, 0, 0, 0));
  date.setDate(date.getDate() + days);
  return date;
};
const monday = (weeks = 0) =>
  midnight(7 * weeks - ((new Date().getDay() + 6) % 7));
const before = (date: Date, ms: number) => new Date(date.getTime() - ms);

const FORMATS = ["datetime", "date", "time", "relative"] as const;

const meta = {
  title: "ui/Primitives/Timestamp",
  component: Timestamp,
  parameters: { guidelines: "/guidelines/content/writing/" },
  args: { value: ago(2 * HOUR) },
  argTypes: {
    value: { control: "text" },
    format: { control: "inline-radio", options: FORMATS },
  },
} satisfies Meta<typeof Timestamp>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** The four formats of one instant; each one's `title` is the instant in full. */
export const Formats: Story = {
  render: (args) => (
    <div className="grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-1 text-ui">
      {FORMATS.map((format) => (
        <div key={format} className="contents">
          <span className="font-mono text-muted-foreground text-ui-sm">
            {format}
          </span>
          <Timestamp {...args} format={format} />
        </div>
      ))}
    </div>
  ),
};

/** Another year than this one is written out. */
export const OtherYear: Story = {
  args: { value: lastYear() },
};

/** A relative time from a moment to a week, ahead or behind, then the date. */
export const Relative: Story = {
  args: { format: "relative" },
  render: (args) => (
    <div className="flex flex-col gap-1 text-ui">
      {[
        20_000,
        4 * MINUTE,
        3 * HOUR,
        2 * DAY,
        10 * DAY,
        -2.5 * HOUR,
        -20 * DAY,
      ].map((ms) => (
        <Timestamp key={ms} {...args} value={ago(ms)} />
      ))}
    </div>
  ),
};

/**
 * A span in a `TimestampRange`, what both ends share written once: an hour, six hours past
 * midnight, and a week as `date`. Its `end` lies outside the span, so the week that ends at next
 * Monday's midnight is written as ending on Sunday.
 */
export const Range: Story = {
  render: () => (
    <div className="flex flex-col gap-1 text-ui">
      <TimestampRange start={before(thisHour(), HOUR)} end={thisHour()} />
      <TimestampRange start={before(midnight(), 6 * HOUR)} end={midnight()} />
      <TimestampRange start={monday()} end={monday(1)} format="date" />
    </div>
  ),
};

/**
 * An app's own locale or zone for the timestamps inside, and a fixed now for a test or a
 * screenshot, which stops relative times from ticking.
 */
export const Provider: Story = {
  parameters: {
    docs: {
      source: {
        code: `<TimestampProvider locale="ja" timeZone="Asia/Tokyo">
  <Timestamp value={createdAt} />
  <Timestamp value={updatedAt} format="relative" />
</TimestampProvider>`,
        language: "tsx",
      },
    },
  },
  render: (args) => (
    <TimestampProvider locale="ja" timeZone="Asia/Tokyo">
      <div className="flex flex-col gap-1 text-ui">
        <Timestamp {...args} />
        <Timestamp {...args} format="relative" />
      </div>
    </TimestampProvider>
  ),
};

const USE_TIMESTAMP_OPTIONS = `const options = useTimestampOptions();
<text aria-label={formatTimestamp(day, "date", options)}>…</text>`;

/** Reads `useTimestampOptions()` where it is rendered, with a date written in its options. */
function TimestampOptionsReadout({ value }: { value: TimestampValue }) {
  const options = useTimestampOptions();
  return (
    <DescriptionList>
      <DescriptionItem term="locale">
        <code>{options.locale}</code>
      </DescriptionItem>
      <DescriptionItem term="timeZone">
        <code>{options.timeZone}</code>
      </DescriptionItem>
      <DescriptionItem term="now">
        <code>{options.now}</code>
      </DescriptionItem>
      <DescriptionItem term="digits">
        <code>{String(options.digits)}</code>
      </DescriptionItem>
      <DescriptionItem term="formatTimestamp">
        {formatTimestamp(value, "date", options)}
      </DescriptionItem>
      <DescriptionItem term="Timestamp">
        <Timestamp value={value} format="date" />
      </DescriptionItem>
    </DescriptionList>
  );
}

/**
 * The options a `Timestamp` writes with, for a place that takes a string: a chart's
 * labels, an `aria-label`. Given to `formatTimestamp` or `formatTimestampRange`, the string is
 * the same as the `Timestamp` beside it, on the server and once hydrated.
 */
export const UseTimestampOptions: Story = {
  name: "useTimestampOptions",
  parameters: {
    docs: { source: { code: USE_TIMESTAMP_OPTIONS, language: "tsx" } },
  },
  render: (args) => <TimestampOptionsReadout value={args.value} />,
};
