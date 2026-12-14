import { FLOW_STATUSES, flowDays, NOW } from "@orz/fixtures/series.ts";
import { Card, CardContent } from "@orz/ui/components/card";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { TimeChart } from "@orz/ui-chart/time-chart";

export function CardsByStatus() {
  return (
    <TimestampProvider timeZone="UTC" now={NOW}>
      <Card>
        <CardContent>
          <TimeChart
            aria-label="Cards by status, last 30 days"
            className="h-48"
            data={flowDays}
            series={FLOW_STATUSES.map((status) => ({
              ...status,
              mark: "area" as const,
              curve: "step" as const,
            }))}
            stack
          />
        </CardContent>
      </Card>
    </TimestampProvider>
  );
}
