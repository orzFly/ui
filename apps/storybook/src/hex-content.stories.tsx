import { bytesFile } from "@orz/fixtures/files.ts";
import { syntheticBytes } from "@orz/fixtures/hex.ts";
import { Content } from "@orz/ui-content";
import type { FileSource } from "@orz/ui-content/attachment";
import { HEX_PREVIEW_MAX_BYTES, hexContent } from "@orz/ui-hex/content";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withPaneHeight, withRenderers, withWidth } from "./decorators.tsx";
import { registrationSnippet } from "./snippets.ts";

const CACHE = bytesFile(
  "cache.bin",
  "application/octet-stream",
  syntheticBytes(12 * 1024),
);

/**
 * `hexContent` in the registry: in a viewer, a binary file that no renderer
 * before it takes is fetched and drawn as a hex dump. Over 64 MiB it stays a
 * download, and in a document it is always a link.
 */
const meta = {
  title: "ui-hex/Content",
  parameters: {
    layout: "padded",
    docs: {
      source: {
        code: registrationSnippet({
          renderers: [["@orz/ui-hex/content", "hexContent"]],
          uses: [["@orz/ui-content", "Content"]],
          body: '<Content source={file} placement="viewer" />',
        }),
        language: "tsx",
      },
    },
  },
  decorators: [
    withPaneHeight("24rem"),
    withWidth("max-w-3xl"),
    withRenderers(hexContent),
  ],
  render: (args) => <Content source={args.source} placement="viewer" />,
} satisfies Meta<{ source: FileSource }>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Hex: Story = {
  args: { source: CACHE },
};

export const TooLarge: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    source: { ...CACHE, name: "huge.bin", size: HEX_PREVIEW_MAX_BYTES + 1 },
  },
};
