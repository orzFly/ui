import broken from "@orz/fixtures/asciinema/broken.cast?raw";
import session from "@orz/fixtures/asciinema/session.cast?raw";
import sessionV3 from "@orz/fixtures/asciinema/session-v3.cast?raw";
import { AsciinemaPlayer } from "@orz/ui-asciinema";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, waitFor } from "storybook/test";
import { withWidth } from "./decorators.tsx";

/**
 * A recording played in the terminal slot's colours: pick a Terminal theme
 * from the toolbar while it plays. The final frame shows until play, which
 * starts from 0:00; the ticks on the track are the cast's markers, `[` and
 * `]` step between them, and `f` puts the whole frame in fullscreen.
 */
const meta = {
  title: "ui-asciinema/AsciinemaPlayer",
  component: AsciinemaPlayer,
  parameters: { layout: "padded" },
  args: { cast: session },
  argTypes: { cast: { control: false } },
  decorators: [withWidth("max-w-3xl")],
} satisfies Meta<typeof AsciinemaPlayer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** asciicast v2, with an idle gap the cast caps at 2 s and two markers. */
export const Playground: Story = {};

export const Speed2x: Story = {
  args: { speed: 2 },
};

/** The same session as asciicast v3, which carries no markers: no ticks. */
export const NoMarkers: Story = {
  args: { cast: sessionV3 },
};

/**
 * A frame capped below the terminal's height, as the viewer's pane caps it:
 * the terminal shrinks to fit over the bar, on its own ground either side.
 */
export const FitBoth: Story = {
  args: { fit: "both", className: "max-h-72" },
};

/**
 * Every part once, for a computed-style probe: the poster at each fit, a recording paused at its
 * second marker, so its play button is gone, and one that does not scan.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  render: (args) => (
    <div className="grid gap-4">
      <AsciinemaPlayer {...args} />
      <AsciinemaPlayer {...args} fit="both" className="max-h-72" />
      <AsciinemaPlayer {...args} fit="both" className="max-h-72" />
      <AsciinemaPlayer {...args} cast={broken} />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    // The player comes by a dynamic import, and draws its poster once its fonts are measured.
    await waitFor(
      () => {
        expect(canvasElement.querySelectorAll(".ap-term-text")).toHaveLength(3);
        expect(
          canvas.getAllByRole("button", { name: "Play recording" }),
        ).toHaveLength(3);
      },
      { timeout: 20_000 },
    );
    const marker = canvas.getAllByRole("button", { name: /^tests at / }).at(-1);
    if (!marker) throw new Error("the cast has no second marker");
    fireEvent.click(marker);
    await waitFor(() =>
      expect(
        canvas.getAllByRole("button", { name: "Play recording" }),
      ).toHaveLength(2),
    );
  },
};
