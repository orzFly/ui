import {
  Checkbox,
  SelectSlot as SelectSlotView,
} from "@orz/ui/components/checkbox";
import { CheckboxMark } from "@orz/ui/components/checkbox/mark";
import { Label } from "@orz/ui/components/label";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileTextIcon } from "lucide-react";
import { useState } from "react";

const meta = {
  title: "ui/Primitives/Checkbox",
  component: Checkbox,
  parameters: { guidelines: "/guidelines/patterns/choosing-a-control/" },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: { "aria-label": "Pick" },
};

export const States: Story = {
  render: (args) => (
    <div className="grid gap-3">
      {(
        [
          ["checkbox-off", "Unchecked", {}],
          ["checkbox-on", "Checked", { defaultChecked: true }],
          [
            "checkbox-mixed",
            "Indeterminate",
            { defaultChecked: "indeterminate" },
          ],
          ["checkbox-disabled", "Disabled", { disabled: true }],
          [
            "checkbox-disabled-on",
            "Disabled, checked",
            { disabled: true, defaultChecked: true },
          ],
        ] as const
      ).map(([id, label, props]) => (
        <div key={id} className="flex items-center gap-2 touch:min-h-touch">
          <Checkbox {...args} id={id} {...props} />
          <Label htmlFor={id}>{label}</Label>
        </div>
      ))}
    </div>
  ),
};

const SPEEDS = ["10 Mb/s", "100 Mb/s", "1 Gb/s", "10 Gb/s"];

/**
 * A parent over a partly checked list is indeterminate; checking it checks
 * every row, and clearing it clears them.
 */
export const SelectAll: Story = {
  render: function Render(args) {
    const [picked, setPicked] = useState<string[]>(["1 Gb/s"]);
    const all =
      picked.length === SPEEDS.length
        ? true
        : picked.length > 0
          ? "indeterminate"
          : false;
    return (
      <div className="grid gap-3">
        <div className="flex items-center gap-2 touch:min-h-touch">
          <Checkbox
            {...args}
            id="speed-all"
            checked={all}
            onCheckedChange={(checked) =>
              setPicked(checked === true ? SPEEDS : [])
            }
          />
          <Label htmlFor="speed-all">Any link speed</Label>
        </div>
        {SPEEDS.map((speed) => (
          <div
            key={speed}
            className="ml-6 flex items-center gap-2 touch:min-h-touch"
          >
            <Checkbox
              {...args}
              id={`speed-${speed}`}
              checked={picked.includes(speed)}
              onCheckedChange={(checked) =>
                setPicked((prev) =>
                  checked === true
                    ? SPEEDS.filter((s) => s === speed || prev.includes(s))
                    : prev.filter((s) => s !== speed),
                )
              }
            />
            <Label htmlFor={`speed-${speed}`}>{speed}</Label>
          </div>
        ))}
      </div>
    );
  },
};

/**
 * A row's checkbox standing in for its icon: the icon while the row is idle, the box once it is
 * revealed (the pointer on the row), checked, or focused from the keyboard.
 */
export const SelectSlot: Story = {
  render: (args) => (
    <div className="flex items-center gap-6">
      <SelectSlotView
        {...args}
        aria-label="Select brief.md"
        icon={<FileTextIcon className="size-4 text-muted-foreground" />}
      />
      <SelectSlotView
        {...args}
        aria-label="Select notes.md"
        revealed
        icon={<FileTextIcon className="size-4 text-muted-foreground" />}
      />
      <SelectSlotView
        {...args}
        aria-label="Select todo.md"
        defaultChecked
        icon={<FileTextIcon className="size-4 text-muted-foreground" />}
      />
    </div>
  ),
};

/**
 * Disabled: the icon while idle, as when enabled, and a disabled box while revealed, checked or
 * partly checked.
 */
export const SelectSlotDisabled: Story = {
  args: { disabled: true },
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="flex items-center gap-6">
      <SelectSlotView
        {...args}
        aria-label="Select brief.md"
        icon={<FileTextIcon className="size-4 text-muted-foreground" />}
      />
      <SelectSlotView
        {...args}
        aria-label="Select notes.md"
        revealed
        icon={<FileTextIcon className="size-4 text-muted-foreground" />}
      />
      <SelectSlotView
        {...args}
        aria-label="Select todo.md"
        defaultChecked
        icon={<FileTextIcon className="size-4 text-muted-foreground" />}
      />
      <SelectSlotView
        {...args}
        aria-label="Select drafts"
        defaultChecked="indeterminate"
        icon={<FileTextIcon className="size-4 text-muted-foreground" />}
      />
    </div>
  ),
};

/**
 * Every state of a box, a drawn mark and a select slot, each under a name of its own, for the
 * computed-style probe. A mark is hidden from a screen reader and pairs by its place.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-4">
      {(["plain", "disabled", "invalid"] as const).map((kind) => (
        <div key={kind} className="flex flex-wrap items-center gap-4">
          {(
            [
              ["unchecked", false],
              ["checked", true],
              ["indeterminate", "indeterminate"],
            ] as const
          ).map(([state, checked]) => (
            <Checkbox
              {...args}
              key={state}
              aria-label={`${kind} ${state}`}
              defaultChecked={checked}
              disabled={kind === "disabled"}
              aria-invalid={kind === "invalid" || undefined}
            />
          ))}
        </div>
      ))}
      <div className="flex items-center gap-4">
        <CheckboxMark state="unchecked" />
        <CheckboxMark state="checked" />
        <CheckboxMark state="indeterminate" />
      </div>
      <div className="flex items-center gap-6">
        <SelectSlotView
          {...args}
          aria-label="Select idle"
          icon={<FileTextIcon className="size-4 text-muted-foreground" />}
        />
        <SelectSlotView
          {...args}
          aria-label="Select revealed"
          revealed
          icon={<FileTextIcon className="size-4 text-muted-foreground" />}
        />
        <SelectSlotView
          {...args}
          aria-label="Select checked"
          defaultChecked
          icon={<FileTextIcon className="size-4 text-muted-foreground" />}
        />
        <SelectSlotView
          {...args}
          aria-label="Select partly checked"
          defaultChecked="indeterminate"
          icon={<FileTextIcon className="size-4 text-muted-foreground" />}
        />
        <SelectSlotView {...args} aria-label="Select, no icon" />
        <SelectSlotView
          {...args}
          aria-label="Select, no icon, checked"
          defaultChecked
        />
      </div>
      <div data-selecting="" className="flex items-center gap-6">
        <SelectSlotView
          {...args}
          aria-label="Select while selecting"
          icon={<FileTextIcon className="size-4 text-muted-foreground" />}
        />
      </div>
    </div>
  ),
};
