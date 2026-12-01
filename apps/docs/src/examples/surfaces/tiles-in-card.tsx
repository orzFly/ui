import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { LinkCard, LinkCardTitle } from "@orz/ui/components/link-card";

export function TilesInCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Runbooks</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        <LinkCard href="#rollback" variant="tile" size="sm">
          <LinkCardTitle>Roll back a release</LinkCardTitle>
        </LinkCard>
        <LinkCard href="#drain" variant="tile" size="sm">
          <LinkCardTitle>Drain a region</LinkCardTitle>
        </LinkCard>
      </CardContent>
    </Card>
  );
}
