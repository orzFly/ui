import reviewAfter from "@orz/fixtures/diagrams/review-after.mmd?raw";
import reviewBefore from "@orz/fixtures/diagrams/review-before.mmd?raw";
import { file } from "@orz/fixtures/files.ts";
import { MermaidCompare, MermaidImageProvider } from "@orz/ui-mermaid";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { withViewer, withWidth } from "./decorators.tsx";

const FLOW_BEFORE = `flowchart LR
  open[Open] --> review{Review}
  review -- approve --> merged[Merged]
  review -- request changes --> open`;

const FLOW_AFTER = `flowchart LR
  open[Open] --> review{Review}
  review -- approve --> queue[Merge queue]
  queue --> merged[Merged]
  review -- request changes --> open`;

const STATES_BEFORE = `stateDiagram-v2
  Idle --> Busy: start
  Busy --> Done: finish
  note right of Idle: one at a time`;

const STATES_AFTER = `stateDiagram-v2
  Idle --> Running: start
  Running --> Done: finish
  note right of Idle: up to three at a time`;

const BROKEN = `flowchart LR
  A[start --> B[[end`;

const pictured = (label: string) => `flowchart LR
  source@{ img: "https://pictures.example/logo.svg", label: "${label}", w: 64, h: 64 } --> build[Build]
  build --> ship@{ img: "https://pictures.example/ship.png", label: "Ship", w: 64, h: 64 }`;

const meta = {
  title: "ui-mermaid/MermaidCompare",
  component: MermaidCompare,
  args: { before: reviewBefore, after: reviewAfter },
  decorators: [withWidth("max-w-5xl")],
  parameters: { guidelines: "/guidelines/patterns/comparing-images/" },
} satisfies Meta<typeof MermaidCompare>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A sequence diagram whose runner was renamed and which gained a message: the participant and
 * the new message are coloured, and the messages to the renamed participant are not.
 */
export const Playground: Story = {};

/** The sides' tags, and a filename named at the head. */
export const Labels: Story = {
  args: { labels: { before: "v1", after: "v2" }, title: "review.mmd" },
};

/**
 * A flowchart that gained a node: the node and both its edges are coloured. A side too narrow for
 * the newer one at 75% lays both out again, top to bottom alike.
 */
export const Flowchart: Story = {
  args: { before: FLOW_BEFORE, after: FLOW_AFTER },
};

/**
 * Within an `AttachmentViewerProvider` either picture, or ⤢ in the header, opens both in the
 * viewer at one zoom, and the footer there copies either side's source.
 */
export const Viewer: Story = {
  args: { title: "review.mmd" },
  decorators: [withViewer()],
};

/** Both sides ask the `MermaidImageProvider` above: one picture is the app's copy, one left out. */
export const Images: Story = {
  tags: ["edge", "!autodocs"],
  args: { before: pictured("Source"), after: pictured("Sources") },
  decorators: [
    withViewer(),
    (Story) => (
      <MermaidImageProvider
        resolve={(href) =>
          href.endsWith("/logo.svg") ? (file("logo.svg").url ?? null) : null
        }
      >
        <Story />
      </MermaidImageProvider>
    ),
  ],
};

/**
 * Any other type is told apart by its words alone: each with no partner on the other side is
 * boxed, a state on its shape and a note or an edge's label by itself.
 */
export const Boxes: Story = {
  tags: ["edge", "!autodocs"],
  args: { before: STATES_BEFORE, after: STATES_AFTER },
};

const sankey = (name: string, count: number) => `sankey-beta

Search,Sign-up,30
Ads,Sign-up,${count}
Ads,Leave,15
Sign-up,${name},16
Sign-up,Free,26`;

const venn = (name: string) => `venn-beta
  set A["Design"]
  set B["Code"]
  set C["Docs"]
  union A,B["${name}"]
  union B,C["API"]`;

const gantt = (name: string) => `gantt
  dateFormat YYYY-MM-DD
  ${name} :active, 2026-01-08, 20d
  Release notes :active, 2026-01-15, 20d
  Review :2026-01-20, 20d`;

const treemap = (count: number) => `treemap-beta
"Storage"
  "Media": 40
  "Repos": ${count}
"Mail"
  "Inbox": 18
  "Sent": 9`;

/**
 * On a diagram's own colours a box hides what is behind it, so its words read in every theme; a sankey's
 * number is marked with its name, and the two lines of a treemap's leaf share a box.
 */
export const BoxesOnColours: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withViewer()],
  render: (args) => (
    <div className="grid gap-4">
      {[
        [sankey("Paid", 12), sankey("Bought", 14)],
        [venn("Demos"), venn("Samples")],
        [gantt("Drafting"), gantt("Writing")],
        [treemap(14), treemap(24)],
      ].map(([before = "", after = ""]) => (
        <MermaidCompare key={after} {...args} before={before} after={after} />
      ))}
    </div>
  ),
};

/** A side that does not parse shows its error and its source; the other still draws. */
export const ParseError: Story = {
  tags: ["edge", "!autodocs"],
  args: { before: BROKEN, after: FLOW_AFTER },
};
