import { Button } from "@orz/ui/components/button";
import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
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
import { PortalContainerContext } from "@orz/ui/lib/portal-container";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  PanelBottomIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PanelTopIcon,
} from "lucide-react";
import { useState } from "react";
import { fn } from "storybook/test";

const SIDES = ["top", "right", "bottom", "left"] as const;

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
