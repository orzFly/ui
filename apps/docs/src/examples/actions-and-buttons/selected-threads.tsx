import {
  INBOX_LABEL_COLORS,
  INBOX_THREADS,
  type InboxThread,
} from "@orz/fixtures/inbox.ts";
import { Badge } from "@orz/ui/components/badge";
import { FilterMenu } from "@orz/ui/components/filter-menu";
import { Frame } from "@orz/ui/components/frame";
import { List, ListItem, ListItemSelect } from "@orz/ui/components/list";
import { MatchedText, matchText } from "@orz/ui/components/matched-text";
import { SelectionBar } from "@orz/ui/components/selection-bar";
import {
  ToolbarButton,
  ToolbarItem,
  ToolbarLabel,
} from "@orz/ui/components/toolbar";
import { useSelection } from "@orz/ui/hooks/use-selection";
import { cn } from "@orz/ui/lib/utils";
import {
  ArchiveIcon,
  MailIcon,
  MailOpenIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const THREADS = INBOX_THREADS.filter(({ folder }) => folder === "inbox").slice(
  0,
  4,
);
const LABELS = [...new Set(THREADS.flatMap((thread) => thread.labels))];

// The frame's corner drags it narrower: the actions give up their words,
// then go into the ⋯, as the bar's own width asks.
export function SelectedThreads() {
  const [threads, setThreads] = useState(THREADS);
  const selection = useSelection(
    threads.map(({ id }) => id),
    { defaultSelected: [THREADS[1]?.id ?? ""] },
  );
  const count = selection.selected.length;
  const [query, setQuery] = useState("");
  // The threads as the menu opened, which a label partly picked goes back to.
  const [opened, setOpened] = useState(threads);
  const chosen = threads.filter(({ id }) => selection.isSelected(id));
  const anyUnread = chosen.some((thread) => thread.unread);
  const labelled = (label: string) =>
    chosen.filter((thread) => thread.labels.includes(label)).length;
  const act = (verb: string) => {
    toast(`${count} ${count === 1 ? "conversation" : "conversations"} ${verb}`);
    selection.clear();
  };
  const change = (each: (thread: InboxThread) => Partial<InboxThread>) =>
    setThreads((all) =>
      all.map((thread) =>
        selection.isSelected(thread.id)
          ? { ...thread, ...each(thread) }
          : thread,
      ),
    );
  return (
    <Frame inset className="w-xl min-w-48 max-w-full resize-x overflow-hidden">
      <SelectionBar
        aria-label="Inbox"
        edge="bottom"
        count={count}
        total={threads.length}
        onSelectAll={selection.toggleAll}
        onClear={selection.clear}
        idle={
          <ToolbarItem flex minWidth={80}>
            <span className="truncate px-1 font-medium">Inbox</span>
          </ToolbarItem>
        }
      >
        <ToolbarButton aria-label="Archive" onClick={() => act("archived")}>
          <ArchiveIcon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete" onClick={() => act("deleted")}>
          <Trash2Icon />
        </ToolbarButton>
        <FilterMenu
          selection="multiple"
          selectedIds={LABELS.filter(
            (label) => labelled(label) === chosen.length,
          )}
          mixedIds={LABELS.filter(
            (label) => labelled(label) > 0 && labelled(label) < chosen.length,
          )}
          onOpenChange={(open) => {
            if (open) setOpened(threads);
          }}
          query={query}
          onQueryChange={setQuery}
          sections={[
            {
              id: "labels",
              rows: LABELS.filter((label) => matchText(label, query)).map(
                (label) => ({ id: label }),
              ),
            },
          ]}
          onSelect={(row, event) =>
            change((thread) => {
              const was = opened.find(({ id }) => id === thread.id);
              const on = event.mixed
                ? (was?.labels.includes(row.id) ?? false)
                : event.selected;
              return {
                labels: LABELS.filter((label) =>
                  label === row.id ? on : thread.labels.includes(label),
                ),
              };
            })
          }
          renderRow={(row, state) => (
            <MatchedText text={row.id} query={state.query} />
          )}
          placeholder="Filter labels…"
          inputLabel="Filter labels"
          listLabel="Labels"
        >
          <ToolbarButton>
            <TagIcon />
            <ToolbarLabel>Labels</ToolbarLabel>
          </ToolbarButton>
        </FilterMenu>
        <ToolbarButton onClick={() => change(() => ({ unread: !anyUnread }))}>
          {anyUnread ? <MailOpenIcon /> : <MailIcon />}
          <ToolbarLabel>
            {anyUnread ? "Mark as read" : "Mark as unread"}
          </ToolbarLabel>
        </ToolbarButton>
      </SelectionBar>
      <List variant="listbox" selection={selection}>
        <ul>
          {threads.map((thread) => (
            <ListItem asChild key={thread.id} value={thread.id}>
              <li className="flex min-h-row items-center gap-3 px-3 py-1.5 touch:min-h-touch">
                <ListItemSelect aria-label={`Select “${thread.subject}”`} />
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate",
                    thread.unread && "font-semibold",
                  )}
                >
                  {thread.unread && <span className="sr-only">Unread: </span>}
                  {thread.subject}
                </span>
                {thread.labels.map((label) => (
                  <Badge
                    key={label}
                    variant="marker"
                    color={INBOX_LABEL_COLORS[label]}
                  >
                    {label}
                  </Badge>
                ))}
              </li>
            </ListItem>
          ))}
        </ul>
      </List>
    </Frame>
  );
}
