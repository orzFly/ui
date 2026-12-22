import { file, group } from "@orz/fixtures/files.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import {
  AttachmentLink,
  DeletedAttachmentMark as DeletedAttachmentMarkView,
  MissingAttachmentMark as MissingAttachmentMarkView,
  PendingAttachmentMark as PendingAttachmentMarkView,
} from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";

/**
 * An inline link to a file: a LinkChip wearing the file's type icon. A plain click opens the
 * viewer when it can draw the file; a modifier click is the browser's.
 */
const meta = {
  title: "ui-content/AttachmentLink",
  component: AttachmentLink,
  args: { file: file("guide.md"), boxed: false },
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
