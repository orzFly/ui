import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { List, ListItem } from "@orz/ui/components/list";

const VOICES = [
  { name: "alice", kind: "Author", shape: "circle" },
  { name: "claude-agent", kind: "Agent", shape: "hexagon" },
  { name: "Release tools", kind: "Project", shape: "square" },
] as const;

export function AvatarShapes() {
  return (
    <List variant="collection" aria-label="Taking part">
      <ul>
        {VOICES.map(({ name, kind, shape }) => (
          <ListItem key={name} asChild>
            <li className="flex items-center gap-3 py-2">
              <span className="flex w-8 justify-center">
                <Avatar shape={shape} aria-hidden>
                  <AvatarFallback>
                    {name.slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
              </span>
              <span className="min-w-0 flex-1 truncate text-ui">{name}</span>
              <Badge variant="secondary">{kind}</Badge>
            </li>
          </ListItem>
        ))}
      </ul>
    </List>
  );
}
