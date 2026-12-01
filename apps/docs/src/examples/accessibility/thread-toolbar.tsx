import {
  INBOX_LABEL_COLORS,
  INBOX_LABELS,
  INBOX_THREADS,
  type InboxThread,
} from "@orz/fixtures/inbox.ts";
import { Badge } from "@orz/ui/components/badge";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
} from "@orz/ui/components/dropdown-menu";
import {
  Toolbar,
  ToolbarButton,
  ToolbarMenu,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import {
  ArchiveIcon,
  InboxIcon,
  MailIcon,
  StarIcon,
  TagIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const thread = INBOX_THREADS.find(
  ({ id }) => id === "touch-sizes",
) as InboxThread;

export function ThreadToolbar() {
  const [archived, setArchived] = useState(false);
  const [labels, setLabels] = useState(thread.labels);
  const [starred, setStarred] = useState(thread.starred);
  const move = (archive: boolean) => {
    setArchived(archive);
    toast(archive ? "Conversation archived" : "Conversation moved to Inbox", {
      action: { label: "Undo", onClick: () => setArchived(!archive) },
    });
  };
  return (
    <div className="grid gap-3">
      <Toolbar aria-label="Thread actions">
        <ToolbarButton
          aria-label={archived ? "Move to Inbox" : "Archive"}
          onClick={() => move(!archived)}
        >
          {archived ? <InboxIcon /> : <ArchiveIcon />}
        </ToolbarButton>
        <ToolbarButton
          aria-label="Mark as unread"
          onClick={() => toast("Conversation marked as unread")}
        >
          <MailIcon />
        </ToolbarButton>
        <ToolbarMenu
          icon={<TagIcon />}
          label="Labels"
          iconOnly
          contentClassName="w-44"
        >
          <DropdownMenuLabel>Labels</DropdownMenuLabel>
          {INBOX_LABELS.map((label) => (
            <DropdownMenuCheckboxItem
              key={label}
              checked={labels.includes(label)}
              onCheckedChange={(on) =>
                setLabels((now) =>
                  on ? [...now, label] : now.filter((x) => x !== label),
                )
              }
              onSelect={(event) => event.preventDefault()}
            >
              <Badge variant="marker" color={INBOX_LABEL_COLORS[label]}>
                {label}
              </Badge>
            </DropdownMenuCheckboxItem>
          ))}
        </ToolbarMenu>
        <ToolbarSpacer />
        <ToolbarButton
          aria-label="Star"
          aria-pressed={starred}
          onClick={() => setStarred(!starred)}
        >
          <StarIcon className={starred ? "fill-current" : undefined} />
        </ToolbarButton>
      </Toolbar>
      <h3 className="font-semibold">{thread.subject}</h3>
      <p className="flex flex-wrap gap-1">
        {archived && <Badge>Archive</Badge>}
        {labels.map((label) => (
          <Badge key={label} variant="marker" color={INBOX_LABEL_COLORS[label]}>
            {label}
          </Badge>
        ))}
      </p>
    </div>
  );
}
