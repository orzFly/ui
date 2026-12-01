import { CopyButton } from "@orz/ui/components/copy-button";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@orz/ui/components/dropdown-menu";
import { FrameBar } from "@orz/ui/components/frame";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
  ToolbarOverflow,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import {
  ArrowLeftIcon,
  ArrowUpFromLineIcon,
  ExternalLinkIcon,
  RotateCwIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";
import type { Env, Release } from "./data.ts";
import { Heading } from "./headings.tsx";
import { KEYS, printed } from "./keys.tsx";
import { Overview, type Plan } from "./overview.tsx";
import {
  EnvName,
  IconButton,
  ServiceBadge,
  StatusBadge,
  useNavigation,
} from "./parts.tsx";
import {
  ArtifactsTab,
  ConfigTab,
  DiffTab,
  LogTab,
  NotesTab,
  RecordingTab,
} from "./viewers.tsx";

export type Tab =
  | "overview"
  | "log"
  | "diff"
  | "recording"
  | "config"
  | "artifacts"
  | "notes";

const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "log", label: "Log" },
  { id: "diff", label: "Diff" },
  { id: "recording", label: "Recording" },
  { id: "config", label: "Config" },
  { id: "artifacts", label: "Artifacts" },
  { id: "notes", label: "Notes" },
];

export interface DetailActions {
  onBack: () => void;
  onRetry: () => void;
  onRollback: () => void;
  /** Absent where the release is in the promotion order's last environment. */
  onPromote?: () => void;
  onDelete: () => void;
  onWatch: (on: boolean) => void;
  onSave: () => void;
  onDiscard: () => void;
  onPlan: (patch: Partial<Plan>) => void;
}

/** One release: what it is, what it did, and the plan it follows. */
export function Details({
  release,
  releases,
  titleId,
  next,
  watching,
  tab,
  onTab,
  plan,
  saved,
  envColor,
  authorCount,
  actions,
}: {
  release: Release;
  /** Every release, for the one before this one. */
  releases: readonly Release[];
  titleId: string;
  /** Where Promote sends it. */
  next: Env | null;
  watching: boolean;
  tab: Tab;
  onTab: (tab: Tab) => void;
  plan: Plan;
  saved: Plan;
  envColor: string;
  authorCount: number;
  actions: DetailActions;
}) {
  const { place, hrefOf } = useNavigation();
  return (
    <>
      <div className="flex items-start gap-2 px-3 pt-2.5 pb-1">
        <IconButton
          label="Back to releases"
          className="-ml-1 md:hidden"
          onClick={actions.onBack}
        >
          <ArrowLeftIcon />
        </IconButton>
        <div className="grid min-w-0 flex-1 gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-ui-sm">
            <ServiceBadge service={release.service} />
            <span className="font-mono text-foreground">{release.version}</span>
            <span aria-hidden>→</span>
            <EnvName env={release.env} color={envColor} />
            <StatusBadge release={release} />
          </div>
          <Heading id={titleId} className="truncate font-semibold text-title">
            {saved.title}
          </Heading>
        </div>
      </div>
      <Toolbar aria-label="Release" size="sm" edge="bottom" className="px-2">
        {release.status === "failed" && (
          <ToolbarButton
            variant="default"
            priority="pin"
            onClick={actions.onRetry}
            shortcut={printed(KEYS.retry.key)}
          >
            <RotateCwIcon />
            <ToolbarLabel>Retry</ToolbarLabel>
          </ToolbarButton>
        )}
        {actions.onPromote && next && (
          <ToolbarButton onClick={actions.onPromote}>
            <ArrowUpFromLineIcon />
            <ToolbarLabel>Promote to {next}</ToolbarLabel>
          </ToolbarButton>
        )}
        <ToolbarButton intent="danger" onClick={actions.onRollback}>
          <Undo2Icon />
          <ToolbarLabel>Roll back…</ToolbarLabel>
        </ToolbarButton>
        <CopyButton text={release.commit} priority={-1}>
          <ToolbarLabel>Copy commit</ToolbarLabel>
        </CopyButton>
        <ToolbarSpacer />
        <ToolbarOverflow>
          <DropdownMenuItem asChild>
            <a
              href={hrefOf({
                ...place,
                section: "releases",
                release: release.id,
              })}
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLinkIcon />
              Open in a new tab
            </a>
          </DropdownMenuItem>
          <DropdownMenuCheckboxItem
            checked={watching}
            onCheckedChange={actions.onWatch}
          >
            Watch this release
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={actions.onDelete}>
            <Trash2Icon />
            Delete release…
          </DropdownMenuItem>
        </ToolbarOverflow>
      </Toolbar>
      <div className="flex min-h-0 flex-1 flex-col p-2">
        <Tabs
          variant="framed"
          value={tab}
          onValueChange={(value) => onTab(value as Tab)}
          className="min-h-0 flex-1"
        >
          <FrameBar aria-label="Release views">
            <TabsList>
              {TABS.map(({ id, label }) => (
                <TabsTrigger key={id} value={id}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </FrameBar>
          <TabsContent value="overview" className="min-h-0 overflow-y-auto">
            <Overview
              release={release}
              plan={plan}
              saved={saved}
              envColor={envColor}
              onChange={actions.onPlan}
              onSave={actions.onSave}
              onDiscard={actions.onDiscard}
              authorCount={authorCount}
            />
          </TabsContent>
          <TabsContent value="log" className="min-h-0 overflow-y-auto">
            <LogTab key={release.id} release={release} />
          </TabsContent>
          <TabsContent value="diff" className="min-h-0 overflow-y-auto">
            <DiffTab release={release} />
          </TabsContent>
          <TabsContent value="recording" className="min-h-0 overflow-y-auto">
            <RecordingTab />
          </TabsContent>
          <TabsContent value="config" className="min-h-0 overflow-y-auto">
            <ConfigTab key={release.id} release={release} releases={releases} />
          </TabsContent>
          <TabsContent value="artifacts" className="min-h-0 overflow-y-auto">
            <ArtifactsTab />
          </TabsContent>
          <TabsContent value="notes" className="min-h-0 overflow-y-auto">
            <NotesTab release={release} />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
