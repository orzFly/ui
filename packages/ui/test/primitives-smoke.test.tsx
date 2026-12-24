import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "../src/components/avatar.tsx";
import { Badge } from "../src/components/badge.tsx";
import { Button } from "../src/components/button.tsx";
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  ModuleGrid,
} from "../src/components/card.tsx";
import { Checkbox } from "../src/components/checkbox.tsx";
import { ConfirmDialog } from "../src/components/confirm-dialog.tsx";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../src/components/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { Frame } from "../src/components/frame.tsx";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../src/components/hover-card.tsx";
import { Input } from "../src/components/input.tsx";
import { Label } from "../src/components/label.tsx";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardLabel,
  LinkCardTitle,
} from "../src/components/link-card.tsx";
import {
  NavList,
  NavListCount,
  NavListGroup,
  NavListGroupContent,
  NavListGroupRow,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
} from "../src/components/nav-list.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { Separator } from "../src/components/separator.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "../src/components/sheet.tsx";
import { Skeleton } from "../src/components/skeleton.tsx";
import { Slider } from "../src/components/slider.tsx";
import { Toaster } from "../src/components/sonner.tsx";
import { Switch } from "../src/components/switch.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "../src/components/table.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import { Textarea } from "../src/components/textarea.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/tooltip.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

/** One tree per file in src/components/, each carrying a `data-slot` to find. */
const CASES: [file: string, slot: string, tree: ReactElement][] = [
  [
    "avatar",
    "avatar-group-count",
    <AvatarGroup key="a">
      <Avatar>
        <AvatarImage src="" alt="" />
        <AvatarFallback>AB</AvatarFallback>
        <AvatarBadge />
      </Avatar>
      <AvatarGroupCount>+3</AvatarGroupCount>
    </AvatarGroup>,
  ],
  ["badge", "badge", <Badge key="a">New</Badge>],
  ["button", "button", <Button key="a">Go</Button>],
  [
    "card",
    "card-footer",
    <Card key="a">
      <CardHeader>
        <CardTitle>Title</CardTitle>
        <CardAction>Action</CardAction>
      </CardHeader>
      <CardContent>Body</CardContent>
      <CardFooter>Footer</CardFooter>
    </Card>,
  ],
  [
    "checkbox",
    "checkbox-indicator",
    <Checkbox key="a" defaultChecked aria-label="Pick" />,
  ],
  [
    "confirm-dialog",
    "dialog-content",
    <ConfirmDialog
      key="a"
      open
      onOpenChange={() => {}}
      title="Delete?"
      description="This cannot be undone."
      destructive
      onConfirm={() => {}}
    />,
  ],
  [
    "dialog",
    "dialog-footer",
    <Dialog key="a" open>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Description</DialogDescription>
        </DialogHeader>
        <DialogBody>Body</DialogBody>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>,
  ],
  [
    "dropdown-menu",
    "dropdown-menu-sub-trigger",
    <DropdownMenu key="a" open>
      <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>Label</DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuItem>
            Item <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuCheckboxItem checked>Check</DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value="a">
          <DropdownMenuRadioItem value="a">A</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>,
  ],
  [
    "hover-card",
    "hover-card-content",
    <HoverCard key="a" open>
      <HoverCardTrigger>Hover</HoverCardTrigger>
      <HoverCardContent>Card</HoverCardContent>
    </HoverCard>,
  ],
  ["input", "input", <Input key="a" />],
  ["label", "label", <Label key="a">Name</Label>],
  [
    "popover",
    "popover-content",
    <Popover key="a" open>
      <PopoverTrigger>Open</PopoverTrigger>
      <PopoverContent>Body</PopoverContent>
    </Popover>,
  ],
  [
    "radio-group",
    "radio-group-indicator",
    <RadioGroup key="a" defaultValue="b" aria-label="Pick">
      <RadioGroupItem value="a" aria-label="A" />
      <RadioGroupItem value="b" aria-label="B" />
    </RadioGroup>,
  ],
  [
    "select",
    "select-trigger",
    <Select key="a">
      <SelectTrigger>
        <SelectValue placeholder="Pick" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="a">A</SelectItem>
      </SelectContent>
    </Select>,
  ],
  ["separator", "separator", <Separator key="a" />],
  [
    "sheet",
    "sheet-footer",
    <Sheet key="a" open>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Title</SheetTitle>
          <SheetDescription>Description</SheetDescription>
        </SheetHeader>
        <SheetBody>Body</SheetBody>
        <SheetFooter>Footer</SheetFooter>
      </SheetContent>
    </Sheet>,
  ],
  ["skeleton", "skeleton", <Skeleton key="a" />],
  [
    "slider",
    "slider-thumb",
    <Slider key="a" defaultValue={[40]} aria-label="Volume" />,
  ],
  ["switch", "switch-thumb", <Switch key="a" />],
  [
    "table",
    "table-caption",
    <Table key="a">
      <TableCaption>Caption</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Head</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Cell</TableCell>
        </TableRow>
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Foot</TableCell>
        </TableRow>
      </TableFooter>
    </Table>,
  ],
  [
    "nav-list",
    "nav-list-count",
    <NavList key="a">
      <NavListItem>
        <NavListHeading>Folders</NavListHeading>
        <NavList>
          <NavListItem>
            <NavListLink href="#inbox" current>
              Inbox <NavListCount>8</NavListCount>
            </NavListLink>
          </NavListItem>
        </NavList>
      </NavListItem>
    </NavList>,
  ],
  [
    "nav-list",
    "nav-list-group-toggle",
    <NavList key="a">
      <NavListItem>
        <NavListGroup>
          <NavListGroupRow>
            <NavListLink href="#project">Project</NavListLink>
            <NavListGroupToggle />
          </NavListGroupRow>
          <NavListGroupContent>
            <NavList>
              <NavListItem>
                <NavListLink href="#issues" depth={1} current>
                  Issues
                </NavListLink>
              </NavListItem>
            </NavList>
          </NavListGroupContent>
        </NavListGroup>
      </NavListItem>
      <NavListItem>
        <NavListGroup defaultOpen>
          <NavListHeading asChild>
            <h2>
              <NavListGroupToggle>Labels</NavListGroupToggle>
            </h2>
          </NavListHeading>
          <NavListGroupContent>
            <NavList>
              <NavListItem>
                <NavListLink href="#work">Work</NavListLink>
              </NavListItem>
            </NavList>
          </NavListGroupContent>
        </NavListGroup>
      </NavListItem>
    </NavList>,
  ],
  [
    "tab-nav",
    "tab-nav-link",
    <TabNav key="a" aria-label="Sections">
      <TabNavLink href="#a" current>
        A
      </TabNavLink>
    </TabNav>,
  ],
  [
    "tabs",
    "tabs-content",
    <Tabs key="a" defaultValue="a">
      <TabsList>
        <TabsTrigger value="a">A</TabsTrigger>
      </TabsList>
      <TabsContent value="a">Panel</TabsContent>
    </Tabs>,
  ],
  ["textarea", "textarea", <Textarea key="a" />],
  [
    "tooltip",
    "tooltip-content",
    <TooltipProvider key="a">
      <Tooltip open>
        <TooltipTrigger>Hint</TooltipTrigger>
        <TooltipContent>Tip</TooltipContent>
      </Tooltip>
    </TooltipProvider>,
  ],
];

describe("every primitive renders", () => {
  it.each(CASES)("%s", (_file, slot, tree) => {
    render(tree);
    expect(document.querySelector(`[data-slot="${slot}"]`)).not.toBeNull();
  });

  it("sheet is a dialog named by its title", () => {
    render(
      <Sheet open>
        <SheetContent>
          <SheetTitle>Edit theme</SheetTitle>
          <SheetDescription>Description</SheetDescription>
        </SheetContent>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Edit theme" })).toBeTruthy();
    const overlay = document.querySelector('[data-slot="sheet-overlay"]');
    if (overlay === null) throw new Error("no overlay");
    expect(readPart(overlay, "sheet-overlay")).toEqual({ overlay: "dim" });
    expect(partCascaded(overlay, "background-color")).toBe(
      drawn("sheet-overlay", "bg-scrim", "background-color"),
    );
  });

  it("sheet with a clear overlay paints no background", () => {
    render(
      <Sheet open>
        <SheetContent overlay="clear">
          <SheetTitle>Edit theme</SheetTitle>
          <SheetDescription>Description</SheetDescription>
        </SheetContent>
      </Sheet>,
    );
    const overlay = document.querySelector('[data-slot="sheet-overlay"]');
    if (overlay === null) throw new Error("no overlay");
    expect(readPart(overlay, "sheet-overlay")).toEqual({ overlay: "clear" });
    expect(partCascaded(overlay, "background-color")).toBeUndefined();
    expect(partCascaded(overlay, "backdrop-filter")).toBeUndefined();
  });

  it("slider is a slider carrying its value", () => {
    render(<Slider value={[30]} max={120} aria-label="Seek" />);
    const thumb = screen.getByRole("slider", { name: "Seek" });
    expect(thumb.getAttribute("aria-valuenow")).toBe("30");
    expect(thumb.getAttribute("aria-valuemax")).toBe("120");
  });

  it("slider names each of several thumbs after itself and its end", () => {
    render(<Slider defaultValue={[20, 80]} aria-label="Price" />);
    expect(
      screen
        .getByRole("slider", { name: "Price minimum" })
        .getAttribute("aria-valuenow"),
    ).toBe("20");
    expect(
      screen
        .getByRole("slider", { name: "Price maximum" })
        .getAttribute("aria-valuenow"),
    ).toBe("80");
  });

  it("slider names each of several thumbs after the label it is labelled by", () => {
    render(
      <>
        <span id="slider-price">Price</span>
        <Slider defaultValue={[10, 20, 30]} aria-labelledby="slider-price" />
      </>,
    );
    for (const name of ["Price 1 of 3", "Price 2 of 3", "Price 3 of 3"]) {
      expect(screen.getByRole("slider", { name })).toBeTruthy();
    }
  });

  it("slider speaks a thumb's value through valueText, and follows it uncontrolled", () => {
    render(
      <Slider
        defaultValue={[40]}
        aria-label="Volume"
        valueText={(value) => `${value}%`}
      />,
    );
    const thumb = screen.getByRole("slider", { name: "Volume" });
    expect(thumb.getAttribute("aria-valuetext")).toBe("40%");
    fireEvent.keyDown(thumb, { key: "ArrowRight" });
    expect(thumb.getAttribute("aria-valuetext")).toBe("41%");
  });

  it("slider draws trackChildren inside its track, before the range", () => {
    render(
      <Slider
        value={[30]}
        aria-label="Seek"
        trackChildren={<span data-testid="buffered" />}
      />,
    );
    const track = document.querySelector('[data-slot="slider-track"]');
    const buffered = screen.getByTestId("buffered");
    expect(buffered.parentElement).toBe(track);
    expect(buffered.nextElementSibling?.getAttribute("data-slot")).toBe(
      "slider-range",
    );
  });

  it("checkbox is a checkbox that reports a mixed state", () => {
    render(<Checkbox checked="indeterminate" aria-label="All ports" />);
    const box = screen.getByRole("checkbox", { name: "All ports" });
    expect(box.getAttribute("aria-checked")).toBe("mixed");
  });

  it("radio group checks exactly one item", () => {
    render(
      <RadioGroup defaultValue="b" aria-label="Density">
        <RadioGroupItem value="a" aria-label="Compact" />
        <RadioGroupItem value="b" aria-label="Comfortable" />
      </RadioGroup>,
    );
    expect(screen.getByRole("radiogroup", { name: "Density" })).toBeTruthy();
    const compact = screen.getByRole("radio", { name: "Compact" });
    const comfortable = screen.getByRole("radio", { name: "Comfortable" });
    expect(comfortable.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(compact);
    expect(compact.getAttribute("aria-checked")).toBe("true");
    expect(comfortable.getAttribute("aria-checked")).toBe("false");
  });

  it("select and tooltip portal into a given container", () => {
    const host = document.createElement("div");
    document.body.append(host);
    render(
      <>
        <Select open defaultValue="a">
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent container={host}>
            <SelectItem value="a">A</SelectItem>
          </SelectContent>
        </Select>
        <TooltipProvider>
          <Tooltip open>
            <TooltipTrigger>Hint</TooltipTrigger>
            <TooltipContent container={host}>Tip</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </>,
    );
    expect(host.querySelector('[data-slot="select-content"]')).not.toBeNull();
    expect(host.querySelector('[data-slot="tooltip-content"]')).not.toBeNull();
    host.remove();
  });

  it("sonner", () => {
    render(<Toaster />);
    expect(screen.getByRole("region")).toBeTruthy();
  });
});

describe("ModuleGrid", () => {
  it("tiles its cards on seams, with no gap round them", () => {
    const { container } = render(
      <ModuleGrid>
        <Card>One</Card>
        <Card>Two</Card>
        <Card intent="danger">Three</Card>
      </ModuleGrid>,
    );
    const grid = container.querySelector('[data-slot="module-grid"]');
    if (grid === null) throw new Error("no grid");
    const cards = [...grid.querySelectorAll('[data-slot="card"]')];
    expect(cards).toHaveLength(3);
    expect(partCascaded(grid, "gap")).toBe(
      drawn("module-grid", "gap-px", "gap"),
    );
    for (const side of ["top", "right", "bottom", "left"])
      expect(partCascaded(grid, `padding-${side}`), side).toBeUndefined();
    for (const card of cards)
      expect(partCascaded(card, "--tw-shadow")).toBe(
        drawn("card", "shadow-seam", "--tw-shadow"),
      );
    const [one, two, danger] = cards as [Element, Element, Element];
    for (const card of [one, two])
      expect(partCascaded(card, "border-width")).toBe(
        drawn("card", "border-0", "border-width"),
      );
    // In a status colour it keeps its own edge inside the seam.
    expect(partCascaded(danger, "border-width")).toBe(
      drawn("card", "border", "border-width"),
    );
  });

  it("tiles link cards and a contact sheet's frames as it tiles cards", () => {
    const { container } = render(
      <ModuleGrid>
        <LinkCard href="#card">Card</LinkCard>
        <LinkCard href="#tile" variant="tile">
          Tile
        </LinkCard>
        <Frame data-testid="frame">Sheet</Frame>
        <Frame inset data-testid="inset">
          Sample
        </Frame>
        <Frame inset intent="warning" data-testid="warning">
          Sample
        </Frame>
        <ModuleGrid data-testid="stack">
          <Card>Inner</Card>
        </ModuleGrid>
      </ModuleGrid>,
    );
    const [card, tile] = container.querySelectorAll('[data-slot="link-card"]');
    if (!card || !tile) throw new Error("no link cards");
    const seam = drawn("card", "shadow-seam", "--tw-shadow");
    expect(partCascaded(card, "--tw-shadow")).toBe(seam);
    expect(partCascaded(card, "border-width")).toBe(
      drawn("link-card", "border-0", "border-width"),
    );
    // A tile has no edge to lose, and draws no seam.
    expect(partCascaded(tile, "--tw-shadow")).toBeUndefined();
    for (const id of ["frame", "inset", "warning"]) {
      const frame = screen.getByTestId(id);
      expect(partCascaded(frame, "--tw-shadow"), id).toBe(seam);
      expect(partCascaded(frame, "border-radius"), id).toBe(
        drawn("frame", "rounded-none", "border-radius"),
      );
    }
    expect(partCascaded(screen.getByTestId("inset"), "border-width")).toBe(
      drawn("frame", "border-0", "border-width"),
    );
    expect(partCascaded(screen.getByTestId("warning"), "border-width")).toBe(
      drawn("frame", "border-(length:--orz-spacing-lip)", "border-width"),
    );
    // A stack inside another draws no seam of its own round its empty room.
    const stack = screen.getByTestId("stack");
    expect(partCascaded(stack, "--tw-shadow")).toBeUndefined();
    expect(partCascaded(stack, "box-shadow")).toBeUndefined();
  });

  it("with asChild is the caller's element", () => {
    const { container } = render(
      <ModuleGrid asChild>
        <main>
          <Card>One</Card>
        </main>
      </ModuleGrid>,
    );
    const main = container.querySelector("main");
    if (main === null) throw new Error("no main");
    expect(main.dataset.slot).toBe("module-grid");
    expect(readPart(main, "module-grid")).toEqual({});
    expect(partCascaded(main, "gap")).toBe(
      drawn("module-grid", "gap-px", "gap"),
    );
  });

  it("gives way to the caller's gap", () => {
    const { container } = render(
      <ModuleGrid className="gap-0">
        <Card>One</Card>
      </ModuleGrid>,
    );
    const grid = container.querySelector('[data-slot="module-grid"]');
    if (grid === null) throw new Error("no grid");
    expect(partDeclaration(grid, "gap")?.layer).toBe("utilities");
    expect(partCascaded(grid, "gap")).toBe(
      drawn("module-grid", "gap-0", "gap"),
    );
    expect(partCascaded(grid, "gap")).not.toBe(
      drawn("module-grid", "gap-px", "gap"),
    );
  });

  it("leaves a card on its own its hairline, square and flat", () => {
    const { container } = render(<Card>One</Card>);
    const card = container.querySelector('[data-slot="card"]');
    if (card === null) throw new Error("no card");
    expect(partCascaded(card, "border-width")).toBe(
      drawn("card", "border", "border-width"),
    );
    expect(partCascaded(card, "border-radius")).toBe(
      drawn("card", "rounded-surface", "border-radius"),
    );
    expect(partCascaded(card, "--tw-shadow")).toBeUndefined();
    expect(partCascaded(card, "box-shadow")).toBeUndefined();
  });
});

describe("LinkCard", () => {
  it("keeps its label's and description's text size beside their colour", () => {
    const { container } = render(
      <LinkCard href="#next">
        <LinkCardLabel>Next</LinkCardLabel>
        <LinkCardTitle>Forms</LinkCardTitle>
        <LinkCardDescription>Fields and their labels</LinkCardDescription>
      </LinkCard>,
    );
    const part = (slot: string) => {
      const el = container.querySelector(`[data-slot="${slot}"]`);
      if (el === null) throw new Error(`no ${slot}`);
      return el;
    };
    expect(partCascaded(part("link-card-label"), "font-size")).toBe(
      drawn("link-card-label", "text-prose-xs", "font-size"),
    );
    expect(partCascaded(part("link-card-description"), "font-size")).toBe(
      drawn("link-card-description", "text-prose-sm", "font-size"),
    );
    expect(partCascaded(part("link-card-description"), "color")).toBe(
      drawn("link-card-description", "text-muted-foreground", "color"),
    );
    // At the default size a card's description takes the prose's looser line.
    expect(partCascaded(part("link-card-description"), "line-height")).toBe(
      "var(--orz-leading-prose-sm)",
    );
  });

  it("draws a card on the ground flat in its own edge, and a tile inside a surface with none", () => {
    const { container } = render(
      <>
        <LinkCard href="#card">Card</LinkCard>
        <LinkCard href="#tile" variant="tile">
          Tile
        </LinkCard>
      </>,
    );
    const [card, tile] = container.querySelectorAll('[data-slot="link-card"]');
    if (!card || !tile) throw new Error("no link cards");
    expect(readPart(card, "link-card")).toEqual({
      variant: "card",
      size: "default",
    });
    expect(partCascaded(card, "border-width")).toBe(
      drawn("link-card", "border", "border-width"),
    );
    expect(partCascaded(card, "background-color")).toBe(
      drawn("link-card", "bg-card", "background-color"),
    );
    for (const property of ["--tw-shadow", "box-shadow", "translate"])
      expect(partCascaded(card, property), property).toBeUndefined();
    expect(partCascaded(tile, "background-color")).toBe(
      drawn("link-card", "bg-muted", "background-color"),
    );
    expect(partCascaded(tile, "border-width")).toBeUndefined();
  });

  it("sets an app's UI text at size sm, and marks the one open beside it as a nav marks the current place", () => {
    const { container } = render(
      <LinkCard href="#task" variant="tile" size="sm" aria-current="true">
        <LinkCardTitle>Task</LinkCardTitle>
      </LinkCard>,
    );
    const link = container.querySelector('[data-slot="link-card"]');
    if (link === null) throw new Error("no link card");
    expect(readPart(link, "link-card")).toEqual({
      variant: "tile",
      size: "sm",
    });
    expect(partCascaded(link, "font-size")).toBe(
      drawn("link-card", "text-ui", "font-size"),
    );
    expect(partCascaded(link, "font-size")).not.toBe(
      drawn("link-card", "text-prose", "font-size"),
    );
    // A small tile's padding and least height over the variant's.
    expect(partCascaded(link, "padding-left")).toBe(
      drawn("link-card", "px-3", "padding-left"),
    );
    expect(partCascaded(link, "min-height")).toBe(
      drawn("link-card", "min-h-0", "min-height"),
    );
    for (const looks of [{}, { hover: true }])
      expect(partCascaded(link, "background-color", looks)).toBe(
        drawn("link-card", "bg-tint", "background-color"),
      );
    expect(partCascaded(link, "background-image")).toBe(
      drawn("link-card", "state-cue", "background-image"),
    );
  });
});
