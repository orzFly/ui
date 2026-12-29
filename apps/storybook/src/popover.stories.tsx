import { Button } from "@orz/ui/components/button";
import { Dialog, DialogContent, DialogTitle } from "@orz/ui/components/dialog";
import { Field } from "@orz/ui/components/field";
import { Input } from "@orz/ui/components/input";
import { Label } from "@orz/ui/components/label";
import { List, ListItem } from "@orz/ui/components/list";
import {
  Popover,
  PopoverAnchor,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from "@orz/ui/components/popover";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, within } from "storybook/test";
import { withWidth } from "./decorators.tsx";

const LONG_NAME = `feature_${"retry_the_upload_".repeat(5)}once`;

const meta = {
  title: "ui/Primitives/Popover",
  component: Popover,
  parameters: { guidelines: "/guidelines/patterns/overlays/" },
  args: { onOpenChange: fn() },
  render: (args) => (
    <Popover {...args}>
      <PopoverTrigger asChild>
        <Button variant="outline">Set width</Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Set width" className="grid gap-2 p-3">
        <Label htmlFor="popover-width">Width</Label>
        <Input id="popover-width" defaultValue="100%" />
        <PopoverClose asChild>
          <Button size="sm" className="justify-self-end">
            Done
          </Button>
        </PopoverClose>
      </PopoverContent>
    </Popover>
  ),
} satisfies Meta<typeof Popover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const LongList: Story = {
  render: (args) => (
    <Popover {...args}>
      <PopoverTrigger asChild>
        <Button variant="outline">Pick a label</Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Labels">
        <List variant="menu">
          <ul>
            {Array.from({ length: 60 }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static filler rows
              <li key={i}>
                <ListItem asChild>
                  <button
                    type="button"
                    className="flex min-h-row w-full items-center px-2.5 text-start touch:min-h-touch"
                  >
                    label-{i + 1}
                  </button>
                </ListItem>
              </li>
            ))}
          </ul>
        </List>
      </PopoverContent>
    </Popover>
  ),
};

/** Opens against an element that is not its trigger: here, an input on focus. */
export const Anchor: Story = {
  decorators: [withWidth("max-w-sm")],
  render: function Render(args) {
    const [open, setOpen] = useState(false);
    return (
      <Popover
        {...args}
        open={open}
        onOpenChange={(o) => {
          args.onOpenChange?.(o);
          setOpen(o);
        }}
      >
        <PopoverAnchor asChild>
          <Input
            aria-label="Label"
            placeholder="Focus to open"
            onFocus={() => setOpen(true)}
          />
        </PopoverAnchor>
        <PopoverContent
          aria-label="About this label"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          Positioned against the input, with no trigger.
        </PopoverContent>
      </Popover>
    );
  },
};

/**
 * A modal dialog's scroll lock cancels every wheel and drag that lands
 * outside the dialog's content; the long list here has to scroll anyway.
 */
export const InDialog: Story = {
  tags: ["edge", "!autodocs"],
  args: { defaultOpen: true },
  decorators: [
    (Story) => (
      <Dialog open>
        <DialogContent>
          <DialogTitle>Labels</DialogTitle>
          <Story />
        </DialogContent>
      </Dialog>
    ),
  ],
  render: LongList.render,
};

/**
 * A branch's name longer than the surface is wide breaks in it, in a label, in a paragraph and in the
 * hint of a field, though they stand in a grid, whose own column would be as wide as the name.
 */
export const LongWord: Story = {
  tags: ["edge", "!autodocs"],
  args: { defaultOpen: true },
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <Popover {...args}>
      <PopoverTrigger asChild>
        <Button variant="outline">Rename</Button>
      </PopoverTrigger>
      <PopoverContent aria-label="Rename" className="grid gap-2 p-3">
        <Label htmlFor="popover-name">{LONG_NAME}</Label>
        <Input id="popover-name" defaultValue={LONG_NAME} />
        <p>{LONG_NAME}</p>
        <form className="grid gap-2">
          <Field label="Based on" description={LONG_NAME}>
            <Input defaultValue="main" />
          </Field>
        </form>
      </PopoverContent>
    </Popover>
  ),
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const surface = await body.findByRole("dialog");
    expect(surface.scrollWidth).toBe(surface.clientWidth);
    const edge = surface.getBoundingClientRect().right;
    for (const words of body.getAllByText(LONG_NAME))
      expect(words.getBoundingClientRect().right).toBeLessThan(edge);
  },
};

/**
 * Open on each side at once, each held open so the focus leaving one closes
 * none; the bottom one holds a part painting the ground it sits on.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: (args) => (
    <div className="grid gap-48 p-8">
      {(
        [
          ["flex justify-between", ["right", "left"]],
          ["flex justify-center gap-24", ["bottom", "top"]],
        ] as const
      ).map(([row, sides]) => (
        <div key={row} className={row}>
          {sides.map((side) => (
            <Popover {...args} key={side} open>
              <PopoverTrigger asChild>
                <Button variant="outline">{side}</Button>
              </PopoverTrigger>
              <PopoverContent
                side={side}
                avoidCollisions={false}
                aria-label={`Popover on the ${side}`}
                onOpenAutoFocus={(event) => event.preventDefault()}
              >
                Popover on the {side}
                {side === "bottom" && (
                  <p className="bg-background p-2">On the popover's ground</p>
                )}
              </PopoverContent>
            </Popover>
          ))}
        </div>
      ))}
    </div>
  ),
};
