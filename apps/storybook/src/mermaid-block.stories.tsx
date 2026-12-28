import { file, textFile } from "@orz/fixtures/files.ts";
import { Frame } from "@orz/ui/components/frame";
import { GroupHeading } from "@orz/ui/components/group-heading";
import { Label } from "@orz/ui/components/label";
import { Switch } from "@orz/ui/components/switch";
import { codeContent } from "@orz/ui-code";
import { Content } from "@orz/ui-content";
import { attachmentCard } from "@orz/ui-content/attachment";
import {
  MermaidBlock,
  MermaidCompare,
  MermaidImageProvider,
  mermaidContent,
} from "@orz/ui-mermaid";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fireEvent, waitFor } from "storybook/test";
import { withRenderers, withViewer, withWidth } from "./decorators.tsx";
import { drawn } from "./drawn.ts";

const FLOWCHART = `flowchart LR
  request[Request] --> auth{Signed in?}
  auth -- yes --> load[Load the board]
  auth -- no --> login[Sign-in page]
  load --> render[Render]
  login --> auth`;

const GALLERY: { title: string; source: string }[] = [
  {
    title: "Flowchart",
    source: FLOWCHART,
  },
  {
    title: "Flowchart with CJK labels",
    source: `flowchart TD
  start[打开看板] --> pick{选择卡片}
  pick -- 新卡片 --> draft[填写标题与描述]
  pick -- 已有卡片 --> edit[编辑内容]
  draft --> save[保存]
  edit --> save`,
  },
  {
    title: "Sequence",
    source: `sequenceDiagram
  participant alice as Browser
  participant api as Server
  participant db as Database
  alice->>api: POST /cards
  api->>db: insert
  db-->>api: id
  api-->>alice: 201 Created`,
  },
  {
    title: "Class",
    source: `classDiagram
  class Card {
    +number id
    +string title
    +move(status)
  }
  class Comment {
    +string body
  }
  Card "1" --> "*" Comment`,
  },
  {
    title: "State",
    source: `stateDiagram-v2
  [*] --> Backlog
  Backlog --> Next
  Next --> InProgress
  InProgress --> ReadyToShip
  ReadyToShip --> Shipped
  Shipped --> [*]`,
  },
  {
    title: "Entity relationship",
    source: `erDiagram
  PROJECT ||--o{ CARD : holds
  CARD ||--o{ COMMENT : has
  CARD }o--o{ LABEL : tagged`,
  },
  {
    title: "Gantt",
    source: `gantt
  dateFormat YYYY-MM-DD
  title Release plan
  section Build
  Registry      :done, a1, 2026-01-05, 7d
  Renderers     :active, a2, after a1, 10d
  section Ship
  Publish       :a3, after a2, 3d`,
  },
];

const SERVICES = [
  "Checkout",
  "Search",
  "Billing",
  "Mail",
  "Upload",
  "Reports",
  "Export",
  "Sign-in",
];

/** Kinds drawn in the series colours, with a part for each of the eight, and a pie of four. */
const SERIES: { title: string; source: string }[] = [
  {
    title: "Pie",
    source: `pie
${SERVICES.map((name, i) => `  "${name}" : ${[21, 17, 14, 12, 11, 9, 8, 8][i]}`).join("\n")}`,
  },
  {
    title: "Pie of four",
    source: `pie
${SERVICES.slice(0, 4)
  .map((name, i) => `  "${name}" : ${[34, 28, 20, 18][i]}`)
  .join("\n")}`,
  },
  {
    title: "Timeline",
    source: `timeline
${SERVICES.map((name, i) => `  ${2019 + i} : ${name}`).join("\n")}`,
  },
  {
    title: "Git graph",
    source: `gitGraph
  commit
${SERVICES.slice(1)
  .map((name) => `  branch ${name.toLowerCase()}\n  commit`)
  .join("\n")}`,
  },
];

/** Kinds that lay a series colour thin and write on it, and lay one over another. */
const THIN: { title: string; source: string }[] = [
  {
    title: "Treemap",
    source: `treemap-beta
"Storage"
  "Media"
    "Photos": 40
    "Clips": 26
  "Code"
    "Builds"
      "Cache": 22
    "Repos": 14
"Mail"
  "Inbox": 18
  "Sent": 9`,
  },
  {
    title: "Venn",
    source: `venn-beta
  set A["Design"]
  set B["Code"]
  set C["Docs"]
  union A,B["Demos"]
  union B,C["API"]
  union A,C["Guide"]
  union A,B,C["Site"]`,
  },
  {
    title: "Sankey",
    source: `sankey-beta

Search,Sign-up,30
Search,Leave,18
Ads,Sign-up,12
Ads,Leave,15
Sign-up,Paid,16
Sign-up,Free,26
Leave,Return,9`,
  },
  {
    title: "Cynefin",
    source: `cynefin-beta
  clear
    "Checklist"
  complicated
    "Review"
  complex
    "Trial"
  chaotic
    "Outage"`,
  },
  {
    title: "Mindmap",
    source: `mindmap
  root((Site))
    Guides
      Start
    Demos
      Mail
    Packages
      Icons
    Themes
      Dark`,
  },
  {
    title: "Gantt",
    source: `gantt
  dateFormat YYYY-MM-DD
  section Build
  Outline :done, 2026-01-03, 12d
  Drafting pages :active, 2026-01-08, 20d
  Urgent fixes :active, crit, 2026-01-12, 20d
  section Ship
  Release notes :active, 2026-01-15, 20d`,
  },
];

const BROKEN = `flowchart LR
  A[start --> B[[end`;

const WIDE = `flowchart LR
  one[Step one] --> two[Step two] --> three[Step three] --> four[Step four]
  four --> five[Step five] --> six[Step six] --> seven[Step seven]
  seven --> eight[Step eight] --> nine[Step nine] --> ten[Step ten]
  ten --> eleven[Step eleven] --> twelve[Step twelve]`;

const WIDE_SEQUENCE = `sequenceDiagram
  participant browser as Browser
  participant edge as Edge proxy
  participant api as API server
  participant queue as Job queue
  participant worker as Build worker
  participant store as Artifact store
  browser->>edge: POST /builds
  edge->>api: forward with session
  api->>queue: enqueue build 42
  queue->>worker: claim the next build
  worker->>store: upload artifacts
  store-->>worker: stored at a content address
  worker-->>api: build 42 finished
  api-->>browser: 201 Created, build 42`;

const LOGO = "https://pictures.example/logo.svg";
const GRADIENT = "https://pictures.example/gradient.png";

const PICTURED = `flowchart LR
  source@{ img: "${LOGO}", label: "Source", w: 64, h: 64 } --> build[Build]
  build --> preview@{ img: "${GRADIENT}", label: "Preview", w: 96, h: 60 }
  preview --> ship[Ship]`;

/** The app's own copies of the pictures, by the address the diagram gives. */
const COPIES = new Map([
  [LOGO, file("logo.svg").url],
  [GRADIENT, file("gradient.png").url],
]);

const IMAGES = `import { MermaidBlock, MermaidImageProvider } from "@orz/ui-mermaid";

const [load, setLoad] = useState(false);

<MermaidImageProvider
  // The address to draw an image from, or null to leave it out.
  resolve={(href) => (load ? proxied(href) : null)}
>
  <MermaidBlock source={source} />
</MermaidImageProvider>`;

const inFrame =
  (className: string): Decorator =>
  (Story) => (
    <Frame className={className}>
      <Story />
    </Frame>
  );

const meta = {
  title: "ui-mermaid/MermaidBlock",
  component: MermaidBlock,
  args: { source: FLOWCHART },
  parameters: { guidelines: "/guidelines/patterns/code-blocks/" },
} satisfies Meta<typeof MermaidBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  decorators: [withWidth("max-w-3xl")],
};

/**
 * One diagram of each common kind. The toolbar's theme switch repaints them in its colours at
 * once, without drawing them again.
 */
export const Kinds: Story = {
  decorators: [withWidth("max-w-5xl")],
  render: (args) => (
    <div className="grid gap-8">
      {GALLERY.map(({ title, source }) => (
        <section key={title} className="flex flex-col gap-2">
          <GroupHeading asChild>
            <h3>{title}</h3>
          </GroupHeading>
          <MermaidBlock {...args} source={source} />
        </section>
      ))}
    </div>
  ),
};

/**
 * A slice, a period or a branch for each of a theme's eight series colours: each told from the one
 * before it and, as a pie closes on it, from the first, by a reader who does not tell red from green
 * too. A ninth is the first again. A pie of four skips the second to the fourth, as its last closes
 * on its first.
 */
export const Series: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("max-w-4xl")],
  render: (args) => (
    <div className="grid gap-8">
      {SERIES.map(({ title, source }) => (
        <section key={title} className="flex flex-col gap-2">
          <GroupHeading asChild>
            <h3>{title}</h3>
          </GroupHeading>
          <MermaidBlock {...args} source={source} />
        </section>
      ))}
    </div>
  ),
};

/**
 * Words on a series colour laid thin: in an ink stepped until it reads there. Where two lie over each
 * other, on a venn diagram's overlaps and a sankey's links, they have the ground's colour round them.
 */
export const ThinColours: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("max-w-4xl")],
  render: (args) => (
    <div className="grid gap-8">
      {THIN.map(({ title, source }) => (
        <section key={title} className="flex flex-col gap-2">
          <GroupHeading asChild>
            <h3>{title}</h3>
          </GroupHeading>
          <MermaidBlock {...args} source={source} />
        </section>
      ))}
    </div>
  ),
};

/** A source that names a file heads the frame with it, and Download saves the source under it. */
export const Title: Story = {
  decorators: [withWidth("max-w-3xl")],
  args: { title: "request-flow.mmd" },
};

/**
 * Within an `AttachmentViewerProvider` ⤢ in the header opens the diagram in the viewer, where
 * `mermaidContent` zooms and pans it as an image is, drawn as vectors at every zoom, with its
 * source a toggle away.
 */
export const Viewer: Story = {
  args: { source: WIDE, title: "steps.mmd" },
  decorators: [
    withWidth("max-w-3xl"),
    withViewer(),
    withRenderers(mermaidContent, codeContent),
  ],
};

/**
 * A `MermaidImageProvider` answers for the images a flowchart's author gave by address: where to
 * draw each from, or null for a dashed frame of its size, so nothing moves when the picture comes.
 * Another function asks again, in the viewer as well.
 */
export const Images: Story = {
  args: { source: PICTURED, title: "release.mmd" },
  decorators: [
    withWidth("max-w-3xl"),
    withViewer(),
    withRenderers(mermaidContent, codeContent),
  ],
  parameters: { docs: { source: { code: IMAGES, language: "tsx" } } },
  render: function Render(args) {
    const [load, setLoad] = useState(false);
    return (
      <MermaidImageProvider
        resolve={(href) => (load ? (COPIES.get(href) ?? null) : null)}
      >
        <div className="flex flex-col gap-3">
          <Label>
            <Switch checked={load} onCheckedChange={setLoad} />
            Load images
          </Label>
          <MermaidBlock {...args} />
        </div>
      </MermaidImageProvider>
    );
  },
};

/**
 * Wider than its column: a diagram that fits at 75% of its natural width or more shrinks to the
 * column. Past that it is laid out again to the column's width, a left-to-right flowchart turning
 * top to bottom in a narrow one; what still does not fit shrinks to 75%, then scrolls.
 */
export const Wide: Story = {
  decorators: [inFrame("max-w-xl p-3")],
  args: { source: WIDE },
};

/**
 * A sequence diagram keeps its direction: laid out again to a narrow column, its labels wrap and
 * its participants close up, and what is still too wide shrinks to 75%, then scrolls.
 */
export const WideSequence: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [inFrame("max-w-xs p-3")],
  args: { source: WIDE_SEQUENCE },
};

/** A diagram that does not parse keeps its source, with the parser's message above it. */
export const ParseError: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("max-w-3xl")],
  args: { source: BROKEN },
};

const STEP = `flowchart LR
  one[One] --> two[Two]`;
const STEP_FILE = textFile("step.mmd", "text/plain", STEP);
const BROKEN_FILE = textFile("broken.mmd", "text/plain", BROKEN);
const none = () => null;

/** Waits for `count` diagrams in the page, the viewer's included. */
const diagrams = (root: HTMLElement, count: number) =>
  waitFor(
    () =>
      expect(
        root.ownerDocument.querySelectorAll(
          ':is([data-slot="mermaid-diagram"], [data-slot="mermaid-drawing"]) > svg',
        ),
      ).toHaveLength(count),
    { timeout: 20_000 },
  );

/** Eight things a year: too wide for a phone, whatever it is laid out to. */
const RIGID = `timeline
${SERVICES.map((name, i) => `  ${2019 + i} : ${name} : Rewritten`).join("\n")}`;
const LONG_AND_BROKEN = `flowchart LR
  A[start --> B[[${"end ".repeat(60)}`;

/**
 * In a grid whose column is `auto`, a table and a row, straight in it and in a box of the app's: a
 * diagram too wide and a source that does not parse scroll in their block and widen nothing, and a
 * small one in a row is as wide as it is.
 */
export const InAnAutoColumn: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="flex w-80 flex-col gap-4">
      {[RIGID, LONG_AND_BROKEN, FLOWCHART].map((source) => (
        <div key={source} className="grid gap-2">
          <MermaidBlock {...args} source={source} />
          <div>
            <MermaidBlock {...args} source={source} />
          </div>
          <table>
            <tbody>
              <tr>
                <td>
                  <MermaidBlock {...args} source={source} />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ))}
      <div className="flex">
        <MermaidBlock {...args} source={STEP} />
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await diagrams(canvasElement, 7);
    const blocks = [
      ...canvasElement.querySelectorAll('[data-slot="fence-frame"]'),
    ];
    const width = (el: Element | undefined) =>
      el?.getBoundingClientRect().width ?? 0;
    // A diagram too wide is laid out once more, to the column it finds.
    await waitFor(() => {
      expect(blocks).toHaveLength(10);
      for (const block of blocks) expect(width(block)).toBeLessThan(321);
    });
    const small = blocks.at(-1);
    expect(width(small)).toBeGreaterThan(
      width(
        small?.querySelector('[data-slot="mermaid-diagram"] > svg') ??
          undefined,
      ),
    );
    expect(width(small)).toBeLessThan(320);
  },
};

/**
 * A diagram, one whose picture is left out, and a source that does not parse, over itself; the
 * first and the last as files in a card; and a comparison whose older side does not parse.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  args: { source: STEP },
  decorators: [
    withWidth("max-w-3xl"),
    withRenderers(attachmentCard(), mermaidContent, codeContent),
  ],
  render: (args) => (
    <div className="flex flex-col gap-4">
      <MermaidBlock {...args} />
      <MermaidImageProvider resolve={none}>
        <MermaidBlock
          {...args}
          source={`flowchart LR
  source@{ img: "${LOGO}", label: "Source", w: 64, h: 64 } --> build[Build]`}
        />
      </MermaidImageProvider>
      <MermaidBlock {...args} source={BROKEN} />
      <Content source={STEP_FILE} placement="document" />
      <Content source={BROKEN_FILE} placement="document" />
      <MermaidCompare before={BROKEN} after={STEP} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await diagrams(canvasElement, 4);
    await drawn(canvasElement, 2);
  },
};

/** The viewer open on a diagram, drawn as large as the zoom makes it. */
export const MatrixViewer: Story = {
  tags: ["edge", "!autodocs"],
  args: { source: STEP },
  decorators: [
    withWidth("max-w-3xl"),
    withViewer(),
    withRenderers(mermaidContent, codeContent),
  ],
  parameters: { docs: { story: { inline: false } } },
  play: async ({ canvas, canvasElement }) => {
    await diagrams(canvasElement, 1);
    fireEvent.click(await canvas.findByRole("button", { name: /viewer/i }));
    await diagrams(canvasElement, 2);
  },
};

/** The viewer open on a source that does not parse: the complaint, over the source. */
export const MatrixViewerFailed: Story = {
  ...MatrixViewer,
  args: { source: BROKEN },
  play: async ({ canvas, canvasElement }) => {
    fireEvent.click(await canvas.findByRole("button", { name: /viewer/i }));
    await drawn(canvasElement.ownerDocument, 1);
  },
};
