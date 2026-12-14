import { NOW, signInDays } from "@orz/fixtures/series.ts";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { TimeChart } from "@orz/ui-chart/time-chart";
import { ChartColumnIcon } from "lucide-react";

export function SignInsADay() {
  return (
    // The server counts its days in UTC.
    <TimestampProvider timeZone="UTC" now={NOW}>
      <Card>
        <CardHeader icon={<ChartColumnIcon />}>
          <CardTitle>
            <h3>Sign-ins</h3>
          </CardTitle>
          <CardAction>
            <span className="text-muted-foreground">Last 14 days</span>
          </CardAction>
        </CardHeader>
        <CardContent>
          <TimeChart
            aria-label="Sign-ins a day, last 14 days"
            data={signInDays}
            series={[{ key: "signIns", label: "Sign-ins" }]}
          />
        </CardContent>
      </Card>
    </TimestampProvider>
  );
}
