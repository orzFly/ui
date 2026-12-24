import { TOKENS } from "@orz/fixtures/account.ts";
import { CI_RUN } from "@orz/fixtures/ci-run.ts";
import { Button } from "@orz/ui/components/button";
import { Separator } from "@orz/ui/components/separator";
import { ToolbarButton } from "@orz/ui/components/toolbar";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import { ArchiveIcon, CircleXIcon, MailIcon, Trash2Icon } from "lucide-react";

const [token] = TOKENS;

const TOOLBAR = [
  { label: "Archive", icon: ArchiveIcon },
  { label: "Delete", icon: Trash2Icon },
  { label: "Mark as unread", icon: MailIcon },
];

export function ButtonVariants() {
  return (
    <TooltipProvider>
      <div className="grid">
        <div className="flex flex-wrap items-center justify-end gap-2 pb-4 touch:gap-y-[calc(2*var(--orz-spacing-hit))]">
          <span className="mr-auto font-mono text-muted-foreground text-ui-sm">
            default, outline
          </span>
          <Button variant="outline">Discard changes</Button>
          <Button>Save profile</Button>
        </div>
        <Separator />
        <div className="flex flex-wrap items-center justify-end gap-2 py-4 touch:gap-y-[calc(2*var(--orz-spacing-hit))]">
          <span className="mr-auto font-mono text-muted-foreground text-ui-sm">
            default, secondary
          </span>
          <Button variant="secondary">Save draft</Button>
          <Button>Publish</Button>
        </div>
        <Separator />
        <div className="flex items-center gap-0.5 py-4">
          <span className="mr-auto font-mono text-muted-foreground text-ui-sm">
            ghost
          </span>
          {TOOLBAR.map(({ label, icon: Icon }) => (
            <Tooltip key={label}>
              <TooltipTrigger asChild>
                <ToolbarButton aria-label={label}>
                  <Icon />
                </ToolbarButton>
              </TooltipTrigger>
              <TooltipContent>{label}</TooltipContent>
            </Tooltip>
          ))}
        </div>
        <Separator />
        <div className="flex items-center gap-3 py-4">
          <span className="font-mono text-muted-foreground text-ui-sm">
            destructive
          </span>
          <span className="ml-auto min-w-0 truncate text-ui">
            Revoke <span className="font-mono">{token?.name}</span>?
          </span>
          <Button variant="outline">Cancel</Button>
          <Button variant="destructive">Revoke</Button>
        </div>
        <Separator />
        <div className="flex items-center gap-2 pt-4 text-ui">
          <span className="mr-auto font-mono text-muted-foreground text-ui-sm">
            link
          </span>
          <CircleXIcon className="size-4 text-destructive-ink" />
          <span>
            {CI_RUN.workflow} #{CI_RUN.id} {CI_RUN.status}
          </span>
          <Button variant="link" size="sm" className="h-auto px-0" asChild>
            <a href="#checks">Details</a>
          </Button>
        </div>
      </div>
    </TooltipProvider>
  );
}
