import settingsUrl from "@orz/fixtures/attachment/settings-after.svg?url&no-inline";
import { INBOX_THREADS } from "@orz/fixtures/inbox.ts";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import { Banner } from "@orz/ui/components/banner";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbPage,
} from "@orz/ui/components/breadcrumb";
import { Button } from "@orz/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@orz/ui/components/card";
import { Checkbox } from "@orz/ui/components/checkbox";
import { CopyButton } from "@orz/ui/components/copy-button";
import {
  DescriptionItem,
  DescriptionList,
} from "@orz/ui/components/description-list";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orz/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { Field } from "@orz/ui/components/field";
import { FileDrop, FileDropTrigger } from "@orz/ui/components/file-drop";
import { Frame } from "@orz/ui/components/frame";
import { GroupHeading } from "@orz/ui/components/group-heading";
import { HighlightedInput } from "@orz/ui/components/highlighted-input";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@orz/ui/components/hover-card";
import { InfoPopover } from "@orz/ui/components/info-popover";
import { InlineCode } from "@orz/ui/components/inline-code";
import { Input } from "@orz/ui/components/input";
import { Kbd } from "@orz/ui/components/kbd";
import { Label } from "@orz/ui/components/label";
import {
  LinkCard,
  LinkCardLabel,
  LinkCardTitle,
} from "@orz/ui/components/link-card";
import { LinkChip } from "@orz/ui/components/link-chip";
import { List, ListItem } from "@orz/ui/components/list";
import { Masthead } from "@orz/ui/components/masthead";
import { MatchedText } from "@orz/ui/components/matched-text";
import { Meter } from "@orz/ui/components/meter";
import {
  NavList,
  NavListCount,
  NavListItem,
  NavListLink,
} from "@orz/ui/components/nav-list";
import { NumberInput } from "@orz/ui/components/number-input";
import { Pane, PaneGroup } from "@orz/ui/components/pane";
import { PasswordInput } from "@orz/ui/components/password-input";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from "@orz/ui/components/popover";
import {
  PreviewCard,
  PreviewCardDescription,
  PreviewCardLabel,
  PreviewCardLink,
  PreviewCardPicture,
  PreviewCardTitle,
} from "@orz/ui/components/preview-card";
import { RadioGroup, RadioGroupItem } from "@orz/ui/components/radio-group";
import { SearchInput } from "@orz/ui/components/search-input";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { Separator } from "@orz/ui/components/separator";
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@orz/ui/components/sheet";
import { Skeleton } from "@orz/ui/components/skeleton";
import { Slider } from "@orz/ui/components/slider";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "@orz/ui/components/split-button";
import {
  StickyTitle,
  StickyTitleActions,
  StickyTitleText,
  StickyTitleTop,
} from "@orz/ui/components/sticky-title";
import { Switch } from "@orz/ui/components/switch";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@orz/ui/components/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";
import { TextLink } from "@orz/ui/components/text-link";
import { Textarea } from "@orz/ui/components/textarea";
import { Timestamp } from "@orz/ui/components/timestamp";
import { Toggle } from "@orz/ui/components/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@orz/ui/components/tooltip";
import { Tree, TreeCount, TreeItem, TreeLabel } from "@orz/ui/components/tree";
import { Window, WindowTitleBar } from "@orz/ui/components/window";
import { isPlainClick } from "@orz/ui/lib/link";
import type { TreeNode } from "@orz/ui/lib/tree-rows";
import {
  ArchiveIcon,
  ArrowRightIcon,
  CheckIcon,
  CircleDotIcon,
  CopyIcon,
  FileIcon,
  FileTextIcon,
  FolderIcon,
  FolderOpenIcon,
  GitMergeIcon,
  InboxIcon,
  MinusIcon,
  PencilIcon,
  RotateCcwIcon,
  SendIcon,
  StarIcon,
  TrashIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import type { Tile } from "./tile.tsx";

const P = "ui/Primitives";

function AvatarBody() {
  return (
    <div className="flex items-center gap-3">
      <Avatar size="lg">
        <AvatarFallback>AL</AvatarFallback>
        <AvatarBadge>
          <CheckIcon />
        </AvatarBadge>
      </Avatar>
      <AvatarGroup>
        {[
          ["BO", "bob"],
          ["NE", "newcomer"],
          ["CA", "carol"],
        ].map(([initials, name]) => (
          <Avatar key={initials} aria-label={name}>
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
        ))}
        <AvatarGroupCount>+4</AvatarGroupCount>
      </AvatarGroup>
    </div>
  );
}

function BadgeBody() {
  return (
    <div className="flex max-w-56 flex-wrap justify-center gap-1.5">
      <Badge>Ready</Badge>
      <Badge variant="secondary">Draft</Badge>
      <Badge variant="outline">v3</Badge>
      <Badge intent="success">Passed</Badge>
      <Badge intent="warning">Flaky</Badge>
      <Badge intent="danger">Failed</Badge>
      <Badge variant="marker" color="blue">
        docs
      </Badge>
      <Badge variant="marker" color="purple">
        design
      </Badge>
      <Badge variant="marker" color="red">
        bug
      </Badge>
    </div>
  );
}

function BannerBody() {
  const [current, setCurrent] = useState("Inbox");
  return (
    <div className="h-full overflow-y-auto">
      <Banner className="sticky top-0 z-10 flex h-11 items-center gap-2 px-3">
        <span className="font-semibold text-ui">Mail</span>
        <TabNav aria-label="Folders" className="min-w-0 flex-1">
          {MAIL_FOLDERS.map((folder) => (
            <TabNavLink
              key={folder}
              href={`#${folder.toLowerCase()}`}
              current={folder === current}
              onClick={(event) => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                setCurrent(folder);
              }}
            >
              {folder}
            </TabNavLink>
          ))}
        </TabNav>
      </Banner>
      <div className="grid gap-2 p-3 text-ui">
        {INBOX_THREADS.slice(0, 8).map((thread) => (
          <p key={thread.id}>{thread.subject}</p>
        ))}
      </div>
    </div>
  );
}

function BreadcrumbBody() {
  return (
    <Breadcrumb aria-label="File path">
      <BreadcrumbItem>
        <BreadcrumbLink href="#fetch-kit">fetch-kit</BreadcrumbLink>
        <BreadcrumbMenu label="Folders in fetch-kit">
          <BreadcrumbMenuLink href="#docs">docs</BreadcrumbMenuLink>
          <BreadcrumbMenuLink href="#src" current>
            src
          </BreadcrumbMenuLink>
          <BreadcrumbMenuLink href="#test">test</BreadcrumbMenuLink>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbLink href="#src">src</BreadcrumbLink>
        <BreadcrumbMenu label="Files in src">
          <BreadcrumbMenuLink href="#client.ts">client.ts</BreadcrumbMenuLink>
          <BreadcrumbMenuLink href="#retry.ts" current>
            retry.ts
          </BreadcrumbMenuLink>
          <BreadcrumbMenuLink href="#timeout.ts">timeout.ts</BreadcrumbMenuLink>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbPage>retry.ts</BreadcrumbPage>
      </BreadcrumbItem>
    </Breadcrumb>
  );
}

function ButtonBody() {
  return (
    <div className="flex max-w-60 flex-wrap justify-center gap-1.5">
      <Button size="sm">Merge</Button>
      <Button size="sm" variant="secondary">
        Review
      </Button>
      <Button size="sm" variant="outline">
        Cancel
      </Button>
      <Button size="sm" variant="ghost">
        Skip
      </Button>
      <Button size="sm" variant="destructive">
        Delete
      </Button>
      <Button size="sm" variant="link">
        Details
      </Button>
      <Button size="sm" variant="outline" intent="success">
        <CheckIcon data-icon="inline-start" />
        Approve
      </Button>
      <Button size="icon-sm" variant="outline" aria-label="Star">
        <StarIcon />
      </Button>
    </div>
  );
}

function CardBody() {
  return (
    <Card size="sm" className="w-full">
      <CardHeader>
        <CardTitle>Release notes</CardTitle>
        <CardAction>
          <Button variant="ghost" size="xs">
            Edit
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="text-muted-foreground">
        The theme store takes its key from the app.
      </CardContent>
    </Card>
  );
}

const JOBS = ["lint", "typecheck", "test"];

function CheckboxBody() {
  const [picked, setPicked] = useState(["lint"]);
  const all =
    picked.length === JOBS.length
      ? true
      : picked.length > 0
        ? "indeterminate"
        : false;
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <Checkbox
          id="gs-jobs"
          checked={all}
          onCheckedChange={(checked) => setPicked(checked === true ? JOBS : [])}
        />
        <Label htmlFor="gs-jobs">All jobs</Label>
      </div>
      {JOBS.map((job) => (
        <div key={job} className="flex items-center gap-2 pl-6">
          <Checkbox
            id={`gs-job-${job}`}
            checked={picked.includes(job)}
            onCheckedChange={(checked) =>
              setPicked((was) =>
                checked === true
                  ? [...was, job]
                  : was.filter((each) => each !== job),
              )
            }
          />
          <Label htmlFor={`gs-job-${job}`} className="font-mono">
            {job}
          </Label>
        </div>
      ))}
    </div>
  );
}

function CopyButtonBody() {
  return (
    <div className="flex items-center gap-1.5">
      <InlineCode>orz_pat_fallback</InlineCode>
      <CopyButton text="orz_pat_fallback" size="sm" />
      <CopyButton
        text="https://app.example/tasks/42"
        variant="outline"
        size="sm"
      >
        Copy link
      </CopyButton>
    </div>
  );
}

function DescriptionListBody() {
  return (
    <DescriptionList className="w-full">
      <DescriptionItem term="Shipped by">alice</DescriptionItem>
      <DescriptionItem term="Started">
        <Timestamp value="2026-01-15T09:30:00Z" />
      </DescriptionItem>
      <DescriptionItem term="Commit">
        <InlineCode>9f2c1e4</InlineCode>
      </DescriptionItem>
    </DescriptionList>
  );
}

function DialogBody() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Rename…</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename project</DialogTitle>
          <DialogDescription>
            The slug changes with the name; old links keep working.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="gs-dialog-name">Name</Label>
          <Input id="gs-dialog-name" defaultValue="field-notes" />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button>Save</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DropdownMenuBody() {
  const [wrap, setWrap] = useState(true);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline">Actions</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-52">
        <DropdownMenuItem>
          <PencilIcon /> Edit
          <DropdownMenuShortcut>E</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem>
          <CopyIcon /> Copy link
          <DropdownMenuShortcut>⌘C</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={wrap} onCheckedChange={setWrap}>
          Wrap lines
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive">
          <TrashIcon /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FieldBody() {
  return (
    <Field
      label="Email"
      description="Like name@example.com."
      className="w-full"
    >
      <Input defaultValue="alice@example.com" />
    </Field>
  );
}

function FileDropBody() {
  return (
    <FileDrop
      aria-label="Avatar"
      accept="image/*"
      onFile={(file) => toast(`Picked ${file.name}`)}
      className="flex items-center gap-3"
    >
      <Avatar size="lg">
        <AvatarFallback>AL</AvatarFallback>
      </Avatar>
      <FileDropTrigger>
        <UploadIcon />
        Upload…
      </FileDropTrigger>
    </FileDrop>
  );
}

function FrameBody() {
  return (
    <Frame inset className="w-full p-2.5 font-mono text-ui-sm">
      The quick brown fox jumps over the lazy dog. 0123456789
    </Frame>
  );
}

function GroupHeadingBody() {
  return (
    <div className="grid w-full gap-2">
      <GroupHeading asChild>
        <h3>Indent with</h3>
      </GroupHeading>
      <SegmentedControl aria-label="Indent with" defaultValue="spaces">
        <SegmentedControlItem value="spaces">Spaces</SegmentedControlItem>
        <SegmentedControlItem value="tabs">Tabs</SegmentedControlItem>
      </SegmentedControl>
    </div>
  );
}

function tags(text: string) {
  return text.split(/(#[\p{L}\p{N}_-]+)/u).map((piece, i) =>
    piece.startsWith("#") ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the pieces are positional
      <span key={i} className="text-primary-ink">
        {piece}
      </span>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: the pieces are positional
      <span key={i}>{piece}</span>
    ),
  );
}

function HighlightedInputBody() {
  const [value, setValue] = useState("Ship the #release after #review");
  return (
    <HighlightedInput
      aria-label="Note"
      value={value}
      onValueChange={setValue}
      render={tags}
      autoCapitalize="sentences"
      autoCorrect="on"
      spellCheck
      className="w-full"
    />
  );
}

function HoverCardBody() {
  return (
    <p className="text-ui">
      Assigned to{" "}
      <HoverCard>
        <HoverCardTrigger asChild>
          <TextLink href="#alice">@alice</TextLink>
        </HoverCardTrigger>
        <HoverCardContent>
          <div className="flex gap-3">
            <Avatar>
              <AvatarFallback>AL</AvatarFallback>
            </Avatar>
            <div className="grid gap-0.5">
              <span className="font-medium">alice</span>
              <span className="text-muted-foreground">
                Maintainer · 12 open tasks
              </span>
            </div>
          </div>
        </HoverCardContent>
      </HoverCard>
    </p>
  );
}

function InfoPopoverBody() {
  return (
    <div className="flex w-full items-center justify-between gap-3">
      <div className="flex items-center gap-1">
        <Label htmlFor="gs-format">Format on save</Label>
        <InfoPopover label="About format on save">
          Tidies indentation and trailing spaces each time a file is saved.
        </InfoPopover>
      </div>
      <Switch id="gs-format" defaultChecked />
    </div>
  );
}

function InlineCodeBody() {
  return (
    <p className="text-ui">
      Run <InlineCode>pnpm fmt</InlineCode>, then{" "}
      <InlineCode>pnpm lint</InlineCode>.
    </p>
  );
}

function InputBody() {
  return (
    <div className="grid w-full gap-2">
      <Input aria-label="Search" placeholder="Search…" />
      <Input aria-label="Email" aria-invalid defaultValue="alice@example" />
    </div>
  );
}

function KbdBody() {
  return (
    <div className="flex items-center gap-3 text-ui">
      <span className="inline-flex gap-1">
        <Kbd>⌘</Kbd>
        <Kbd>K</Kbd>
      </span>
      <span className="inline-flex gap-1">
        <Kbd>⇧</Kbd>
        <Kbd>E</Kbd>
      </span>
      <Kbd>/</Kbd>
      <Kbd>Esc</Kbd>
    </div>
  );
}

function LabelBody() {
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <Checkbox id="gs-label-on" defaultChecked />
        <Label htmlFor="gs-label-on">Email notifications</Label>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="gs-label-off" disabled className="peer" />
        <Label htmlFor="gs-label-off">Weekly summary</Label>
      </div>
    </div>
  );
}

function LinkCardBody() {
  return (
    <LinkCard href="#density" className="w-full items-end text-right">
      <LinkCardLabel>
        Next <ArrowRightIcon />
      </LinkCardLabel>
      <LinkCardTitle>Density</LinkCardTitle>
    </LinkCard>
  );
}

function PreviewCardBody() {
  return (
    <PreviewCard className="w-full max-w-64">
      <PreviewCardPicture>
        <img src={settingsUrl} alt="" width={720} height={460} />
      </PreviewCardPicture>
      <PreviewCardTitle>
        <PreviewCardLink href="#settings">Settings</PreviewCardLink>
      </PreviewCardTitle>
      <PreviewCardLabel>Proposed</PreviewCardLabel>
      <PreviewCardDescription>A section to a page</PreviewCardDescription>
    </PreviewCard>
  );
}

function LinkChipBody() {
  return (
    <p className="text-ui">
      See{" "}
      <LinkChip href="#release" icon={FileTextIcon}>
        Release guide
      </LinkChip>{" "}
      and{" "}
      <LinkChip href="#issue-7" icon={CircleDotIcon} boxed>
        Issue 7
      </LinkChip>
    </p>
  );
}

const FOLDERS = [
  { title: "Inbox", Icon: InboxIcon, count: 4 },
  { title: "Drafts", Icon: FileIcon, count: 0 },
  { title: "Sent", Icon: SendIcon, count: 0 },
  { title: "Archive", Icon: ArchiveIcon, count: 0 },
];

function ListBody() {
  const [picked, setPicked] = useState("Drafts");
  return (
    <List variant="listbox" className="w-full">
      <ul>
        {FOLDERS.map(({ title, Icon }) => (
          <li key={title}>
            <ListItem asChild selected={title === picked}>
              <button
                type="button"
                onClick={() => setPicked(title)}
                className="flex min-h-row w-full items-center gap-2 px-2.5 text-left touch:min-h-touch"
              >
                <Icon className="size-4" />
                {title}
              </button>
            </ListItem>
          </li>
        ))}
      </ul>
    </List>
  );
}

function NavListBody() {
  const [current, setCurrent] = useState("Inbox");
  return (
    <div className="w-full">
      <NavList aria-label="Folders">
        {FOLDERS.map(({ title, Icon, count }) => (
          <NavListItem key={title}>
            <NavListLink
              href={`#${title.toLowerCase()}`}
              current={title === current}
              onClick={(event) => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                setCurrent(title);
              }}
            >
              <Icon />
              {title}
              {count > 0 && <NavListCount>{count}</NavListCount>}
            </NavListLink>
          </NavListItem>
        ))}
      </NavList>
    </div>
  );
}

const MAIL_FOLDERS = ["Inbox", "Sent"];

function MastheadBody() {
  const [current, setCurrent] = useState("Inbox");
  return (
    <div className="h-full overflow-y-auto">
      <Masthead className="sticky top-0 z-10 flex h-11 items-center gap-2 px-3">
        <span className="font-semibold text-ui">Mail</span>
        <TabNav aria-label="Folders" className="min-w-0 flex-1">
          {MAIL_FOLDERS.map((folder) => (
            <TabNavLink
              key={folder}
              href={`#${folder.toLowerCase()}`}
              current={folder === current}
              onClick={(event) => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                setCurrent(folder);
              }}
            >
              {folder}
            </TabNavLink>
          ))}
        </TabNav>
        <Avatar>
          <AvatarFallback>AL</AvatarFallback>
        </Avatar>
      </Masthead>
      <div className="grid gap-2 p-3 text-ui">
        {INBOX_THREADS.slice(0, 8).map((thread) => (
          <p key={thread.id}>{thread.subject}</p>
        ))}
      </div>
    </div>
  );
}

function MatchedTextBody() {
  return (
    <div className="grid gap-1 text-ui">
      {["Crème brûlée", "Ice cream", "Sour cream"].map((name) => (
        <MatchedText key={name} text={name} query="cre" />
      ))}
    </div>
  );
}

function MeterBody() {
  return (
    <div className="grid w-full gap-1.5 text-ui">
      <span className="tabular-nums">14 of 20 seats</span>
      <Meter
        aria-label="Seats"
        aria-valuetext="14 of 20 seats"
        value={14}
        max={20}
      />
    </div>
  );
}

function NumberInputBody() {
  return (
    <div className="flex items-center gap-3">
      <Label htmlFor="gs-recent">Recent files</Label>
      <NumberInput
        id="gs-recent"
        defaultValue={8}
        min={0}
        max={30}
        className="w-28"
      />
    </div>
  );
}

function PaneBody() {
  return (
    <PaneGroup className="flex h-full min-h-28">
      <Pane variant="sidebar" edge="end" className="w-20 shrink-0 p-1">
        <NavList aria-label="Places" variant="rail">
          <NavListItem>
            <NavListLink href="#inbox" current>
              <InboxIcon />
              Inbox
            </NavListLink>
          </NavListItem>
          <NavListItem>
            <NavListLink href="#sent">
              <SendIcon />
              Sent
            </NavListLink>
          </NavListItem>
        </NavList>
      </Pane>
      <div className="flex min-w-0 flex-1 flex-col">
        <Pane
          variant="toolbar"
          edge="bottom"
          className="flex items-center gap-0.5 px-1 py-1"
        >
          <Button variant="ghost" size="icon-xs" aria-label="Archive">
            <ArchiveIcon />
          </Button>
          <Button variant="ghost" size="icon-xs" aria-label="Delete">
            <TrashIcon />
          </Button>
        </Pane>
        <Pane className="min-h-0 flex-1 p-2 text-ui-sm">
          Retry once is enough here.
        </Pane>
        <Pane
          variant="statusbar"
          edge="top"
          className="px-2 py-0.5 text-muted-foreground text-ui-sm"
        >
          4 unread
        </Pane>
      </div>
    </PaneGroup>
  );
}

function PasswordInputBody() {
  return (
    <div className="grid w-full gap-2">
      <Label htmlFor="gs-password">Password</Label>
      <PasswordInput
        id="gs-password"
        autoComplete="off"
        defaultValue="correct horse"
      />
    </div>
  );
}

function PopoverBody() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">Set width</Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Set width" className="grid gap-2 p-3">
        <Label htmlFor="gs-width">Width</Label>
        <Input id="gs-width" defaultValue="100%" />
        <PopoverClose asChild>
          <Button size="sm" className="justify-self-end">
            Done
          </Button>
        </PopoverClose>
      </PopoverContent>
    </Popover>
  );
}

function RadioGroupBody() {
  return (
    <RadioGroup aria-label="Density" defaultValue="comfortable">
      {(["Compact", "Comfortable", "Roomy"] as const).map((label) => (
        <div key={label} className="flex items-center gap-2">
          <RadioGroupItem
            value={label.toLowerCase()}
            id={`gs-density-${label}`}
          />
          <Label htmlFor={`gs-density-${label}`}>{label}</Label>
        </div>
      ))}
    </RadioGroup>
  );
}

function SearchInputBody() {
  return (
    <SearchInput
      aria-label="Search files"
      placeholder="Search files…"
      defaultValue="readme"
    />
  );
}

function SegmentedControlBody() {
  return (
    <div className="grid justify-items-center gap-2">
      <SegmentedControl aria-label="Typing" defaultValue="overwrite">
        <SegmentedControlItem value="overwrite">Overwrite</SegmentedControlItem>
        <SegmentedControlItem value="insert">Insert</SegmentedControlItem>
      </SegmentedControl>
      <SegmentedControl aria-label="Verdict" defaultValue="changes">
        <SegmentedControlItem value="approve" intent="success">
          <CheckIcon /> Approve
        </SegmentedControlItem>
        <SegmentedControlItem value="changes" intent="warning">
          <RotateCcwIcon /> Changes
        </SegmentedControlItem>
      </SegmentedControl>
    </div>
  );
}

function SelectBody() {
  return (
    <Select defaultValue="updated">
      <SelectTrigger aria-label="Sort by" className="w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="updated">Recently updated</SelectItem>
        <SelectItem value="created">Newest first</SelectItem>
        <SelectItem value="title">Title</SelectItem>
      </SelectContent>
    </Select>
  );
}

function SeparatorBody() {
  return (
    <div className="grid w-full text-ui">
      <span className="py-2">Wrap long lines</span>
      <Separator />
      <span className="py-2">Show line numbers</span>
      <Separator />
      <div className="flex h-8 items-center gap-2 text-muted-foreground">
        <span>Edited 2h ago</span>
        <Separator orientation="vertical" className="h-4" />
        <span>3 comments</span>
      </div>
    </div>
  );
}

function SheetBody_() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Edit profile</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Edit profile</SheetTitle>
          <SheetDescription className="sr-only">
            Your name as others see it
          </SheetDescription>
        </SheetHeader>
        <SheetBody className="grid gap-2">
          <Label htmlFor="gs-sheet-name">Name</Label>
          <Input id="gs-sheet-name" defaultValue="alice" />
        </SheetBody>
        <SheetFooter>
          <SheetClose asChild>
            <Button>Save</Button>
          </SheetClose>
          <SheetClose asChild>
            <Button variant="outline">Cancel</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function SkeletonBody() {
  return (
    <div className="flex w-full items-center gap-3">
      <Skeleton className="size-8 rounded-full" />
      <div className="grid flex-1 gap-2">
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3.5 w-1/2" />
      </div>
    </div>
  );
}

function SliderBody() {
  return (
    <div className="grid w-full gap-4 px-1">
      <Slider aria-label="Volume" defaultValue={[40]} />
      <Slider aria-label="Price range" defaultValue={[20, 75]} />
    </div>
  );
}

function SplitButtonBody() {
  return (
    <SplitButton>
      <SplitButtonAction onClick={() => toast("Merged")}>
        <GitMergeIcon />
        Merge
      </SplitButtonAction>
      <SplitButtonMenu triggerLabel="Merge options">
        <DropdownMenuItem>Squash and merge</DropdownMenuItem>
        <DropdownMenuItem>Rebase and merge</DropdownMenuItem>
      </SplitButtonMenu>
    </SplitButton>
  );
}

function SwitchBody() {
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <Switch id="gs-switch-on" defaultChecked />
        <Label htmlFor="gs-switch-on">Format on save</Label>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="gs-switch-off" />
        <Label htmlFor="gs-switch-off">Wrap lines</Label>
      </div>
    </div>
  );
}

/** The tile scrolls in its own box, so going back to the top scrolls that, not the sheet. */
function StickyTitleBody() {
  const box = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <div ref={box} className="h-full overflow-y-auto">
      <StickyTitle watch={heading} barClassName="px-3">
        <StickyTitleText>Inbox</StickyTitleText>
        <StickyTitleActions>
          <StickyTitleTop
            onClick={(event) => {
              event.preventDefault();
              box.current?.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </StickyTitleActions>
      </StickyTitle>
      <div className="grid gap-2 p-3 text-ui">
        <h3 ref={heading} className="font-semibold text-title">
          Inbox
        </h3>
        {INBOX_THREADS.slice(0, 8).map((thread) => (
          <p key={thread.id}>{thread.subject}</p>
        ))}
      </div>
    </div>
  );
}

const SECTIONS = ["Overview", "Files", "Checks"];

function TabNavBody() {
  const [current, setCurrent] = useState("Overview");
  return (
    <TabNav aria-label="Pull request" className="w-full">
      {SECTIONS.map((section) => (
        <TabNavLink
          key={section}
          href={`#${section.toLowerCase()}`}
          current={section === current}
          onClick={(event) => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            setCurrent(section);
          }}
        >
          {section}
        </TabNavLink>
      ))}
    </TabNav>
  );
}

const PACKAGES = [
  { name: "@orz/ui", status: "Ready", size: "31 kB" },
  { name: "@orz/ui-code", status: "Ready", size: "9 kB" },
  { name: "@orz/ui-hex", status: "Building", size: "6 kB" },
  { name: "@orz/ui-mail", status: "Ready", size: "2 kB" },
];

function TableBody_() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Package</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Size</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {PACKAGES.map((row, i) => (
          <TableRow
            key={row.name}
            data-state={i === 1 ? "selected" : undefined}
          >
            <TableCell className="font-mono">{row.name}</TableCell>
            <TableCell>
              <Badge variant={row.status === "Ready" ? "default" : "outline"}>
                {row.status}
              </Badge>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {row.size}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function TabsBody() {
  return (
    <Tabs defaultValue="overview" className="w-full">
      <TabsList>
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="activity">Activity</TabsTrigger>
        <TabsTrigger value="settings" disabled>
          Settings
        </TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="text-muted-foreground">
        3 open, 12 closed.
      </TabsContent>
      <TabsContent value="activity" className="text-muted-foreground">
        alice merged UI-382.
      </TabsContent>
    </Tabs>
  );
}

function TextLinkBody() {
  return (
    <p className="text-ui">
      Read <TextLink href="#overlays">Overlays</TextLink> and{" "}
      <TextLink href="#motion">Motion</TextLink> first.
    </p>
  );
}

function TextareaBody() {
  return (
    <Textarea
      aria-label="Comment"
      defaultValue={
        "Retrying once is enough here;\na second retry hides outages."
      }
      className="w-full"
    />
  );
}

const INSTANT = "2026-11-28T09:15:00Z";

function TimestampBody() {
  return (
    <div className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-ui">
      {(["relative", "datetime", "date", "time"] as const).map((format) => (
        <div key={format} className="contents">
          <span className="font-mono text-muted-foreground text-ui-sm">
            {format}
          </span>
          <Timestamp value={INSTANT} format={format} />
        </div>
      ))}
    </div>
  );
}

function ToasterBody() {
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      <Button
        variant="outline"
        size="sm"
        onClick={() =>
          toast("Archived 2 threads", {
            action: { label: "Undo", onClick: () => {} },
          })
        }
      >
        Archive
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => toast.success("Published")}
      >
        Publish
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => toast.error("Upload failed")}
      >
        Upload
      </Button>
    </div>
  );
}

function ToggleBody() {
  return (
    <fieldset aria-label="Tags" className="flex flex-wrap gap-1">
      <Toggle defaultPressed>#ci</Toggle>
      <Toggle>#design</Toggle>
      <Toggle defaultPressed>#fetch</Toggle>
      <Toggle disabled>#perf</Toggle>
    </fieldset>
  );
}

function TooltipBody() {
  return (
    <div className="flex gap-1">
      {(
        [
          ["Archive", ArchiveIcon],
          ["Star", StarIcon],
          ["Delete", TrashIcon],
        ] as const
      ).map(([label, Icon]) => (
        <Tooltip key={label}>
          <TooltipTrigger asChild>
            <Button variant="outline" size="icon" aria-label={label}>
              <Icon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

interface FileNode extends TreeNode<FileNode> {
  name: string;
}

const node = (path: string, children?: FileNode[]): FileNode => ({
  id: path,
  name: path.split("/").at(-1) ?? path,
  children,
});

const FILES: FileNode[] = [
  node("src", [
    node("src/components", [
      node("src/components/button.tsx"),
      node("src/components/dialog.tsx"),
      node("src/components/tree.tsx"),
    ]),
    node("src/lib", [node("src/lib/link.ts"), node("src/lib/utils.ts")]),
  ]),
  node("test", [node("test/tree.test.tsx")]),
  node("package.json"),
  node("README.md"),
];

function TreeBody() {
  return (
    <div className="h-full">
      <Tree
        aria-label="Files"
        items={FILES}
        current="src/components/button.tsx"
        defaultExpanded={["src", "src/components"]}
      >
        {(item, row) => (
          <TreeItem href={`#${item.id}`}>
            {!row.branch ? (
              <FileIcon />
            ) : row.expanded ? (
              <FolderOpenIcon />
            ) : (
              <FolderIcon />
            )}
            <TreeLabel>{item.name}</TreeLabel>
            {item.children && item.children.length > 0 && (
              <TreeCount>{item.children.length}</TreeCount>
            )}
          </TreeItem>
        )}
      </Tree>
    </div>
  );
}

function WindowBody() {
  return (
    <Window className="flex w-full max-w-64 flex-col overflow-hidden">
      <WindowTitleBar className="flex items-center gap-1 py-0.5 pr-0.5 pl-2">
        <span className="min-w-0 flex-1 truncate text-ui">New message</span>
        <Button variant="ghost" size="icon-xs" aria-label="Minimise">
          <MinusIcon />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label="Close">
          <XIcon />
        </Button>
      </WindowTitleBar>
      <Pane className="p-2 text-ui">Thanks for the review.</Pane>
    </Window>
  );
}

export const PRIMITIVES: Tile[] = [
  { title: `${P}/Avatar`, Body: AvatarBody },
  { title: `${P}/Badge`, Body: BadgeBody },
  { title: `${P}/Banner`, fit: "flush", Body: BannerBody },
  { title: `${P}/Breadcrumb`, Body: BreadcrumbBody },
  { title: `${P}/Button`, Body: ButtonBody },
  { title: `${P}/Card`, Body: CardBody },
  { title: `${P}/Checkbox`, Body: CheckboxBody },
  { title: `${P}/CopyButton`, Body: CopyButtonBody },
  { title: `${P}/DescriptionList`, Body: DescriptionListBody },
  { title: `${P}/Dialog`, Body: DialogBody },
  { title: `${P}/DropdownMenu`, Body: DropdownMenuBody },
  { title: `${P}/Field`, Body: FieldBody },
  { title: `${P}/FileDrop`, Body: FileDropBody },
  { title: `${P}/Frame`, Body: FrameBody },
  { title: `${P}/GroupHeading`, Body: GroupHeadingBody },
  {
    title: `${P}/HighlightedInput`,
    Body: HighlightedInputBody,
  },
  { title: `${P}/HoverCard`, Body: HoverCardBody },
  { title: `${P}/InfoPopover`, Body: InfoPopoverBody },
  { title: `${P}/InlineCode`, Body: InlineCodeBody },
  { title: `${P}/Input`, Body: InputBody },
  { title: `${P}/Kbd`, Body: KbdBody },
  { title: `${P}/Label`, Body: LabelBody },
  { title: `${P}/LinkCard`, Body: LinkCardBody },
  { title: `${P}/LinkChip`, Body: LinkChipBody },
  { title: `${P}/List`, fit: "flush", Body: ListBody },
  { title: `${P}/Masthead`, fit: "flush", Body: MastheadBody },
  { title: `${P}/MatchedText`, Body: MatchedTextBody },
  { title: `${P}/Meter`, Body: MeterBody },
  { title: `${P}/NavList`, fit: "flush", Body: NavListBody },
  { title: `${P}/NumberInput`, Body: NumberInputBody },
  { title: `${P}/Pane`, fit: "flush", Body: PaneBody },
  { title: `${P}/PasswordInput`, Body: PasswordInputBody },
  { title: `${P}/Popover`, Body: PopoverBody },
  { title: `${P}/PreviewCard`, Body: PreviewCardBody },
  { title: `${P}/RadioGroup`, Body: RadioGroupBody },
  { title: `${P}/SearchInput`, Body: SearchInputBody },
  {
    title: `${P}/SegmentedControl`,
    Body: SegmentedControlBody,
  },
  { title: `${P}/Select`, Body: SelectBody },
  { title: `${P}/Separator`, Body: SeparatorBody },
  { title: `${P}/Sheet`, Body: SheetBody_ },
  { title: `${P}/Skeleton`, Body: SkeletonBody },
  { title: `${P}/Slider`, Body: SliderBody },
  { title: `${P}/SplitButton`, Body: SplitButtonBody },
  { title: `${P}/StickyTitle`, fit: "flush", Body: StickyTitleBody },
  { title: `${P}/Switch`, Body: SwitchBody },
  { title: `${P}/TabNav`, Body: TabNavBody },
  {
    title: `${P}/Table`,
    span: "wide",
    fit: "flush",
    Body: TableBody_,
  },
  { title: `${P}/Tabs`, Body: TabsBody },
  { title: `${P}/TextLink`, Body: TextLinkBody },
  { title: `${P}/Textarea`, Body: TextareaBody },
  {
    title: `${P}/Timestamp`,
    client: true,
    Body: TimestampBody,
  },
  { title: `${P}/Toaster`, Body: ToasterBody },
  { title: `${P}/Toggle`, Body: ToggleBody },
  { title: `${P}/Tooltip`, Body: TooltipBody },
  {
    title: `${P}/Tree`,
    span: "tall",
    fit: "flush",
    Body: TreeBody,
  },
  { title: `${P}/Window`, Body: WindowBody },
];
