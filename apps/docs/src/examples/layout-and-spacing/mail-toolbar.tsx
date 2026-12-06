import { INBOX_LABEL_COLORS, INBOX_LABELS } from "@orz/fixtures/inbox.ts";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { SearchInput } from "@orz/ui/components/search-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { SquarePenIcon } from "lucide-react";

export function MailToolbar() {
  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center">
      <SearchInput
        placeholder="Search, or try is:unread…"
        aria-label="Search mail"
        className="min-w-0 flex-1"
      />
      <div className="flex gap-2">
        <Select defaultValue="all">
          <SelectTrigger aria-label="Label" className="flex-1 md:w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All labels</SelectItem>
            {INBOX_LABELS.map((label) => (
              <SelectItem key={label} value={label}>
                <Badge variant="marker" color={INBOX_LABEL_COLORS[label]}>
                  {label}
                </Badge>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button>
          <SquarePenIcon data-icon="inline-start" /> Compose
        </Button>
      </div>
    </div>
  );
}
