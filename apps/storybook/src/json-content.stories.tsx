import serviceToml from "@orz/fixtures/config/service.toml?raw";
import { textFile } from "@orz/fixtures/files.ts";
import requestJson5 from "@orz/fixtures/json/agent-request.json5?raw";
import pipelineYaml from "@orz/fixtures/yaml/pipeline.yaml?raw";
import { codeContent } from "@orz/ui-code";
import {
  Content,
  ContentTitleBar,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import { attachmentCard, type FileSource } from "@orz/ui-content/attachment";
import { jsonContent } from "@orz/ui-json/content";
import { tomlContent } from "@orz/ui-json/toml/content";
import { yamlContent } from "@orz/ui-json/yaml/content";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import {
  withPaneHeight,
  withRenderers,
  withViewer,
  withWidth,
} from "./decorators.tsx";
import { registrationSnippet } from "./snippets.ts";

const REQUEST = textFile("request.json5", "application/json5", requestJson5);
const PIPELINE = textFile("pipeline.yaml", "application/yaml", pipelineYaml);
const SERVICE = textFile("service.toml", "application/toml", serviceToml);
const CARD = attachmentCard();
/** How the three are drawn in an embed card, as a document draws them. */
const IN_CARD = {
  render: ({ source }: { source: FileSource }) => (
    <Content source={source} placement="document" />
  ),
  decorators: [
    withViewer({}),
    withRenderers(CARD, jsonContent, yamlContent, tomlContent, codeContent),
  ],
};

const cardCode = (renderer: string, from: string) => ({
  docs: {
    source: {
      code: registrationSnippet({
        renderers: [
          ["@orz/ui-content/attachment", "attachmentCard()"],
          [from, renderer],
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
});

/**
 * `jsonContent`, `yamlContent` and `tomlContent` in the registry: a `.json`, `.jsonc`, `.json5`,
 * `.yaml`, `.yml` or `.toml` file is drawn as a tree, its comments kept, or as its text, Source in
 * the bar the surface lends switching between them: the viewer opens a tree, an embed card the
 * text. Text that does not parse stays text, under the error. The tree and its parser are fetched
 * the first time a tree shows.
 */
const meta = {
  title: "ui-json/Content",
  parameters: {
    layout: "padded",
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-json/content", "jsonContent"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [["@orz/ui-content", "Content"]],
          body: '<Content source={file} placement="viewer" />',
        }),
        language: "tsx",
      },
    },
  },
  decorators: [
    withPaneHeight("28rem"),
    withWidth("max-w-3xl"),
    withRenderers(jsonContent, yamlContent, tomlContent, codeContent),
  ],
  render: (args) => <Content source={args.source} placement="viewer" />,
} satisfies Meta<{ source: FileSource }>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Json: Story = {
  args: { source: REQUEST },
};

export const Yaml: Story = {
  args: { source: PIPELINE },
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-json/yaml/content", "yamlContent"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [["@orz/ui-content", "Content"]],
          body: '<Content source={file} placement="viewer" />',
        }),
        language: "tsx",
      },
    },
  },
};

export const ParseError: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    source: textFile(
      "broken.json",
      "application/json",
      '{\n  "model": "model-large",\n  "stream": true,\n}\n',
    ),
  },
};

/** The same in a surface that lends a bar, as the viewer does: the error and the text share the pane. */
export const MatrixParseError: Story = {
  tags: ["edge", "!autodocs"],
  args: ParseError.args,
  render: function Render({ source }) {
    const slot = useContentTitleBarSlot();
    return (
      <ContentTitleBar source={source} slot={slot}>
        <Content source={source} placement="viewer" />
      </ContentTitleBar>
    );
  },
  // The highlighter arrives after the text, and draws the code in an element of its own.
  play: ({ canvasElement }) =>
    waitFor(
      () =>
        expect(canvasElement.querySelector("diffs-container")).not.toBeNull(),
      { timeout: 20_000 },
    ),
};

export const Toml: Story = {
  args: { source: SERVICE },
  parameters: {
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [
            ["@orz/ui-json/toml/content", "tomlContent"],
            ["@orz/ui-code", "codeContent"],
          ],
          uses: [["@orz/ui-content", "Content"]],
          body: '<Content source={file} placement="viewer" />',
        }),
        language: "tsx",
      },
    },
  },
};

/**
 * A JSON file embedded in a document: `attachmentCard` frames it as its text, Source held down;
 * pressed, the tree grows to the card's cut and scrolls there, its search and commands in the card's
 * header.
 */
export const JsonFileCard: Story = {
  tags: ["edge", "!autodocs"],
  args: { source: REQUEST },
  ...IN_CARD,
  parameters: cardCode("jsonContent", "@orz/ui-json/content"),
};

/** A YAML file in an embed card: its text, then the tree, its parser fetched only then. */
export const YamlFileCard: Story = {
  tags: ["edge", "!autodocs"],
  args: { source: PIPELINE },
  ...IN_CARD,
  parameters: cardCode("yamlContent", "@orz/ui-json/yaml/content"),
};

/** A TOML file in an embed card: its text, then the tree, its parser fetched only then. */
export const TomlFileCard: Story = {
  tags: ["edge", "!autodocs"],
  args: { source: SERVICE },
  ...IN_CARD,
  parameters: cardCode("tomlContent", "@orz/ui-json/toml/content"),
};
