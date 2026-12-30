import { cardHours, cardsIn, cardYear, NOW } from "@orz/fixtures/series.ts";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import {
  DescriptionItem,
  DescriptionList,
} from "@orz/ui/components/description-list";
import {
  TimestampProvider,
  TimestampRange,
} from "@orz/ui/components/timestamp";
import { CalendarHeatmap } from "@orz/ui-chart/calendar-heatmap";
import { type TimeSpan, useLinkedCharts } from "@orz/ui-chart/linked-charts";
import { TimeChart } from "@orz/ui-chart/time-chart";
import { useState } from "react";

/** Every card from the first of the 30 days on, where nothing is selected. */
const ALL: TimeSpan<number> = {
  start: Date.parse(cardHours[0]?.start ?? ""),
  end: NOW.getTime(),
};

export function LinkedCharts() {
  const [selected, setSelected] = useState<TimeSpan<number> | null>({
    start: Date.parse("2026-11-17T08:00:00Z"),
    end: Date.parse("2026-11-24T20:00:00Z"),
  });
  const link = useLinkedCharts({ selected, onSelectedChange: setSelected });
  const { start, end } = selected ?? ALL;
  return (
    <TimestampProvider timeZone="UTC" now={NOW}>
      <Card>
        <CardHeader>
          <CardTitle>
            {selected ? <TimestampRange {...selected} /> : "Last 30 days"}
          </CardTitle>
          <CardAction>
            <Button
              size="sm"
              disabled={selected === null}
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
            axisWidth={32}
            min="auto"
            series={[
              { key: "scope", label: "Scope", mark: "line", curve: "step" },
              {
                key: "completed",
                label: "Completed",
                mark: "line",
                curve: "step",
              },
            ]}
          />
          <TimeChart
            link={link}
            aria-label="Cards left, by status, last 30 days"
            data={cardHours}
            axisWidth={32}
            stack
            series={(
              [
                ["review", "In review"],
                ["inProgress", "In progress"],
                ["todo", "Todo"],
              ] as const
            ).map(([key, label]) => ({
              key,
              label,
              mark: "area" as const,
              curve: "step" as const,
            }))}
          />
          <CalendarHeatmap
            link={link}
            aria-label="Changes a day, last year"
            label="Changes"
            data={cardYear}
          />
          <DescriptionList variant="figures">
            {Object.entries(cardsIn(start, end)).map(([step, cards]) => (
              <DescriptionItem key={step} term={step}>
                {cards}
              </DescriptionItem>
            ))}
          </DescriptionList>
        </CardContent>
      </Card>
    </TimestampProvider>
  );
}
