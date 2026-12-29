import deployJson from "@orz/fixtures/config/deploy.json?raw";
import {
  BROKEN_PICTURE,
  bytesFile,
  file,
  group,
  MIXED,
  PLAIN_DIFF,
  SETTINGS_PAIR,
  textFile,
  tile,
} from "@orz/fixtures/files.ts";
import { syntheticBytes } from "@orz/fixtures/hex.ts";
import { largeLog } from "@orz/fixtures/logs.ts";
import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import pipelineYaml from "@orz/fixtures/yaml/pipeline.yaml?raw";
import { Button } from "@orz/ui/components/button";
import { Toolbar } from "@orz/ui/components/toolbar";
import { logContent } from "@orz/ui-ansi";
import {
  ContentRenderers,
  ContentTitleBarOutlet,
  type ContentTitleBarSlot,
  isTextFile,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import {
  type AttachmentItem,
  AttachmentList,
  AttachmentViewerProvider,
  AttachmentViewerScope,
  type AttachmentViewerState,
  AttachmentViewer as AttachmentViewerView,
  type CompareItem,
  type ComparePair,
  type ImageLook,
  type InlineSource,
  TEXT_PREVIEW_HARD_MAX_BYTES,
  TEXT_PREVIEW_MAX_BYTES,
  useAttachmentViewer,
  useCanPreview,
  useStoredImageLook,
  useViewerCompare,
  useViewHref,
  ZoomCanvas,
} from "@orz/ui-content/attachment";
import {
  type CompareMode,
  CompareModeProvider,
  type CompareSide,
  MediaCompare,
} from "@orz/ui-content/compare";
import { hexContent } from "@orz/ui-hex/content";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { type CSSProperties, type ReactNode, useRef } from "react";
import { expect, fireEvent, fn, waitFor, within } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";

const ARCHIVE: AttachmentItem[] = [
  { ...file("bundle.zip"), key: "bundle.zip" },
];

const HEX = [hexContent];
const withHex = (children: ReactNode) => (
  <ContentRenderers renderers={HEX}>{children}</ContentRenderers>
);

const MIXED_ITEMS: AttachmentItem[] = MIXED.map((f) => ({ ...f, key: f.name }));

// Text whose size the app does not know yet.
const UNSIZED_TS = {
  ...file("fetch-task.ts"),
  name: "generated.ts",
  size: undefined,
};

/** About `bytes` of log lines, made on demand. */
function logLines(bytes: number): string {
  const line = (i: number) =>
    `2026-09-01T00:00:00Z worker-${i % 8} INFO request ${i} served in ${i % 97} ms\n`;
  const lines: string[] = [];
  let size = 0;
  for (let i = 0; size < bytes; i++) {
    const next = line(i);
    lines.push(next);
    size += next.length;
  }
  return lines.join("");
}

const LARGE_ITEMS: AttachmentItem[] = [
  {
    kind: "file",
    key: "server.log",
    name: "server.log",
    mime: "text/plain",
    size: 3 * 1024 * 1024,
    load: async () => logLines(3 * 1024 * 1024),
  },
  {
    kind: "file",
    key: "dump.log",
    name: "dump.log",
    mime: "text/plain",
    size: 12 * 1024 * 1024,
    load: async () => logLines(12 * 1024 * 1024),
  },
];

/** Views that fill the pane: a tree, a log, a hex dump, a PDF and code. */
const FLUSH = [
  textFile("deploy.json", "application/json", deployJson),
  textFile("server.log", "text/plain", largeLog(40)),
  textFile("pipeline.yaml", "application/yaml", pipelineYaml),
  bytesFile("firmware.bin", "application/octet-stream", syntheticBytes(4096)),
  file("paper.pdf"),
  file("fetch-task.ts"),
];
const FLUSH_RENDERERS = [logContent, ...ATTACHMENT_RENDERERS, hexContent];

/** Text written into a document, drawn as a file is: a titled fence and an untitled one. */
const INLINE: InlineSource[] = [
  {
    kind: "inline",
    text: "export const PAUSE_MS = 500;\nexport const ATTEMPTS = 2;",
    lang: "ts",
    title: "retry.ts",
  },
  { kind: "inline", text: PLAIN_DIFF, lang: "diff" },
];

const SCREENSHOT: AttachmentItem[] = [
  { ...SETTINGS_PAIR.after.file, key: "settings-after.svg" },
];

/** A drawing's version, as a diagram renderer would hand it over, with the source it comes from. */
const flow = (label: string, boxes: number): CompareItem => ({
  label,
  size: { width: 120 * boxes, height: 80 },
  source: {
    kind: "inline",
    text: `flowchart LR\n  ${"ABCDEFGH".slice(0, boxes).split("").join(" --> ")}`,
    lang: "mermaid",
    type: "flowchart",
  },
  content: (
    <svg
      viewBox={`0 0 ${120 * boxes} 80`}
      width={120 * boxes}
      height={80}
      role="img"
      aria-label={`Flow, ${label}`}
    >
      {Array.from({ length: boxes }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the boxes are positional
        <g key={i}>
          <rect
            x={i * 120 + 10}
            y={20}
            width={80}
            height={40}
            rx={6}
            fill="#e8eef7"
            stroke="#1f3d6b"
          />
          {i > 0 && <path d={`M${i * 120 - 30} 40h40`} stroke="#1f3d6b" />}
        </g>
      ))}
    </svg>
  ),
});

const SETTINGS: ComparePair = {
  before: { label: "v1", ...SETTINGS_PAIR.before },
  after: { label: "v2", ...SETTINGS_PAIR.after },
};
const FLOW: ComparePair = {
  title: "flow.mmd",
  before: flow("v1", 3),
  after: flow("v2", 4),
};
const PAIRS: ComparePair[] = [SETTINGS, FLOW];

/** A side of a comparison in the viewer, drawn on the page. */
const onPage = (item: CompareItem, alt: string): CompareSide => ({
  label: item.label,
  size: item.size,
  content:
    item.content ??
    (item.file?.url !== undefined ? (
      <img src={item.file.url} alt={alt} />
    ) : null),
});

const COMPARE = `import {
  AttachmentViewer,
  type AttachmentViewerState,
  type ComparePair,
} from "@orz/ui-content/attachment";
import { MediaCompare } from "@orz/ui-content/compare";

const pairs: ComparePair[] = [
  {
    before: { label: "v1", file: before, size: { width: 720, height: 400 } },
    after: { label: "v2", file: after, size: { width: 720, height: 460 } },
  },
  // A side drawn as a node (an SVG) zooms as vectors, side by side its only mode. Its source
  // is what the footer names and copies.
  {
    title: "flow.mmd",
    before: {
      label: "v1",
      content: <svg …/>,
      size,
      source: { kind: "inline", text: v1, lang: "mermaid", type: "flowchart" },
    },
    after: …,
  },
];

const [state, setState] = useState<AttachmentViewerState | null>(null);

<MediaCompare
  before={…}
  after={…}
  onOpen={(solo) => setState({ compare: pairs, index: 0, ...(solo && { solo }) })}
/>
<AttachmentViewer
  state={state}
  onNavigate={(index) => setState((s) => s && { ...s, index })}
  onClose={() => setState(null)}
/>

// Below an AttachmentViewerProvider instead:
useAttachmentViewer()?.openCompare(pairs, 0, { solo });`;

const PLAYGROUND = `import { ContentRenderers } from "@orz/ui-content";
import {
  type AttachmentItem,
  AttachmentList,
  AttachmentViewerProvider,
  attachmentCard,
  imageContent,
  useStoredImageLook,
} from "@orz/ui-content/attachment";
import { markdownContent } from "@orz/ui-markdown";
import { codeContent } from "@orz/ui-code";

// The viewer draws each file through <Content>, so it needs the renderers above it.
const renderers = [attachmentCard(), imageContent(), markdownContent(), codeContent];

export function Attachments({ files }: { files: AttachmentItem[] }) {
  // The image viewer's background and scaling, remembered in localStorage under this key.
  const [imageLook, setImageLook] = useStoredImageLook("my-app-image-look");
  return (
    <ContentRenderers renderers={renderers}>
      <AttachmentViewerProvider imageLook={imageLook} onImageLookChange={setImageLook}>
        <AttachmentList items={files} />
      </AttachmentViewerProvider>
    </ContentRenderers>
  );
}`;

const USE_ATTACHMENT_VIEWER = `import { useAttachmentViewer } from "@orz/ui-content/attachment";

const viewer = useAttachmentViewer(); // null outside a provider
viewer?.open(files, index); // pages through files
viewer?.show(file); // pages through group(file)`;

const OPEN_OPTIONS = `import { useAttachmentViewer } from "@orz/ui-content/attachment";

const viewer = useAttachmentViewer();
// What the reader chose where the file was, for this file until the viewer pages away:
viewer?.show(file, { view: "source" }); // its renderer starts on the text as written
viewer?.show(file, { previewAnyway: true }); // the size gate passes without asking`;

const SCOPE = `import { ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerScope } from "@orz/ui-content/attachment";
import { hexContent } from "@orz/ui-hex/content";

const HEX = [hexContent];
const withHex = (children: ReactNode) => (
  <ContentRenderers renderers={HEX}>{children}</ContentRenderers>
);

// Below an AttachmentViewerProvider: its viewer has no hexContent of its own.
{withHex(
  <AttachmentViewerScope wrap={withHex}>
    <AttachmentList items={files} />
  </AttachmentViewerScope>,
)}`;

const USE_VIEWER_COMPARE = `import {
  AttachmentViewerProvider,
  type ComparePair,
  useViewerCompare,
} from "@orz/ui-content/attachment";
import { MediaCompare } from "@orz/ui-content/compare";

function Comparison({ pair }: { pair: ComparePair }) {
  const anchor = useRef<HTMLDivElement>(null);
  // undefined outside a provider, or while pair is null
  const open = useViewerCompare(pair, anchor);
  return (
    <div ref={anchor}>
      <MediaCompare before={…} after={…} onOpen={open} />
    </div>
  );
}

// Every comparison below the provider pages as one, in document order.
<AttachmentViewerProvider>
  <Comparison pair={settings} />
  <Comparison pair={flow} />
</AttachmentViewerProvider>`;

const USE_CAN_PREVIEW = `import { useCanPreview } from "@orz/ui-content/attachment";

// false for text of unknown size, and for kinds no renderer draws in the viewer
const canPreview = useCanPreview(file);`;

const USE_VIEW_HREF = `import { AttachmentViewerProvider, useViewHref } from "@orz/ui-content/attachment";

<AttachmentViewerProvider
  viewHref={(file) => (isTextFile(file) ? \`https://app.example/files/\${file.name}\` : undefined)}
>
  …
</AttachmentViewerProvider>

// Below it: the provider's viewHref, else the file's url.
const href = useViewHref(file);`;

const code = (snippet: string) => ({
  docs: { source: { code: snippet, language: "tsx" } },
});

/**
 * Gives every attachment below it one viewer dialog: a click on a list row, a link or a card
 * opens the file there, drawn by the registered renderers in `"viewer"` placement.
 */
const meta = {
  title: "ui-content/AttachmentViewerProvider",
  component: AttachmentViewerProvider,
  args: {
    textPreviewMaxBytes: TEXT_PREVIEW_MAX_BYTES,
    textPreviewHardMaxBytes: TEXT_PREVIEW_HARD_MAX_BYTES,
  },
  argTypes: {
    viewHref: { control: false },
    group: { control: false },
    children: { control: false },
    imageLook: { control: false },
    onImageLookChange: { control: false },
    state: { control: false },
    onStateChange: { control: false },
  },
  decorators: [withWidth("max-w-xl"), withRenderers(...ATTACHMENT_RENDERERS)],
  parameters: { guidelines: "/guidelines/patterns/overlays/" },
} satisfies Meta<typeof AttachmentViewerProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * One viewer over every kind: image, SVG, sandboxed HTML, PDF, video, audio, markdown, code and
 * an archive, which has no preview and gets the download pane. Page with ‹ › or the arrow keys;
 * an image zooms with the wheel, a pinch, + − 0 1 or a click, and its background and scaling are
 * in the zoom menu.
 */
export const Playground: Story = {
  render: function Render(args) {
    const [imageLook, setImageLook] = useStoredImageLook(
      "orz-storybook-image-look",
    );
    return (
      <AttachmentViewerProvider
        {...args}
        group={group}
        imageLook={imageLook}
        onImageLookChange={setImageLook}
      >
        <AttachmentList items={MIXED_ITEMS} />
      </AttachmentViewerProvider>
    );
  },
  parameters: code(PLAYGROUND),
};

/**
 * Text past `textPreviewMaxBytes` (3 MB of log) waits for Preview anyway and is then drawn plain;
 * past `textPreviewHardMaxBytes` (12 MB) the viewer says it is too large and offers the download.
 */
export const TextPreviewLimits: Story = {
  render: (args) => (
    <AttachmentViewerProvider {...args}>
      <AttachmentList items={LARGE_ITEMS} />
    </AttachmentViewerProvider>
  ),
};

/**
 * What the viewer shows, held by the app: a row's click, a page and a close reach
 * `onStateChange`, and the viewer shows `state` alone, so the app can keep it in its history.
 * Here the story's args hold it.
 */
export const Controlled: Story = {
  args: { state: null },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <AttachmentViewerProvider
        {...args}
        group={group}
        onStateChange={(state) => updateArgs({ state })}
      >
        <AttachmentList items={MIXED_ITEMS} />
      </AttachmentViewerProvider>
    );
  },
};

/** The nearest provider's controls: `open` pages through a list, `show` through `group(file)`. */
export const UseAttachmentViewer: Story = {
  name: "useAttachmentViewer",
  render: function Render() {
    const viewer = useAttachmentViewer();
    return (
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground text-ui">
          Open any file, then page with ‹ › or the arrow keys. The archive has
          no inline preview.
        </p>
        <div className="flex flex-wrap gap-2 touch:gap-y-[calc(2*var(--orz-spacing-hit-sm))]">
          {MIXED.map((f, index) => (
            <Button
              key={f.name}
              variant="outline"
              size="sm"
              onClick={() => viewer?.open(MIXED, index)}
            >
              {f.name}
            </Button>
          ))}
        </div>
      </div>
    );
  },
  decorators: [withViewer({ group })],
  parameters: code(USE_ATTACHMENT_VIEWER),
};

/**
 * `show` and `open` take what the reader chose where the file was shown: `view` starts its renderer
 * in that view, rendered or the text as written, as a card's ⤢ opens the viewer on what the card
 * shows. It holds for that file only: paging away and back starts over.
 */
export const OpenOptions: Story = {
  render: function Render() {
    const viewer = useAttachmentViewer();
    const guide = file("guide.md");
    return (
      <div className="flex flex-wrap gap-2 font-mono touch:gap-y-[calc(2*var(--orz-spacing-hit-sm))]">
        <Button variant="outline" size="sm" onClick={() => viewer?.show(guide)}>
          show(guide)
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => viewer?.show(guide, { view: "source" })}
        >
          {'show(guide, { view: "source" })'}
        </Button>
      </div>
    );
  },
  decorators: [withViewer({ group })],
  parameters: code(OPEN_OPTIONS),
};

/**
 * Takes a provider into the viewer, which draws where its own provider stands and not where it was
 * opened. The second list registers `hexContent` for its files, and `wrap` registers it again
 * around what is opened from there: its archive opens as bytes, where the first list's has no
 * preview to open.
 */
export const Scope: Story = {
  render: () => (
    <div className="grid gap-6">
      <AttachmentList items={ARCHIVE} />
      {withHex(
        <AttachmentViewerScope wrap={withHex}>
          <AttachmentList items={ARCHIVE} />
        </AttachmentViewerScope>,
      )}
    </div>
  ),
  decorators: [withViewer()],
  parameters: code(SCOPE),
};

/**
 * Puts a comparison drawn on the page in the provider's set: either opens the viewer on itself,
 * paging through both in document order. The drawing's footer names its source and copies it.
 */
export const UseViewerCompare: Story = {
  name: "useViewerCompare",
  render: function Render() {
    const settings = useRef<HTMLDivElement>(null);
    const diagram = useRef<HTMLDivElement>(null);
    const openSettings = useViewerCompare(SETTINGS, settings);
    const openDiagram = useViewerCompare(FLOW, diagram);
    return (
      <div className="grid gap-6">
        <div ref={settings}>
          <MediaCompare
            before={onPage(SETTINGS.before, "Settings, v1")}
            after={onPage(SETTINGS.after, "Settings, v2")}
            onOpen={openSettings}
          />
        </div>
        <div ref={diagram}>
          <MediaCompare
            before={onPage(FLOW.before, "Flow, v1")}
            after={onPage(FLOW.after, "Flow, v2")}
            modes={["2up"]}
            backdrop="page"
            title={FLOW.title}
            onOpen={openDiagram}
          />
        </div>
      </div>
    );
  },
  decorators: [withViewer()],
  parameters: code(USE_VIEWER_COMPARE),
};

/** Whether a plain click on a file opens the viewer, or falls through to the browser. */
export const UseCanPreview: Story = {
  name: "useCanPreview",
  render: function Render() {
    const png = useCanPreview(file("gradient.png"));
    const zip = useCanPreview(file("bundle.zip"));
    const unsized = useCanPreview(UNSIZED_TS);
    return (
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-ui">
        <dt>gradient.png</dt>
        <dd className="font-mono">{String(png)}</dd>
        <dt>bundle.zip</dt>
        <dd className="font-mono">{String(zip)}</dd>
        <dt>generated.ts (size unknown)</dt>
        <dd className="font-mono">{String(unsized)}</dd>
      </dl>
    );
  },
  decorators: [withViewer({})],
  parameters: code(USE_CAN_PREVIEW),
};

/** Where an anchor to a file points: the provider's `viewHref`, else the file's own `url`. */
export const UseViewHref: Story = {
  name: "useViewHref",
  render: function Render() {
    const guide = useViewHref(file("guide.md"));
    const zip = useViewHref(file("bundle.zip"));
    return (
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-ui">
        <dt>guide.md</dt>
        <dd className="font-mono break-all">{guide}</dd>
        <dt>bundle.zip</dt>
        <dd className="font-mono break-all">{zip}</dd>
      </dl>
    );
  },
  decorators: [
    withViewer({
      viewHref: (f) =>
        isTextFile(f) ? `https://app.example/files/${f.name}` : undefined,
    }),
  ],
  parameters: code(USE_VIEW_HREF),
};

/**
 * The dialog itself, controlled and with no provider: `state` says which file of which list is
 * open, and `null` closes it.
 */
export const AttachmentViewer: StoryObj<typeof AttachmentViewerView> = {
  args: { state: null },
  argTypes: { state: { control: false } },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <div className="flex flex-wrap gap-2 touch:gap-y-[calc(2*var(--orz-spacing-hit-sm))]">
        {MIXED.map((f, index) => (
          <Button
            key={f.name}
            variant="outline"
            size="sm"
            onClick={() => updateArgs({ state: { items: MIXED, index } })}
          >
            {f.name}
          </Button>
        ))}
        <AttachmentViewerView
          state={args.state ?? null}
          onNavigate={(index) =>
            args.state && updateArgs({ state: { ...args.state, index } })
          }
          onClose={() => updateArgs({ state: null })}
        />
      </div>
    );
  },
};

/**
 * Text drawn as a file is, named as its block's header names it, by its title or else its tag, and
 * copied from the title bar: by what its renderer lends there, else by the viewer's own Copy.
 */
export const InlineText: StoryObj<typeof AttachmentViewerView> = {
  args: { state: null },
  argTypes: { state: { control: false } },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <div className="flex flex-wrap gap-2 touch:gap-y-[calc(2*var(--orz-spacing-hit-sm))]">
        {INLINE.map((item, index) => (
          <Button
            key={item.title ?? item.lang}
            variant="outline"
            size="sm"
            onClick={() => updateArgs({ state: { items: INLINE, index } })}
          >
            {item.title ?? item.lang}
          </Button>
        ))}
        <AttachmentViewerView
          state={args.state ?? null}
          onNavigate={(index) =>
            args.state && updateArgs({ state: { ...args.state, index } })
          }
          onClose={() => updateArgs({ state: null })}
        />
      </div>
    );
  },
};

/**
 * Zooming a screenshot pauses where it is as large as the window lets the
 * viewer grow, where it fills that, and at 100%; the viewer widens with the
 * zoom before it pans. The wheel holds at each stop for about a notch, and
 * − and + land on them.
 */
export const ZoomStops: Story = {
  render: (args) => (
    <AttachmentViewerProvider {...args}>
      <AttachmentList items={SCREENSHOT} />
    </AttachmentViewerProvider>
  ),
};

/**
 * Two versions at one zoom and one position: a wheel or a drag over either
 * moves both. The bar below picks the mode, as `MediaCompare`'s does, and
 * paging goes through the comparisons, the second a pair of drawings.
 */
export const Compare: StoryObj<typeof AttachmentViewerView> = {
  args: { state: null },
  argTypes: { state: { control: false } },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <div className="grid gap-3">
        <MediaCompare
          before={{
            label: "v1",
            size: SETTINGS_PAIR.before.size,
            content: (
              <img src={SETTINGS_PAIR.before.file.url} alt="Settings, v1" />
            ),
          }}
          after={{
            label: "v2",
            size: SETTINGS_PAIR.after.size,
            content: (
              <img src={SETTINGS_PAIR.after.file.url} alt="Settings, v2" />
            ),
          }}
          onOpen={(solo) =>
            updateArgs({
              state: { compare: PAIRS, index: 0, ...(solo && { solo }) },
            })
          }
        />
        <AttachmentViewerView
          state={args.state ?? null}
          onNavigate={(index) =>
            args.state && updateArgs({ state: { ...args.state, index } })
          }
          onClose={() => updateArgs({ state: null })}
        />
      </div>
    );
  },
  parameters: code(COMPARE),
};

/**
 * A view that fills the pane meets the dialog's edges, its commands in the title bar: a JSON or
 * YAML tree, a log, whose level chips stay as a strip below the bar, a hex dump, whose selection
 * is in the footer, a PDF and code.
 */
export const FlushViews: StoryObj<typeof AttachmentViewerView> = {
  args: { state: { items: FLUSH, index: 0 } },
  argTypes: { state: { control: false } },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <div className="flex flex-wrap gap-2 touch:gap-y-[calc(2*var(--orz-spacing-hit-sm))]">
        {FLUSH.map((f, index) => (
          <Button
            key={f.name}
            variant="outline"
            size="sm"
            onClick={() => updateArgs({ state: { items: FLUSH, index } })}
          >
            {f.name}
          </Button>
        ))}
        <AttachmentViewerView
          state={args.state ?? null}
          onNavigate={(index) =>
            args.state && updateArgs({ state: { ...args.state, index } })
          }
          onClose={() => updateArgs({ state: null })}
        />
      </div>
    );
  },
  decorators: [withRenderers(...FLUSH_RENDERERS)],
  parameters: { docs: { story: { inline: false } } },
};

const CHECKERED: ImageLook = { background: "checker", smoothing: "smooth" };
const ON_BLACK: ImageLook = { background: "black", smoothing: "smooth" };
const LOGO = file("logo.svg");
const LOGO_IMG = <img src={LOGO.url} alt="Logo" draggable={false} />;

/**
 * A zoom canvas outside a viewer, each under a bar of its own, for the computed-style probe: a
 * picture on the checkerboard and on black, a drawing on its own ground, a picture zoomed past the
 * pane's height, so it pans, and one whose size is not known yet, which shows nothing.
 */
export const MatrixZoomCanvas: Story = {
  tags: ["edge", "!autodocs"],
  render: function Render() {
    const canvases: {
      name: string;
      toolbar: ContentTitleBarSlot;
      look?: ImageLook;
      picture?: ReactNode;
      measured?: boolean;
      pane?: string;
    }[] = [
      {
        name: "On the checkerboard",
        toolbar: useContentTitleBarSlot(),
        look: CHECKERED,
      },
      { name: "On black", toolbar: useContentTitleBarSlot(), look: ON_BLACK },
      {
        name: "On its own ground",
        toolbar: useContentTitleBarSlot(),
        picture: (
          <svg
            viewBox="0 0 160 160"
            width={160}
            height={160}
            role="img"
            aria-label="A drawing"
          >
            <rect width={160} height={160} fill="#e8eef7" />
            <text x={80} y={84} textAnchor="middle" fill="#1f3d6b">
              A drawing
            </text>
          </svg>
        ),
      },
      {
        name: "Zoomed in",
        toolbar: useContentTitleBarSlot(),
        look: CHECKERED,
        pane: "10rem",
      },
      {
        name: "Not measured yet",
        toolbar: useContentTitleBarSlot(),
        look: CHECKERED,
        measured: false,
      },
    ];
    return (
      <div className="flex flex-wrap items-start gap-4">
        {canvases.map(
          ({
            name,
            toolbar,
            look,
            picture = LOGO_IMG,
            measured = true,
            pane,
          }) => (
            <div
              key={name}
              className="w-48"
              style={{ "--orz-attachment-pane-height": pane } as CSSProperties}
            >
              <Toolbar aria-label={name}>
                <ContentTitleBarOutlet slot={toolbar} />
              </Toolbar>
              <ZoomCanvas
                size={measured ? { width: 160, height: 160 } : null}
                toolbar={toolbar}
                look={look}
                onLookChange={fn()}
              >
                {picture}
              </ZoomCanvas>
            </div>
          ),
        )}
      </div>
    );
  },
  play: async ({ canvas }) => {
    const bar = within(
      await canvas.findByRole("toolbar", { name: "Zoomed in" }),
    );
    // Clicked with no hover first, so no tooltip opens over the bar.
    const zoomIn = await bar.findByRole("button", { name: "Zoom in" });
    await waitFor(() => expect(zoomIn).toBeEnabled());
    fireEvent.click(zoomIn);
    fireEvent.click(zoomIn);
  },
};

/** The zoom menu open under its readout, with the choices a picture with no ground has. */
export const MatrixZoomMenu: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  render: function Render() {
    const toolbar = useContentTitleBarSlot();
    return (
      <>
        <Toolbar aria-label="Picture" overflowLabel="More actions">
          <ContentTitleBarOutlet slot={toolbar} />
        </Toolbar>
        <ZoomCanvas
          size={{ width: 160, height: 160 }}
          toolbar={toolbar}
          look={CHECKERED}
          onLookChange={fn()}
        >
          {LOGO_IMG}
        </ZoomCanvas>
      </>
    );
  },
  play: async ({ canvas, canvasElement }) => {
    const readout = await canvas.findByRole("button", {
      name: "Zoom and display options",
    });
    await waitFor(() => expect(readout).toBeEnabled());
    fireEvent.pointerDown(readout);
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

/** The same choices as a submenu of the ⋯, on a bar too narrow for any of the three controls. */
export const MatrixZoomOverflow: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  decorators: [withWidth("w-16")],
  render: MatrixZoomMenu.render,
  play: async ({ canvas, canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    fireEvent.pointerDown(
      await canvas.findByRole("button", { name: "More actions" }),
    );
    const zoom = await body.findByRole("menuitem", { name: /^Zoom \d+%$/ });
    zoom.focus();
    fireEvent.keyDown(zoom, { key: "ArrowRight" });
    await body.findByRole("menuitemradio", { name: "Checkerboard" });
  },
};

/** The viewer filling the window with a picture on black: the canvas is as tall as its pane. */
export const MatrixZoomViewer: StoryObj<typeof AttachmentViewerView> = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: {
    state: { items: [LOGO], index: 0 },
    onNavigate: fn(),
    onClose: fn(),
    imageLook: ON_BLACK,
    onImageLookChange: fn(),
  },
  render: (args) => <AttachmentViewerView {...args} />,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    fireEvent.click(await body.findByRole("button", { name: "Maximize" }));
    const readout = await body.findByRole("button", {
      name: "Zoom and display options",
    });
    await waitFor(() => expect(readout).toBeEnabled());
  },
};

/** The viewer on a picture that does not load: the browser's broken picture, with no canvas. */
export const MatrixZoomStill: StoryObj<typeof AttachmentViewerView> = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: {
    state: { items: [BROKEN_PICTURE], index: 0 },
    onNavigate: fn(),
    onClose: fn(),
  },
  render: (args) => <AttachmentViewerView {...args} />,
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(
        canvasElement.ownerDocument.querySelector(
          '[data-slot="zoom-canvas-still"]',
        ),
      ).not.toBeNull(),
    );
  },
};

type ViewerStory = StoryObj<typeof AttachmentViewerView>;

/** The mode a comparison in the viewer opens in. */
const withMode =
  (mode: CompareMode): Decorator =>
  (Story) => (
    <CompareModeProvider defaultMode={mode}>
      <Story />
    </CompareModeProvider>
  );

const opened = (state: AttachmentViewerState) => ({
  state,
  onNavigate: fn(),
  onClose: fn(),
});

const DUMPS = ["firmware.bin", "bootloader.bin"].map((name) =>
  bytesFile(name, "application/octet-stream", syntheticBytes(32)),
);

/**
 * The viewer for the computed-style probe, on a view that fills its pane: one of two, so it pages,
 * over a footer with the file's type and what its view reports, the byte it is on.
 */
export const MatrixFile: ViewerStory = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: opened({ items: DUMPS, index: 0 }),
  decorators: [withRenderers(hexContent)],
  render: (args) => <AttachmentViewerView {...args} />,
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const bytes = await body.findByRole("application", {
      name: "firmware.bin",
    });
    fireEvent.keyDown(bytes, { key: "Home" });
    await waitFor(() =>
      expect(
        canvasElement.ownerDocument.querySelector('[data-slot="viewer-status"]')
          ?.textContent,
      ).toBe("0x0"),
    );
  },
};

/** The same, filling the window, its type and size not known: what its view reports stands alone. */
export const MatrixMaximized: ViewerStory = {
  ...MatrixFile,
  tags: ["edge", "!autodocs"],
  args: opened({
    items: [{ kind: "file", name: "firmware.bin", url: DUMPS[0]?.url }],
    index: 0,
  }),
  play: async (context) => {
    await MatrixFile.play?.(context);
    const body = within(context.canvasElement.ownerDocument.body);
    fireEvent.click(body.getByRole("button", { name: "Maximize" }));
  },
};

/** A file nothing draws, of which nothing is known: no preview, and no footer under it. */
export const MatrixNoPreview: ViewerStory = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: opened({ items: [{ kind: "file", name: "bundle.zip" }], index: 0 }),
  render: (args) => <AttachmentViewerView {...args} />,
};

const sided = (label: string, height: number): CompareItem => ({
  label,
  file: tile(`${label}.svg`, "#9db8dc", 320, height),
  size: { width: 320, height },
});
const TILES: ComparePair = {
  before: sided("before", 60),
  after: sided("after", 80),
};

/** Two pictures side by side in the viewer; the stories below are its other modes and forms. */
export const MatrixCompare: ViewerStory = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: opened({ compare: [TILES], index: 0 }),
  render: (args) => <AttachmentViewerView {...args} />,
  // Measured, and drawn at its zoom.
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(
        canvasElement.ownerDocument.querySelector(
          '[data-slot="compare-canvas"][data-zoom]',
        ),
      ).not.toBeNull(),
    );
  },
};

/** Its grip ringed: the slider that moves it, which nothing shows, has the keyboard's focus. */
export const MatrixCompareSwipe: ViewerStory = {
  ...MatrixCompare,
  tags: ["edge", "!autodocs"],
  decorators: [withMode("swipe")],
  play: async (context) => {
    await MatrixCompare.play?.(context);
    const body = within(context.canvasElement.ownerDocument.body);
    body.getByRole("slider", { name: /^Swipe between/ }).focus();
  },
};

/** Under pictures on black. */
export const MatrixCompareOnion: ViewerStory = {
  ...MatrixCompare,
  tags: ["edge", "!autodocs"],
  args: {
    ...opened({ compare: [TILES], index: 0 }),
    imageLook: ON_BLACK,
    onImageLookChange: fn(),
  },
  decorators: [withMode("onion")],
};

export const MatrixCompareDifference: ViewerStory = {
  ...MatrixCompare,
  tags: ["edge", "!autodocs"],
  decorators: [withMode("diff")],
};

/** One side alone, the other unseen under it: difference's black and its blend are gone. */
export const MatrixCompareAlone: ViewerStory = {
  ...MatrixCompare,
  tags: ["edge", "!autodocs"],
  args: opened({ compare: [TILES], index: 0, solo: "after" }),
  decorators: [withMode("diff")],
};

/**
 * Two drawings, side by side their only mode, each side's source to copy in the footer. The pointer
 * is over the first, and its place marked in the second.
 */
export const MatrixCompareDrawn: ViewerStory = {
  ...MatrixCompare,
  tags: ["edge", "!autodocs"],
  args: opened({ compare: [FLOW], index: 0 }),
  play: async (context) => {
    await MatrixCompare.play?.(context);
    const body = within(context.canvasElement.ownerDocument.body);
    const canvas = body.getByTestId("compare-canvas");
    const { left, top } = canvas.getBoundingClientRect();
    fireEvent.pointerMove(canvas, {
      pointerType: "mouse",
      clientX: left + 40,
      clientY: top + 40,
    });
    await body.findByTestId("compare-crosshair");
  },
};

/** Swipe in a viewer that fills the window, zoomed past the size it fits at, so a drag pans. */
export const MatrixCompareMaximized: ViewerStory = {
  ...MatrixCompareSwipe,
  tags: ["edge", "!autodocs"],
  play: async (context) => {
    await MatrixCompare.play?.(context);
    const body = within(context.canvasElement.ownerDocument.body);
    fireEvent.click(body.getByRole("button", { name: "Maximize" }));
    const zoomIn = body.getByRole("button", { name: "Zoom in" });
    await waitFor(() => expect(zoomIn).toBeEnabled());
    fireEvent.click(zoomIn);
  },
};

/** Two pictures that do not load: the browser's own, one above the other. */
export const MatrixCompareFailed: ViewerStory = {
  ...MatrixCompare,
  tags: ["edge", "!autodocs"],
  args: opened({
    compare: [
      {
        before: { ...TILES.before, file: BROKEN_PICTURE },
        after: { ...TILES.after, file: BROKEN_PICTURE },
      },
    ],
    index: 0,
  }),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(
        canvasElement.ownerDocument.querySelector(
          '[data-slot="compare-canvas-failed"]',
        ),
      ).not.toBeNull(),
    );
  },
};

/** The same, maximized: each picture is held to half the pane it is given there. */
export const MatrixCompareFailedMaximized: ViewerStory = {
  ...MatrixCompareFailed,
  tags: ["edge", "!autodocs"],
  play: async (context) => {
    await MatrixCompareFailed.play?.(context);
    const body = within(context.canvasElement.ownerDocument.body);
    fireEvent.click(body.getByRole("button", { name: "Maximize" }));
  },
};

/** On a phone: the bar under the pictures in two rows, and the paging a menu's, under its count. */
export const MatrixPhone: ViewerStory = {
  ...MatrixCompare,
  tags: ["edge", "!autodocs"],
  globals: { viewport: { value: "mobile1", isRotated: false } },
  args: opened({ compare: [TILES, FLOW], index: 0 }),
  play: async (context) => {
    await MatrixCompare.play?.(context);
    const body = within(context.canvasElement.ownerDocument.body);
    fireEvent.pointerDown(
      await body.findByRole("button", { name: "More actions" }),
    );
    await body.findByRole("menuitem", { name: "Next comparison" });
  },
};

/**
 * On a phone on its side the title bar, the footer and the dialog's margins take more than a quarter
 * of the window: the picture is drawn whole in what they leave, none of it past the pane's foot.
 */
export const MatrixPhoneOnItsSide: ViewerStory = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: true },
  },
  args: opened({ items: SCREENSHOT, index: 0 }),
  render: (args) => <AttachmentViewerView {...args} />,
  play: async ({ canvasElement }) => {
    const part = (name: string) =>
      canvasElement.ownerDocument.querySelector(
        `[data-slot="${name}"]`,
      ) as HTMLElement;
    await waitFor(() =>
      expect(part("zoom-canvas")?.hasAttribute("data-zoom")).toBe(true),
    );
    await waitFor(() => {
      const pane = part("dialog-body");
      expect(pane.scrollHeight).toBe(pane.clientHeight);
      const picture = part("zoom-canvas-picture").getBoundingClientRect();
      expect(picture.bottom).toBeLessThanOrEqual(
        pane.getBoundingClientRect().bottom + 1,
      );
    });
  },
};
