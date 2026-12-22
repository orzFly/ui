import broken from "@orz/fixtures/asciinema/broken.cast?raw";
import session from "@orz/fixtures/asciinema/session.cast?raw";
import { textFile } from "@orz/fixtures/files.ts";
import { asciinemaContent, CAST_MAX_BYTES } from "@orz/ui-asciinema";
import { Content } from "@orz/ui-content";
import type { FileSource } from "@orz/ui-content/attachment";
import { Markdown, markdownEmbeds } from "@orz/ui-markdown";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import { withPaneHeight, withRenderers, withWidth } from "./decorators.tsx";
import { registrationSnippet } from "./snippets.ts";

/**
 * `asciinemaContent` in the registry: a `.cast` file plays under a strip with
 * its title and a Download link. Over 16 MiB it stays a download, and a cast
 * that does not scan goes on to the next renderer — here the fallback link —
 * with the reason under it.
 */
const meta = {
  title: "ui-asciinema/Content",
  parameters: {
    layout: "padded",
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [["@orz/ui-asciinema", "asciinemaContent"]],
          uses: [["@orz/ui-content", "Content"]],
          body: '<Content source={file} placement="document" />',
        }),
        language: "tsx",
      },
    },
  },
  decorators: [withWidth("max-w-3xl"), withRenderers(asciinemaContent)],
  render: (args) => <Content source={args.source} placement="document" />,
} satisfies Meta<{ source: FileSource }>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Asciinema: Story = {
  args: {
    source: textFile("session.cast", "application/x-asciicast", session),
  },
};

export const TooLarge: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    source: {
      ...textFile("huge-session.cast", "application/x-asciicast", session),
      size: CAST_MAX_BYTES + 1,
    },
  },
};

export const Broken: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    source: textFile("broken.cast", "application/x-asciicast", broken),
  },
};

/** Until the poster of each recording in `root` is drawn. */
const drawn = (root: HTMLElement) =>
  waitFor(
    () => {
      expect(root.querySelector(".ap-term-text")).toBeTruthy();
      expect(root.querySelector('[aria-label="Play recording"]')).toBeTruthy();
    },
    { timeout: 20_000 },
  );

/** As the viewer's pane holds it: the terminal shrinks into the pane's height over the bar. */
export const MatrixPane: Story = {
  tags: ["edge", "!autodocs"],
  args: Asciinema.args,
  render: ({ source }) => <Content source={source} placement="viewer" />,
  decorators: [withPaneHeight("20rem")],
  play: ({ canvasElement }) => drawn(canvasElement),
};

const DOCUMENT_PLUGINS = [
  markdownEmbeds({
    resolve: (href) =>
      href === "session.cast"
        ? textFile(href, "application/x-asciicast", session)
        : href === "broken.cast"
          ? textFile(href, "application/x-asciicast", broken)
          : null,
  }),
];

/**
 * In a document, whose rules for its own tags (a `pre`, a `p`) reach the terminal's and the
 * reason a cast does not play.
 */
export const MatrixInADocument: Story = {
  tags: ["edge", "!autodocs"],
  args: Asciinema.args,
  render: () => (
    <Markdown plugins={DOCUMENT_PLUGINS}>
      {"A session:\n\n![session](session.cast)\n\n![broken](broken.cast)"}
    </Markdown>
  ),
  play: ({ canvasElement }) => drawn(canvasElement),
};
