import { file, group, resolve, textFile } from "@orz/fixtures/files.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { Content } from "@orz/ui-content";
import {
  attachmentLinks,
  MARKDOWN_RENDER_MAX_CHARS,
  markdownContent,
  markdownEmbeds,
} from "@orz/ui-markdown";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";
import { registrationSnippet } from "./snippets.ts";

// First, so it wins over the plain markdownContent() in the shared list.
const MD = markdownContent({
  plugins: [markdownEmbeds({ resolve }), attachmentLinks({ resolve })],
});

// Past the size the renderer draws a file rendered, so it opens as written.
const CHANGELOG = (() => {
  let text = "# Changelog";
  for (let i = 1; text.length <= MARKDOWN_RENDER_MAX_CHARS; i++) {
    text += `\n\n## 0.${i}.0\n\n- Ships the cards merged since 0.${i - 1}.0.\n- Bumps every package to the same version.`;
  }
  return textFile("changelog.md", "text/markdown", text);
})();

/** `@orz/ui-markdown`'s renderer for `.md` files, registered with `@orz/ui-content`. */
const meta = {
  title: "ui-markdown/Content",
  decorators: [
    withWidth("max-w-3xl"),
    withViewer({ group }),
    withRenderers(MD, ...ATTACHMENT_RENDERERS),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A markdown file in viewer placement, which has no depth limit for itself. There is no
 * enclosing `<Markdown>` to take plugins from, so the renderer's own `plugins` option applies.
 * The viewer dialog itself is on the AttachmentViewerProvider page.
 */
export const Markdown: Story = {
  render: () => <Content source={file("guide.md")} placement="viewer" />,
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-markdown", "markdownContent({ plugins })"],
            ["@orz/ui-content/attachment", "attachmentCard()"],
            ["@orz/ui-content/attachment", "imageContent()"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [
            ["@orz/ui-content", "Content"],
            ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
          ],
          body: '<AttachmentViewerProvider>\n  <Content source={file} placement="viewer" />\n</AttachmentViewerProvider>',
        }),
        language: "tsx",
      },
    },
  },
};

/**
 * A file too large to render, drawn in a document with no card or viewer lending it a title bar:
 * framed as a card of its own, opened as written, with Source and Copy in its header.
 */
export const LargeDocument: Story = {
  render: () => <Content source={CHANGELOG} placement="document" />,
  tags: ["edge", "!autodocs"],
};
