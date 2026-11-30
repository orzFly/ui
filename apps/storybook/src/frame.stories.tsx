import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { Frame, FrameBar } from "@orz/ui/components/frame";
import { Textarea } from "@orz/ui/components/textarea";
import {
  TITLE_KEEP_CHARS,
  ToolbarButton,
  ToolbarFocusable,
  ToolbarItem,
  ToolbarItemText,
  ToolbarSpacer,
} from "@orz/ui/components/toolbar";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { EllipsisIcon, PencilIcon } from "lucide-react";
import { withWidth } from "./decorators.tsx";

const meta = {
  title: "ui/Primitives/Frame",
  component: Frame,
  parameters: { guidelines: "/guidelines/foundations/layout-and-spacing/" },
  args: {
    className: "p-3 text-ui",
    children:
      "Retrying once is enough here; a second retry hides real outages.",
  },
  argTypes: { inset: { control: "boolean" } },
  decorators: [withWidth("max-w-md")],
} satisfies Meta<typeof Frame>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A lid, a `FrameBar`: a comment's author and when they wrote it, its commands at its end. */
export const Lid: Story = {
  args: { className: "" },
  render: (args) => (
    <Frame {...args}>
      <FrameBar aria-label="alice commented">
        <ToolbarItem flex keepChars={TITLE_KEEP_CHARS}>
          <ToolbarItemText>
            <span className="font-medium text-foreground">alice</span> commented
            yesterday
          </ToolbarItemText>
        </ToolbarItem>
        <ToolbarItem>
          <Badge variant="outline">Author</Badge>
        </ToolbarItem>
        <ToolbarButton aria-label="Edit">
          <PencilIcon />
        </ToolbarButton>
        <ToolbarButton aria-label="More actions">
          <EllipsisIcon />
        </ToolbarButton>
      </FrameBar>
      <p className="p-3 text-ui">
        Retrying once is enough here; a second retry hides real outages.
      </p>
    </Frame>
  ),
};

/** A foot, a `FrameBar` with `side="bottom"`: a reply box's **Comment**. */
export const Foot: Story = {
  args: { className: "" },
  render: (args) => (
    <Frame {...args}>
      <div className="p-2">
        <Textarea
          aria-label="Reply"
          placeholder="Reply…"
          className="min-h-16"
        />
      </div>
      <FrameBar side="bottom" aria-label="Reply">
        <ToolbarSpacer />
        <ToolbarItem>
          <ToolbarFocusable>
            <Button size="sm">Comment</Button>
          </ToolbarFocusable>
        </ToolbarItem>
      </FrameBar>
    </Frame>
  ),
};

/** `inset`: a sample shown on its own, such as a preview of an editor's text. */
export const Inset: Story = {
  args: {
    inset: true,
    className: "p-3 font-mono text-ui-sm",
    children: "The quick brown fox jumps over the lazy dog. 0123456789",
  },
};
