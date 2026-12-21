import { List, ListItem } from "@orz/ui/components/list";
import {
  moveItem,
  Reorder,
  ReorderButtons,
  ReorderHandle,
  ReorderItem,
} from "@orz/ui/components/reorder";
import { useState } from "react";

export function HandleAndButtons() {
  const [labels, setLabels] = useState(["Urgent", "Waiting", "Someday"]);
  return (
    <List variant="collection" framed>
      <Reorder
        items={labels}
        onMove={(move) => setLabels((ls) => moveItem(ls, move))}
        asChild
      >
        <ul>
          {labels.map((label) => (
            <ListItem key={label} asChild>
              <ReorderItem id={label} name={label} asChild>
                <li className="flex min-h-row items-center gap-2 pr-1 touch:min-h-touch">
                  <ReorderHandle />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  <ReorderButtons />
                </li>
              </ReorderItem>
            </ListItem>
          ))}
        </ul>
      </Reorder>
    </List>
  );
}
