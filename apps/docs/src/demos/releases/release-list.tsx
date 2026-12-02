import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { Checkbox } from "@orz/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { EmptyState } from "@orz/ui/components/empty-state";
import {
  FilterMenu,
  type FilterMenuSection,
  MatchedText,
  matchText,
} from "@orz/ui/components/filter-menu";
import { LoadMoreFooter } from "@orz/ui/components/load-more";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { SelectionBar } from "@orz/ui/components/selection-bar";
import { Skeleton } from "@orz/ui/components/skeleton";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "@orz/ui/components/split-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowLink,
} from "@orz/ui/components/table";
import { Timestamp } from "@orz/ui/components/timestamp";
import {
  ToolbarButton,
  ToolbarLabel,
  ToolbarMenu,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import type { Selection } from "@orz/ui/hooks/use-selection";
import { cn } from "@orz/ui/lib/utils";
import {
  ArrowUpFromLineIcon,
  ChevronDownIcon,
  CopyIcon,
  EllipsisIcon,
  LinkIcon,
  PanelRightOpenIcon,
  RadioIcon,
  RefreshCcwIcon,
  RocketIcon,
  SearchXIcon,
  TagIcon,
  Undo2Icon,
} from "lucide-react";
import { Fragment, type ReactNode, type RefObject, useState } from "react";
import {
  ENVS,
  type Env,
  type Filters,
  PEOPLE,
  type Release,
  SERVICES,
  STATUS_LABEL,
  type Status,
  TAG_COLOR,
  type Tag,
} from "./data.ts";
import { KEYS, printed } from "./keys.tsx";
import type { Place } from "./location.ts";
import {
  Author,
  PersonAvatar,
  PlaceLink,
  ServiceBadge,
  StatusBadge,
  useNavigation,
} from "./parts.tsx";

export type Grouping = "flat" | "service";

/** What a row, its menu and the bar's selection do. */
export interface ListActions {
  onOpen: (id: string) => void;
  /** Where a release would be promoted to, or null where it is in the last environment. */
  nextOf: (release: Release) => Env | null;
  onPromote: (ids: readonly string[]) => void;
  onRedeploy: (id: string) => void;
  onRollback: (ids: readonly string[]) => void;
  onCopyLink: (ids: readonly string[]) => void;
  onTag: (ids: readonly string[], tag: Tag, on: boolean) => void;
  onDeploy: (env: Env) => void;
  onSchedule: () => void;
}

interface Choice {
  id: string;
  label: string;
  lead?: ReactNode;
}

const STATUS_SECTIONS: FilterMenuSection<Choice>[] = [
  {
    id: "groups",
    rows: [
      { id: "any", label: "Any status" },
      { id: "active", label: "Serving traffic" },
    ],
  },
  {
    id: "each",
    label: "Status",
    rows: (Object.keys(STATUS_LABEL) as Status[]).map((status) => ({
      id: status,
      label: STATUS_LABEL[status],
    })),
  },
];

const AUTHOR_SECTIONS: FilterMenuSection<Choice>[] = [
  { id: "any", rows: [{ id: "anyone", label: "Anyone" }] },
  {
    id: "people",
    label: "People",
    rows: PEOPLE.map(({ login }) => ({
      id: login,
      label: login,
      lead: <PersonAvatar login={login} />,
    })),
  },
];

/** A toolbar filter: its name and value, opening a menu that can be searched. */
function Filter({
  name,
  sections,
  value,
  fallback,
  onChange,
}: {
  name: string;
  sections: FilterMenuSection<Choice>[];
  value: string;
  fallback: string;
  onChange: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const shown = sections.map((section) => ({
    ...section,
    rows: section.rows.filter((row) => matchText(row.label, query)),
  }));
  const label =
    sections.flatMap((section) => section.rows).find((row) => row.id === value)
      ?.label ?? value;
  return (
    <FilterMenu
      query={query}
      onQueryChange={setQuery}
      sections={shown}
      selectedId={value}
      onSelect={(row) => onChange(row.id)}
      renderRow={(row, state) => (
        <span className="flex min-w-0 items-center gap-2">
          {row.lead}
          <MatchedText text={row.label} query={state.query} />
        </span>
      )}
      placeholder={`Filter ${name.toLowerCase()}…`}
      inputLabel={`Filter ${name.toLowerCase()}`}
      listLabel={name}
      align="start"
      className="w-56"
      toolbarLabel={name}
      toolbarValue={label}
      toolbarActive={value !== fallback}
    >
      <Button variant="outline" size="sm" className="shrink-0">
        <span className="text-muted-foreground">{name}:</span>
        {label}
        <ChevronDownIcon className="text-muted-foreground" />
      </Button>
    </FilterMenu>
  );
}

/** The bar over the list: its filters and commands, or what to do with the selection. */
export function ReleaseBar({
  rows,
  selection,
  filters,
  onFilter,
  grouping,
  onGrouping,
  live,
  onLive,
  defaultEnv,
  actions,
}: {
  rows: readonly Release[];
  selection: Selection<string>;
  filters: Filters;
  onFilter: (patch: Partial<Filters>) => void;
  grouping: Grouping;
  onGrouping: (grouping: Grouping) => void;
  live: boolean;
  onLive: (live: boolean) => void;
  defaultEnv: Env;
  actions: ListActions;
}) {
  const picked = selection.selected;
  const pickedRows = rows.filter((row) => picked.includes(row.id));
  const named = picked.length === 1 ? "1 release" : `${picked.length} releases`;
  return (
    <SelectionBar
      aria-label="Releases"
      edge="bottom"
      size="sm"
      count={picked.length}
      total={rows.length}
      onSelectAll={selection.toggleAll}
      onClear={selection.clear}
      countLabel={(count) => `${count} selected`}
      idle={
        <>
          <Filter
            name="Status"
            sections={STATUS_SECTIONS}
            value={filters.status}
            fallback="any"
            onChange={(status) =>
              onFilter({ status: status as Filters["status"] })
            }
          />
          <Filter
            name="Author"
            sections={AUTHOR_SECTIONS}
            value={filters.author}
            fallback="anyone"
            onChange={(author) => onFilter({ author })}
          />
          <SegmentedControl
            aria-label="Group"
            value={grouping}
            onValueChange={(next) => onGrouping(next as Grouping)}
            toolbarActive={grouping !== "flat"}
          >
            <SegmentedControlItem value="flat">Flat</SegmentedControlItem>
            <SegmentedControlItem value="service">
              By service
            </SegmentedControlItem>
          </SegmentedControl>
          <ToolbarSpacer />
          <ToolbarButton
            aria-pressed={live}
            onClick={() => onLive(!live)}
            shortcut={printed(KEYS.live.key)}
          >
            <RadioIcon />
            <ToolbarLabel>Live</ToolbarLabel>
          </ToolbarButton>
          <SplitButton priority="pin">
            <SplitButtonAction onClick={() => actions.onDeploy(defaultEnv)}>
              <RocketIcon />
              <ToolbarLabel>Deploy to {defaultEnv}</ToolbarLabel>
            </SplitButtonAction>
            <SplitButtonMenu triggerLabel="Deploy to…">
              <DropdownMenuLabel>Deploy main to</DropdownMenuLabel>
              {ENVS.map((env) => (
                <DropdownMenuItem
                  key={env}
                  onSelect={() => actions.onDeploy(env)}
                >
                  {env}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={actions.onSchedule}>
                Schedule…
              </DropdownMenuItem>
            </SplitButtonMenu>
          </SplitButton>
        </>
      }
    >
      <ToolbarButton
        disabled={!pickedRows.some((row) => actions.nextOf(row) !== null)}
        onClick={() => actions.onPromote(picked)}
      >
        <ArrowUpFromLineIcon />
        <ToolbarLabel>Promote</ToolbarLabel>
      </ToolbarButton>
      <ToolbarMenu icon={<TagIcon />} label="Tag">
        {(Object.keys(TAG_COLOR) as Tag[]).map((tag) => {
          const all = pickedRows.every((row) => row.tags.includes(tag));
          return (
            <DropdownMenuCheckboxItem
              key={tag}
              checked={all}
              onCheckedChange={(on) => actions.onTag(picked, tag, on)}
            >
              <Badge variant="marker" color={TAG_COLOR[tag]}>
                {tag}
              </Badge>
            </DropdownMenuCheckboxItem>
          );
        })}
      </ToolbarMenu>
      <ToolbarButton onClick={() => actions.onCopyLink(picked)}>
        <LinkIcon />
        <ToolbarLabel>Copy links</ToolbarLabel>
      </ToolbarButton>
      <ToolbarButton intent="danger" onClick={() => actions.onRollback(picked)}>
        <Undo2Icon />
        <ToolbarLabel>Roll back {named}</ToolbarLabel>
      </ToolbarButton>
    </SelectionBar>
  );
}

function RowMenu({
  release,
  actions,
}: {
  release: Release;
  actions: ListActions;
}) {
  const name = `${release.service} ${release.version}`;
  const next = actions.nextOf(release);
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${name}`}
            >
              <EllipsisIcon />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>More actions</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => actions.onOpen(release.id)}>
          <PanelRightOpenIcon />
          Show details
          <DropdownMenuShortcut>{printed(KEYS.open.key)}</DropdownMenuShortcut>
        </DropdownMenuItem>
        {next && (
          <DropdownMenuItem onSelect={() => actions.onPromote([release.id])}>
            <ArrowUpFromLineIcon />
            Promote to {next}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => actions.onRedeploy(release.id)}>
          <RefreshCcwIcon />
          Deploy again
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => actions.onCopyLink([release.id])}>
          <CopyIcon />
          Copy link
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => actions.onRollback([release.id])}
        >
          <Undo2Icon />
          Roll back
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const COLUMNS = 8;

/**
 * The list's columns, by the list's own width rather than the window's: below 40rem only the
 * title stands, with what the other columns held on a line under it.
 */
const WIDE = "@max-[40rem]:hidden";
const NARROW = "@min-[40rem]:hidden";

function ReleaseRow({
  release,
  selection,
  open,
  counts,
  actions,
}: {
  release: Release;
  selection: Selection<string>;
  open: boolean;
  counts: Readonly<Record<string, number>>;
  actions: ListActions;
}) {
  const { place } = useNavigation();
  const name = `${release.service} ${release.version}`;
  const selected = selection.isSelected(release.id);
  return (
    <TableRow
      data-release={release.id}
      data-state={selected ? "selected" : undefined}
      aria-current={open ? "true" : undefined}
      onClick={(event) => {
        const target = event.target as Element;
        if (!event.currentTarget.contains(target)) return;
        if (target.closest("a, button, [role=checkbox]")) return;
        actions.onOpen(release.id);
      }}
      className="cursor-default"
    >
      <TableCell className="pl-3">
        <Checkbox
          checked={selected}
          onClick={(event) =>
            selection.toggle(release.id, { extend: event.shiftKey })
          }
          aria-label={`Select ${name}`}
        />
      </TableCell>
      <TableCell
        className={cn(
          "font-mono text-muted-foreground text-ui-sm tabular-nums",
          WIDE,
        )}
      >
        {release.version}
      </TableCell>
      <TableCell className="max-w-0 @max-[40rem]:py-1.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <TableRowLink
            asChild
            className={cn(
              "truncate",
              release.status === "superseded" && "text-muted-foreground",
            )}
          >
            <PlaceLink
              to={{ ...place, section: "releases", release: release.id }}
            >
              {release.title}
            </PlaceLink>
          </TableRowLink>
          {release.tags.map((tag) => (
            <Badge
              key={tag}
              variant="marker"
              color={TAG_COLOR[tag]}
              className="@max-[56rem]:hidden"
            >
              {tag}
            </Badge>
          ))}
        </span>
        <span
          className={cn(
            "mt-1 flex min-w-0 items-center gap-1.5 overflow-hidden text-muted-foreground text-ui-sm",
            NARROW,
          )}
        >
          <ServiceBadge service={release.service} />
          <StatusBadge release={release} />
          <span className="truncate">
            <span className="font-mono">{release.version}</span> → {release.env}{" "}
            · <Timestamp value={release.at} format="relative" />
          </span>
        </span>
      </TableCell>
      <TableCell className={WIDE}>
        <span className="flex">
          <ServiceBadge service={release.service} />
        </span>
      </TableCell>
      <TableCell className={WIDE}>
        <span className="flex">
          <StatusBadge release={release} />
        </span>
      </TableCell>
      <TableCell className={WIDE}>
        <Author login={release.author} count={counts[release.author] ?? 0} />
      </TableCell>
      <TableCell
        className={cn(
          "whitespace-nowrap text-muted-foreground text-ui-sm",
          WIDE,
        )}
      >
        <Timestamp value={release.at} format="relative" />
      </TableCell>
      <TableCell className="pr-2 text-right">
        <span className="flex justify-end">
          <RowMenu release={release} actions={actions} />
        </span>
      </TableCell>
    </TableRow>
  );
}

/** Rows standing in for the releases of a place being fetched, in the header's columns. */
function SkeletonRows() {
  return Array.from({ length: 12 }, (_, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: placeholders have no identity
    <TableRow key={i} data-skeleton="">
      <TableCell className="pl-3">
        <Skeleton className="size-4" />
      </TableCell>
      <TableCell className={WIDE}>
        <Skeleton className="h-3 w-12" />
      </TableCell>
      <TableCell>
        <Skeleton
          className="h-3"
          style={{ width: `${40 + ((i * 37) % 45)}%` }}
        />
      </TableCell>
      <TableCell className={WIDE}>
        <Skeleton className="h-4 w-12" />
      </TableCell>
      <TableCell className={WIDE}>
        <Skeleton className="h-4 w-14" />
      </TableCell>
      <TableCell className={WIDE}>
        <Skeleton className="size-6 rounded-full" />
      </TableCell>
      <TableCell className={WIDE}>
        <Skeleton className="h-3 w-14" />
      </TableCell>
      <TableCell className="pr-2" />
    </TableRow>
  ));
}

export function ReleaseTable({
  rows,
  loading,
  grouping,
  selection,
  openId,
  counts,
  actions,
  more,
  clear,
}: {
  rows: readonly Release[];
  loading: boolean;
  grouping: Grouping;
  selection: Selection<string>;
  openId: string | null;
  counts: Readonly<Record<string, number>>;
  actions: ListActions;
  more: {
    left: number;
    pending: boolean;
    error: Error | null;
    onLoadMore: () => void;
    focusRequested: RefObject<boolean>;
  };
  /** Where the empty list's Clear filters goes, and what else its plain click clears. */
  clear: { to: Place; onShow: () => void };
}) {
  if (!loading && rows.length === 0) {
    return (
      <div className="grid flex-1 place-content-center p-8">
        <EmptyState
          icon={SearchXIcon}
          title="No releases match"
          action={
            <Button asChild variant="outline" size="sm">
              <PlaceLink to={clear.to} onShow={clear.onShow}>
                Clear filters
              </PlaceLink>
            </Button>
          }
        />
      </div>
    );
  }
  const groups =
    grouping === "service"
      ? SERVICES.map((service) => ({
          service,
          rows: rows.filter((row) => row.service === service),
        })).filter((group) => group.rows.length > 0)
      : [{ service: null, rows }];
  return (
    <Table>
      <TableHeader className="sticky top-0 z-10">
        <TableRow>
          <TableHead className="w-px pl-3">
            <span className="sr-only">Selected</span>
          </TableHead>
          <TableHead className={cn("w-px", WIDE)}>Version</TableHead>
          <TableHead className="w-full">Release</TableHead>
          <TableHead className={cn("w-px", WIDE)}>Service</TableHead>
          <TableHead className={cn("w-px", WIDE)}>Status</TableHead>
          <TableHead className={cn("w-px", WIDE)}>
            <span className="sr-only">Author</span>
          </TableHead>
          <TableHead className={cn("w-px", WIDE)}>When</TableHead>
          <TableHead className="w-px pr-2">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading ? (
          <SkeletonRows />
        ) : (
          groups.map((group) => {
            const ids = group.rows.map((row) => row.id);
            const state = selection.groupState(ids);
            return (
              <Fragment key={group.service ?? "all"}>
                {group.service && (
                  <TableRow>
                    <TableHead
                      colSpan={COLUMNS}
                      scope="colgroup"
                      className="pl-3"
                    >
                      <span className="flex items-center gap-2">
                        <Checkbox
                          checked={
                            state === "all"
                              ? true
                              : state === "some"
                                ? "indeterminate"
                                : false
                          }
                          onCheckedChange={() => selection.toggleGroup(ids)}
                          aria-label={`Select every ${group.service} release`}
                        />
                        <ServiceBadge service={group.service} />
                        <span className="font-normal text-muted-foreground tabular-nums">
                          {group.rows.length}
                        </span>
                      </span>
                    </TableHead>
                  </TableRow>
                )}
                {group.rows.map((release) => (
                  <ReleaseRow
                    key={release.id}
                    release={release}
                    selection={selection}
                    open={release.id === openId}
                    counts={counts}
                    actions={actions}
                  />
                ))}
              </Fragment>
            );
          })
        )}
        {!loading && (more.left > 0 || more.error) && (
          <TableRow>
            <TableCell colSpan={COLUMNS} className="p-3">
              <div className="grid justify-items-center gap-1">
                <LoadMoreFooter
                  pending={more.pending}
                  error={more.error}
                  onLoadMore={more.onLoadMore}
                  focusRequested={more.focusRequested}
                />
                <span className="text-muted-foreground text-ui-sm tabular-nums">
                  {more.left} older
                </span>
              </div>
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
