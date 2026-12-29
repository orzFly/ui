import { Button } from "@orz/ui/components/button";
import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
import {
  NavList,
  NavListCount,
  NavListGroup,
  NavListGroupContent,
  NavListGroupRow,
  NavListGroupToggle,
  NavListItem,
  NavListLink,
} from "@orz/ui/components/nav-list";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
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
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@orz/ui/components/tabs";
import { PortalContainerContext } from "@orz/ui/lib/portal-container";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  BellOffIcon,
  CheckIcon,
  GitBranchIcon,
  InboxIcon,
  PanelBottomIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PanelTopIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { expect, fn, screen } from "storybook/test";

const SIDES = ["top", "right", "bottom", "left"] as const;

const LONG_NAME = `feature/${"retry_the_upload_".repeat(6)}once`;

const meta = {
  title: "ui/Primitives/Sheet",
  component: Sheet,
  parameters: { guidelines: "/guidelines/patterns/overlays/" },
  args: { onOpenChange: fn() },
  render: (args) => (
    <Sheet {...args}>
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
          <Label htmlFor="sheet-name">Name</Label>
          <Input id="sheet-name" defaultValue="alice" />
        </SheetBody>
        <SheetFooter>
          <Button>Save</Button>
          <SheetClose asChild>
            <Button variant="outline">Cancel</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
} satisfies Meta<typeof Sheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const ClearOverlay: Story = {
  render: (args) => (
    <Sheet {...args}>
      <SheetTrigger asChild>
        <Button variant="outline">Open side panel</Button>
      </SheetTrigger>
      <SheetContent overlay="clear">
        <SheetHeader>
          <SheetTitle>Side panel</SheetTitle>
          <SheetDescription>
            The page stays undimmed behind it; a click outside still closes the
            sheet.
          </SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
};

export const Sides: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      {SIDES.map((side) => (
        <Sheet {...args} key={side}>
          <SheetTrigger asChild>
            <Button variant="outline">{side}</Button>
          </SheetTrigger>
          <SheetContent side={side}>
            <SheetHeader>
              <SheetTitle>Slides in from the {side}</SheetTitle>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      ))}
    </div>
  ),
};

export const ScrollingBody: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      {SIDES.map((side) => (
        <Sheet {...args} key={side}>
          <SheetTrigger asChild>
            <Button variant="outline">{side}</Button>
          </SheetTrigger>
          <SheetContent side={side}>
            <SheetHeader>
              <SheetTitle>Changelog</SheetTitle>
              <SheetDescription>
                The body scrolls; the title and the footer stay.
              </SheetDescription>
            </SheetHeader>
            <SheetBody>
              {Array.from({ length: 40 }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static filler rows
                <p key={i}>Entry {i + 1}</p>
              ))}
            </SheetBody>
            <SheetFooter>
              <SheetClose asChild>
                <Button variant="outline">Close</Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ))}
    </div>
  ),
};

/**
 * Every side, each sheet in a box of its own that holds it and its overlay: the left and right
 * sheets dim what is behind them, the top and bottom ones leave it clear.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false } } },
  render: function Render(args) {
    const [top, setTop] = useState<HTMLDivElement | null>(null);
    const [right, setRight] = useState<HTMLDivElement | null>(null);
    const [bottom, setBottom] = useState<HTMLDivElement | null>(null);
    const [left, setLeft] = useState<HTMLDivElement | null>(null);
    const sheets = [
      [top, setTop, "top", "clear", "Top sheet", PanelTopIcon],
      [right, setRight, "right", "dim", "Right sheet", PanelRightIcon],
      [bottom, setBottom, "bottom", "clear", "Bottom sheet", PanelBottomIcon],
      [left, setLeft, "left", "dim", "Left sheet", PanelLeftIcon],
    ] as const;
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {sheets.map(([box, setBox, side, overlay, title, Icon]) => (
          <div key={side} ref={setBox} className="h-[23rem] [contain:layout]">
            {box !== null && (
              <PortalContainerContext value={box}>
                <Sheet {...args}>
                  <SheetContent side={side} overlay={overlay}>
                    <SheetHeader>
                      <SheetTitle icon={<Icon />}>{title}</SheetTitle>
                      <SheetDescription>
                        From the {side} edge, over a {overlay} overlay
                      </SheetDescription>
                    </SheetHeader>
                    <SheetBody>
                      <p>Entry 1 of the {side} sheet</p>
                      <p>Entry 2 of the {side} sheet</p>
                      <p>Entry 3 of the {side} sheet</p>
                    </SheetBody>
                    <SheetFooter>
                      <SheetClose asChild>
                        <Button variant="outline">Done with {side}</Button>
                      </SheetClose>
                    </SheetFooter>
                  </SheetContent>
                </Sheet>
              </PortalContainerContext>
            )}
          </div>
        ))}
      </div>
    );
  },
};

/**
 * What marks the current one of several places, on a sheet's ground: on dark it is lighter than a
 * card, and each has to stand up from it all the same.
 */
export const CurrentPlaces: Story = {
  tags: ["edge", "!autodocs"],
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <Sheet {...args}>
      <SheetContent side="left">
        <SheetHeader>
          <SheetTitle>Places</SheetTitle>
        </SheetHeader>
        <SheetBody className="grid content-start gap-4">
          <NavList className="-mx-2">
            <NavListItem>
              <NavListLink href="#inbox" current>
                <InboxIcon />
                Inbox
                <NavListCount>21</NavListCount>
              </NavListLink>
            </NavListItem>
            <NavListItem>
              <NavListLink href="#muted">
                <BellOffIcon />
                Muted
                <NavListCount>2</NavListCount>
              </NavListLink>
            </NavListItem>
            <NavListItem>
              <NavListGroup defaultOpen={false}>
                <NavListGroupRow>
                  <NavListLink href="#projects">Projects</NavListLink>
                  <NavListGroupToggle />
                </NavListGroupRow>
                <NavListGroupContent>
                  <NavList>
                    <NavListItem>
                      <NavListLink href="#shed" depth={1} current>
                        Shed
                      </NavListLink>
                    </NavListItem>
                  </NavList>
                </NavListGroupContent>
              </NavListGroup>
            </NavListItem>
          </NavList>
          <TabNav aria-label="Project">
            <TabNavLink href="#code">Code</TabNavLink>
            <TabNavLink href="#issues" current>
              Issues
            </TabNavLink>
            <TabNavLink href="#settings">Settings</TabNavLink>
          </TabNav>
          <Tabs defaultValue="bulk">
            <TabsList>
              <TabsTrigger value="browse">Browse</TabsTrigger>
              <TabsTrigger value="bulk">Bulk</TabsTrigger>
              <TabsTrigger value="json">JSON</TabsTrigger>
            </TabsList>
            <TabsContent value="bulk">Every row at once</TabsContent>
          </Tabs>
          <SegmentedControl aria-label="Layout" value="list">
            <SegmentedControlItem value="list">List</SegmentedControlItem>
            <SegmentedControlItem value="board">Board</SegmentedControlItem>
          </SegmentedControl>
          <SegmentedControl aria-label="Verdict" value="reject">
            <SegmentedControlItem value="approve" intent="success">
              <CheckIcon />
              Approve
            </SegmentedControlItem>
            <SegmentedControlItem value="reject" intent="danger">
              <XIcon />
              Reject
            </SegmentedControlItem>
          </SegmentedControl>
        </SheetBody>
      </SheetContent>
    </Sheet>
  ),
};

/** The matrix below the `sm` breakpoint, where a side sheet takes three quarters of the width. */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false } } },
  render: Matrix.render,
};

/** A branch's name longer than the title's line, which breaks inside it, as a dialog's does. */
export const LongTitle: Story = {
  tags: ["edge", "!autodocs"],
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <Sheet {...args}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>
            <GitBranchIcon className="size-4" />
            {LONG_NAME}
          </SheetTitle>
          <SheetDescription>{LONG_NAME} has three commits.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
  play: async () => {
    const title = await screen.findByRole("heading", { name: LONG_NAME });
    const words = screen.getByText(/has three commits/);
    for (const el of [title, words]) {
      expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth);
    }
    expect(title.querySelector("svg")?.getBoundingClientRect().width).toBe(16);
  },
};
