import { BROKEN_PICTURE, file, group } from "@orz/fixtures/files.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import {
  AttachmentLink,
  AttachmentLinkDownload,
  DeletedAttachmentMark as DeletedAttachmentMarkView,
  type FileSource,
  MissingAttachmentMark as MissingAttachmentMarkView,
  PendingAttachmentMark as PendingAttachmentMarkView,
} from "@orz/ui-content/attachment";
import { attachmentLinks, Markdown, markdownEmbeds } from "@orz/ui-markdown";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";

/** A file with no address of its own: only the viewer opens it, so its link is a button. */
const NO_ADDRESS: FileSource = { ...file("guide.md"), url: undefined };

// What a document names: its card holds a line of text, as the file is past the size a card
// draws, so no renderer loads.
const IN_DOCUMENT: Record<string, FileSource> = {
  "guide.md": file("guide.md"),
  "server.log": {
    kind: "file",
    name: "server.log",
    mime: "text/plain",
    size: 12 * 1024 * 1024,
    url: "#server.log",
  },
  "coverage.png": BROKEN_PICTURE,
};
const resolveInDocument = (href: string) => IN_DOCUMENT[href] ?? null;
const DOCUMENT_PLUGINS = [
  attachmentLinks({ resolve: resolveInDocument }),
  markdownEmbeds({ resolve: resolveInDocument }),
];
const DOCUMENT = `A [link in a document](guide.md), then a card and a picture that does not load.

![](server.log)

![Coverage by week](coverage.png)
`;

/**
 * An inline link to a file: a LinkChip wearing the file's type icon. A plain click opens the
 * viewer when it can draw the file; a modifier click is the browser's.
 */
const meta = {
  title: "ui-content/AttachmentLink",
  component: AttachmentLink,
  args: { file: file("guide.md"), boxed: false },
  argTypes: { action: { control: false } },
  decorators: [
    withWidth("max-w-xl text-prose-sm leading-prose-sm"),
    withViewer({ group }),
    withRenderers(...ATTACHMENT_RENDERERS),
  ],
  parameters: { guidelines: "/guidelines/patterns/loading-empty-and-error/" },
} satisfies Meta<typeof AttachmentLink>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Boxed: Story = { args: { boxed: true } };

/** Children replace the file name as the label. */
export const Children: Story = {
  args: { file: file("gradient.png"), children: "the gradient" },
};

/** With the file's download at its end: a click on the name opens it, one on the icon saves it. */
export const Download: Story = {
  args: { action: <AttachmentLinkDownload file={file("guide.md")} /> },
};

/**
 * In running text. The archive has no preview, so a click on it falls through to the browser,
 * which downloads it.
 */
export const InProse: Story = {
  render: (args) => (
    <p>
      See <AttachmentLink {...args} />, the{" "}
      <AttachmentLink file={file("gradient.png")}>gradient</AttachmentLink> and{" "}
      <AttachmentLink file={file("bundle.zip")} />.
    </p>
  ),
};

/** A file the app marks `deleted` is drawn as `DeletedAttachmentMark`, and is no link. */
export const Deleted: Story = {
  args: { file: { ...file("guide.md"), deleted: true } },
};

/**
 * What `attachmentLinks` and `markdownEmbeds` draw in a document for a link or embed of a deleted
 * file: the name it was linked under, struck through, and the word "deleted".
 */
export const DeletedAttachmentMark: Story = {
  render: () => <DeletedAttachmentMarkView name="logo.svg" />,
};

/**
 * What `attachmentLinks` and `markdownEmbeds` draw for a link or embed of a file the app's lookup
 * says does not exist: the name the address gives, and "not found".
 */
export const MissingAttachmentMark: Story = {
  render: () => <MissingAttachmentMarkView name="plan.md" />,
};

/**
 * What `markdownEmbeds` and `imagePairs` draw for an image the app is still looking up: a muted
 * link to the address, fading in only after half a second, so a quick lookup shows nothing.
 */
export const PendingAttachmentMark: Story = {
  render: () => <PendingAttachmentMarkView file={file("gradient.png")} />,
};

/**
 * The link and the button a file with no address gets, plain and boxed, the three marks, the
 * pending one as a link and as a span, and the same link, a card and a failed picture inside a
 * document, whose own rules meet theirs: for the computed-style probe.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-3">
      <p>
        <AttachmentLink {...args}>Link</AttachmentLink>,{" "}
        <AttachmentLink {...args} boxed>
          Boxed link
        </AttachmentLink>
        ,{" "}
        <AttachmentLink {...args} file={NO_ADDRESS}>
          Button
        </AttachmentLink>{" "}
        and{" "}
        <AttachmentLink {...args} file={NO_ADDRESS} boxed>
          Boxed button
        </AttachmentLink>
        .
      </p>
      <p>
        <DeletedAttachmentMarkView name="old-plan.md" />{" "}
        <MissingAttachmentMarkView name="lost-plan.md" />{" "}
        <PendingAttachmentMarkView
          file={{ kind: "file", name: "next-plan.md", url: "#next-plan.md" }}
        />{" "}
        <PendingAttachmentMarkView
          file={{ kind: "file", name: "next-cover.png" }}
          link={false}
        />
      </p>
      <Markdown plugins={DOCUMENT_PLUGINS}>{DOCUMENT}</Markdown>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(
        canvasElement.querySelector(
          '[data-slot="image-place"][data-state="failed"]',
        ),
      ).not.toBeNull(),
    );
  },
};
