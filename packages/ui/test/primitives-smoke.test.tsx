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
import { drawn, partCascaded } from "./part-css.ts";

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
      </ModuleGrid>,
    );
    const grid = container.querySelector('[data-slot="module-grid"]');
    expect(grid?.querySelectorAll('[data-slot="card"]')).toHaveLength(2);
    const classes = grid?.className.split(" ") ?? [];
    expect(classes).toContain("gap-px");
    expect(classes.some((c) => /^p-/.test(c))).toBe(false);
    expect(classes).toEqual(
      expect.arrayContaining([
        "[&>[data-slot=card]]:shadow-seam",
        "[&>[data-slot=card]:not([data-intent])]:border-0",
      ]),
    );
  });

  it("tiles link cards and a contact sheet's frames as it tiles cards", () => {
    const { container } = render(<ModuleGrid />);
    const classes =
      container.querySelector('[data-slot="module-grid"]')?.className ?? "";
    expect(classes).toContain(
      "[&>[data-slot=link-card][data-variant=card]]:shadow-seam",
    );
    expect(classes).toContain("[&>[data-slot=frame]]:shadow-seam");
    // A stack inside another draws no seam of its own round its empty room.
    expect(classes).not.toContain("[&>[data-slot=module-grid]]");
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
    expect(main?.dataset.slot).toBe("module-grid");
    expect(main?.className).toContain("gap-px");
  });

  it("gives way to the caller's gap", () => {
    const { container } = render(
      <ModuleGrid className="gap-0">
        <Card>One</Card>
      </ModuleGrid>,
    );
    const classes = container
      .querySelector('[data-slot="module-grid"]')
      ?.className.split(" ");
    expect(classes).toContain("gap-0");
    expect(classes).not.toContain("gap-px");
  });

  it("leaves a card on its own its hairline, square and flat", () => {
    const { container } = render(<Card>One</Card>);
    const classes =
      container.querySelector('[data-slot="card"]')?.className.split(" ") ?? [];
    expect(classes).toContain("border");
    expect(classes).toContain("rounded-surface");
    expect(classes.some((c) => c.startsWith("shadow-"))).toBe(false);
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
    const classesOf = (slot: string) =>
      container.querySelector(`[data-slot="${slot}"]`)?.className.split(" ") ??
      [];
    expect(classesOf("link-card-label")).toContain("text-prose-xs");
    expect(classesOf("link-card-description")).toContain("text-prose-sm");
    expect(classesOf("link-card-description")).toContain(
      "text-muted-foreground",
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
    const [card, tile] = [
      ...container.querySelectorAll('[data-slot="link-card"]'),
    ].map((el) => el.className.split(" "));
    expect(card).toEqual(expect.arrayContaining(["border", "bg-card"]));
    expect(card.some((c) => /(^|:)shadow-/.test(c))).toBe(false);
    expect(card.some((c) => c.includes("translate"))).toBe(false);
    expect(tile).toContain("bg-muted");
    expect(tile).not.toContain("border");
  });

  it("sets an app's UI text at size sm, and marks the one open beside it as a nav marks the current place", () => {
    const { container } = render(
      <LinkCard href="#task" variant="tile" size="sm" aria-current="true">
        <LinkCardTitle>Task</LinkCardTitle>
      </LinkCard>,
    );
    const link = container.querySelector('[data-slot="link-card"]');
    const classes = link?.className.split(" ") ?? [];
    expect(classes).toContain("text-ui");
    expect(classes).not.toContain("text-prose");
    expect(classes).toEqual(
      expect.arrayContaining([
        "aria-[current=true]:bg-tint",
        "aria-[current=true]:state-cue",
      ]),
    );
  });
});
