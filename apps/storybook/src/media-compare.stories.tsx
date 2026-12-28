import { BROKEN_PICTURE, SETTINGS_PAIR, tile } from "@orz/fixtures/files.ts";
import { ContentSourceToggle } from "@orz/ui-content/attachment";
import {
  CompareModeProvider,
  CompareModes,
  type CompareSide,
  MediaCompare,
  type MediaCompareProps,
  SwipeHandle,
} from "@orz/ui-content/compare";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { WorkflowIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withRtl, withWidth } from "./decorators.tsx";

const BEFORE: CompareSide = {
  label: "v1",
  content: <img src={SETTINGS_PAIR.before.file.url} alt="Settings, v1" />,
  size: SETTINGS_PAIR.before.size,
};
const AFTER: CompareSide = {
  label: "v2",
  content: <img src={SETTINGS_PAIR.after.file.url} alt="Settings, v2" />,
  size: SETTINGS_PAIR.after.size,
};

const PROVIDER = `import { CompareModeProvider, MediaCompare } from "@orz/ui-content/compare";

// Switching one comparison switches every one below the provider.
<CompareModeProvider>
  <MediaCompare before={before} after={after} />
  <MediaCompare before={before} after={after} />
</CompareModeProvider>`;

const meta = {
  title: "ui-content/MediaCompare",
  component: MediaCompare,
  parameters: { guidelines: "/guidelines/patterns/comparing-images/" },
  args: {
    before: BEFORE,
    after: AFTER,
    align: "start",
    backdrop: "checker",
    onModeChange: fn(),
    onSoloChange: fn(),
  },
  argTypes: {
    before: { control: false },
    after: { control: false },
    replacement: { control: false },
    actions: { control: false },
    icon: { control: false },
    mode: {
      control: "inline-radio",
      options: ["2up", "swipe", "onion", "diff"],
    },
    solo: {
      control: "inline-radio",
      options: ["before", "after"],
    },
  },
  decorators: [withWidth("max-w-3xl")],
  render: function Render(args, context) {
    const update = argsUpdater(context);
    return (
      <MediaCompare
        {...args}
        onModeChange={(mode) => {
          args.onModeChange?.(mode);
          if (args.mode !== undefined) update({ mode });
        }}
        onSoloChange={(solo) => {
          args.onSoloChange?.(solo);
          if (args.solo !== undefined) update({ solo });
        }}
      />
    );
  },
} satisfies Meta<typeof MediaCompare>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Two versions of a screenshot, side by side at one scale: the newer is
 * taller, and its height is marked in both labels.
 */
export const Playground: Story = {};

/** The newer swiped over the older; drag anywhere on the stage, or use the arrow keys. */
export const Swipe: Story = { args: { mode: "swipe" } };

/** The newer faded over the older, by the slider under the stage. */
export const OnionSkin: Story = { args: { mode: "onion" } };

/** Each pixel's difference: what did not change is black. */
export const Difference: Story = { args: { mode: "diff" } };

/**
 * One side alone in the room both shared: pressing its label again, or a mode, shows both.
 */
export const Solo: Story = { args: { solo: "after" } };

/** `modes` limits what is offered; with one there is no mode control. */
export const Modes: Story = { args: { modes: ["2up", "swipe"] } };

/**
 * The header names the comparison by `title`, after the marker; `actions` are toolbar parts that
 * stand after the modes, going into its ⋯ with them when short of room.
 */
export const TitleAndActions: Story = {
  args: {
    title: "settings.svg",
    actions: <ContentSourceToggle on={false} onToggle={fn()} />,
  },
};

/** In a part of the page read from the right the side before stays at the left, and its label with it. */
export const SwipeRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  args: { mode: "swipe" },
  decorators: [withRtl],
};

/**
 * A title in an author's own words is set in the body face with `mono={false}`; a file name keeps
 * monospace. Untitled, the comparison is called what the viewer calls it.
 */
export const Mono: Story = {
  args: { title: "The new settings page", mono: false },
};

/** `icon` is the marker: what the two are, an image's by default. */
export const Icon: Story = {
  args: { title: "flow.mmd", icon: WorkflowIcon },
};

/** `onOpen` adds ⤢ to the header and makes each picture a button, for opening the pair in a viewer. */
export const OnOpen: Story = { args: { onOpen: fn() } };

/**
 * A side whose picture is on its way, its size known already: its box is held under a skeleton,
 * and every mode can be chosen. An overlay shows neither picture until both are there.
 */
export const Loading: Story = {
  args: { after: { ...AFTER, content: null, loading: true } },
};

/**
 * In a row, a table and a box as wide as its content: as wide as the two side by side where there is
 * room for them, and no wider than the room there is, one above the other, where there is not.
 */
export const InARow: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="flex flex-col gap-8">
      {(["w-80", "w-[40rem]"] as const).map((width) => (
        <div key={width} className={`grid gap-4 ${width}`}>
          <div className="flex gap-2">
            <MediaCompare {...args} />
            <span>beside</span>
          </div>
          <div className="flex gap-2">
            <div>
              <MediaCompare {...args} mode="swipe" />
            </div>
          </div>
          <table>
            <tbody>
              <tr>
                <td>
                  <MediaCompare {...args} />
                </td>
              </tr>
            </tbody>
          </table>
          <div className="w-fit">
            <MediaCompare {...args} />
          </div>
        </div>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const comparisons = [
      ...canvasElement.querySelectorAll('[data-slot="media-compare"]'),
    ];
    await expect(comparisons).toHaveLength(8);
    for (const [i, comparison] of comparisons.entries()) {
      const { width } = comparison.getBoundingClientRect();
      const room = i < 4 ? 320 : 640;
      await expect(width).toBeGreaterThan(room - 80);
      await expect(width).toBeLessThan(room + 1);
    }
  },
};

/** One mode for every comparison under a `CompareModeProvider`. */
export const SharedMode: Story = {
  render: (args) => (
    <CompareModeProvider>
      <div className="grid gap-4">
        <MediaCompare {...args} />
        <MediaCompare {...args} backdrop="page" />
      </div>
    </CompareModeProvider>
  ),
  parameters: { docs: { source: { code: PROVIDER, language: "tsx" } } },
};

/** A side that failed leaves side by side the only mode, the other drawn at its own size. */
export const FailedSide: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    before: { label: "v1", content: null, size: null, failed: true },
  },
};

/** A side that failed, its size known: its box keeps the room the picture would have taken. */
export const FailedSideSized: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    before: {
      ...BEFORE,
      content: <img src={BROKEN_PICTURE.url} alt="Settings, v1" />,
      failed: true,
    },
  },
};

/** While a side's size is unknown the overlay modes wait, and the boxes are not sized yet. */
export const UnknownSize: Story = {
  tags: ["edge", "!autodocs"],
  args: { after: { ...AFTER, size: null } },
};

/** Long tags are cut, each keeping its whole text as a tooltip. */
export const LongLabels: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    before: { ...BEFORE, label: "Before the settings redesign" },
    after: { ...AFTER, label: "After the settings redesign, with time zone" },
  },
};

/** In a narrow column the panes stack and the modes fold into a dropdown of the chosen one. */
export const Narrow: Story = {
  tags: ["edge", "!autodocs"],
  decorators: [withWidth("max-w-xs")],
};

/** A side of the matrix below: a flat picture, named after it. */
const flat = (label: string, height: number): CompareSide => ({
  label,
  content: <img src={tile(label, "#9db8dc", 320, height).url} alt={label} />,
  size: { width: 320, height },
});

/** The sides differ in height, so each label marks its own. Each is named for its comparison. */
const COMPARISONS: {
  name: string;
  /** The comparison's own width, in px. */
  width?: number;
  before?: Partial<CompareSide>;
  after?: Partial<CompareSide>;
  props: Partial<MediaCompareProps>;
}[] = [
  { name: "sides", props: {} },
  { name: "on the page", props: { modes: ["2up"], backdrop: "page" } },
  {
    name: "opens",
    props: { modes: ["2up"], title: "opens.svg", onOpen: fn() },
  },
  {
    name: "loading",
    after: { content: null, loading: true },
    props: { modes: ["2up"] },
  },
  {
    name: "failed",
    before: {
      content: <img src={BROKEN_PICTURE.url} alt="failed" />,
      failed: true,
    },
    props: { modes: ["2up"] },
  },
  {
    name: "failed, no size",
    before: { content: null, size: null, failed: true },
    props: { modes: ["2up"] },
  },
  { name: "stacked", width: 400, props: { modes: ["2up"] } },
  ...(["swipe", "onion", "diff"] as const).flatMap((mode) =>
    (["checker", "page"] as const).map((backdrop) => ({
      name: `${mode} on ${backdrop}`,
      props: { mode, modes: [mode], backdrop },
    })),
  ),
  { name: "narrow", width: 300, props: { mode: "diff", modes: ["diff"] } },
  {
    name: "waiting",
    after: { content: null, loading: true },
    props: { mode: "swipe", modes: ["swipe"] },
  },
  {
    name: "before alone",
    props: { modes: ["2up"], solo: "before", backdrop: "page" },
  },
  {
    name: "after alone",
    props: { modes: ["2up"], title: "alone.svg", solo: "after", onOpen: fn() },
  },
];

/**
 * Each form of a comparison, for the computed-style probe: side by side on either ground, opening
 * a viewer, a side on its way, a side failed with a size and without, and stacked; each overlay on
 * either ground, one in a narrow column and one waiting; either side alone, and one whose labels
 * are stuck to their scroller's foot. Then the modes off a toolbar, in full and shortened, and
 * swipe's split with a grip to drag.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: ({ onModeChange: _, ...args }) => (
    <div className="grid gap-4">
      {COMPARISONS.map(({ name, width, before, after, props }) => (
        <div key={name} style={{ width }}>
          <MediaCompare
            {...args}
            {...props}
            before={{ ...flat(`${name}, v1`, 40), ...before }}
            after={{ ...flat(`${name}, v2`, 60), ...after }}
          />
        </div>
      ))}
      <div className="h-50 overflow-y-auto">
        <MediaCompare
          {...args}
          before={flat("stuck, v1", 600)}
          after={flat("stuck, v2", 640)}
          modes={["2up"]}
          solo="before"
        />
      </div>
      {[500, 300].map((width) => (
        <div key={width} className="@container" style={{ width }}>
          <CompareModes mode="2up" onModeChange={fn()} overlayable />
        </div>
      ))}
      <div
        className="relative h-16"
        style={{ "--orz-cut": "50%" } as CSSProperties}
      >
        <SwipeHandle
          grip={{
            cutting: false,
            onPointerDown: fn(),
            onPointerMove: fn(),
            onPointerUp: fn(),
            onPointerCancel: fn(),
          }}
        />
      </div>
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector("[data-stuck]")).not.toBeNull(),
    );
    // Swipe's grip is ringed while its slider, which is unseen, has the keyboard's focus.
    const [swipe] = canvas.getAllByRole("slider", { name: /^Swipe between/ });
    swipe?.focus({ preventScroll: true });
  },
};
