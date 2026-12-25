import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Frame } from "../src/components/frame.tsx";
import {
  formatTime,
  MediaControls,
  type MediaControlsProps,
} from "../src/components/media-controls.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partPx, putAway, px } from "./part-css.ts";

/** The element whose whole text is `text`, though its parts are spans of their own. */
const wholeText = (text: string) => (_: string, el: Element | null) =>
  el?.textContent === text && el.parentElement?.textContent !== text;

function renderBar(props: Partial<MediaControlsProps> = {}) {
  const handlers = {
    onToggle: vi.fn(),
    onSeek: vi.fn(),
    onSpeed: vi.fn(),
  };
  const result = render(
    <MediaControls
      playing={false}
      time={0}
      duration={60}
      speed={1}
      {...handlers}
      {...props}
    />,
  );
  return { ...result, ...handlers };
}

const seekThumb = () => screen.getByRole("slider", { name: "Seek" });

/** Whether `el` is put away with the bar's own width `rem` wide inside its padding. */
const awayAt = (el: Element, rem: number, touch = false) =>
  putAway(el, { touch, container: { "media-controls": rem } });

/** Wider than any bar folds at. */
const WIDE = 64;

/**
 * The bar's width, in rem to a sixteenth, below which `el` is as it is in a
 * bar narrower than any fold, put away or shown, on a fine pointer and on touch;
 * `undefined` where it never folds. The geometry itself needs a browser; this
 * reads the container queries that make it.
 */
function foldsBelow(el: Element) {
  const at = (touch: boolean) => {
    const wide = awayAt(el, WIDE, touch);
    if (awayAt(el, 0, touch) === wide) return undefined;
    // A sixteenth at a time: the widest at which it is folded, and the next.
    let folded = 0;
    let open = WIDE * 16;
    while (open - folded > 1) {
      const mid = (folded + open) >> 1;
      if (awayAt(el, mid / 16, touch) === wide) open = mid;
      else folded = mid;
    }
    return open / 16;
  };
  return { fine: at(false), touch: at(true) };
}

/** The widths, in rem, below which `el`, shown in a wide bar, hides. */
function hiddenBelow(el: Element) {
  expect(awayAt(el, 0), "folded").toBe(true);
  expect(awayAt(el, 0, true), "folded on touch").toBe(true);
  const { fine, touch } = foldsBelow(el);
  if (fine === undefined || touch === undefined) throw new Error("no fold");
  return { fine, touch };
}

/** The widths, in rem, below which `el`, hidden in a wide bar, shows. */
function shownBelow(el: Element) {
  expect(awayAt(el, WIDE), "wide").toBe(true);
  expect(awayAt(el, WIDE, true), "wide on touch").toBe(true);
  // Back in the row, each property its own look's again.
  const folded = { container: { "media-controls": 0 } };
  for (const property of ["visibility", "position", "transition-property"])
    expect(partCascaded(el, property, folded)).toBe("revert-layer");
  const { fine, touch } = foldsBelow(el);
  if (fine === undefined || touch === undefined) throw new Error("no fold");
  return { fine, touch };
}

function openMore() {
  fireEvent.pointerDown(screen.getByRole("button", { name: "More controls" }), {
    button: 0,
    pointerType: "mouse",
  });
  return screen.findByRole("menu");
}

/** Radix reads the pointer against the root's box, which happy-dom leaves empty. */
function sizeSeekTrack(width: number) {
  const root = seekThumb().closest('[data-slot="slider"]') as HTMLElement;
  root.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: width,
      bottom: 10,
      width,
      height: 10,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;
  root.setPointerCapture = () => {};
  root.releasePointerCapture = () => {};
  root.hasPointerCapture = () => true;
  return root;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("formatTime", () => {
  it("writes m:ss under an hour and h:mm:ss from an hour", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(59.9)).toBe("0:59");
    expect(formatTime(3599)).toBe("59:59");
    expect(formatTime(3600)).toBe("1:00:00");
    expect(formatTime(3725)).toBe("1:02:05");
  });

  it("pads a short time to an hour-long duration's width", () => {
    expect(formatTime(65, true)).toBe("0:01:05");
  });
});

// A bar on its own has a groove's shade and corners; at the foot of a player, which is a Frame, it is
// that frame's own groove, wider there, and rounds the picture off over it as a FrameBar does.
describe("MediaControls' groove", () => {
  const bar = () =>
    document.querySelector("[data-slot=media-controls]") as HTMLElement;
  const picture = { pseudo: "::before" } as const;

  it("is the bar's own, or the frame's it closes", () => {
    const { unmount } = renderBar();
    expect(partCascaded(bar(), "--tw-shadow")).toBe("var(--orz-shadow-groove)");
    expect(partCascaded(bar(), "content", picture)).toBeUndefined();
    unmount();
    const controls = (
      <MediaControls
        playing={false}
        time={0}
        duration={60}
        speed={1}
        onToggle={() => {}}
        onSeek={() => {}}
        onSpeed={() => {}}
      />
    );
    const { rerender } = render(
      <Frame>
        <div>A picture</div>
        {controls}
      </Frame>,
    );
    expect(partCascaded(bar(), "--tw-shadow")).toBe(
      drawn("media-controls", "shadow-none", "--tw-shadow"),
    );
    expect(partCascaded(bar(), "border-top-left-radius")).toBe("0");
    // Held to a height, the frame takes it off the picture: a squeezed bar's focus ring is clipped.
    expect(partCascaded(bar(), "flex-shrink")).toBe("0");
    expect(partCascaded(bar(), "padding-top")).toBe(
      drawn("media-controls", "pt-lip", "padding-top"),
    );
    expect(partCascaded(bar(), "bottom", picture)).toBe("100%");
    // A sound has no picture to round off.
    rerender(<Frame>{controls}</Frame>);
    expect(partCascaded(bar(), "content", picture)).toBeUndefined();
    expect(partCascaded(bar(), "padding-top")).toBe(
      partCascaded(bar(), "padding-bottom"),
    );
  });
});

describe("MediaControls", () => {
  it("draws play, time, seek and speed, and none of the optional controls", () => {
    renderBar({ time: 5 });
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
    expect(screen.getByText(wholeText("0:05 / 1:00"))).toBeTruthy();
    expect(seekThumb()).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Speed" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mute" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Volume" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Picture in picture" }),
    ).toBeNull();
  });

  it("toggles play through its button, labelled for the state", () => {
    const { onToggle, rerender } = renderBar();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(
      <MediaControls
        playing
        time={0}
        duration={60}
        speed={1}
        onToggle={onToggle}
        onSeek={vi.fn()}
        onSpeed={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
  });

  it("draws full screen, labelled for its state, and picture in picture, pressed while on", () => {
    const fullscreen = { active: false, onToggle: vi.fn() };
    const pictureInPicture = { active: true, onToggle: vi.fn() };
    renderBar({ fullscreen, pictureInPicture });
    fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
    expect(fullscreen.onToggle).toHaveBeenCalledTimes(1);
    const pip = screen.getByRole("button", { name: "Picture in picture" });
    expect(pip.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(pip);
    expect(pictureInPicture.onToggle).toHaveBeenCalledTimes(1);
  });

  it("names play, picture in picture, the ⋯ and full screen in a tooltip each", () => {
    renderBar({
      fullscreen: { active: false, onToggle: vi.fn() },
      pictureInPicture: { active: false, onToggle: vi.fn() },
    });
    const tooltips = () =>
      [...document.querySelectorAll("[data-slot=tooltip-content]")].map(
        (tooltip) => tooltip.firstChild?.textContent,
      );
    for (const name of [
      "Play",
      "Picture in picture",
      "More controls",
      "Full screen",
    ]) {
      act(() => screen.getByRole("button", { name }).focus());
      expect(tooltips()).toContain(name);
    }
  });

  it("seeks once, on release, while a drag moves only the time shown", () => {
    const { onSeek } = renderBar();
    const root = sizeSeekTrack(600);
    fireEvent.pointerDown(root, { clientX: 100, pointerId: 1, button: 0 });
    fireEvent.pointerMove(root, { clientX: 300, pointerId: 1 });
    expect(screen.getByText(wholeText("0:30 / 1:00"))).toBeTruthy();
    expect(onSeek).not.toHaveBeenCalled();
    fireEvent.pointerUp(root, { clientX: 300, pointerId: 1 });
    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek.mock.calls[0]?.[0]).toBeCloseTo(30);
  });

  it("speaks the seek bar's place in words against the duration", () => {
    const { rerender } = renderBar({ time: 42, duration: 180 });
    expect(seekThumb().getAttribute("aria-valuetext")).toBe(
      "42 seconds of 3 minutes",
    );
    rerender(
      <MediaControls
        playing={false}
        time={3600}
        duration={3725}
        speed={1}
        onToggle={vi.fn()}
        onSeek={vi.fn()}
        onSpeed={vi.fn()}
      />,
    );
    expect(seekThumb().getAttribute("aria-valuetext")).toBe(
      "1 hour of 1 hour 2 minutes 5 seconds",
    );
  });

  it("snaps a value within a step of the end to the end", () => {
    const { onSeek } = renderBar({ time: 9.9, duration: 10.05 });
    fireEvent.keyDown(seekThumb(), { key: "ArrowRight" });
    expect(onSeek).toHaveBeenCalledWith(10.05);
  });

  it("follows the time again after a key's seek", () => {
    const { onSeek, rerender } = renderBar({ time: 10 });
    fireEvent.keyDown(seekThumb(), { key: "ArrowRight" });
    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek.mock.calls[0]?.[0]).toBeCloseTo(10.1);
    rerender(
      <MediaControls
        playing
        time={20}
        duration={60}
        speed={1}
        onToggle={vi.fn()}
        onSeek={onSeek}
        onSpeed={vi.fn()}
      />,
    );
    expect(screen.getByText(wholeText("0:20 / 1:00"))).toBeTruthy();
  });

  it("shades each buffered range inside the track at its share of the duration", () => {
    renderBar({
      duration: 200,
      buffered: [
        [0, 50],
        [100, 150],
      ],
    });
    const track = document.querySelector('[data-slot="slider-track"]');
    const spans = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="media-buffered"]'),
    ];
    expect(spans).toHaveLength(2);
    for (const span of spans) expect(span.parentElement).toBe(track);
    expect(spans[1]?.style.left).toBe("50%");
    expect(spans[1]?.style.width).toBe("25%");
  });

  it("disables the track and shows the time alone while the duration is unknown", () => {
    renderBar({
      time: 12,
      duration: Number.POSITIVE_INFINITY,
      buffered: [[0, 20]],
      markers: [{ time: 3, label: "Intro" }],
    });
    expect(screen.getByText("0:12")).toBeTruthy();
    expect(screen.queryByText(/\//)).toBeNull();
    expect(seekThumb().getAttribute("data-disabled")).not.toBeNull();
    expect(document.querySelector('[data-slot="media-marker"]')).toBeNull();
    expect(document.querySelector('[data-slot="media-buffered"]')).toBeNull();
  });

  it("pads the time to an hour-long duration, and writes it alone in its own width", () => {
    const { unmount } = renderBar({ time: 65, duration: 3725 });
    expect(screen.getByText(wholeText("0:01:05 / 1:02:05"))).toBeTruthy();
    unmount();
    for (const duration of [Number.POSITIVE_INFINITY, Number.NaN]) {
      const { unmount } = renderBar({ time: 3700, duration });
      expect(screen.getByText("1:01:40")).toBeTruthy();
      expect(screen.queryByText(/\//)).toBeNull();
      unmount();
    }
    renderBar({ time: 125, duration: Number.POSITIVE_INFINITY });
    expect(screen.getByText("2:05")).toBeTruthy();
  });

  it("draws markers that seek to their time", () => {
    const { onSeek } = renderBar({
      markers: [{ time: 15, label: "Intro" }],
    });
    const marker = screen.getByRole("button", { name: "Intro at 0:15" });
    expect(marker.getAttribute("data-slot")).toBe("media-marker");
    expect(marker.style.left).toBe("25%");
    fireEvent.click(marker);
    expect(onSeek).toHaveBeenCalledWith(15);
  });

  describe("a press on a marker", () => {
    /**
     * A bar 600px across its 60 seconds, the marker at 150px and the thumb at
     * `time`, 10px wide, and the pointer that is on the marker's hit area.
     */
    function pressable(
      { time = 60, pointerType = "touch" } = {},
      props: Partial<MediaControlsProps> = {},
    ) {
      const bar = renderBar({
        time,
        markers: [{ time: 15, label: "Intro" }],
        ...props,
      });
      const root = sizeSeekTrack(600);
      seekThumb().getBoundingClientRect = () =>
        new DOMRect(time * 10 - 5, -4, 10, 18);
      const marker = screen.getByRole("button", { name: "Intro at 0:15" });
      marker.setPointerCapture = vi.fn();
      const at = (clientX: number) => ({
        clientX,
        clientY: 5,
        pointerId: 1,
        pointerType,
        button: 0,
      });
      return { ...bar, root, marker, at };
    }
    const shown = (text: string) =>
      screen.queryByText(wholeText(`${text} / 1:00`)) !== null;

    it("goes to the marker when it is let go about where it began", () => {
      const { marker, at, onSeek } = pressable();
      fireEvent.pointerDown(marker, at(158));
      fireEvent.pointerMove(marker, at(161));
      expect(shown("1:00")).toBe(true);
      fireEvent.pointerUp(marker, at(161));
      fireEvent.click(marker, { detail: 1 });
      expect(onSeek.mock.calls).toEqual([[15]]);
    });

    it("drags the progress once it moves, and seeks once, where it is let go", () => {
      const { root, marker, at, onSeek } = pressable();
      const captured = vi.spyOn(root, "setPointerCapture");
      fireEvent.pointerDown(marker, at(158));
      fireEvent.pointerMove(marker, at(170));
      expect(captured).toHaveBeenCalledWith(1);
      expect(shown("0:17")).toBe(true);
      fireEvent.pointerMove(root, at(300));
      expect(shown("0:30")).toBe(true);
      expect(onSeek).not.toHaveBeenCalled();
      fireEvent.pointerUp(root, at(300));
      // The click a short drag by a finger still ends in.
      fireEvent.click(marker, { detail: 1 });
      expect(onSeek).toHaveBeenCalledTimes(1);
      expect(onSeek.mock.calls[0]?.[0]).toBeCloseTo(30);
      // The next press, and a key's, are the marker's again.
      fireEvent.click(marker, { detail: 0 });
      expect(onSeek).toHaveBeenLastCalledWith(15);
      fireEvent.pointerDown(marker, at(150));
      fireEvent.pointerUp(marker, at(150));
      fireEvent.click(marker, { detail: 1 });
      expect(onSeek).toHaveBeenCalledTimes(3);
      expect(onSeek).toHaveBeenLastCalledWith(15);
    });

    it("takes a mouse on the thumb over the marker as the thumb's, from the first pixel", () => {
      const onThumb = pressable({ time: 15.6, pointerType: "mouse" });
      fireEvent.pointerDown(onThumb.marker, onThumb.at(157));
      fireEvent.pointerMove(onThumb.marker, onThumb.at(157));
      expect(shown("0:15")).toBe(true);
      fireEvent.pointerMove(onThumb.marker, onThumb.at(160));
      expect(shown("0:16")).toBe(true);
      onThumb.unmount();

      const beside = pressable({ time: 60, pointerType: "mouse" });
      fireEvent.pointerDown(beside.marker, beside.at(157));
      fireEvent.pointerMove(beside.marker, beside.at(160));
      expect(shown("1:00")).toBe(true);
    });

    it("leaves a move with nothing held, and another button, alone", () => {
      const { marker, at } = pressable();
      fireEvent.pointerMove(marker, at(300));
      fireEvent.pointerDown(marker, { ...at(150), button: 2 });
      fireEvent.pointerMove(marker, at(300));
      fireEvent.pointerDown(marker, at(150));
      fireEvent.lostPointerCapture(marker, at(150));
      fireEvent.pointerMove(marker, at(300));
      expect(shown("1:00")).toBe(true);
    });

    it("follows the time again after a drag let go where it began", () => {
      const { root, marker, at, onSeek, rerender } = pressable({ time: 15 });
      fireEvent.pointerDown(marker, at(150));
      fireEvent.pointerMove(marker, at(300));
      fireEvent.pointerMove(root, at(150));
      fireEvent.pointerUp(root, at(150));
      fireEvent.lostPointerCapture(root, at(150));
      expect(onSeek).not.toHaveBeenCalled();
      rerender(
        <MediaControls
          playing
          time={20}
          duration={60}
          speed={1}
          onToggle={vi.fn()}
          onSeek={onSeek}
          onSpeed={vi.fn()}
        />,
      );
      expect(shown("0:20")).toBe(true);
    });

    it("does nothing while the bar is disabled", () => {
      const { marker, at, onSeek } = pressable({}, { disabled: true });
      expect(marker.hasAttribute("disabled")).toBe(true);
      fireEvent.pointerDown(marker, at(150));
      fireEvent.pointerMove(marker, at(300));
      fireEvent.click(marker, { detail: 1 });
      expect(shown("1:00")).toBe(true);
      expect(onSeek).not.toHaveBeenCalled();
    });

    it("never scrolls the page under a finger, as the track does not", () => {
      const { root, marker } = pressable();
      expect(partCascaded(marker, "touch-action")).toBe("none");
      expect(partCascaded(root, "touch-action")).toBe("none");
    });
  });

  it("gives a marker 24px to hit, and the touch spacing under a touch pointer", () => {
    renderBar({ markers: [{ time: 15, label: "Intro" }] });
    const marker = screen.getByRole("button", { name: "Intro at 0:15" });
    expect(readPart(marker, "media-marker")).toEqual({});
    const after = { pseudo: "::after" } as const;
    // Drawn 2×12; the ::after reaches 2+2×11 by 12+2×6.
    expect(partPx(marker, "width")).toBe(2);
    expect(partPx(marker, "height")).toBe(12);
    expect(partPx(marker, "inset-inline", after)).toBe(-11);
    expect(partPx(marker, "inset-block", after)).toBe(-6);
    for (const [property, from] of [
      ["inset-inline", "after:-inset-x-2.75"],
      ["inset-block", "after:-inset-y-1.5"],
    ] as const)
      expect(partPx(marker, property, after), property).toBe(
        px(drawn("media-marker", from, property, after)),
      );
    expect(partCascaded(marker, "min-width", after)).toBeUndefined();
    const touch = { ...after, touch: true } as const;
    for (const property of ["min-width", "min-height"])
      expect(partPx(marker, property, touch), property).toBe(
        px(drawn("media-marker", "touch:hit-area", property, touch)),
      );
  });

  it("adds a speed outside the presets to the list", () => {
    renderBar({ speed: 3 });
    fireEvent.click(screen.getByRole("combobox", { name: "Speed" }));
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["0.5×", "1×", "1.5×", "2×", "3×", "4×"]);
  });

  describe("narrow", () => {
    const ends = () => ({
      fullscreen: { active: false, onToggle: vi.fn() },
      pictureInPicture: { active: true, onToggle: vi.fn() },
    });

    it("folds the speed and picture in picture into the ⋯ at the widths it shows at, and never full screen", () => {
      const { container } = renderBar(ends());
      // The bar is the container its folds read.
      const bar = container.querySelector(
        "[data-slot=media-controls]",
      ) as Element;
      expect(partCascaded(bar, "container")).toBe(
        drawn("media-controls", "@container/media-controls", "container"),
      );
      const more = screen.getByRole("button", { name: "More controls" });
      const shown = shownBelow(more);
      expect(shown.touch).not.toBe(shown.fine);
      for (const inline of [
        screen.getByRole("combobox", { name: "Speed" }),
        screen.getByRole("button", { name: "Picture in picture" }),
      ]) {
        expect(hiddenBelow(inline)).toEqual(shown);
      }
      expect(
        foldsBelow(screen.getByRole("button", { name: "Full screen" })),
      ).toEqual({ fine: undefined, touch: undefined });
    });

    it("folds the volume first, then the speed, and drops the length last, each wider on touch", () => {
      renderBar({
        ...ends(),
        volume: { level: 1, muted: false, onLevel: vi.fn(), onMute: vi.fn() },
      });
      const volume = hiddenBelow(
        document.querySelector('[data-slot="media-volume"]') as Element,
      );
      const speed = hiddenBelow(
        screen.getByRole("combobox", { name: "Speed" }),
      );
      const length = hiddenBelow(screen.getByText("/ 1:00"));
      for (const pointer of ["fine", "touch"] as const) {
        expect(volume[pointer]).toBeGreaterThan(speed[pointer]);
        expect(speed[pointer]).toBeGreaterThan(length[pointer]);
      }
      for (const part of [volume, speed, length]) {
        expect(part.touch).toBeGreaterThan(part.fine);
      }
    });

    it("folds a bar with one key beside the speed, as an audio player's, narrower than a video's", () => {
      const speed = () =>
        hiddenBelow(screen.getByRole("combobox", { name: "Speed" }));
      const volume = {
        level: 1,
        muted: false,
        onLevel: vi.fn(),
        onMute: vi.fn(),
      };
      const bar = () =>
        document.querySelector("[data-slot=media-controls]") as Element;
      const audioBar = renderBar({ volume });
      expect(readPart(bar(), "media-controls")).toEqual({ keys: "one" });
      const audio = speed();
      audioBar.unmount();
      renderBar({ ...ends(), volume });
      expect(readPart(bar(), "media-controls")).toEqual({ keys: "three" });
      const video = speed();
      for (const pointer of ["fine", "touch"] as const) {
        expect(video[pointer]).toBeGreaterThan(audio[pointer]);
      }
    });

    it("offers the speeds in the ⋯, checks the current one and picks another", async () => {
      const host = document.createElement("div");
      document.body.append(host);
      const { onSpeed } = renderBar({ speed: 3, portal: host });
      const menu = await openMore();
      expect(host.contains(menu)).toBe(true);
      const speeds = within(menu).getByRole("group", { name: "Speed" });
      expect(
        within(speeds)
          .getAllByRole("menuitemradio")
          .map((item) => item.textContent),
      ).toEqual(["0.5×", "1×", "1.5×", "2×", "3×", "4×"]);
      expect(
        within(speeds)
          .getByRole("menuitemradio", { name: "3×" })
          .getAttribute("aria-checked"),
      ).toBe("true");
      fireEvent.click(
        within(speeds).getByRole("menuitemradio", { name: "2×" }),
      );
      expect(onSpeed).toHaveBeenCalledWith(2);
      host.remove();
    });

    it("offers picture in picture in the ⋯, checked while on", async () => {
      const props = ends();
      renderBar(props);
      const menu = await openMore();
      const pip = within(menu).getByRole("menuitemcheckbox", {
        name: "Picture in picture",
      });
      expect(pip.getAttribute("aria-checked")).toBe("true");
      fireEvent.click(pip);
      expect(props.pictureInPicture.onToggle).toHaveBeenCalledTimes(1);
    });

    it("leaves picture in picture out of the ⋯ when the bar has none", async () => {
      renderBar();
      const menu = await openMore();
      expect(within(menu).queryByRole("menuitemcheckbox")).toBeNull();
    });
  });

  describe("volume", () => {
    const volume = (
      over: Partial<NonNullable<MediaControlsProps["volume"]>>,
    ) => ({
      level: 0.5,
      muted: false,
      onLevel: vi.fn(),
      onMute: vi.fn(),
      ...over,
    });

    it("renders the inline group and the popover trigger, one for each width", () => {
      renderBar({ volume: volume({}) });
      const inline = document.querySelector(
        '[data-slot="media-volume"]',
      ) as Element;
      expect(
        inline.querySelector('[role="slider"][aria-label="Volume"]'),
      ).not.toBeNull();
      const trigger = screen.getByRole("button", { name: "Volume" });
      const folded = shownBelow(trigger);
      expect(folded.touch).not.toBe(folded.fine);
      expect(hiddenBelow(inline)).toEqual(folded);
    });

    it("reports a new level and a mute from the inline group", () => {
      const v = volume({});
      renderBar({ volume: v });
      fireEvent.keyDown(screen.getByRole("slider", { name: "Volume" }), {
        key: "ArrowUp",
      });
      expect(v.onLevel).toHaveBeenCalledWith(0.55);
      fireEvent.click(screen.getByRole("button", { name: "Mute" }));
      expect(v.onMute).toHaveBeenCalledTimes(1);
    });

    it("speaks the level as a percentage, inline and in the popover", () => {
      const host = document.createElement("div");
      document.body.append(host);
      renderBar({ volume: volume({ level: 0.8 }), portal: host });
      expect(
        screen
          .getByRole("slider", { name: "Volume" })
          .getAttribute("aria-valuetext"),
      ).toBe("80%");
      fireEvent.click(screen.getByRole("button", { name: "Volume" }));
      expect(
        host
          .querySelector('[data-slot="popover-content"] [role="slider"]')
          ?.getAttribute("aria-valuetext"),
      ).toBe("80%");
      host.remove();
    });

    it("shows a muted level as 0 and offers Unmute", () => {
      renderBar({ volume: volume({ muted: true }) });
      expect(
        screen
          .getByRole("slider", { name: "Volume" })
          .getAttribute("aria-valuenow"),
      ).toBe("0");
      expect(screen.getByRole("button", { name: "Unmute" })).toBeTruthy();
    });

    it("opens a vertical slider and a mute button from the narrow trigger", () => {
      const v = volume({});
      const host = document.createElement("div");
      document.body.append(host);
      renderBar({ volume: v, portal: host });
      fireEvent.click(screen.getByRole("button", { name: "Volume" }));
      const content = host.querySelector('[data-slot="popover-content"]');
      expect(content).not.toBeNull();
      const slider = content?.querySelector('[role="slider"]');
      expect(slider?.getAttribute("aria-orientation")).toBe("vertical");
      const mute = content?.querySelector<HTMLElement>(
        'button[aria-label="Mute"]',
      );
      expect(mute).not.toBeNull();
      if (mute) fireEvent.click(mute);
      expect(v.onMute).toHaveBeenCalledTimes(1);
      host.remove();
    });
  });
});
