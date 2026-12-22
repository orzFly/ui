import { DropdownMenuItem } from "@orz/ui/components/dropdown-menu";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import {
  Toolbar,
  ToolbarButton,
  ToolbarOverflow,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import { EditorShortcutsHelp } from "@orz/ui-codemirror/components/editor-shortcuts-help";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { PinIcon } from "lucide-react";

/**
 * The keyboard button that lists MarkdownEditor's keys, for a toolbar beside the editor: Mod-Enter
 * and Escape in the app's words where the editor binds them, the paste and quote keys, and the
 * app's own. Apple platforms read ⌘ ⌥ ⇧, others Ctrl Alt Shift.
 */
const meta = {
  title: "ui-codemirror/EditorShortcutsHelp",
  component: EditorShortcutsHelp,
  parameters: { guidelines: "/guidelines/platforms/desktop-and-pointer/" },
} satisfies Meta<typeof EditorShortcutsHelp>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: {
    submit: "Send",
    cancel: "Discard the draft",
    shortcuts: [{ key: "Mod-k", text: "Insert a link" }],
  },
};

/**
 * Given nothing, the paste and quote keys every MarkdownEditor binds: for an editor with no
 * `onSubmit` or `onCancel`, and no keys of the app's own.
 */
export const PasteAndQuote: Story = {};

/**
 * In a toolbar of each size, between a segmented control and the bar's own commands: as tall as
 * they are, one of their arrow-key stops, and never in the ⋯ menu.
 */
export const ToolbarSizes: Story = {
  render: () => (
    <div className="flex max-w-md flex-col gap-4">
      {(["xs", "sm", "default"] as const).map((size) => (
        <Toolbar key={size} aria-label={`Note, ${size}`} size={size}>
          <SegmentedControl aria-label="View" defaultValue="edit">
            <SegmentedControlItem value="edit">Edit</SegmentedControlItem>
            <SegmentedControlItem value="split">Split</SegmentedControlItem>
            <SegmentedControlItem value="preview">Preview</SegmentedControlItem>
          </SegmentedControl>
          <ToolbarSpacer />
          <EditorShortcutsHelp />
          <ToolbarButton aria-label="Pin">
            <PinIcon />
          </ToolbarButton>
          <ToolbarOverflow>
            <DropdownMenuItem>Delete note</DropdownMenuItem>
          </ToolbarOverflow>
        </Toolbar>
      ))}
    </div>
  ),
  tags: ["edge", "!autodocs"],
};

/** Opens the list, which stays open until a press or a key outside it. */
const openList: Story["play"] = async ({ canvas, userEvent }) => {
  await userEvent.click(
    await canvas.findByRole("button", { name: "Keyboard shortcuts" }),
  );
  await canvas.findByRole("dialog", { name: "Keyboard shortcuts" });
};

/** The list open under a button of its own, with every kind of row it takes. */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: Playground.args,
  play: openList,
};

/** The list open under a toolbar's button, with the rows every editor has. */
export const MatrixInToolbar: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  decorators: [
    (Story) => (
      <Toolbar aria-label="Note">
        <Story />
        <ToolbarButton aria-label="Pin">
          <PinIcon />
        </ToolbarButton>
      </Toolbar>
    ),
  ],
  play: openList,
};
