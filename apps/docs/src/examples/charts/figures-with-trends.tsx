import { requestHours, signInDays } from "@orz/fixtures/series.ts";
import { Card, CardContent } from "@orz/ui/components/card";
import {
  DescriptionItem,
  DescriptionList,
} from "@orz/ui/components/description-list";
import { Sparkline } from "@orz/ui-chart/sparkline";

const total = (counts: number[]) =>
  counts.reduce((sum, count) => sum + count, 0).toLocaleString("en");

export function FiguresWithTrends() {
  return (
    <Card>
      <CardContent>
        <DescriptionList variant="figures">
          <DescriptionItem term="Sign-ins, last 14 days">
            <span className="inline-flex items-center gap-2">
              {total(signInDays.map((day) => day.signIns))}
              <Sparkline
                aria-label="Sign-ins a day, last 14 days"
                data={signInDays}
                value="signIns"
              />
            </span>
          </DescriptionItem>
          <DescriptionItem term="Requests, last 48 hours">
            <span className="inline-flex items-center gap-2">
              {total(requestHours.map((hour) => hour.requests))}
              <Sparkline
                aria-label="Requests an hour, last 48 hours"
                data={requestHours}
                value="requests"
                mark="bar"
              />
            </span>
          </DescriptionItem>
        </DescriptionList>
      </CardContent>
    </Card>
  );
}
