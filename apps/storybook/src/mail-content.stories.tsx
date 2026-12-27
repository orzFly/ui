import { textFile } from "@orz/fixtures/files.ts";
import { SERIES_EML } from "@orz/fixtures/mail.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { Content } from "@orz/ui-content";
import {
  type AttachmentItem,
  AttachmentList,
} from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  withPaneHeight,
  withRenderers,
  withViewer,
  withWidth,
} from "./decorators.tsx";
import { registrationSnippet } from "./snippets.ts";

const MESSAGE: AttachmentItem = {
  ...textFile("v2-retry-once.eml", "message/rfc822", SERIES_EML),
  key: "v2-retry-once.eml",
};

/**
 * `emlContent` in the registry: a `.eml` or `message/rfc822` file is drawn as a `MailMessage`, its
 * plain/HTML switch in the bar the surface lends, and Source beside it, which shows the message as
 * it was sent. Its attachments open in a second viewer over the first. postal-mime is fetched the
 * first time a message opens.
 */
const meta = {
  title: "ui-mail/Content",
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-content/attachment", "imageContent()"],
            ["@orz/ui-code", "patchContent"],
            ["@orz/ui-mail", "emlContent()"],
          ],
          uses: [
            ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
            ["@orz/ui-content/attachment", "AttachmentList"],
          ],
          body: `<AttachmentViewerProvider>
  <AttachmentList items={[message]} />
</AttachmentViewerProvider>`,
        }),
        language: "tsx",
      },
    },
  },
  decorators: [
    withWidth("max-w-xl"),
    withViewer({}),
    withRenderers(...ATTACHMENT_RENDERERS),
  ],
  render: (args) => <AttachmentList items={args.items} />,
} satisfies Meta<{ items: AttachmentItem[] }>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Click the message to open it. */
export const Eml: Story = {
  args: { items: [MESSAGE] },
};

/**
 * A message embedded in a document, framed by `attachmentCard`: the card cuts a long one as it cuts
 * a document, its bar opening the viewer, and the message's format switch and Source stand in the
 * card's header.
 */
export const EmlFileCard: Story = {
  tags: ["edge", "!autodocs"],
  args: { items: [MESSAGE] },
  render: () => <Content source={MESSAGE} placement="document" />,
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-content/attachment", "attachmentCard()"],
            ["@orz/ui-mail", "emlContent()"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [
            ["@orz/ui-content", "Content"],
            ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
          ],
          body: '<AttachmentViewerProvider>\n  <Content source={message} placement="document" />\n</AttachmentViewerProvider>',
        }),
        language: "tsx",
      },
    },
  },
};

/** The message as the viewer's pane holds it, scrolling inside its height. */
export const MatrixPane: Story = {
  tags: ["edge", "!autodocs"],
  args: { items: [MESSAGE] },
  render: () => <Content source={MESSAGE} placement="viewer" />,
  decorators: [withPaneHeight("12rem")],
};
