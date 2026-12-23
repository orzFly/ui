import { textFile } from "@orz/fixtures/files.ts";
import { Badge } from "@orz/ui/components/badge";
import { ToolbarButton } from "@orz/ui/components/toolbar";
import { codeContent } from "@orz/ui-code";
import { Content, ContentLoading } from "@orz/ui-content";
import { DocumentCard } from "@orz/ui-content/attachment";
import { markdownContent } from "@orz/ui-markdown";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { NotebookTextIcon, StarIcon } from "lucide-react";
import { fn } from "storybook/test";
import { withRenderers, withWidth } from "./decorators.tsx";

const NOTES = textFile(
  "notes.md",
  "text/markdown",
  "# Notes\n\nThe fetch task now retries once before it gives up.\n",
);
const MARKDOWN = markdownContent();

const LINES = Array.from({ length: 60 }, (_, i) => (
  // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list that never reorders
  <p key={i}>Line {i + 1} of a long document.</p>
));

/**
 * A bordered card with a filename header and a body cut at the shared cap, behind a bar that opens
 * `onExpand` (the viewer) or, without it, shows the rest in place. An attachment embed puts the
 * drawn file in it; an app can put anything there, with its own controls in `headerActions`.
 */
const meta = {
  title: "ui-content/DocumentCard",
  component: DocumentCard,
  args: {
    name: "notes.md",
    meta: "1.2 KB",
    href: "#view/notes.md",
    downloadUrl: "#notes.md",
    onExpand: fn(),
    children: <p>The fetch task now retries once before it gives up.</p>,
  },
  decorators: [withWidth("max-w-xl")],
  parameters: { guidelines: "/guidelines/patterns/long-content/" },
} satisfies Meta<typeof DocumentCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/**
 * A body taller than one and a half times the cap is cut there and fades; Show all in the viewer
 * under it calls `onExpand`, as a plain click on the name and ⤢ do.
 */
export const Overflowing: Story = {
  args: { children: <>{LINES}</> },
};

/**
 * While its body is a `ContentLoading`, a card told what is coming is as tall as it will be with
 * it: cut, or a view that keeps to the cut's height. `attachmentCard` tells it from the file.
 */
export const Waiting: Story = {
  args: { wait: "cut", children: <ContentLoading /> },
};

/**
 * The app's own commands are parts of the header's toolbar as they are, standing before Download
 * and going into its ⋯ with the card's own; a small piece that never moves, such as a version's
 * badge, may stand among them.
 */
export const HeaderActions: Story = {
  args: {
    headerActions: (
      <>
        <Badge variant="outline">v3</Badge>
        <ToolbarButton aria-label="Star">
          <StarIcon />
        </ToolbarButton>
      </>
    ),
  },
};

/**
 * Without `href` the name is plain text, carrying its whole value as a tooltip, and ⤢ is a button.
 */
export const NoHref: Story = {
  args: { href: undefined },
};

/**
 * Without `onExpand` there is no ⤢, and the name is a plain link to `href`; a long body's bar shows
 * the rest in place.
 */
export const NoExpand: Story = {
  args: { onExpand: undefined, children: <>{LINES}</> },
};

/**
 * `onOpenName` opens from the name alone, for a card with nothing drawn to show bigger, such as a
 * file waiting to be asked for: a plain click on the name calls it, and there is no ⤢.
 */
export const OnOpenName: Story = {
  args: {
    onExpand: undefined,
    onOpenName: fn(),
    meta: "14 MB",
    children: <p>Large files aren't previewed automatically.</p>,
  },
};

/** `lines` names the count on a bar that shows the rest in place, for a body drawn line for line. */
export const Lines: Story = {
  args: { onExpand: undefined, lines: 60, children: <>{LINES}</> },
};

/**
 * `titleBarFor` lends the header to the renderer that draws that source: markdown puts Source and
 * Copy there. ⤢, the bar and the name hand `onExpand` the view the body shows, `{ view: "source" }`
 * while Source is down, for the viewer to open on.
 */
export const TitleBarFor: Story = {
  args: {
    titleBarFor: NOTES,
    children: <Content source={NOTES} placement="document" />,
  },
  decorators: [withRenderers(MARKDOWN, codeContent)],
};

/** By default the icon follows the file name; `icon` overrides it. */
export const Icon: Story = { args: { icon: NotebookTextIcon } };

/**
 * A body that keeps the card's padding, and one that says it fills the frame edge to edge, for the
 * computed-style probe.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-4">
      <DocumentCard {...args} name="padded.md">
        <p className="text-ui">Inside the card's padding.</p>
      </DocumentCard>
      <DocumentCard
        name="flush.md"
        meta="96 B"
        href="#view/flush.md"
        onOpenName={fn()}
      >
        <div data-content-flush="" className="h-16 bg-muted text-ui">
          Edge to edge.
        </div>
      </DocumentCard>
    </div>
  ),
};
