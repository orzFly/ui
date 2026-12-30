import { cardHours, cardWeeks, cardYear, NOW } from "@orz/fixtures/series.ts";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import {
  TimestampProvider,
  TimestampRange,
} from "@orz/ui/components/timestamp";
import { CalendarHeatmap } from "@orz/ui-chart/calendar-heatmap";
import { type TimeSpan, useLinkedCharts } from "@orz/ui-chart/linked-charts";
import { TimeChart } from "@orz/ui-chart/time-chart";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { withWidth } from "./decorators.tsx";

/** The fixtures count their days at midnight UTC, and this year's from their own now. */
const withFixtureTime: Decorator = (Story) => (
  <TimestampProvider timeZone="UTC" now={NOW}>
    <Story />
  </TimestampProvider>
);

const USAGE = `import { CalendarHeatmap } from "@orz/ui-chart/calendar-heatmap";
import { type TimeSpan, useLinkedCharts } from "@orz/ui-chart/linked-charts";
import { TimeChart } from "@orz/ui-chart/time-chart";
import { useState } from "react";

function Overview() {
  const [selected, setSelected] = useState<TimeSpan | null>(null);
  const link = useLinkedCharts({ selected, onSelectedChange: setSelected });
  return (
    <>
      <Button disabled={!selected} onClick={() => setSelected(null)}>
        Clear
      </Button>
      <TimeChart link={link} aria-label="Cards" data={buckets} series={…} />
      <TimeChart link={link} aria-label="Cards left, by status" data={buckets} series={…} stack />
      <CalendarHeatmap link={link} aria-label="Changes a day" label="Changes" data={days} />
    </>
  );
}`;

const SCOPE = [
  { key: "scope", label: "Scope", mark: "line", curve: "step", color: "gray" },
  {
    key: "completed",
    label: "Completed",
    mark: "line",
    curve: "step",
    color: 2,
  },
  {
    key: "remaining",
    label: "Remaining",
    mark: "band",
    between: ["completed", "scope"],
    color: 1,
  },
] as const;

const STATUSES = [
  { key: "review", label: "In review", mark: "area", curve: "step", color: 3 },
  {
    key: "inProgress",
    label: "In progress",
    mark: "area",
    curve: "step",
    color: 5,
  },
  { key: "todo", label: "Todo", mark: "area", curve: "step", color: 1 },
] as const;

const CHANGES = [{ key: "changes", label: "Changes" }] as const;

const meta = {
  title: "ui-chart/useLinkedCharts",
  parameters: { guidelines: "/guidelines/patterns/charts/" },
  decorators: [withFixtureTime, withWidth("w-full max-w-3xl")],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Point at one chart and the others read the same moment; drag on any of them, or click a day, and
 * all three frame the stretch, which the app holds.
 */
export const Usage: Story = {
  parameters: { docs: { source: { code: USAGE, language: "tsx" } } },
  render: function Render() {
    const [selected, setSelected] = useState<TimeSpan | null>({
      start: "2026-11-17T08:00:00Z",
      end: "2026-11-24T20:00:00Z",
    });
    const link = useLinkedCharts({ selected, onSelectedChange: setSelected });
    return (
      <Card>
        <CardHeader>
          <CardTitle>
            {selected ? <TimestampRange {...selected} /> : "Last 30 days"}
          </CardTitle>
          <CardAction>
            <Button
              size="sm"
              disabled={!selected}
              onClick={() => setSelected(null)}
            >
              Clear
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="grid gap-4">
          <TimeChart
            link={link}
            aria-label="Cards, last 30 days"
            data={cardHours}
            series={SCOPE}
            min="auto"
            axisWidth={32}
          />
          <TimeChart
            link={link}
            aria-label="Cards left, by status, last 30 days"
            data={cardHours}
            series={STATUSES}
            stack
            axisWidth={32}
          />
          <CalendarHeatmap
            link={link}
            aria-label="Changes a day, last year"
            label="Changes"
            data={cardYear}
          />
        </CardContent>
      </Card>
    );
  },
};

/**
 * With no options the charts share only what is read: a week's bucket rings its days, and a day is a
 * band in the week it is of.
 */
export const Reading: Story = {
  parameters: {
    docs: {
      source: {
        code: `const link = useLinkedCharts();

<TimeChart link={link} aria-label="Changes a week" data={weeks} series={…} />
<CalendarHeatmap link={link} aria-label="Changes a day" label="Changes" data={days} />`,
        language: "tsx",
      },
    },
  },
  render: function Render() {
    const link = useLinkedCharts();
    return (
      <div className="grid gap-6">
        <TimeChart
          link={link}
          aria-label="Changes a week, last 26 weeks"
          data={cardWeeks}
          series={CHANGES}
        />
        <CalendarHeatmap
          link={link}
          aria-label="Changes a day, last 26 weeks"
          label="Changes"
          data={cardYear.slice(-183)}
        />
      </div>
    );
  },
};

/**
 * Every mark once, over what is selected and beside it: a bucket read, a day read on a heatmap, a
 * week's bucket over its days, and a stretch that goes on out of the charts' own time.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: function Render() {
    const selected = {
      start: "2026-11-17T08:00:00Z",
      end: "2026-11-24T20:00:00Z",
    };
    const bucket = useLinkedCharts({
      selected,
      active: {
        start: "2026-11-20T12:00:00Z",
        end: "2026-11-20T16:00:00Z",
        at: "2026-11-20T14:00:00Z",
      },
    });
    const day = useLinkedCharts({
      selected,
      active: { start: "2026-11-26T00:00:00Z", end: "2026-11-27T00:00:00Z" },
    });
    const week = useLinkedCharts({
      selected: { start: "2026-10-05T00:00:00Z", end: "2026-11-02T00:00:00Z" },
      active: {
        start: "2026-11-09T00:00:00Z",
        end: "2026-11-16T00:00:00Z",
        at: "2026-11-12T12:00:00Z",
      },
    });
    const on = useLinkedCharts({
      selected: { start: "2026-11-25T06:00:00Z", end: "2027-01-01T00:00:00Z" },
    });
    const days = cardYear.slice(-183);
    return (
      <div className="grid gap-10">
        {[
          { name: "A bucket read", link: bucket, data: cardHours },
          { name: "A day read", link: day, data: cardHours },
          { name: "A week read", link: week, data: cardWeeks },
          { name: "On past the end", link: on, data: cardHours },
        ].map(({ name, link, data }) => (
          <Card key={name}>
            <CardHeader>
              <CardTitle>{name}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <TimeChart
                link={link}
                aria-label={`${name}, lines`}
                data={data}
                series={SCOPE}
                min="auto"
              />
              <TimeChart
                link={link}
                aria-label={`${name}, areas`}
                data={data}
                series={STATUSES}
                stack
              />
              <TimeChart
                link={link}
                aria-label={`${name}, bars`}
                data={data}
                series={CHANGES}
              />
              <CalendarHeatmap
                link={link}
                aria-label={`${name}, days`}
                label="Changes"
                data={days}
              />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  },
};
