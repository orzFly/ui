import {
  type LabelOption,
  PROVIDERS,
  QUALIFIERS,
} from "@orz/fixtures/query.ts";
import { TASK_PEOPLE } from "@orz/fixtures/tasks.ts";
import { type CompletionValue, defineQuerySchema } from "@orz/query";
import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCards,
  BoardColumn,
  BoardColumnCount,
  BoardColumnHeader,
  BoardColumnTitle,
  moveCards,
} from "@orz/ui/components/board";
import { Button } from "@orz/ui/components/button";
import { ColorPicker } from "@orz/ui/components/color-picker";
import { ConfirmDialog } from "@orz/ui/components/confirm-dialog";
import { EmptyState } from "@orz/ui/components/empty-state";
import { FileTree, FileTreeItem } from "@orz/ui/components/file-tree";
import {
  FilterMenu,
  MatchedText,
  matchText,
} from "@orz/ui/components/filter-menu";
import { List, ListItem } from "@orz/ui/components/list";
import { LoadFailure } from "@orz/ui/components/load-failure";
import { LoadMoreFooter } from "@orz/ui/components/load-more";
import { MediaControls } from "@orz/ui/components/media-controls";
import { NavListFrame } from "@orz/ui/components/nav-list";
import { Pane } from "@orz/ui/components/pane";
import { QueryBox, type ValueRowContent } from "@orz/ui/components/query-box";
import {
  moveItem,
  Reorder,
  ReorderButtons,
  ReorderHandle,
  ReorderItem,
} from "@orz/ui/components/reorder";
import { SaveBar } from "@orz/ui/components/save-bar";
import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "@orz/ui/components/selection-action";
import { SelectionBar } from "@orz/ui/components/selection-bar";
import { ThemeEditor } from "@orz/ui/components/theme-editor";
import { ThemeMenu } from "@orz/ui/components/theme-menu";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarItem,
  ToolbarLabel,
  ToolbarSeparator,
} from "@orz/ui/components/toolbar";
import { UnsavedChangesDialog } from "@orz/ui/components/unsaved-changes-dialog";
import { isPlainClick } from "@orz/ui/lib/link";
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  ArchiveIcon,
  BoldIcon,
  ChevronDownIcon,
  CodeIcon,
  ImageIcon,
  InboxIcon,
  ItalicIcon,
  LinkIcon,
  MailOpenIcon,
  PaletteIcon,
  QuoteIcon,
  RefreshCwIcon,
  SearchIcon,
  TableIcon,
  Trash2Icon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Tile } from "./tile.tsx";

function ColorPickerBody() {
  const [value, setValue] = useState("oklch(0.62 0.19 259)");
  return (
    <ColorPicker
      value={value}
      onValueChange={setValue}
      contrastWith="oklch(1 0 0)"
    />
  );
}

function ConfirmDialogBody() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" intent="danger" onClick={() => setOpen(true)}>
        <Trash2Icon data-icon="inline-start" />
        Delete…
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete report.pdf?"
        description="Two places still link it; they will show it as deleted."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setOpen(false);
          toast("Deleted report.pdf");
        }}
      />
    </>
  );
}

function EmptyStateBody() {
  return (
    <EmptyState
      icon={InboxIcon}
      title="Nothing in Archive"
      orientation="horizontal"
      action={
        <Button variant="outline" size="sm">
          Open inbox
        </Button>
      }
    />
  );
}

const PATHS = [
  ".github/workflows/ci.yml",
  ".env.local",
  "docs/guide.md",
  "docs/old-guide.md",
  "packages/client/src/retry.ts",
  "packages/client/src/fetch-task.ts",
  "packages/client/test/retry.test.ts",
  "package.json",
  "README.md",
];

const STATUS = {
  ".env.local": "untracked",
  "docs/old-guide.md": "deleted",
  "packages/client/src/retry.ts": "modified",
  "packages/client/test/retry.test.ts": "added",
} as const;

function FileTreeBody() {
  const [current, setCurrent] = useState("packages/client/src/retry.ts");
  return (
    <NavListFrame className="h-full">
      <FileTree
        aria-label="Files"
        paths={PATHS}
        status={STATUS}
        current={current}
        defaultExpanded={["docs", "packages/client/test"]}
      >
        {(file) => (
          <FileTreeItem
            href={`#${file.path}`}
            onClick={(event) => {
              if (!isPlainClick(event)) return;
              event.preventDefault();
              setCurrent(file.path);
            }}
          />
        )}
      </FileTree>
    </NavListFrame>
  );
}

function FilterMenuBody() {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState("alice");
  const rows = TASK_PEOPLE.map(({ login, name }) => ({
    id: login,
    label: name,
  })).filter((row) => matchText(row.label, query));
  const label =
    TASK_PEOPLE.find((person) => person.login === picked)?.name ?? picked;
  return (
    <FilterMenu
      query={query}
      onQueryChange={setQuery}
      sections={[{ id: "people", label: "People", rows }]}
      selectedId={picked}
      onSelect={(row) => setPicked(row.id)}
      renderRow={(row, state) => (
        <span className="flex min-w-0 items-center gap-2">
          <Avatar size="sm">
            <AvatarFallback>{row.label.slice(0, 1)}</AvatarFallback>
          </Avatar>
          <MatchedText text={row.label} query={state.query} />
        </span>
      )}
      placeholder="Filter people…"
      inputLabel="Filter people"
      listLabel="Assignee"
      align="start"
      className="w-56"
    >
      <Button variant="outline" size="sm">
        <span className="text-muted-foreground">Assignee:</span>
        {label}
        <ChevronDownIcon className="text-muted-foreground" />
      </Button>
    </FilterMenu>
  );
}

function LoadFailureBody() {
  const [retrying, setRetrying] = useState(false);
  return (
    <LoadFailure
      message="Couldn't load the list."
      detail="503 Service Unavailable"
      retrying={retrying}
      onRetry={() => {
        setRetrying(true);
        setTimeout(() => setRetrying(false), 900);
      }}
      size="sm"
    />
  );
}

function LoadMoreFooterBody() {
  const [pending, setPending] = useState(false);
  const focusRequested = useRef(false);
  return (
    <LoadMoreFooter
      pending={pending}
      error={null}
      focusRequested={focusRequested}
      onLoadMore={() => {
        setPending(true);
        setTimeout(() => setPending(false), 900);
      }}
    />
  );
}

function MediaControlsBody() {
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(42);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState({ level: 0.8, muted: false });
  useEffect(() => {
    if (!playing) return;
    const tick = setInterval(
      () => setTime((t) => Math.min(t + 0.1 * speed, 180)),
      100,
    );
    return () => clearInterval(tick);
  }, [playing, speed]);
  return (
    <div className="w-full">
      <MediaControls
        playing={playing}
        time={time}
        duration={180}
        speed={speed}
        buffered={[[0, 96]]}
        markers={[
          { time: 30, label: "Install" },
          { time: 120, label: "Deploy" },
        ]}
        onToggle={() => setPlaying((p) => !p)}
        onSeek={setTime}
        onSpeed={setSpeed}
        volume={{
          ...volume,
          onLevel: (level) => setVolume({ level, muted: false }),
          onMute: () => setVolume((v) => ({ ...v, muted: !v.muted })),
        }}
      />
    </div>
  );
}

const SCHEMA = defineQuerySchema({ qualifiers: QUALIFIERS, braces: true });

function drawValue({
  option,
  spec,
}: CompletionValue): ValueRowContent | undefined {
  if (spec.kind !== "named" || spec.source !== "label") return undefined;
  const { color } = option as LabelOption;
  return {
    body: (
      <Badge variant="marker" color={color}>
        {option.value}
      </Badge>
    ),
  };
}

function QueryBoxBody() {
  const [value, setValue] = useState("is:open label:");
  return (
    <QueryBox
      schema={SCHEMA}
      providers={PROVIDERS}
      value={value}
      onValueChange={setValue}
      onSubmit={setValue}
      renderSubmitRow={(query, option) => (
        <div {...option}>
          <SearchIcon
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden
          />
          <span className="truncate">
            {query === "" ? "All issues" : `Search for “${query}”`}
          </span>
        </div>
      )}
      renderValue={drawValue}
      listAlign="start"
      leading={<SearchIcon />}
      inputProps={{ "aria-label": "Search issues", placeholder: "Search…" }}
      limit={5}
      className="w-full"
    />
  );
}

const CHANNELS: Record<string, { name: string; detail: string }> = {
  push: { name: "Push", detail: "2 devices" },
  email: { name: "Email", detail: "alice@example.com" },
  chat: { name: "Chat", detail: "hooks.example" },
  sms: { name: "SMS", detail: "+1 555 0100" },
};

function ReorderBody() {
  const [items, setItems] = useState(Object.keys(CHANNELS));
  return (
    <List purpose="collection">
      <Reorder
        items={items}
        onMove={(move) => setItems((xs) => moveItem(xs, move))}
        asChild
      >
        <ul>
          {items.map((id) => {
            const { name, detail } = CHANNELS[id] ?? { name: id, detail: "" };
            return (
              <ListItem key={id} asChild>
                <ReorderItem id={id} name={name} asChild>
                  <li className="flex min-h-row items-center gap-2 pr-1">
                    <ReorderHandle />
                    <span className="flex min-w-0 flex-1 items-baseline gap-2">
                      <span className="truncate">{name}</span>
                      <span className="truncate text-muted-foreground text-ui-sm">
                        {detail}
                      </span>
                    </span>
                    <ReorderButtons />
                  </li>
                </ReorderItem>
              </ListItem>
            );
          })}
        </ul>
      </Reorder>
    </List>
  );
}

const STAGES: Record<string, string> = {
  review: "In review",
  merging: "Merging",
};
const PULLS: Record<string, string> = {
  "81": "Retry a failed fetch once",
  "79": "Fold diacritics in the filter",
  "77": "Smaller font files",
};

function BoardBody() {
  const [columns, setColumns] = useState([
    { id: "review", items: ["81", "79"] },
    { id: "merging", items: ["77"] },
  ]);
  return (
    <Board
      aria-label="Pull requests"
      className="h-full p-2 md:p-2"
      columns={columns}
      onMove={(move) => setColumns((now) => moveCards(now, move.ids, move.to))}
    >
      {columns.map((column) => (
        <BoardColumn key={column.id} id={column.id} className="md:min-w-0">
          <BoardColumnHeader>
            <BoardColumnTitle>{STAGES[column.id]}</BoardColumnTitle>
            <BoardColumnCount>{column.items.length}</BoardColumnCount>
          </BoardColumnHeader>
          <BoardCards>
            {column.items.map((id) => (
              <BoardCard key={id} id={id} name={`#${id}`}>
                <BoardCardLink href={`#pull-${id}`}>{PULLS[id]}</BoardCardLink>
                <span className="font-mono text-muted-foreground text-ui-sm">
                  #{id}
                </span>
              </BoardCard>
            ))}
          </BoardCards>
        </BoardColumn>
      ))}
    </Board>
  );
}

const QUOTED =
  "The retry loop backs off twice as long each time, up to a minute. A job that still fails is parked.";

function Quotable() {
  const region = useSelectionRegion("alice");
  return (
    <Pane purpose="document" asChild>
      <p ref={region} className="text-ui">
        {QUOTED}
      </p>
    </Pane>
  );
}

function SelectionActionBody() {
  return (
    <SelectionActionProvider>
      <Quotable />
      <SelectionAction<string>>
        {({ dismiss }) => (
          <Button
            size="sm"
            onClick={() => {
              toast("Quoted in your reply");
              dismiss();
            }}
          >
            <QuoteIcon />
            Quote reply
          </Button>
        )}
      </SelectionAction>
    </SelectionActionProvider>
  );
}

function SaveBarBody() {
  const [dirty, setDirty] = useState(true);
  return (
    <form
      className="w-full"
      onSubmit={(event) => {
        event.preventDefault();
        setDirty(false);
        toast.success("Plan saved");
      }}
    >
      <SaveBar
        dirty={dirty}
        onDiscard={() => setDirty(false)}
        saveLabel="Save plan"
      />
    </form>
  );
}

function SelectionBarBody() {
  const [count, setCount] = useState(2);
  return (
    <SelectionBar
      aria-label="Inbox"
      count={count}
      total={25}
      onSelectAll={() => setCount(25)}
      onClear={() => setCount(0)}
      edge="bottom"
      idle={
        <>
          <ToolbarButton aria-label="Refresh">
            <RefreshCwIcon />
          </ToolbarButton>
          <ToolbarItem flex minWidth={80}>
            <span className="truncate px-1 font-medium">Inbox</span>
          </ToolbarItem>
        </>
      }
    >
      <ToolbarButton aria-label="Archive">
        <ArchiveIcon />
      </ToolbarButton>
      <ToolbarButton aria-label="Delete">
        <Trash2Icon />
      </ToolbarButton>
      <ToolbarButton aria-label="Mark as read">
        <MailOpenIcon />
      </ToolbarButton>
    </SelectionBar>
  );
}

function ThemeEditorBody() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <PaletteIcon data-icon="inline-start" />
        Custom themes…
      </Button>
      <ThemeEditor open={open} onOpenChange={setOpen} />
    </>
  );
}

function ThemeMenuBody() {
  const [editing, setEditing] = useState<{ id?: string } | null>(null);
  return (
    <>
      <ThemeMenu onCustomize={(id) => setEditing({ id })} />
      <ThemeMenu slot="terminal" onCustomize={(id) => setEditing({ id })} />
      <ThemeEditor
        open={editing !== null}
        themeId={editing?.id}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      />
    </>
  );
}

function ToolbarBody() {
  return (
    <Toolbar aria-label="Formatting" size="sm" className="w-full px-1 py-1">
      <ToolbarGroup
        label="Text style"
        selection="multiple"
        defaultValue={["bold"]}
      >
        <ToolbarButton value="bold" aria-label="Bold" shortcut="Ctrl B">
          <BoldIcon />
        </ToolbarButton>
        <ToolbarButton value="italic" aria-label="Italic" shortcut="Ctrl I">
          <ItalicIcon />
        </ToolbarButton>
        <ToolbarButton value="code" aria-label="Code">
          <CodeIcon />
        </ToolbarButton>
      </ToolbarGroup>
      <ToolbarSeparator />
      <ToolbarGroup label="Alignment" selection="single" defaultValue="left">
        <ToolbarButton value="left" aria-label="Align left">
          <AlignLeftIcon />
        </ToolbarButton>
        <ToolbarButton value="center" aria-label="Align center">
          <AlignCenterIcon />
        </ToolbarButton>
        <ToolbarButton value="right" aria-label="Align right">
          <AlignRightIcon />
        </ToolbarButton>
      </ToolbarGroup>
      <ToolbarSeparator />
      <ToolbarButton>
        <LinkIcon />
        <ToolbarLabel>Link</ToolbarLabel>
      </ToolbarButton>
      <ToolbarButton>
        <ImageIcon />
        <ToolbarLabel>Image</ToolbarLabel>
      </ToolbarButton>
      <ToolbarButton>
        <TableIcon />
        <ToolbarLabel>Table</ToolbarLabel>
      </ToolbarButton>
    </Toolbar>
  );
}

function UnsavedChangesDialogBody() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Leave…
      </Button>
      <UnsavedChangesDialog
        open={open}
        onProceed={() => setOpen(false)}
        onStay={() => setOpen(false)}
      />
    </>
  );
}

export const PATTERNS: Tile[] = [
  { title: "ui/Board", span: "wide", fit: "flush", Body: BoardBody },
  {
    title: "ui/ColorPicker",
    span: "tall",
    client: true,
    Body: ColorPickerBody,
  },
  {
    title: "ui/ConfirmDialog",
    Body: ConfirmDialogBody,
  },
  { title: "ui/EmptyState", Body: EmptyStateBody },
  {
    title: "ui/FileTree",
    span: "tall",
    fit: "flush",
    Body: FileTreeBody,
  },
  { title: "ui/FilterMenu", Body: FilterMenuBody },
  { title: "ui/LoadFailure", Body: LoadFailureBody },
  {
    title: "ui/LoadMoreFooter",
    Body: LoadMoreFooterBody,
  },
  {
    title: "ui/MediaControls",
    span: "wide",
    Body: MediaControlsBody,
  },
  {
    title: "ui/QueryBox",
    span: "wide",
    fit: "fill",
    overflow: true,
    client: true,
    Body: QueryBoxBody,
  },
  { title: "ui/Reorder", fit: "flush", Body: ReorderBody },
  { title: "ui/SaveBar", span: "wide", fit: "fill", Body: SaveBarBody },
  {
    title: "ui/SelectionAction",
    span: "wide",
    Body: SelectionActionBody,
  },
  {
    title: "ui/SelectionBar",
    span: "wide",
    fit: "fill",
    Body: SelectionBarBody,
  },
  { title: "ui/ThemeEditor", Body: ThemeEditorBody },
  {
    title: "ui/ThemeMenu",
    client: true,
    Body: ThemeMenuBody,
  },
  {
    title: "ui/Toolbar",
    span: "wide",
    fit: "fill",
    Body: ToolbarBody,
  },
  {
    title: "ui/UnsavedChangesDialog",
    Body: UnsavedChangesDialogBody,
  },
];
