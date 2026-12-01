import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";

export function CardInCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>api v2.48.1</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        <Card size="sm">
          <CardHeader>
            <CardTitle>Checks</CardTitle>
          </CardHeader>
          <CardContent>3 of 3 passed</CardContent>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Rollout</CardTitle>
          </CardHeader>
          <CardContent>40% of traffic</CardContent>
        </Card>
      </CardContent>
    </Card>
  );
}
