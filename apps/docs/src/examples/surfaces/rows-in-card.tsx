import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { List, ListItem } from "@orz/ui/components/list";

const FACTS = [
  { name: "Checks", value: "3 of 3 passed" },
  { name: "Rollout", value: "40% of traffic" },
];

export function RowsInCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>api v2.48.1</CardTitle>
      </CardHeader>
      <CardContent>
        <List purpose="collection">
          {FACTS.map((fact) => (
            <ListItem
              key={fact.name}
              className="flex items-center justify-between gap-2 py-1.5"
            >
              <span className="text-muted-foreground">{fact.name}</span>
              {fact.value}
            </ListItem>
          ))}
        </List>
      </CardContent>
    </Card>
  );
}
