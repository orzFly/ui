import { BROKEN_PICTURE, SETTINGS_PAIR } from "@orz/fixtures/files.ts";
import { ContentSourceToggle } from "@orz/ui-content/attachment";
import {
  CompareModeProvider,
  type CompareSide,
  MediaCompare,
} from "@orz/ui-content/compare";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { WorkflowIcon } from "lucide-react";
import { fn } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withWidth } from "./decorators.tsx";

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
