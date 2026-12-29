import { burnDays, NOW } from "@orz/fixtures/series.ts";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { TimeChart } from "@orz/ui-chart/time-chart";
import { ChartLineIcon } from "lucide-react";

export function ScopeAndCompleted() {
  return (
    <TimestampProvider timeZone="UTC" now={NOW}>
      <Card>
        <CardHeader icon={<ChartLineIcon />}>
          <CardTitle>
            <h3>Cards</h3>
          </CardTitle>
          <CardAction>
            <span className="text-muted-foreground">Last 30 days</span>
          </CardAction>
        </CardHeader>
        <CardContent>
          <TimeChart
            aria-label="Cards in scope, completed and remaining, last 30 days"
            className="h-48"
            data={burnDays}
            series={[
              { key: "scope", label: "Scope", mark: "line", curve: "step" },
              {
                key: "completed",
                label: "Completed",
                mark: "line",
                curve: "step",
              },
              {
                key: "remaining",
                label: "Remaining",
                mark: "band",
                between: ["completed", "scope"],
              },
            ]}
            min="auto"
          />
        </CardContent>
      </Card>
    </TimestampProvider>
  );
}
