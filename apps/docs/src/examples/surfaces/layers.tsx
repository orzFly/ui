import { Badge } from "@orz/ui/components/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ModuleGrid,
} from "@orz/ui/components/card";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardTitle,
} from "@orz/ui/components/link-card";
import { List, ListItem } from "@orz/ui/components/list";
import { codeContent } from "@orz/ui-code";
import { ContentRenderers } from "@orz/ui-content";
import { Markdown } from "@orz/ui-markdown";
import { BookOpenIcon, RocketIcon } from "lucide-react";

const RENDERERS = [codeContent];

const CHECKS = [
  { name: "Unit tests", result: "Passed" },
  { name: "Migrations", result: "Passed" },
  { name: "Smoke test", result: "Passed" },
];

const NOTES = `Roll it back from the release's page, or by hand:

\`\`\`sh
deploy rollback api --to v2.48.0
\`\`\`
`;

const RUNBOOKS = [
  {
    href: "#rollback",
    title: "Roll back a release",
    description: "When the error rate climbs after a deploy.",
  },
  {
    href: "#drain",
    title: "Drain a region",
    description: "Before maintenance, or when a region is failing.",
  },
];

export function Layers() {
  return (
    <ModuleGrid className="md:grid-cols-[minmax(0,1fr)_15rem]">
      <Card>
        <CardHeader icon={<RocketIcon />}>
          <CardTitle>api v2.48.1</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <List purpose="collection">
            {CHECKS.map((check) => (
              <ListItem
                key={check.name}
                className="flex items-center justify-between gap-2 py-1.5"
              >
                {check.name}
                <Badge variant="success">{check.result}</Badge>
              </ListItem>
            ))}
          </List>
          <ContentRenderers renderers={RENDERERS}>
            <Markdown>{NOTES}</Markdown>
          </ContentRenderers>
        </CardContent>
      </Card>
      <Card>
        <CardHeader icon={<BookOpenIcon />}>
          <CardTitle>Runbooks</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          {RUNBOOKS.map((runbook) => (
            <LinkCard
              key={runbook.href}
              href={runbook.href}
              variant="tile"
              size="sm"
            >
              <LinkCardTitle>{runbook.title}</LinkCardTitle>
              <LinkCardDescription>{runbook.description}</LinkCardDescription>
            </LinkCard>
          ))}
        </CardContent>
      </Card>
    </ModuleGrid>
  );
}
