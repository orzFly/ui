import { file } from "@orz/fixtures/files.ts";
import { Button } from "@orz/ui/components/button";
import { ToolbarButton } from "@orz/ui/components/toolbar";
import {
  Content,
  type ContentRenderer,
  type ContentSource,
  ContentTitleBar,
  ContentTitleBarControls,
  ContentTitleBarOutlet,
  useContentTitleBar,
  useContentTitleBarSlot,
  useSourceText,
} from "@orz/ui-content";
import {
  ContentFrame,
  ContentHeader,
  fileIcon,
} from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { createElement, useState } from "react";
import { withRenderers, withWidth } from "./decorators.tsx";

/**
 * Draws any file's text, with a wrap toggle in the surface's title bar when one is lent for this
 * source, and in a row of its own when none is.
 */
const wrapToggle: ContentRenderer = {
  name: "wrap-toggle",
  accepts: (source) => source.kind === "file",
  Component: ({ source }) => {
    const slot = useContentTitleBar(source);
    const text = useSourceText(source);
    const [wrap, setWrap] = useState(false);
    const toggle = (
      <ToolbarButton
        size="xs"
        aria-pressed={wrap}
        onClick={() => setWrap((w) => !w)}
      >
        Wrap
      </ToolbarButton>
    );
    return (
      <>
        {slot === undefined ? (
          <div className="mb-2 flex justify-end">{toggle}</div>
        ) : (
          <ContentTitleBarControls slot={slot}>
            {toggle}
          </ContentTitleBarControls>
        )}
        {text.status === "error" ? (
          <div className="flex items-center gap-2 text-sm text-destructive">
            {text.error.message}
            <Button size="xs" variant="outline" onClick={text.retry}>
              Retry
            </Button>
          </div>
        ) : (
          <pre
            className={
              wrap
                ? "text-xs whitespace-pre-wrap"
                : "overflow-x-auto text-xs whitespace-pre"
            }
          >
            {text.status === "ready" ? text.text : "loading…"}
          </pre>
        )}
      </>
    );
  },
};

let attempts = 0;

/** Fails every odd attempt and loads on every even one, so Retry has something to do. */
const FLAKY: ContentSource = {
  kind: "file",
  name: "flaky.txt",
  load: () => {
    attempts += 1;
    const attempt = attempts;
    return new Promise<string>((resolve, reject) =>
      setTimeout(
        () =>
          attempt % 2 === 1
            ? reject(new Error("503 Service Unavailable"))
            : resolve(`Loaded on attempt ${attempt}`),
        600,
      ),
    );
  },
};

const RENDERER = `import { ToolbarButton } from "@orz/ui/components/toolbar";
import {
  type ContentRenderer,
  ContentTitleBarControls,
  useContentTitleBar,
  useSourceText,
} from "@orz/ui-content";
import { useState } from "react";

const wrapToggle: ContentRenderer = {
  name: "wrap-toggle",
  accepts: (source) => source.kind === "file",
  Component: ({ source }) => {
    // Ask with the source you were given: the slot is lent to that object only.
    const slot = useContentTitleBar(source);
    const text = useSourceText(source);
    const [wrap, setWrap] = useState(false);
    // Drawn in the title bar, it reads the context there: pass it what it needs.
    const toggle = (
      <ToolbarButton aria-pressed={wrap} onClick={() => setWrap((w) => !w)}>
        Wrap
      </ToolbarButton>
    );
    return (
      <>
        {slot === undefined ? (
          <div>{toggle}</div> // no surface lent a bar: draw a row of your own
        ) : (
          <ContentTitleBarControls slot={slot}>{toggle}</ContentTitleBarControls>
        )}
        <pre>{text.text}</pre>
      </>
    );
  },
};`;

const PLAYGROUND = `import {
  Content,
  ContentTitleBar,
  ContentTitleBarOutlet,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import { ContentFrame, ContentHeader, fileIcon } from "@orz/ui-content/attachment";

// The surface: lends a slot in its header, a toolbar, to the renderer drawing \`source\`.
export function FilePanel({ source }: { source: FileSource }) {
  const slot = useContentTitleBarSlot();
  const Icon = fileIcon(source);
  return (
    <ContentFrame>
      <ContentHeader icon={<Icon />} name={source.name}>
        <ContentTitleBarOutlet slot={slot} />
      </ContentHeader>
      <ContentTitleBar source={source} slot={slot}>
        <Content source={source} placement="document" />
      </ContentTitleBar>
    </ContentFrame>
  );
}

// The renderer: puts its controls in that slot, as parts of the header's toolbar.
${RENDERER}`;

const NO_TITLE_BAR = `import { Content } from "@orz/ui-content";

// No ContentTitleBar around it: useContentTitleBar(source) is undefined,
// so the renderer takes its \`slot === undefined\` branch and draws its own row.
<Content source={file} placement="document" />

${RENDERER}`;

const USE_SOURCE_TEXT = `import { useSourceText } from "@orz/ui-content";

// Inside a renderer's Component:
const text = useSourceText(source); // { status: "loading" | "ready" | "error", text?, error?, retry }
if (text.status === "error") {
  return (
    <div>
      {text.error.message}
      <Button onClick={text.retry}>Retry</Button>
    </div>
  );
}
return <pre>{text.status === "ready" ? text.text : "loading…"}</pre>;`;

const code = (snippet: string) => ({
  docs: { source: { code: snippet, language: "tsx" } },
});

/**
 * Lends a spot in a surface's title bar to the renderer that draws `source`, for controls that
 * belong next to the surface's own. The renderer finds it with `useContentTitleBar(source)`.
 */
const meta = {
  title: "ui-content/ContentTitleBar",
  component: ContentTitleBar,
  args: { source: file("fetch-task.ts") },
  argTypes: { slot: { control: false }, children: { control: false } },
  decorators: [withWidth("max-w-xl"), withRenderers(wrapToggle)],
  parameters: { guidelines: "/guidelines/patterns/long-content/" },
} satisfies Meta<typeof ContentTitleBar>;

export default meta;
// The slot is the surface's own, made in the story where it lends it: only `source` is an arg.
type Story = StoryObj<{ source: ContentSource }>;

/** The toggle sits in the surface's header, next to the file name. */
export const Playground: Story = {
  render: function Render(args) {
    const slot = useContentTitleBarSlot();
    const name = args.source.kind === "file" ? args.source.name : "inline";
    return (
      <ContentFrame>
        <ContentHeader icon={createElement(fileIcon({ name }))} name={name}>
          <ContentTitleBarOutlet slot={slot} />
        </ContentHeader>
        <div className="p-3">
          <ContentTitleBar source={args.source} slot={slot}>
            <Content source={args.source} placement="document" />
          </ContentTitleBar>
        </div>
      </ContentFrame>
    );
  },
  parameters: code(PLAYGROUND),
};

/** No surface lends a bar, so the renderer draws a toggle row of its own. */
export const NoTitleBar: Story = {
  render: (args) => <Content source={args.source} placement="document" />,
  parameters: code(NO_TITLE_BAR),
};

/** A file whose first load fails: loading, then the error with Retry, then the text. */
export const UseSourceText: Story = {
  name: "useSourceText",
  render: () => <Content source={FLAKY} placement="document" />,
  parameters: code(USE_SOURCE_TEXT),
};
