import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { LinkCard, LinkCardTitle } from "@orz/ui/components/link-card";

export function LinkCardsInCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Runbooks</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        <LinkCard href="#rollback" size="sm">
          <LinkCardTitle>Roll back a release</LinkCardTitle>
        </LinkCard>
        <LinkCard href="#drain" size="sm">
          <LinkCardTitle>Drain a region</LinkCardTitle>
        </LinkCard>
      </CardContent>
    </Card>
  );
}
