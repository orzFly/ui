import { textFile } from "@orz/fixtures/files.ts";
import { codeContent } from "@orz/ui-code";
import { Content } from "@orz/ui-content";
import { attachmentCard } from "@orz/ui-content/attachment";
import { Markdown } from "@orz/ui-markdown";
import { mermaidContent } from "@orz/ui-mermaid";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";
import { registrationSnippet } from "./snippets.ts";

const DOCUMENT = `## Release flow

A fenced block tagged \`mermaid\` is drawn as its diagram:

\`\`\`mermaid
flowchart LR
  draft[Draft] --> review[Review] --> merge[Merge] --> ship[Ship]
  review -- changes --> draft
\`\`\`

Any other fence stays code:

\`\`\`ts
const steps = ["draft", "review", "merge", "ship"];
\`\`\`
`;

const FILE = textFile(
  "pipeline.mmd",
  "text/plain",
  `flowchart TD
  push[git push] --> ci[CI]
  ci --> build[Build] & test[Test]
  build --> deploy[Deploy]
  test --> deploy
`,
);
const CARD = attachmentCard();

/** `@orz/ui-mermaid`'s renderer, registered with `@orz/ui-content`. */
const meta = {
  title: "ui-mermaid/Content",
  decorators: [withWidth("max-w-3xl")],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A ```` ```mermaid ```` fence inside `<Markdown>`, with `mermaidContent` registered, then a `.mmd`
 * file embedded in the document, framed by `attachmentCard`: the card's header holds Source and
 * Copy, and the diagram is drawn bare in its body. Within an `AttachmentViewerProvider` either
 * opens the diagram in the viewer, zoomed, its source a toggle away there too.
 */
export const Mermaid: Story = {
  render: () => (
    <>
      <Markdown>{DOCUMENT}</Markdown>
      <Content source={FILE} placement="document" />
    </>
  ),
  decorators: [withViewer(), withRenderers(CARD, mermaidContent, codeContent)],
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-content/attachment", "attachmentCard()"],
            ["@orz/ui-mermaid", "mermaidContent"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [
            ["@orz/ui-markdown", "Markdown"],
            ["@orz/ui-content", "Content"],
            ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
          ],
          body: '<AttachmentViewerProvider>\n  <Markdown>{source}</Markdown>\n  <Content source={file} placement="document" />\n</AttachmentViewerProvider>',
        }),
        language: "tsx",
      },
    },
  },
};
