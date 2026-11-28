import { CopyButton } from "@orz/ui/components/copy-button";
import { ToolbarButton, ToolbarLabel } from "@orz/ui/components/toolbar";
import { CodeBlock } from "@orz/ui-code";
import {
  ContentCollapse,
  ContentCollapseBody,
  ContentFrame,
  ContentHeader,
} from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  CodeIcon,
  DownloadIcon,
  FileCode2Icon,
  FileDiffIcon,
  Maximize2Icon,
} from "lucide-react";
import { fn } from "storybook/test";
import { withResizable, withWidth } from "./decorators.tsx";

const steps = (count: number) =>
  Array.from(
    { length: count },
    (_, i) => `export const step${i + 1} = () => run(${i + 1});`,
  ).join("\n");

const LONG = steps(40);
const SHORT = steps(6);

const download = (name: string) => (
  <ToolbarButton asChild size="icon-xs">
    <a href={`#${name}`} download={name} aria-label="Download">
      <DownloadIcon />
    </a>
  </ToolbarButton>
);

const code = (text: string) => (
  <CodeBlock filename="steps.ts" contents={text} copy={false} />
);

/** A block's commands as a patch card draws them: raw, Download, ⤢, and Copy, the last to go. */
const commands = (name: string) => (
  <>
    <ToolbarButton
      size="xs"
      aria-pressed={false}
      tooltip="The patch as written"
      className="font-normal"
    >
      <CodeIcon />
      <ToolbarLabel>raw</ToolbarLabel>
    </ToolbarButton>
    {download(name)}
    <ToolbarButton size="icon-xs" aria-label="Open in the viewer">
      <Maximize2Icon />
    </ToolbarButton>
    <CopyButton text={SHORT} asChild>
      <ToolbarButton
        size="icon-xs"
        aria-label="Copy"
        tooltip="Copy"
        priority={1}
      />
    </CopyButton>
  </>
);

const LONG_NAME = "2026-11-27-retry-rollout-for-fetch.patch";

/**
 * The parts every block in a document is built from: `ContentFrame`, its edge; `ContentHeader`, the
 * strip that names it; and `ContentCollapse` with `ContentCollapseBody`, which cut a long body at
 * the shared cap behind a bar that shows the rest, in place or in the viewer. A virtualized view
 * inside reads `useContentCollapse` to pick its box. `FenceFrame` and `DocumentCard` are these
 * parts put together.
 */
const meta = {
  title: "ui-content/ContentFrame",
  component: ContentFrame,
  args: {
    children: (
      <ContentCollapse collapse lines={40}>
        <ContentHeader icon={<FileCode2Icon />} name="steps.ts">
          {download("steps.ts")}
        </ContentHeader>
        <ContentCollapseBody>{code(LONG)}</ContentCollapseBody>
      </ContentCollapse>
    ),
  },
  argTypes: { children: { control: false } },
  decorators: [withWidth("max-w-xl")],
  parameters: { guidelines: "/guidelines/patterns/long-content/" },
} satisfies Meta<typeof ContentFrame>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A named block, cut past its line count: Show all draws the rest in place, Show less cuts it again. */
export const Playground: Story = {};

/** The header: the kind's icon in the marker, the name, a note such as a size, then the controls. */
export const Header: Story = {
  args: {
    children: (
      <>
        <ContentHeader icon={<FileCode2Icon />} name="steps.ts" meta="312 B">
          {download("steps.ts")}
        </ContentHeader>
        {code(SHORT)}
      </>
    ),
  },
};

/**
 * The header is a toolbar: short of room, its commands hide their words on a fine pointer, then go
 * into its ⋯ from the end, Copy last, while the name keeps its first characters. Drag the corner.
 */
export const HeaderCommands: Story = {
  args: {
    children: (
      <>
        <ContentHeader
          icon={<FileDiffIcon />}
          name="series.patch"
          meta="2.3 KB"
        >
          {commands("series.patch")}
        </ContentHeader>
        {code(SHORT)}
      </>
    ),
  },
  decorators: [withResizable(560)],
};

/** Headers short and long, named and not, at a phone's widths, for `visual-check`. */
export const HeaderWidths: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="flex flex-col gap-6">
      {[390, 420].map((width) => (
        <div key={width} className="flex flex-col gap-2" style={{ width }}>
          <ContentFrame {...args}>
            <ContentHeader
              icon={<FileDiffIcon />}
              name="series.patch"
              meta="2.3 KB"
            >
              {commands("series.patch")}
            </ContentHeader>
          </ContentFrame>
          <ContentFrame {...args}>
            <ContentHeader
              icon={<FileDiffIcon />}
              name={LONG_NAME}
              meta="2.3 KB"
            >
              {commands(LONG_NAME)}
            </ContentHeader>
          </ContentFrame>
          <ContentFrame {...args}>
            <ContentHeader icon={<FileDiffIcon />} lang="patch">
              {commands("series.patch")}
            </ContentHeader>
          </ContentFrame>
        </div>
      ))}
    </div>
  ),
};

/** Without a name, the language stands in its place, muted. */
export const Lang: Story = {
  args: {
    children: (
      <>
        <ContentHeader icon={<FileCode2Icon />} lang="ts" />
        {code(SHORT)}
      </>
    ),
  },
};

/** Given `onOpen`, the bar opens the whole block elsewhere, the viewer, rather than expanding. */
export const OnOpen: Story = {
  args: {
    children: (
      <ContentCollapse collapse onOpen={fn()}>
        <ContentHeader icon={<FileCode2Icon />} name="steps.ts" />
        <ContentCollapseBody>{code(LONG)}</ContentCollapseBody>
      </ContentCollapse>
    ),
  },
};

/**
 * `collapse="measure"`, for a body whose length is not known up front: cut once it proves taller
 * than one and a half times the cap, and measured again as it or the window changes.
 */
export const Measure: Story = {
  args: {
    children: (
      <ContentCollapse collapse="measure">
        <ContentHeader icon={<FileCode2Icon />} name="steps.ts" />
        <ContentCollapseBody>{code(LONG)}</ContentCollapseBody>
      </ContentCollapse>
    ),
  },
};

/** A measured body under one and a half times the cap is drawn whole, with no bar. */
export const MeasureShort: Story = {
  args: {
    children: (
      <ContentCollapse collapse="measure">
        <ContentHeader icon={<FileCode2Icon />} name="steps.ts" />
        <ContentCollapseBody>{code(SHORT)}</ContentCollapseBody>
      </ContentCollapse>
    ),
  },
};
