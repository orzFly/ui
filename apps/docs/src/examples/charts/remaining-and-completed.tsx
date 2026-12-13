import { flowDays, NOW } from "@orz/fixtures/series.ts";
import { Card, CardContent } from "@orz/ui/components/card";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { TimeChart } from "@orz/ui-chart/time-chart";
import { useState } from "react";

export function RemainingAndCompleted() {
  const [active, setActive] = useState<number | null>(null);
  return (
    <TimestampProvider timeZone="UTC" now={NOW}>
      <Card>
        <CardContent className="grid gap-4">
          <TimeChart
            aria-label="Cards remaining, last 30 days"
            data={flowDays}
            series={[
              {
                key: "remaining",
                label: "Remaining",
                mark: "line",
                curve: "step",
              },
            ]}
            axisWidth={32}
            legend
            active={active}
            onActiveChange={setActive}
          />
          <TimeChart
            aria-label="Cards completed a day, last 30 days"
            data={flowDays}
            series={[{ key: "completed", label: "Completed" }]}
            axisWidth={32}
            legend
            active={active}
            onActiveChange={setActive}
          />
        </CardContent>
      </Card>
    </TimestampProvider>
  );
}
