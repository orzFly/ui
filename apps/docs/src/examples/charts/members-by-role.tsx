import { membersByRole } from "@orz/fixtures/series.ts";
import { Card, CardContent } from "@orz/ui/components/card";
import { CategoryChart } from "@orz/ui-chart/category-chart";

export function MembersByRole() {
  return (
    <Card>
      <CardContent>
        <CategoryChart
          aria-label="Members by role"
          data={membersByRole}
          category="role"
          value="members"
          label="Members"
        />
      </CardContent>
    </Card>
  );
}
