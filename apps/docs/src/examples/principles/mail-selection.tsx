import { INBOX_THREADS } from "@orz/fixtures/inbox.ts";
import { Frame } from "@orz/ui/components/frame";
import { Label } from "@orz/ui/components/label";
import { List, ListItem, ListItemSelect } from "@orz/ui/components/list";
import { Pane } from "@orz/ui/components/pane";
import { ToolbarButton } from "@orz/ui/components/toolbar";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import { useSelection } from "@orz/ui/hooks/use-selection";
import { ArchiveIcon, MailOpenIcon, Trash2Icon } from "lucide-react";

const INBOX = INBOX_THREADS.filter((thread) => !thread.folder).slice(0, 3);

const ACTIONS = [
  { label: "Archive", Icon: ArchiveIcon },
  { label: "Delete", Icon: Trash2Icon },
  { label: "Mark as read", Icon: MailOpenIcon },
];

export function MailSelection() {
  const selection = useSelection(
    INBOX.map((thread) => thread.id),
    { defaultSelected: INBOX.slice(0, 2).map((thread) => thread.id) },
  );
  return (
    <TooltipProvider>
      <Frame asChild>
        <Pane purpose="panel">
          <Pane
            purpose="toolbar"
            edge="bottom"
            className="flex items-center gap-0.5 px-1.5 py-1"
          >
            <span className="px-2 text-ui tabular-nums">
              {selection.selected.length} selected
            </span>
            {ACTIONS.map(({ label, Icon }) => (
              <Tooltip key={label}>
                <TooltipTrigger asChild>
                  <ToolbarButton aria-label={label}>
                    <Icon />
                  </ToolbarButton>
                </TooltipTrigger>
                <TooltipContent>{label}</TooltipContent>
              </Tooltip>
            ))}
          </Pane>
          <List purpose="listbox" selection={selection}>
            <ul aria-label="Conversations">
              {INBOX.map((thread) => (
                <ListItem key={thread.id} value={thread.id} asChild>
                  <li className="flex min-h-row items-center gap-3 px-3 py-2 touch:min-h-touch">
                    <ListItemSelect id={`selection-${thread.id}`} />
                    <Label
                      htmlFor={`selection-${thread.id}`}
                      className="block min-w-0 flex-1 truncate font-normal"
                    >
                      {thread.subject}
                    </Label>
                  </li>
                </ListItem>
              ))}
            </ul>
          </List>
        </Pane>
      </Frame>
    </TooltipProvider>
  );
}
