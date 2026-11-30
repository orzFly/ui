import { CodeBlock, FENCE_COLLAPSE_LINES, FenceFrame } from "@orz/ui-code";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileDiffIcon } from "lucide-react";
import { fn } from "storybook/test";
import { withWidth } from "./decorators.tsx";

const COMPOSE = `services:
  web:
    image: nginx:1.27
    ports:
      - "8080:80"
  worker:
    build: ./worker
    depends_on: [web]`;

const LONG = Array.from(
  { length: FENCE_COLLAPSE_LINES * 2 },
  (_, i) => `export const step${i + 1} = ${i + 1};`,
).join("\n");

/**
 * A code block's frame: an edge and the header every block takes, its marker, its name and its
 * commands. A block whose one command is Copy shows its tag and Copy in a chip on hover where the
 * pointer hovers, and in the header elsewhere. `codeContent`, `patchContent` and `mermaidContent`
 * put every fence in one; a code view inside leaves the frame and Copy to it.
 */
const meta = {
  title: "ui-code/FenceFrame",
  component: FenceFrame,
  args: {
    text: COMPOSE,
    lang: "yaml",
    children: (
      <CodeBlock filename="compose.yaml" contents={COMPOSE} copy={false} />
    ),
  },
  argTypes: {
    children: { control: false },
    icon: { control: false },
    meta: { control: false },
    actions: { control: false },
  },
  decorators: [withWidth("max-w-xl")],
  parameters: { guidelines: "/guidelines/patterns/code-blocks/" },
} satisfies Meta<typeof FenceFrame>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Hover the block, or Tab to Copy, to bring the chip up. Where the pointer cannot hover (the
 * toolbar's Touch), the same strip is the block's header.
 */
export const Playground: Story = {};

/** A block that names a file is headed by it, with a Download of the block under that name. */
export const Title: Story = { args: { title: "compose.yaml" } };

/**
 * A long block is cut at the shared cap, with a bar under it that names its lines; Show all draws
 * the rest in place.
 */
export const Collapsible: Story = {
  args: {
    text: LONG,
    lang: "ts",
    collapsible: true,
    children: <CodeBlock filename="steps.ts" contents={LONG} copy={false} />,
  },
};

/** An icon heads the block even without a filename, its language standing in for the name. */
export const Icon: Story = {
  args: { icon: <FileDiffIcon />, lang: "patch" },
};

/** `onOpen` adds ⤢, which opens the block in the attachment viewer. */
export const OnOpen: Story = {
  args: {
    text: LONG,
    lang: "ts",
    title: "steps.ts",
    collapsible: true,
    onOpen: fn(),
    children: <CodeBlock filename="steps.ts" contents={LONG} copy={false} />,
  },
};

/**
 * `openOnCut` sends the bar of a long block to the viewer rather than expanding it in place, for a
 * block the viewer draws better than the page, such as a patch.
 */
export const OpenOnCut: Story = {
  args: {
    text: LONG,
    lang: "ts",
    collapsible: "measure",
    onOpen: fn(),
    openOnCut: fn(),
    children: <CodeBlock filename="steps.ts" contents={LONG} copy={false} />,
  },
};
