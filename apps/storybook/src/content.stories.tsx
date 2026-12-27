import { BROKEN_PICTURE, file, PATCHES, tile } from "@orz/fixtures/files.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import { Frame } from "@orz/ui/components/frame";
import { codeContent } from "@orz/ui-code";
import {
  Content,
  ContentLoading,
  type ContentProps,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
  ContentTitleBar,
  useContentDepth,
  useContentDisplayOf,
  useContentMaxDepth,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  attachmentCard,
  audioContent,
  ContentTextGate,
  type FileSource,
  htmlContent,
  imageContent,
  pdfContent,
  videoContent,
} from "@orz/ui-content/attachment";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, waitFor } from "storybook/test";
import {
  withPaneHeight,
  withRenderers,
  withViewer,
  withWidth,
} from "./decorators.tsx";
import { registrationSnippet } from "./snippets.ts";

/** Accepts inline text tagged `shout` only: a narrow renderer, so it goes first. */
const shout: ContentRenderer = {
  name: "shout",
  accepts: (source) => source.kind === "inline" && source.lang === "shout",
  display: "inline",
  Component: ({ source, className }) => (
    <strong className={className} style={{ letterSpacing: "0.05em" }}>
      {source.kind === "inline" ? source.text.toUpperCase() : null}
    </strong>
  ),
};

/** Accepts every file and frames whatever the renderers after it draw. */
const framed: ContentRenderer = {
  name: "framed",
  accepts: (source) => source.kind === "file",
  Component: ({ Next, ...props }) => (
    <Frame asChild className="my-2 p-3">
      <figure>
        <Next {...props} />
        <figcaption className="mt-2 text-muted-foreground text-ui-sm">
          drawn by “framed”, then handed to Next
        </figcaption>
      </figure>
    </Frame>
  ),
};

const TOYS = withRenderers(shout, framed);

/** Takes every file; its component arrives a second and a half after it is first asked for. */
function slowToy(): ContentRenderer {
  return {
    name: "slow",
    accepts: (source) => source.kind === "file",
    loadComponent: () =>
      new Promise((resolve) =>
        setTimeout(
          () =>
            resolve(({ source, className }) => (
              <Frame className={className}>
                <p className="p-3">
                  {source.kind === "file" ? source.name : source.text}
                </p>
              </Frame>
            )),
          1500,
        ),
      ),
  };
}

/** Takes every file; its first fetch fails, as a chunk does offline, and a Retry gets it. */
function flakyToy(): ContentRenderer {
  let fetches = 0;
  return {
    name: "flaky",
    accepts: (source) => source.kind === "file",
    loadComponent: () => {
      fetches += 1;
      if (fetches === 1) {
        return Promise.reject(
          new Error(
            "Failed to fetch dynamically imported module: https://app.example/assets/log-view-C2mZp0aL.js",
          ),
        );
      }
      return Promise.resolve(({ source, className }) => (
        <Frame className={className}>
          <p className="p-3">
            {source.kind === "file" ? source.name : source.text}
          </p>
        </Frame>
      ));
    },
  };
}

/** Takes everything; its component never arrives, however often it is asked for. */
const absent: ContentRenderer = {
  name: "absent",
  accepts: () => true,
  display: "block",
  loadComponent: () =>
    Promise.reject(
      new Error("Failed to fetch dynamically imported module: log-view.js"),
    ),
};

const BUILD_LOG: ContentSource = {
  kind: "file",
  name: "build.log",
  mime: "text/x-log",
  url: "#build.log",
};

const NOT_SENT: ContentSource = { kind: "file", name: "notes.bin" };
const ANSWER: ContentSource = {
  kind: "inline",
  text: "const answer = 42;",
  lang: "ts",
};

const MIB = 1024 * 1024;

/** Text of no size: each gate below says what it knows of it. */
const HELD: FileSource = {
  kind: "file",
  name: "server.log",
  mime: "text/plain",
};

type Row = { label: string; source: ContentSource };

const ROWS: Row[] = [
  {
    label: "Inline, lang “shout”: the first renderer accepts it",
    source: { kind: "inline", text: "hello there", lang: "shout" },
  },
  {
    label: "Inline, lang “ts”: nothing accepts it, so the <pre> fallback",
    source: { kind: "inline", text: "const answer = 42;", lang: "ts" },
  },
  {
    label: "File with a url: framed, then Next reaches the download link",
    source: { kind: "file", name: "report.zip", url: "#report.zip" },
  },
  {
    label: "File without a url: framed, then Next reaches the bare name",
    source: { kind: "file", name: "notes.bin" },
  },
];

/** Draws a `.nest` file inside itself, until the registry's `maxDepth` says stop. */
const nest: ContentRenderer = {
  name: "nest",
  accepts: (source) => source.kind === "file" && source.name.endsWith(".nest"),
  Component: ({ source }) => {
    const depth = useContentDepth();
    const max = useContentMaxDepth() ?? 1;
    if (depth > max) {
      return (
        <span>
          stops at depth {depth}: past maxDepth {max}
        </span>
      );
    }
    return (
      <div className="border-l-2 pl-3">
        depth {depth} of {max}
        <Content source={source} placement="document" />
      </div>
    );
  },
};

const NEST = [nest];

// withRenderers takes no maxDepth, and only this page sets one.
const maxDepth2: Decorator = (Story) => (
  <ContentRenderers renderers={NEST} maxDepth={2}>
    <Story />
  </ContentRenderers>
);

const IMAGE = imageContent();
const HTML = htmlContent();
const HTML_NO_SCRIPTS = htmlContent({ sandbox: () => "" });
const PDF = pdfContent();
const VIDEO = videoContent();
const AUDIO = audioContent();
const CARD = attachmentCard();

const renderRows = (args: ContentProps) => (
  <div className="flex flex-col gap-4 text-ui">
    {ROWS.map((row) => (
      <section key={row.label} className="flex flex-col gap-1">
        <h3 className="font-medium">{row.label}</h3>
        <Content source={row.source} placement={args.placement} />
      </section>
    ))}
  </div>
);

const TOY_RENDERERS = `const shout: ContentRenderer = {
  name: "shout",
  accepts: (source) => source.kind === "inline" && source.lang === "shout",
  display: "inline",
  Component: ({ source, className }) => (
    <strong className={className}>
      {source.kind === "inline" ? source.text.toUpperCase() : null}
    </strong>
  ),
};

// Takes every file, frames it, and hands it on to the renderers after it.
const framed: ContentRenderer = {
  name: "framed",
  accepts: (source) => source.kind === "file",
  Component: ({ Next, ...props }) => (
    <figure>
      <Next {...props} />
      <figcaption>drawn by “framed”, then handed to Next</figcaption>
    </figure>
  ),
};`;

const PLAYGROUND = `import { Content, type ContentRenderer, ContentRenderers } from "@orz/ui-content";

${TOY_RENDERERS}

// A narrow renderer goes first: the first one that accepts a source draws it.
const renderers = [shout, framed];

<ContentRenderers renderers={renderers}>
  <Content source={{ kind: "inline", text: "hello there", lang: "shout" }} placement="document" />
</ContentRenderers>`;

const DISPATCH = `import { Content, ContentRenderers } from "@orz/ui-content";

const renderers = [shout, framed];

<ContentRenderers renderers={renderers}>
  <Content source={{ kind: "inline", text: "hello there", lang: "shout" }} placement="document" />
  <Content source={{ kind: "file", name: "report.zip", url: "/files/report.zip" }} placement="document" />
</ContentRenderers>`;

const FALLBACKS = `import { Content, ContentFallback } from "@orz/ui-content";

// no renderers registered: ContentFallback draws it
<Content source={{ kind: "inline", text: "const answer = 42;", lang: "ts" }} placement="document" />

// Inside a renderer's Component, a renderer stepping aside:
return <ContentFallback {...props} />;`;

const DEPTH = `import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  useContentDepth,
  useContentMaxDepth,
} from "@orz/ui-content";

const nest: ContentRenderer = {
  name: "nest",
  accepts: (source) => source.kind === "file" && source.name.endsWith(".nest"),
  Component: ({ source }) => {
    // File sources drawn by a renderer around this point, this one included.
    const depth = useContentDepth();
    // The nearest <ContentRenderers maxDepth>; <Content> itself never enforces it.
    const max = useContentMaxDepth() ?? 1;
    if (depth > max) return <span>stops at depth {depth}: past maxDepth {max}</span>;
    return (
      <div>
        depth {depth} of {max}
        <Content source={source} placement="document" />
      </div>
    );
  },
};

const renderers = [nest];

<ContentRenderers renderers={renderers} maxDepth={2}>
  <Content source={{ kind: "file", name: "chain.nest" }} placement="document" />
</ContentRenderers>`;

const DISPLAY = `import { useContentDisplay, useContentDisplayOf } from "@orz/ui-content";

const display = useContentDisplay(source, "document"); // "block" | "inline" | null
const displayOf = useContentDisplayOf(); // one function for many sources in one render`;

const LAZY_RENDERER = `import { Content, type ContentRenderer, ContentRenderers } from "@orz/ui-content";

// Only this description is in the entry chunk; log-view.tsx is a chunk of its own.
const logContent: ContentRenderer = {
  name: "log",
  accepts: (source) => source.kind === "file" && source.name.endsWith(".log"),
  display: "block",
  loadComponent: () => import("./log-view.tsx").then((view) => view.LogView),
};

const renderers = [logContent];`;

const LOAD_COMPONENT = `${LAZY_RENDERER}

// ContentLoading until log-view.tsx arrives, then the view.
<ContentRenderers renderers={renderers}>
  <Content source={file} placement="document" />
</ContentRenderers>`;

const LOAD_COMPONENT_FAILED = `${LAZY_RENDERER}

// When log-view.tsx does not arrive: LoadFailure, its Retry, and the download link under it.
<ContentRenderers renderers={renderers}>
  <Content source={file} placement="document" />
</ContentRenderers>`;

const code = (snippet: string) => ({
  docs: { source: { code: snippet, language: "tsx" } },
});

const CARD_SNIPPET = registrationSnippet({
  renderers: [
    ["@orz/ui-content/attachment", "attachmentCard()"],
    ["@orz/ui-markdown", "markdownContent()"],
    ["@orz/ui-code", "patchContent"],
    ["@orz/ui-code", "codeContent"],
  ],
  uses: [
    ["@orz/ui-content", "Content"],
    ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
  ],
  body: '<AttachmentViewerProvider>\n  <Content source={file} placement="document" />\n</AttachmentViewerProvider>',
});

const LOADING_SNIPPET = registrationSnippet({
  renderers: [
    ["@orz/ui-content/attachment", "attachmentCard()"],
    ["@orz/ui-markdown", "markdownContent()"],
    ["@orz/ui-code", "codeContent"],
  ],
  uses: [
    ["@orz/ui-content", "Content"],
    ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
  ],
  body: '<AttachmentViewerProvider>\n  <Content source={{ ...file, pending: true }} placement="document" />\n</AttachmentViewerProvider>',
});

const IMAGE_SNIPPET = registrationSnippet({
  renderers: [["@orz/ui-content/attachment", "imageContent()"]],
  uses: [
    ["@orz/ui-content", "Content"],
    ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
  ],
  body: '<AttachmentViewerProvider>\n  <Content source={file} placement="document" />\n</AttachmentViewerProvider>',
});

const IMAGE_DIMENSIONS_SNIPPET = registrationSnippet({
  renderers: [["@orz/ui-content/attachment", "imageContent()"]],
  uses: [
    ["@orz/ui-content", "Content"],
    ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
  ],
  body: `<AttachmentViewerProvider>
  <Content
    source={{
      kind: "file",
      name: "settings.png",
      url: "/files/42/view",
      dimensions: { width: 720, height: 460 },
    }}
    placement="document"
  />
</AttachmentViewerProvider>`,
});

const frameSnippet = (renderer: string) =>
  registrationSnippet({
    renderers: [["@orz/ui-content/attachment", renderer]],
    uses: [["@orz/ui-content", "Content"]],
    body: '<Content source={file} placement="viewer" />',
  });

const HTML_CARD_SNIPPET = registrationSnippet({
  renderers: [
    ["@orz/ui-content/attachment", "attachmentCard()"],
    ["@orz/ui-content/attachment", "htmlContent()"],
    ["@orz/ui-code", "codeContent"],
  ],
  uses: [
    ["@orz/ui-content", "Content"],
    ["@orz/ui-content/attachment", "AttachmentViewerProvider"],
  ],
  body: '<AttachmentViewerProvider>\n  <Content source={file} placement="document" />\n</AttachmentViewerProvider>',
});

const mediaSnippet = (renderer: string) =>
  registrationSnippet({
    renderers: [["@orz/ui-content/attachment", renderer]],
    uses: [["@orz/ui-content", "Content"]],
    body: '<Content source={file} placement="document" />',
  });

/**
 * `<Content>` draws a source with the first registered renderer that accepts it. Renderers are
 * registered with `<ContentRenderers>`; a renderer's `Next` draws the same source with the ones
 * after it, and the built-in fallback ends the list.
 */
const meta = {
  title: "ui-content/Content",
  component: Content,
  args: {
    source: { kind: "inline", text: "hello there", lang: "shout" },
    placement: "document",
  },
  argTypes: {
    placement: { control: "inline-radio", options: ["document", "viewer"] },
  },
  decorators: [withWidth("max-w-xl")],
} satisfies Meta<typeof Content>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A toy inline renderer and a frame that hands every file to `Next`. */
export const Playground: Story = {
  decorators: [TOYS],
  parameters: code(PLAYGROUND),
};

/** One registry, four sources: the first renderer that accepts each one draws it. */
export const Dispatch: Story = {
  render: renderRows,
  decorators: [TOYS],
  parameters: code(DISPATCH),
};

/** With no `<ContentRenderers>` around them, every source reaches the built-in fallback. */
export const Fallbacks: Story = {
  render: renderRows,
  parameters: code(FALLBACKS),
};

/**
 * A renderer that draws its file inside itself. `useContentDepth` counts the files drawn around
 * it, and `useContentMaxDepth` reads the registry's `maxDepth`, which is where it stops.
 */
export const Depth: Story = {
  args: { source: { kind: "file", name: "chain.nest" } },
  decorators: [maxDepth2],
  parameters: code(DEPTH),
};

/**
 * How each source would lay out, asked without drawing it: `"inline"`, `"block"`, or `null` when
 * no renderer accepts it. A paragraph asks this before it decides to stay a `<p>`.
 */
export const Display: Story = {
  render: function Render(args) {
    const displayOf = useContentDisplayOf();
    return (
      <table className="text-ui">
        <tbody>
          {ROWS.map((row) => (
            <tr key={row.label} className="border-b align-top">
              <td className="py-2 pr-4">{row.label}</td>
              <td className="py-2 pr-4 font-mono">
                {displayOf(row.source, args.placement) ?? "null"}
              </td>
              <td className="py-2">
                <Content source={row.source} placement={args.placement} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  },
  decorators: [TOYS],
  parameters: code(DISPLAY),
};

/**
 * `attachmentCard` frames a file embedded in a document and hands it to the renderer that draws
 * it: markdown, code, and patches, which put their controls in the card's title bar.
 */
export const AttachmentCard: Story = {
  render: () => (
    <div className="flex flex-col">
      {[file("appendix.md"), file("fetch-task.ts"), ...PATCHES].map((f) => (
        <Content key={f.name} source={f} placement="document" />
      ))}
    </div>
  ),
  decorators: [withViewer({}), withRenderers(...ATTACHMENT_RENDERERS)],
  parameters: code(CARD_SNIPPET),
};

/**
 * A file the app is still looking up (`pending`): the card has the name and the download its
 * address gives, and the renderer inside draws `ContentLoading` as it does while it reads the
 * text, loading nothing. The lines fade in only after half a second.
 */
export const Loading: Story = {
  args: { source: { ...file("appendix.md"), pending: true } },
  decorators: [withViewer({}), withRenderers(...ATTACHMENT_RENDERERS)],
  parameters: code(LOADING_SNIPPET),
};

/**
 * Text over the card's size cap is not loaded until asked: the card says so and offers the
 * download. Once previewed, its expand opens the viewer on the text without asking again.
 */
export const AttachmentCardTooLarge: Story = {
  args: {
    source: {
      ...file("fetch-task.ts"),
      name: "generated.ts",
      size: 2 * 1024 * 1024,
    },
  },
  decorators: [withViewer({}), withRenderers(CARD, codeContent)],
  tags: ["edge", "!autodocs"],
};

/**
 * Text whose size the app does not know waits to be asked, as text over the cap does: nothing
 * says it is small enough to draw at once.
 */
export const AttachmentCardUnknownSize: Story = {
  args: { source: { ...file("fetch-task.ts"), size: undefined } },
  decorators: [withViewer({}), withRenderers(CARD, codeContent)],
  tags: ["edge", "!autodocs"],
};

/**
 * An image in a document, a link to the file; a plain click opens it in the viewer, where it
 * zooms and pans, and closing the viewer hands the focus back to the image. The file gives its
 * `dimensions`, so its place is held until it arrives and it loads once scrolled near.
 */
export const Image: Story = {
  args: { source: file("gradient.png") },
  decorators: [withViewer({}), withRenderers(IMAGE)],
  parameters: code(IMAGE_SNIPPET),
};

/**
 * An image the app is still looking up, its `dimensions` known already: its place is held under a
 * skeleton, which fades in after half a second, and nothing is loaded. An image on its way looks
 * the same.
 */
export const ImageDimensions: Story = {
  args: { source: { ...file("settings-after.svg"), pending: true } },
  decorators: [withViewer({}), withRenderers(IMAGE)],
  parameters: code(IMAGE_DIMENSIONS_SNIPPET),
};

/** An image that does not load keeps the place its `dimensions` gave it, framed. */
export const ImageFailed: Story = {
  args: { source: BROKEN_PICTURE },
  decorators: [withViewer({}), withRenderers(IMAGE)],
  tags: ["edge", "!autodocs"],
};

/**
 * HTML in a sandboxed frame, on an opaque origin, filling the viewer's pane; Source in the title
 * bar shows the page's text.
 */
export const Html: Story = {
  args: { source: file("demo.html"), placement: "viewer" },
  decorators: [withPaneHeight("24rem"), withRenderers(HTML)],
  parameters: code(frameSnippet("htmlContent()")),
};

/**
 * The frame's sandbox tokens, which `sandbox` gives per file: none here, so the page's script
 * never runs. `allow-same-origin` belongs only on a file served from a site of its own.
 */
export const HtmlSandbox: Story = {
  args: { source: file("demo.html"), placement: "viewer" },
  decorators: [withPaneHeight("24rem"), withRenderers(HTML_NO_SCRIPTS)],
  parameters: code(frameSnippet('htmlContent({ sandbox: () => "" })')),
};

/**
 * A page the app shows without running its scripts, as a mail message does with its attachments:
 * the file says so with `scriptsOff`, and the renderer says it over the page.
 */
export const HtmlScriptsOff: Story = {
  args: {
    source: { ...file("demo.html"), scriptsOff: true },
    placement: "viewer",
  },
  decorators: [withPaneHeight("24rem"), withRenderers(HTML)],
  parameters: code(
    frameSnippet("htmlContent()").replace(
      "{file}",
      "{{ ...file, scriptsOff: true }}",
    ),
  ),
};

/**
 * An HTML page embedded in a document: `attachmentCard` frames it, the page in a frame the height
 * of the card's cut, so the card draws no bar under it, loaded once scrolled near. Its size is
 * not weighed, the browser streaming the page; Source in the card's header shows the page's text,
 * which waits on the card's limits as text does, and ⤢ opens the viewer on what the card shows.
 */
export const AttachmentCardHtml: Story = {
  args: { source: file("demo.html") },
  decorators: [withViewer({}), withRenderers(CARD, HTML, codeContent)],
  parameters: code(HTML_CARD_SNIPPET),
};

/** The browser's own PDF viewer in a frame. Viewer placement only. */
export const Pdf: Story = {
  args: { source: file("paper.pdf"), placement: "viewer" },
  decorators: [withPaneHeight("24rem"), withRenderers(PDF)],
  parameters: code(frameSnippet("pdfContent()")),
};

export const Video: Story = {
  args: { source: file("clip.webm") },
  decorators: [withRenderers(VIDEO)],
  parameters: code(mediaSnippet("videoContent()")),
};

export const Audio: Story = {
  args: { source: file("tone.ogg") },
  decorators: [withRenderers(AUDIO)],
  parameters: code(mediaSnippet("audioContent()")),
};

/**
 * A renderer whose component is fetched the first time it draws (`loadComponent`):
 * `ContentLoading` holds its place until the component arrives, a second and a half later here.
 */
export const LoadComponent: Story = {
  args: { source: BUILD_LOG },
  render: function Render(args) {
    // A renderer of its own each time the story mounts, so each visit waits again.
    const [renderers] = useState(() => [slowToy()]);
    return (
      <ContentRenderers renderers={renderers}>
        <Content {...args} />
      </ContentRenderers>
    );
  },
  tags: ["edge", "!autodocs"],
  parameters: code(LOAD_COMPONENT),
};

/**
 * A renderer whose component does not arrive: `LoadFailure` with Retry over the file's download
 * link, centred in the viewer's pane. The first fetch fails here, and Retry gets the component.
 */
export const LoadComponentFailed: Story = {
  args: { source: BUILD_LOG },
  render: function Render(args) {
    // A renderer of its own each time the story mounts, so each visit fails first again.
    const [renderers] = useState(() => [flakyToy()]);
    return (
      <ContentRenderers renderers={renderers}>
        <Content {...args} />
      </ContentRenderers>
    );
  },
  tags: ["edge", "!autodocs"],
  parameters: code(LOAD_COMPONENT_FAILED),
};

/**
 * What stands in a file's place, for the computed-style probe: the wait; a renderer that never
 * arrives, in a document over text and over a link, and in the viewer over a link and over
 * nothing; and text held back in either place, until it is asked for and for good.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withRenderers(absent)],
  render: (args) => (
    <div className="grid gap-6">
      <ContentLoading />
      <Content {...args} source={ANSWER} placement="document" />
      <Content {...args} source={BUILD_LOG} placement="document" />
      {[BUILD_LOG, NOT_SENT].map((source) => (
        <div key={source.kind === "file" ? source.name : ""} className="h-56">
          <Content {...args} source={source} placement="viewer" />
        </div>
      ))}
      <ContentTextGate file={HELD} size={2 * MIB} placement="document" />
      <ContentTextGate file={HELD} placement="document" />
      <ContentTextGate file={HELD} size={11 * MIB} placement="document" />
      <ContentTextGate file={HELD} size={2 * MIB} placement="viewer" />
      <ContentTextGate file={HELD} placement="viewer" />
      <ContentTextGate file={HELD} size={11 * MIB} placement="viewer" />
      <ContentTextGate file={HELD} placement="viewer" refuse />
    </div>
  ),
};

const PICTURE = tile("a picture.svg", "#9db8dc", 40, 30);
const PAGE = file("demo.html");
const PAPER = file("paper.pdf");
const CLIP = file("clip.webm");
const UNPLAYABLE: FileSource = {
  kind: "file",
  name: "clip.avi",
  mime: "video/x-msvideo",
  url: "data:video/x-msvideo;base64,AAAA",
};

/**
 * What the media renderers draw, for the computed-style probe. In a document under a viewer: a
 * picture that links to it, a page in its card and a video still looked up. In a viewer of the
 * app's own: a picture, a page and a PDF each in an edge, a video that cannot play, one that can
 * and a sound; then the page and the PDF lent a title bar, where the pane is their edge.
 */
export const MatrixMedia: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [
    withPaneHeight("8rem"),
    withRenderers(CARD, IMAGE, HTML, PDF, VIDEO, AUDIO),
  ],
  render: function Render(args) {
    const page = useContentTitleBarSlot();
    const paper = useContentTitleBarSlot();
    return (
      <div className="grid gap-4">
        <AttachmentViewerProvider>
          <Content {...args} source={PICTURE} placement="document" />
          <Content {...args} source={PAGE} placement="document" />
          <Content
            {...args}
            source={{ ...CLIP, pending: true }}
            placement="document"
          />
        </AttachmentViewerProvider>
        <Content {...args} source={PICTURE} placement="viewer" />
        <Content {...args} source={PAGE} placement="viewer" />
        <Content {...args} source={PAPER} placement="viewer" />
        <Content {...args} source={UNPLAYABLE} placement="viewer" />
        <Content {...args} source={CLIP} placement="viewer" />
        <Content {...args} source={file("tone.ogg")} placement="viewer" />
        <ContentTitleBar source={PAGE} slot={page}>
          <Content {...args} source={PAGE} placement="viewer" />
        </ContentTitleBar>
        <ContentTitleBar source={PAPER} slot={paper}>
          <Content {...args} source={PAPER} placement="viewer" />
        </ContentTitleBar>
      </div>
    );
  },
  play: async ({ canvas, canvasElement }) => {
    // The renderers are fetched and the files read first, past a second on a busy machine.
    const patient = { timeout: 20_000 };
    await canvas.findByText(
      "This browser can't play this file.",
      undefined,
      patient,
    );
    await waitFor(() => {
      const drawn = (selector: string) =>
        canvasElement.querySelectorAll(selector).length;
      expect(drawn("iframe")).toBe(5);
      expect(drawn('[data-slot="audio-player"]')).toBe(1);
      expect(canvasElement.querySelector("video")?.readyState).toBeGreaterThan(
        0,
      );
    }, patient);
  },
};
