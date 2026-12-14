import { NOW, signInYear } from "@orz/fixtures/series.ts";
import { Card, CardContent } from "@orz/ui/components/card";
import { TimestampProvider } from "@orz/ui/components/timestamp";
import { CalendarHeatmap } from "@orz/ui-chart/calendar-heatmap";

export function SignInsAYear() {
  return (
    <TimestampProvider now={NOW}>
      <Card>
        <CardContent>
          <CalendarHeatmap
            aria-label="Sign-ins a day, last year"
            data={signInYear}
            label="Sign-ins"
          />
        </CardContent>
      </Card>
    </TimestampProvider>
  );
}
