import { MediaControls } from "@orz/ui/components/media-controls";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { fireEvent, fn, within } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withWidth } from "./decorators.tsx";

/**
 * The control bar under the cast, video and audio players. It plays nothing
 * itself; here the time advances while Play is on, and the volume follows its
 * controls, so the bar can be tried as a player would drive it.
 */
const meta = {
  title: "ui/MediaControls",
  component: MediaControls,
  parameters: { layout: "padded" },
  args: {
    playing: false,
    time: 42,
    duration: 180,
    speed: 1,
    disabled: false,
    onToggle: fn(),
    onSeek: fn(),
    onSpeed: fn(),
  },
  decorators: [withWidth("max-w-2xl")],
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    // The time moves every frame of a drag and every tick of play, too fast
    // for a round trip through the args.
    const [time, setTime] = useState(args.time);
    useEffect(() => setTime(args.time), [args.time]);
    const [volume, setVolume] = useState(
      args.volume && { level: args.volume.level, muted: args.volume.muted },
    );
    useEffect(
      () =>
        setVolume(
          args.volume && {
            level: args.volume.level,
            muted: args.volume.muted,
          },
        ),
      [args.volume],
    );
    const { playing, speed, duration } = args;
    useEffect(() => {
      if (!playing || !Number.isFinite(duration)) return;
      const interval = setInterval(
        () => setTime((t) => Math.min(t + 0.1 * speed, duration)),
        100,
      );
      return () => clearInterval(interval);
    }, [playing, speed, duration]);
    return (
      <MediaControls
        {...args}
        time={time}
        onToggle={() => updateArgs({ playing: !args.playing })}
        onSeek={setTime}
        onSpeed={(next) => updateArgs({ speed: next })}
        volume={
          volume && {
            ...volume,
            onLevel: (level) => setVolume({ level, muted: false }),
            onMute: () => setVolume({ ...volume, muted: !volume.muted }),
          }
        }
      />
    );
  },
} satisfies Meta<typeof MediaControls>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: {
    buffered: [[0, 96]],
    volume: { level: 0.8, muted: false, onLevel: fn(), onMute: fn() },
    pictureInPicture: { active: false, onToggle: fn() },
    fullscreen: { active: false, onToggle: fn() },
  },
};

/**
 * Ticks over the track, each a button that seeks to its time. A drag that starts on one drags the
 * progress, so ticks close together never take the track away from a finger.
 */
export const Markers: Story = {
  args: {
    markers: [
      { time: 12, label: "Install" },
      { time: 75, label: "Build" },
      { time: 140, label: "" },
    ],
  },
};

/** Loaded ranges shaded behind the played range; a seek past them leaves a gap. */
export const Buffered: Story = {
  args: {
    buffered: [
      [0, 70],
      [110, 150],
    ],
  },
};

/** A mute button and a level slider, where the bar has the room for them. */
export const Volume: Story = {
  args: {
    volume: { level: 0.6, muted: false, onLevel: fn(), onMute: fn() },
  },
};

/**
 * Narrow, the bar folds rather than run past its end: the volume is one button that opens a
 * vertical slider and the mute button, the speed and picture in picture go into ⋯ before full
 * screen, and the length after the time goes last.
 */
export const Narrow: Story = {
  args: {
    volume: { level: 0.6, muted: false, onLevel: fn(), onMute: fn() },
    pictureInPicture: { active: false, onToggle: fn() },
    fullscreen: { active: false, onToggle: fn() },
  },
  decorators: [withWidth("max-w-72")],
};

/** A recorded WebM reports no duration until it has been read to the end: the time shows alone. */
export const UnknownDuration: Story = {
  args: { duration: Number.POSITIVE_INFINITY },
};

const VOLUME = { level: 0.6, muted: false, onLevel: fn(), onMute: fn() };
const PICTURE_IN_PICTURE = { active: false, onToggle: fn() };
const FULLSCREEN = { active: false, onToggle: fn() };
const MARKERS = [
  { time: 12, label: "Install" },
  { time: 75, label: "Build" },
  { time: 140, label: "" },
];
const BUFFERED = [
  [0, 70],
  [110, 150],
] as const;

/**
 * The boxes a bar is drawn in, as the class that sizes it, by the keys beside
 * its speed. Their content widths (the bar's padding takes 1rem off) fall in
 * every span the widths it folds at, fine and touch, leave between them, and
 * below and above them all. One key: 16, 18, 19.25, 20, 22, 24.5 and 26rem;
 * three: 18, 20, 22.5, 25, 26.75, 29 and 32rem.
 */
const FOLD_BOXES = {
  one: [
    "w-[17rem]",
    "w-[19rem]",
    "w-[20.25rem]",
    "w-[21rem]",
    "w-[23rem]",
    "w-[25.5rem]",
    "w-[27rem]",
  ],
  three: [
    "w-[19rem]",
    "w-[21rem]",
    "w-[23.5rem]",
    "w-[26rem]",
    "w-[27.75rem]",
    "w-[30rem]",
    "w-[33rem]",
  ],
} as const;

/** Wide enough that a bar with three keys folds nothing, on touch too. */
const WIDE = "w-[33rem]";

/**
 * A content width of 20rem: the volume is a key, with one key or three, and
 * with three the speed is in the ⋯, under either pointer.
 */
const NARROW = "w-[21rem]";

/**
 * The boxes of a bar whose one key is picture in picture: below, between and
 * above the widths its speed folds at, fine and touch.
 */
const PICTURE_IN_PICTURE_BOXES = [
  "w-[19rem]",
  "w-[21rem]",
  "w-[23rem]",
] as const;

/**
 * Every fold, for the computed-style probe, on bars an hour long: one whose
 * one key is the volume and one with three keys, each in every box of its
 * own, and one whose one key is picture in picture. Then bars with three keys,
 * wide: playing; disabled, with markers and a buffered range; of no known
 * duration; picture in picture and full screen on; muted; and with markers and
 * a buffered range. Each bar's time is its own.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-6">
      <div className="grid gap-2">
        {FOLD_BOXES.one.map((box, index) => (
          <MediaControls
            {...args}
            key={box}
            className={box}
            time={42 + 60 * index}
            duration={3725}
            volume={VOLUME}
          />
        ))}
      </div>
      <div className="grid gap-2">
        {PICTURE_IN_PICTURE_BOXES.map((box, index) => (
          <MediaControls
            {...args}
            key={box}
            className={box}
            time={462 + 60 * index}
            duration={3725}
            pictureInPicture={PICTURE_IN_PICTURE}
          />
        ))}
      </div>
      <div className="grid gap-2">
        {FOLD_BOXES.three.map((box, index) => (
          <MediaControls
            {...args}
            key={box}
            className={box}
            time={642 + 60 * index}
            duration={3725}
            volume={VOLUME}
            pictureInPicture={PICTURE_IN_PICTURE}
            fullscreen={FULLSCREEN}
          />
        ))}
      </div>
      <div className="grid gap-2">
        <MediaControls
          {...args}
          className={WIDE}
          playing
          time={11}
          volume={VOLUME}
          pictureInPicture={PICTURE_IN_PICTURE}
          fullscreen={FULLSCREEN}
        />
        <MediaControls
          {...args}
          className={WIDE}
          disabled
          time={23}
          markers={MARKERS}
          buffered={BUFFERED}
          volume={VOLUME}
          pictureInPicture={PICTURE_IN_PICTURE}
          fullscreen={FULLSCREEN}
        />
        <MediaControls
          {...args}
          className={WIDE}
          time={34}
          duration={Number.POSITIVE_INFINITY}
          volume={VOLUME}
          pictureInPicture={PICTURE_IN_PICTURE}
          fullscreen={FULLSCREEN}
        />
        <MediaControls
          {...args}
          className={WIDE}
          time={45}
          volume={VOLUME}
          pictureInPicture={{ ...PICTURE_IN_PICTURE, active: true }}
          fullscreen={{ ...FULLSCREEN, active: true }}
        />
        <MediaControls
          {...args}
          className={WIDE}
          time={56}
          volume={{ ...VOLUME, muted: true }}
          pictureInPicture={PICTURE_IN_PICTURE}
          fullscreen={FULLSCREEN}
        />
        <MediaControls
          {...args}
          className={WIDE}
          time={67}
          markers={MARKERS}
          buffered={BUFFERED}
          volume={VOLUME}
          pictureInPicture={PICTURE_IN_PICTURE}
          fullscreen={FULLSCREEN}
        />
      </div>
    </div>
  ),
};

/**
 * The ⋯ menu open on a narrow bar with three keys, picture in picture on: the
 * speeds, and picture in picture checked.
 */
export const MatrixMoreOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "centered", docs: { story: { inline: false } } },
  args: {
    className: NARROW,
    volume: VOLUME,
    pictureInPicture: { ...PICTURE_IN_PICTURE, active: true },
    fullscreen: FULLSCREEN,
  },
  play: async ({ canvas, canvasElement }) => {
    // As a press does, with no hover first: the key's tooltip stays shut.
    fireEvent.pointerDown(
      canvas.getByRole("button", { name: "More controls" }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

/** The volume key's popover open on a narrow bar: the vertical slider and the mute button. */
export const MatrixVolumeOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "centered", docs: { story: { inline: false } } },
  args: { className: NARROW, volume: VOLUME },
  play: async ({ canvas, canvasElement }) => {
    fireEvent.click(canvas.getByRole("button", { name: "Volume" }));
    await within(canvasElement.ownerDocument.body).findByRole("dialog");
  },
};

/** The speed list open on a wide bar. */
export const MatrixSpeedOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "centered", docs: { story: { inline: false } } },
  args: {
    className: WIDE,
    volume: VOLUME,
    pictureInPicture: PICTURE_IN_PICTURE,
    fullscreen: FULLSCREEN,
  },
  play: async ({ canvas, canvasElement }) => {
    fireEvent.click(canvas.getByRole("combobox", { name: "Speed" }));
    await within(canvasElement.ownerDocument.body).findByRole("listbox");
  },
};

/** A marker's tooltip open, the pointer resting on the marker: its label and its time. */
export const MatrixMarkerOpen: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { layout: "centered", docs: { story: { inline: false } } },
  args: { className: WIDE, markers: MARKERS, buffered: BUFFERED },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.hover(
      canvas.getByRole("button", { name: "Install at 0:12" }),
    );
    await within(canvasElement.ownerDocument.body).findByRole("tooltip");
  },
};
