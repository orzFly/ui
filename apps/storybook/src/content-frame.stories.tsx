import { CodeBlock } from "@orz/ui-code";
import {
  ContentCollapse,
  ContentCollapseBody,
  ContentCopy as ContentCopyView,
  ContentDownload as ContentDownloadView,
  ContentFrame,
  ContentHeader,
  ContentName as ContentNameView,
  ContentOpen as ContentOpenView,
  ContentSourceToggle as ContentSourceToggleView,
} from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileCode2Icon, FileDiffIcon, FileTextIcon } from "lucide-react";
import { useState } from "react";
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
  <ContentDownloadView name={name} href={`#${name}`} />
);

const code = (text: string) => (
  <CodeBlock filename="steps.ts" contents={text} copy={false} />
);

/** A block's commands as a patch card draws them: Source, Download, ⤢, and Copy, the last to go. */
const commands = (name: string) => (
  <>
    <ContentSourceToggleView on={false} onToggle={fn()} />
    {download(name)}
    <ContentOpenView href={`#view/${name}`} onOpen={fn()} />
    <ContentCopyView text={SHORT} />
  </>
);

const NOTES = `# Retry design

The fetch task now retries once before it gives up.`;

const LONG_NAME = "2026-11-27-retry-rollout-for-fetch.patch";

/**
 * The parts every block in a document is built from: `ContentFrame`, its edge; `ContentHeader`, the
 * strip that names it; and `ContentCollapse` with `ContentCollapseBody`, which cut a long body at
 * the shared cap behind a bar that shows the rest, in place or in the viewer. A virtualized view
 * inside reads `useContentCollapse` to pick its box. The header's commands come from one set,
 * each fixing its own icon, words and place: `ContentSourceToggle`, `ContentDownload`,
 * `ContentOpen` and `ContentCopy`, with `ContentName` for a name that links to the block.
 * `FenceFrame` and `DocumentCard` are these parts put together.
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
 * The header is a toolbar: short of room, Source hides its word on a fine pointer, then Download
 * and ⤢ go into its ⋯, Copy last, while the name keeps its first characters. Drag the corner.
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

/**
 * `ContentName`: with an address, a link whose plain click opens the viewer (`onOpen`) and whose
 * modified or middle click follows it; without one, plain text. Either keeps the whole name as a
 * tooltip.
 */
export const ContentName: Story = {
  args: {
    children: (
      <>
        <ContentHeader
          icon={<FileCode2Icon />}
          name={
            <ContentNameView href="#view/steps.ts" onOpen={fn()}>
              steps.ts
            </ContentNameView>
          }
          meta="312 B"
        />
        {code(SHORT)}
      </>
    ),
  },
};

/**
 * `ContentSourceToggle`: the text as written in place of what it draws, held down while it shows.
 * Its name stays Source either way.
 */
export const ContentSourceToggle: Story = {
  render: function Render(args) {
    const [on, setOn] = useState(false);
    return (
      <ContentFrame {...args}>
        <ContentHeader icon={<FileTextIcon />} name="notes.md">
          <ContentSourceToggleView on={on} onToggle={() => setOn(!on)} />
          <ContentCopyView text={NOTES} />
        </ContentHeader>
        {on ? (
          <CodeBlock filename="notes.md" contents={NOTES} copy={false} />
        ) : (
          <div className="p-3 text-ui">
            The fetch task now retries once before it gives up.
          </div>
        )}
      </ContentFrame>
    );
  },
};

/**
 * `ContentDownload`: the file at `href`, or `text` saved under `name`, a link either way. Among the
 * first commands into the ⋯.
 */
export const ContentDownload: Story = {
  args: {
    children: (
      <>
        <ContentHeader icon={<FileCode2Icon />} name="steps.ts">
          <ContentDownloadView name="steps.ts" text={SHORT} />
        </ContentHeader>
        {code(SHORT)}
      </>
    ),
  },
};

/**
 * `ContentOpen`: the block in the viewer. With `href` it is the link the name is, a plain click
 * opening the viewer; without, a button.
 */
export const ContentOpen: Story = {
  args: {
    children: (
      <>
        <ContentHeader icon={<FileDiffIcon />} name="series.patch">
          <ContentOpenView href="#view/series.patch" onOpen={fn()} />
        </ContentHeader>
        {code(SHORT)}
      </>
    ),
  },
};

/**
 * `ContentCopy`: the text as written, the header's last command and the last into its ⋯. Outside a
 * bar it is a small button of its own.
 */
export const ContentCopy: Story = {
  args: {
    children: (
      <>
        <ContentHeader icon={<FileCode2Icon />} name="steps.ts">
          <ContentCopyView text={SHORT} />
        </ContentHeader>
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
