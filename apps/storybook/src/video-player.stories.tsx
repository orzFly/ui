import clipUrl from "@orz/fixtures/attachment/clip.webm?url&no-inline";
import { VideoPlayer } from "@orz/ui-content/attachment";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, waitFor } from "storybook/test";
import { withWidth } from "./decorators.tsx";

/**
 * A video under the shared control bar. Focus the picture and use Space or
 * `k`, ← →, `0`–`9`, `m` and `f`; fullscreen keeps the bar.
 */
const meta = {
  title: "ui-content/VideoPlayer",
  component: VideoPlayer,
  parameters: { layout: "padded" },
  args: { src: clipUrl, title: "clip.webm" },
  decorators: [withWidth("max-w-2xl")],
} satisfies Meta<typeof VideoPlayer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** `header` sits above the picture; the renderer puts the name and Download there. */
export const Header: Story = {
  args: {
    header: (
      <div className="border-b bg-card px-3 py-1 text-card-foreground text-ui-sm">
        clip.webm
      </div>
    ),
  },
};

/** A source the browser cannot decode, with no `onError`: the player says so. */
export const Unsupported: Story = {
  tags: ["edge", "!autodocs"],
  args: { src: "data:video/x-msvideo;base64,AAAA", title: "clip.avi" },
};

/**
 * For the computed-style probe: a video under a header before it is first played, one under way
 * and paused at its start, and one the browser cannot play.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid w-64 gap-4">
      <VideoPlayer {...args} {...Header.args} title="not started" />
      <VideoPlayer {...args} title="under way" />
      <VideoPlayer {...args} {...Unsupported.args} title="unplayable" />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    await waitFor(() => {
      const videos = [...canvasElement.querySelectorAll("video")];
      expect(videos.map((video) => video.readyState > 0)).toEqual([true, true]);
    });
    await canvas.findByText("This browser can't play this file.");
    // Seeked, a video counts as started, and stands where every reading finds it.
    const picture = canvas.getByRole("region", { name: "under way" });
    await waitFor(() => {
      fireEvent.keyDown(picture, { key: "0" });
      expect(picture.querySelector("button")).toBeNull();
    });
  },
};

/**
 * In a window shorter than the picture would be, a phone's on its side, the picture gives way and
 * the bar stays: the two are in sight together.
 */
export const ShortWindow: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: true },
  },
  args: Header.args,
  play: async ({ canvasElement }) => {
    const video = canvasElement.querySelector("video") as HTMLVideoElement;
    await waitFor(() => expect(video.readyState).toBeGreaterThan(0));
    const player = canvasElement.querySelector(
      '[data-slot="video-player"]',
    ) as HTMLElement;
    expect(player.offsetHeight).toBeLessThan(window.innerHeight);
    expect(player.scrollHeight).toBe(player.clientHeight);
  },
};
