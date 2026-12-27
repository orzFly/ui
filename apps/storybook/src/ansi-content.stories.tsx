import { textFile } from "@orz/fixtures/files.ts";
import { deployLog, largeLog } from "@orz/fixtures/logs.ts";
import { ansiContent, logContent } from "@orz/ui-ansi";
import { codeContent } from "@orz/ui-code";
import {
  Content,
  ContentTitleBar,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import { attachmentCard } from "@orz/ui-content/attachment";
import { Markdown } from "@orz/ui-markdown";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, waitFor } from "storybook/test";
import {
  withPaneHeight,
  withRenderers,
  withViewer,
  withWidth,
} from "./decorators.tsx";
import { registrationSnippet } from "./snippets.ts";

const SERVER_LOG = textFile("server.log", "text/plain", largeLog(40));
const DEPLOY_LOG = textFile("deploy.log", "text/plain", deployLog());
const BUILD_OUTPUT = textFile(
  "build.ansi",
  "text/x-ansi",
  "\x1b[1m$ pnpm build\x1b[0m\n\x1b[32m✓\x1b[0m ui \x1b[2m(2.1s)\x1b[22m\n\x1b[32m✓\x1b[0m ui-content \x1b[2m(0.8s)\x1b[22m\n\x1b[33m!\x1b[0m docs \x1b[2m(1 warning)\x1b[22m\n",
);
const CARD = attachmentCard();

const ANSI_FENCE = `The \`ansi\` fence draws its escapes; the \`sh\` fence below it goes on to the code renderer.

\`\`\`ansi
\x1b[1m$ pnpm test\x1b[0m
\x1b[32m✓\x1b[0m parse \x1b[2m(173 tests)\x1b[22m
\x1b[32m✓\x1b[0m view \x1b[2m(64 tests)\x1b[22m
\x1b[31m✗\x1b[0m content \x1b[2m(1 failed)\x1b[22m
Tests: \x1b[32m237 passed\x1b[0m, \x1b[31m1 failed\x1b[0m
\`\`\`

\`\`\`sh
pnpm test
\`\`\`
`;

const LOG_FENCE = `The \`log\` fence is coloured by level; a fence has no level filter or search box.

\`\`\`log
2026-10-23 09:14:02.118 INFO  [main] c.e.app.Server - Starting server on port 8080
2026-10-23 09:14:02.240 DEBUG [main] c.e.app.Config - loaded 42 keys from config.yaml
2026-10-23 09:14:03.007 WARN  [pool-1] c.e.db.Pool - connection slow: 812 ms to db.example
2026-10-23 09:14:04.101 ERROR [req-81] c.e.api.Handler - request failed: GET /api/items/7
java.lang.IllegalStateException: item 7 has no owner
\tat com.example.api.Handler.load(Handler.java:88)
\t... 23 more
Done in 3.2s.
\`\`\`

\`\`\`log deploy.log
${largeLog(40)}
\`\`\`
`;

const SHORT_LOG = Array.from(
  { length: 31 },
  (_, i) => `INFO  line ${i + 1}`,
).join("\n");
const SHORT_FILE = textFile(
  "pane.log",
  "text/plain",
  "INFO  ready\nWARN  slow",
);
const LENT_FILE = textFile("lent.log", "text/plain", "INFO  lent a bar");

/** `@orz/ui-ansi`'s renderers, registered with `@orz/ui-content`. */
const meta = {
  title: "ui-ansi/Content",
  decorators: [withWidth("max-w-3xl")],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * An `ansi` fence in `<Markdown>`, drawn by registering `@orz/ui-ansi`'s `ansiContent` before
 * `codeContent`, which takes every other fence.
 */
export const Ansi: Story = {
  render: () => <Markdown>{ANSI_FENCE}</Markdown>,
  decorators: [withRenderers(ansiContent, codeContent)],
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-ansi", "ansiContent"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [["@orz/ui-markdown", "Markdown"]],
          body: "<Markdown>{source}</Markdown>",
        }),
        language: "tsx",
      },
    },
  },
};

/**
 * `log` fences in `<Markdown>`, drawn by registering `@orz/ui-ansi`'s `logContent` before
 * `codeContent`, which would otherwise draw them with its `log` grammar. Each is a block named by
 * its title or its tag, and one past 30 lines is cut, its bar showing the rest in place.
 */
export const Log: Story = {
  render: () => <Markdown>{LOG_FENCE}</Markdown>,
  decorators: [withRenderers(logContent, ansiContent, codeContent)],
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-ansi", "logContent"],
            ["@orz/ui-ansi", "ansiContent"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [["@orz/ui-markdown", "Markdown"]],
          body: "<Markdown>{source}</Markdown>",
        }),
        language: "tsx",
      },
    },
  },
};

/**
 * A fence a line past its cut, its fade ending on the terminal's ground, and a file in a pane, with
 * a header of its own and in a surface that lends it a bar, as the viewer does.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: function Render() {
    const slot = useContentTitleBarSlot();
    return (
      <div className="grid gap-4">
        <Content
          source={{ kind: "inline", lang: "log", text: SHORT_LOG }}
          placement="document"
        />
        <Content source={SHORT_FILE} placement="viewer" />
        <ContentTitleBar source={LENT_FILE} slot={slot}>
          <Content source={LENT_FILE} placement="viewer" />
        </ContentTitleBar>
      </div>
    );
  },
  decorators: [withPaneHeight("12rem"), withRenderers(logContent)],
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [["@orz/ui-ansi", "logContent"]],
          uses: [["@orz/ui-content", "Content"]],
          body: '<Content source={file} placement="viewer" />',
        }),
        language: "tsx",
      },
    },
  },
};

/**
 * A `.log` file embedded in a document, framed by `attachmentCard`: the card's header holds the
 * log's search and commands, then Source, which shows the file's text, its level chips a strip
 * below it, and ⤢ opens the viewer on what the card shows.
 */
export const LogFileCard: Story = {
  tags: ["edge", "!autodocs"],
  render: () => <Content source={SERVER_LOG} placement="document" />,
  decorators: [withViewer({}), withRenderers(CARD, logContent, codeContent)],
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-content/attachment", "attachmentCard()"],
            ["@orz/ui-ansi", "logContent"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [
            ["@orz/ui-content", "Content"],
            ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
          ],
          body: '<AttachmentViewerProvider>\n  <Content source={file} placement="document" />\n</AttachmentViewerProvider>',
        }),
        language: "tsx",
      },
    },
  },
};

/**
 * A `.log` file long enough to be cut, what went wrong at its end: searched for `failed`, the card
 * opens in place, the match mid-way down it. **Show less** goes back to the first line.
 */
export const LogFileCardLong: Story = {
  tags: ["edge", "!autodocs"],
  render: () => <Content source={DEPLOY_LOG} placement="document" />,
  decorators: LogFileCard.decorators,
  parameters: LogFileCard.parameters,
  play: async ({ canvas, canvasElement, userEvent }) => {
    // The log and its bar come after the story does, and a bar short of room folds the empty field
    // into its icon as it measures itself, and the focus goes with it. So the field is opened,
    // focused and typed in until it holds the word: once it holds anything it folds no more.
    await waitFor(
      async () => {
        const icon = canvas.queryByRole("button", { name: "Search log" });
        if (icon) fireEvent.click(icon);
        const field = canvas.getByRole("searchbox", { name: "Search log" });
        if (!icon) field.focus();
        expect(field).toHaveFocus();
        await userEvent.keyboard("failed");
        expect(field).toHaveValue("failed");
      },
      { timeout: 20_000 },
    );
    await waitFor(() => {
      const match = canvasElement
        .querySelector("[data-match=current]")
        ?.getBoundingClientRect();
      const view = canvas
        .getByRole("region", { name: "deploy.log" })
        .getBoundingClientRect();
      expect(match).toBeDefined();
      expect(match?.top).toBeGreaterThanOrEqual(view.top);
      expect(match?.bottom).toBeLessThanOrEqual(
        Math.min(view.bottom, window.innerHeight),
      );
    });
  },
};

/**
 * A `.ansi` file embedded in a document, framed by `attachmentCard`: the capture drawn in colour,
 * and Source in the card's header, which shows the escapes as written.
 */
export const AnsiFileCard: Story = {
  tags: ["edge", "!autodocs"],
  render: () => <Content source={BUILD_OUTPUT} placement="document" />,
  decorators: [withViewer({}), withRenderers(CARD, ansiContent, codeContent)],
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-content/attachment", "attachmentCard()"],
            ["@orz/ui-ansi", "ansiContent"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [
            ["@orz/ui-content", "Content"],
            ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
          ],
          body: '<AttachmentViewerProvider>\n  <Content source={file} placement="document" />\n</AttachmentViewerProvider>',
        }),
        language: "tsx",
      },
    },
  },
};
