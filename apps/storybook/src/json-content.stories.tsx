import serviceToml from "@orz/fixtures/config/service.toml?raw";
import { textFile } from "@orz/fixtures/files.ts";
import requestJson5 from "@orz/fixtures/json/agent-request.json5?raw";
import pipelineYaml from "@orz/fixtures/yaml/pipeline.yaml?raw";
import { codeContent } from "@orz/ui-code";
import { Content } from "@orz/ui-content";
import { attachmentCard, type FileSource } from "@orz/ui-content/attachment";
import { jsonContent } from "@orz/ui-json/content";
import { tomlContent } from "@orz/ui-json/toml/content";
import { yamlContent } from "@orz/ui-json/yaml/content";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import type { CSSProperties } from "react";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";
import { registrationSnippet } from "./snippets.ts";

const REQUEST = textFile("request.json5", "application/json5", requestJson5);
const PIPELINE = textFile("pipeline.yaml", "application/yaml", pipelineYaml);
const SERVICE = textFile("service.toml", "application/toml", serviceToml);
const CARD = attachmentCard();
// Uploaded under a generic type, as the CLI sends one: its name makes it text, which a card frames.
const REQUEST_UPLOAD = textFile(
  "request.json5",
  "application/octet-stream",
  requestJson5,
);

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

// The viewer sets the pane's height; on a docs page this stands in for it.
const paneHeight: Decorator = (Story) => (
  <div style={{ "--attachment-pane-height": "28rem" } as CSSProperties}>
    <Story />
  </div>
);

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
    paneHeight,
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
  args: { source: REQUEST_UPLOAD },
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
