import { FrameBar } from "@orz/ui/components/frame";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drawnIconSize } from "../../../ui/test/icon-size.ts";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "../../../ui/test/other-window.tsx";
import { drawn, partCascaded, partPx } from "../../../ui/test/part-css.ts";
import { AudioPlayer, VideoPlayer } from "../../src/attachment/index.ts";
import { partClass } from "../../src/names.ts";

/** The element whose whole text is `text`, though its parts are spans of their own. */
const wholeText = (text: string) => (_: string, el: Element | null) =>
  el?.textContent === text && el.parentElement?.textContent !== text;

/** Pins a property on the element itself, over happy-dom's getter, as a browser would report it. */
function set(element: HTMLMediaElement, values: Record<string, unknown>) {
  for (const [name, value] of Object.entries(values)) {
    Object.defineProperty(element, name, {
      configurable: true,
      writable: true,
      value,
    });
  }
}

function fire(element: EventTarget, name: string) {
  act(() => {
    element.dispatchEvent(new Event(name));
  });
}

function ranges(pairs: [number, number][]): TimeRanges {
  return {
    length: pairs.length,
    start: (i: number) => pairs[i]?.[0] ?? 0,
    end: (i: number) => pairs[i]?.[1] ?? 0,
  };
}

const media = () => document.querySelector("video, audio") as HTMLMediaElement;
const screenArea = () =>
  document.querySelector('[data-slot="media-screen"]') as HTMLElement;

let play: ReturnType<typeof vi.fn<() => Promise<void>>>;
let pause: ReturnType<typeof vi.fn<() => void>>;

function setDocumentFlag(name: string, value: unknown) {
  Object.defineProperty(document, name, { configurable: true, value });
}

beforeEach(() => {
  play = vi.fn(() => Promise.resolve());
  pause = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(play);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(pause);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const name of [
    "fullscreenEnabled",
    "pictureInPictureEnabled",
    "pictureInPictureElement",
  ]) {
    delete (document as unknown as Record<string, unknown>)[name];
  }
  delete (HTMLElement.prototype as unknown as Record<string, unknown>)
    .requestFullscreen;
});

describe("VideoPlayer", () => {
  it("draws a video without native controls, under the bar, with a play overlay", () => {
    render(<VideoPlayer src="clip.webm" title="clip.webm" />);
    const video = media();
    expect(video.tagName).toBe("VIDEO");
    expect(video.hasAttribute("controls")).toBe(false);
    expect(video.getAttribute("preload")).toBe("metadata");
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Play video" }));
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("stands its picture on black", () => {
    render(<VideoPlayer src="clip.webm" title="clip.webm" />);
    const frame = document.querySelector<HTMLElement>(
      '[data-slot="video-player"]',
    );
    expect(partCascaded(frame as Element, "background-color")).toBe(
      drawn("frame", "bg-black", "background-color"),
    );
  });

  it("follows play and pause", () => {
    render(<VideoPlayer src="clip.webm" title="clip.webm" />);
    const video = media();
    set(video, { paused: false });
    fire(video, "play");
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Play video" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(pause).toHaveBeenCalledTimes(1);
    set(video, { paused: true });
    fire(video, "pause");
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  });

  it("follows time and duration, and shows the time alone while the duration is infinite", () => {
    render(<VideoPlayer src="clip.webm" title="clip.webm" />);
    const video = media();
    set(video, { duration: 120, currentTime: 10 });
    fire(video, "durationchange");
    fire(video, "timeupdate");
    expect(screen.getByText(wholeText("0:10 / 2:00"))).toBeTruthy();
    set(video, { duration: Number.POSITIVE_INFINITY });
    fire(video, "durationchange");
    expect(screen.getByText("0:10")).toBeTruthy();
    expect(
      screen
        .getByRole("slider", { name: "Seek" })
        .getAttribute("data-disabled"),
    ).not.toBeNull();
  });

  it("shades the buffered ranges", () => {
    render(<VideoPlayer src="clip.webm" title="clip.webm" />);
    const video = media();
    set(video, { duration: 100, buffered: ranges([[0, 40]]) });
    fire(video, "progress");
    const span = document.querySelector<HTMLElement>(
      '[data-slot="media-buffered"]',
    );
    expect(span?.style.width).toBe("40%");
  });

  it("follows volume and speed changes", () => {
    render(<VideoPlayer src="clip.webm" title="clip.webm" />);
    const video = media();
    set(video, { muted: true });
    fire(video, "volumechange");
    expect(screen.getByRole("button", { name: "Unmute" })).toBeTruthy();
    set(video, { playbackRate: 2 });
    fire(video, "ratechange");
    expect(screen.getByRole("combobox", { name: "Speed" }).textContent).toBe(
      "2×",
    );
  });

  it("starts at the given speed", () => {
    render(<VideoPlayer src="clip.webm" title="clip.webm" speed={1.5} />);
    expect(media().playbackRate).toBe(1.5);
    expect(media().defaultPlaybackRate).toBe(1.5);
  });

  it("acts on the element from the bar, and dragging a muted level unmutes", () => {
    render(<VideoPlayer src="clip.webm" title="clip.webm" />);
    const video = media();
    set(video, { duration: 100 });
    fire(video, "durationchange");
    fireEvent.keyDown(screen.getByRole("slider", { name: "Seek" }), {
      key: "End",
    });
    expect(video.currentTime).toBe(100);

    video.muted = true;
    fire(video, "volumechange");
    fireEvent.keyDown(screen.getByRole("slider", { name: "Volume" }), {
      key: "ArrowUp",
    });
    expect(video.volume).toBe(0.05);
    expect(video.muted).toBe(false);
    fire(video, "volumechange");
    fireEvent.click(screen.getByRole("button", { name: "Mute" }));
    expect(video.muted).toBe(true);

    fireEvent.click(screen.getByRole("combobox", { name: "Speed" }));
    fireEvent.click(screen.getByRole("option", { name: "2×" }));
    expect(video.playbackRate).toBe(2);
  });

  describe("keyboard", () => {
    function setup() {
      setDocumentFlag("fullscreenEnabled", true);
      const requestFullscreen = vi.fn(() => Promise.resolve());
      Object.defineProperty(HTMLElement.prototype, "requestFullscreen", {
        configurable: true,
        value: requestFullscreen,
      });
      render(<VideoPlayer src="clip.webm" title="clip.webm" />);
      const video = media();
      set(video, { duration: 100, currentTime: 20 });
      fire(video, "durationchange");
      fire(video, "timeupdate");
      return { video, requestFullscreen };
    }

    it("plays and pauses on Space and k", () => {
      setup();
      fireEvent.keyDown(screenArea(), { key: " " });
      fireEvent.keyDown(screenArea(), { key: "k" });
      expect(play).toHaveBeenCalledTimes(2);
    });

    it("seeks 5 s on the arrows, and claims them", () => {
      const { video } = setup();
      expect(fireEvent.keyDown(screenArea(), { key: "ArrowRight" })).toBe(
        false,
      );
      expect(video.currentTime).toBe(25);
      expect(fireEvent.keyDown(screenArea(), { key: "ArrowLeft" })).toBe(false);
      expect(video.currentTime).toBe(20);
    });

    it("jumps to tenths of the duration on the digits", () => {
      const { video } = setup();
      fireEvent.keyDown(screenArea(), { key: "7" });
      expect(video.currentTime).toBe(70);
      fireEvent.keyDown(screenArea(), { key: "0" });
      expect(video.currentTime).toBe(0);
    });

    it("mutes on m and goes fullscreen on f", () => {
      const { video, requestFullscreen } = setup();
      fireEvent.keyDown(screenArea(), { key: "m" });
      expect(video.muted).toBe(true);
      fireEvent.keyDown(screenArea(), { key: "f" });
      expect(requestFullscreen).toHaveBeenCalledTimes(1);
    });

    it("leaves keys to a focused slider, and ignores a held modifier", () => {
      const { video } = setup();
      fireEvent.keyDown(screen.getByRole("slider", { name: "Volume" }), {
        key: "ArrowRight",
      });
      expect(video.currentTime).toBe(20);
      fireEvent.keyDown(screenArea(), { key: "k", ctrlKey: true });
      fireEvent.keyDown(screenArea(), { key: "ArrowRight", metaKey: true });
      expect(play).not.toHaveBeenCalled();
      expect(video.currentTime).toBe(20);
    });

    it("leaves Space to a focused button, which presses it", () => {
      setup();
      const mute = screen.getByRole("button", { name: "Mute" });
      expect(fireEvent.keyDown(mute, { key: " " })).toBe(true);
      expect(play).not.toHaveBeenCalled();
    });

    it("leaves keys to the bar's open ⋯ menu", async () => {
      const { video } = setup();
      fireEvent.pointerDown(
        screen.getByRole("button", { name: "More controls" }),
        { button: 0, pointerType: "mouse" },
      );
      const item = await screen.findByRole("menuitemradio", { name: "2×" });
      for (const key of ["k", "m", "7", "ArrowLeft"]) {
        fireEvent.keyDown(item, { key });
      }
      expect(play).not.toHaveBeenCalled();
      expect(video.muted).toBe(false);
      expect(video.currentTime).toBe(20);
    });

    it.each([
      [
        "⋯ menu",
        () =>
          fireEvent.pointerDown(
            screen.getByRole("button", { name: "More controls" }),
            { button: 0, pointerType: "mouse" },
          ),
      ],
      [
        "speed list",
        () =>
          fireEvent.keyDown(screen.getByRole("combobox", { name: "Speed" }), {
            key: "Enter",
          }),
      ],
    ])(
      "leaves keys to the %s's sheet on a phone, its Close included",
      async (_, open) => {
        vi.stubGlobal("matchMedia", (query: string) => ({
          matches: false,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }));
        const { video, requestFullscreen } = setup();
        open();
        const sheet = await screen.findByRole("dialog");
        expect(sheet.getAttribute("data-form")).toBe("sheet");
        const close = screen.getByRole("button", { name: "Close" });
        for (const key of ["k", "m", "7", "f"]) {
          fireEvent.keyDown(close, { key });
        }
        expect(play).not.toHaveBeenCalled();
        expect(video.muted).toBe(false);
        expect(video.currentTime).toBe(20);
        expect(requestFullscreen).not.toHaveBeenCalled();
      },
    );
  });

  it("offers picture-in-picture and fullscreen only where the document does", () => {
    const { unmount } = render(
      <VideoPlayer src="clip.webm" title="clip.webm" />,
    );
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Picture in picture" }),
    ).toBeNull();
    unmount();

    setDocumentFlag("fullscreenEnabled", true);
    setDocumentFlag("pictureInPictureEnabled", true);
    render(<VideoPlayer src="clip.webm" title="clip.webm" />);
    const requestPictureInPicture = vi.fn(() => Promise.resolve());
    Object.defineProperty(media(), "requestPictureInPicture", {
      configurable: true,
      value: requestPictureInPicture,
    });
    expect(screen.getByRole("button", { name: "Full screen" })).toBeTruthy();
    const pip = screen.getByRole("button", { name: "Picture in picture" });
    expect(pip.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(pip);
    expect(requestPictureInPicture).toHaveBeenCalledTimes(1);

    setDocumentFlag("pictureInPictureElement", media());
    fire(media(), "enterpictureinpicture");
    expect(
      screen
        .getByRole("button", { name: "Picture in picture" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("hands an error to onError and draws nothing", () => {
    const onError = vi.fn();
    const { container } = render(
      <VideoPlayer src="clip.avi" title="clip.avi" onError={onError} />,
    );
    fire(media(), "error");
    expect(onError).toHaveBeenCalledWith(null);
    expect(container.innerHTML).toBe("");
  });

  it("says it can't play the file without onError", () => {
    render(<VideoPlayer src="clip.avi" title="clip.avi" />);
    fire(media(), "error");
    expect(screen.getByText("This browser can't play this file.")).toBeTruthy();
    expect(document.querySelector("video")).toBeNull();
  });

  it("stands the message for a file it can't play on the frame's own ground", () => {
    render(<VideoPlayer src="clip.avi" title="clip.avi" />);
    fire(media(), "error");
    const frame = document.querySelector<HTMLElement>(
      '[data-slot="video-player"]',
    );
    // With no picture there is nothing to stand on black, and muted text on
    // black would barely read.
    expect(partCascaded(frame as Element, "background-color")).toBe(
      drawn("frame", "bg-card", "background-color"),
    );
  });
});

describe("a video's look", () => {
  const at = (slot: string) =>
    document.querySelector(`[data-slot=${slot}]`) as HTMLElement;

  // As the cascade's reader spells :fullscreen.
  function draw(fullscreen: boolean) {
    const { container } = render(
      <VideoPlayer src="clip.webm" title="clip.webm" />,
    );
    if (fullscreen)
      container.firstElementChild?.setAttribute("data-fullscreen", "");
  }

  it("fills the screen as a column, the picture taking what the bar leaves, with no edge", () => {
    draw(true);
    const frame = at("video-player");
    expect(partCascaded(frame, "display")).toBe("flex");
    expect(partCascaded(frame, "flex-direction")).toBe("column");
    expect(partCascaded(frame, "border-radius")).toBe(
      drawn("frame", "rounded-none", "border-radius"),
    );
    expect(partCascaded(frame, "border-top-width")).toBe(
      drawn("frame", "border-0", "border-top-width"),
    );
    expect(partCascaded(frame, "box-shadow", { dark: true })).toBe("none");
    expect(partCascaded(at("media-screen"), "flex")).toBe("1");
    expect(partCascaded(at("media-screen"), "min-height")).toBe("0");
    expect(partCascaded(media(), "height")).toBe("100%");
    // The viewer's cap, a pane's height, would leave a band under it.
    at("video-player").classList.add(
      ...partClass("attachment-viewer-video").split(" "),
    );
    expect(partCascaded(at("video-player"), "max-height")).toBe("none");
  });

  // Held upright, a video as wide as the column was taller than the screen, its bar out of sight
  // (UI-736).
  it("is at its picture's height up to most of the screen, the picture giving way and not the bar", () => {
    draw(false);
    const frame = at("video-player");
    expect(partCascaded(frame, "display")).toBe("flex");
    expect(partCascaded(frame, "flex-direction")).toBe("column");
    // Not `dvh`: the page would move as a phone's bars slide away.
    expect(partCascaded(frame, "max-height")).toBe("85svh");
    expect(partCascaded(at("media-screen"), "flex")).toBeUndefined();
    expect(partCascaded(at("media-screen"), "min-height")).toBe("0");
    expect(partCascaded(at("media-controls"), "flex-shrink")).toBe("0");
    expect(partCascaded(media(), "height")).toBeUndefined();
    expect(partCascaded(media(), "min-height")).toBe("0");
    expect(partCascaded(media(), "width")).toBe("100%");
    frame.classList.add(...partClass("attachment-viewer-video").split(" "));
    expect(partCascaded(frame, "max-height")).toBe(
      "var(--orz-attachment-pane-height, 85svh)",
    );
  });

  it("covers the picture with the button that starts it, its disc in the middle", () => {
    draw(false);
    const start = at("media-player-start");
    expect(partCascaded(start, "position")).toBe("absolute");
    expect(partCascaded(start, "place-items")).toBe("center");
    // Held by a finger, it picks no words of the page round it on iOS (UI-755).
    expect(partCascaded(start, "user-select", { touch: true })).toBe("none");
    expect(partCascaded(at("media-player-start-disc"), "width")).toBe("3.5rem");
    expect(partCascaded(at("media-player-start-disc"), "color")).toBe(
      drawn("media-player-start-disc", "text-black", "color"),
    );
    expect(drawnIconSize(at("media-player-start-icon"))).toBe("size-6");
  });
});

describe("AudioPlayer", () => {
  it("draws the header over the bar, the element hidden, with no picture controls", () => {
    setDocumentFlag("fullscreenEnabled", true);
    setDocumentFlag("pictureInPictureEnabled", true);
    render(
      <AudioPlayer
        src="tone.ogg"
        title="tone.ogg"
        header={<div>tone.ogg</div>}
      />,
    );
    expect(media().tagName).toBe("AUDIO");
    expect(media().hidden).toBe(true);
    expect(screen.getByText("tone.ogg")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Picture in picture" }),
    ).toBeNull();
    expect(screenArea()).toBeNull();
  });

  it("takes the keys from its bar", () => {
    render(<AudioPlayer src="tone.ogg" title="tone.ogg" />);
    fireEvent.keyDown(screen.getByRole("button", { name: "Play" }), {
      key: "k",
    });
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("replaces the bar with the message on an error", () => {
    render(<AudioPlayer src="tone.wma" title="tone.wma" />);
    fire(media(), "error");
    expect(screen.getByText("This browser can't play this file.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
  });
});

// A sound's bar is the groove of its frame, so the keys at its two ends stand in the frame's own
// corners; a video's stand under a picture, and keep the room a ring held off its key takes.
describe("the keys at the ends of a player's bar", () => {
  const bar = () =>
    document.querySelector("[data-slot=media-controls]") as HTMLElement;
  const ends = () => [
    screen.getByRole("button", { name: "Play" }),
    screen.getByRole("combobox", { name: "Speed" }),
  ];
  /** How far a key's focus ring reaches past it, in px. */
  const reach = (key: Element, touch: boolean) => {
    const focused = { touch, focusVisible: true };
    return (
      partPx(key, "outline-width", focused) +
      partPx(key, "outline-offset", focused)
    );
  };
  const lid = <FrameBar aria-label="File">tone.ogg</FrameBar>;

  it.each([
    ["alone", undefined],
    ["under a lid", lid],
    ["under a block of the app's own", <div key="own">tone.ogg</div>],
  ])("are concentric with a sound's frame, %s", (_, header) => {
    render(<AudioPlayer src="tone.ogg" title="tone.ogg" header={header} />);
    const frame = bar().parentElement as Element;
    const corner = partPx(frame, "border-radius");
    const lip = partPx(frame, "border-left-width");
    for (const key of ends())
      for (const side of ["left", "right", "bottom"])
        expect(partPx(key, "border-radius"), side).toBe(
          corner - lip - partPx(bar(), `padding-${side}`),
        );
    // Whatever stands above, the keys are in the middle of the groove they lie in.
    const above = partPx(bar(), "padding-top");
    expect(above).toBe(
      header === undefined || header === lid
        ? partPx(bar(), "padding-bottom")
        : lip,
    );
  });

  // Its hidden element comes after it, or the frame would take that for a block above the bar and
  // keep its corners round for it (UI-708).
  it("lie on the floor of a sound's frame, whole at its four corners, unless a block is above", () => {
    const corners = (header?: ReactElement) => {
      const { unmount } = render(
        <AudioPlayer src="tone.ogg" title="tone.ogg" header={header} />,
      );
      const frame = bar().parentElement as Element;
      const found = ["--orz-frame-lid", "--orz-frame-foot"].map((each) =>
        partCascaded(frame, each),
      );
      unmount();
      return found;
    };
    const floor = "var(--orz-frame-floor)";
    expect(corners()).toEqual([floor, floor]);
    expect(corners(lid)).toEqual([floor, floor]);
    expect(corners(<div>tone.ogg</div>)).toEqual(["transparent", floor]);
  });

  it.each([false, true])(
    "keep their focus ring whole where the frame clips (touch: %s)",
    (touch) => {
      const { unmount } = render(
        <AudioPlayer src="tone.ogg" title="tone.ogg" />,
      );
      const room = () =>
        Math.min(
          ...["left", "right", "bottom"].map((side) =>
            partPx(bar(), `padding-${side}`, { touch }),
          ),
        );
      for (const key of ends())
        expect(reach(key, touch)).toBeLessThanOrEqual(room());
      // Play is the ring's own colour, so a line of the floor parts the two inside its edge.
      const focused = { touch, focusVisible: true };
      expect(
        partCascaded(ends()[0] as Element, "--tw-inset-ring-shadow", focused),
      ).toBe(drawn("button", "inset-ring-2", "--tw-inset-ring-shadow"));
      unmount();

      render(<VideoPlayer src="clip.webm" title="clip.webm" />);
      expect(room()).toBe(4);
      for (const key of ends()) expect(reach(key, touch)).toBe(4);
    },
  );
});

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("VideoPlayer in another window$where (UI-466)", ({ realm }) => {
  afterEach(closeWindows);
  if (realm) ownRealm();

  const named = (other: Document, name: string) =>
    [
      ...other.querySelectorAll<HTMLElement>("button, [role=menuitemradio]"),
    ].find(
      (el) =>
        (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
    ) ?? null;

  it("offers full screen and picture-in-picture as that window's document does", () => {
    // This window offers both; a Picture-in-Picture window offers neither.
    setDocumentFlag("fullscreenEnabled", true);
    setDocumentFlag("pictureInPictureEnabled", true);
    const other = openWindow();
    renderThere(other, <VideoPlayer src="clip.webm" title="clip.webm" />);
    expect(named(other, "Full screen")).toBeNull();
    expect(named(other, "Picture in picture")).toBeNull();
  });

  it("turns picture-in-picture on for a video there", () => {
    const other = openWindow();
    Object.defineProperty(other, "pictureInPictureEnabled", { value: true });
    renderThere(other, <VideoPlayer src="clip.webm" title="clip.webm" />);
    const requestPictureInPicture = vi.fn(() => Promise.resolve());
    Object.defineProperty(
      other.querySelector("video"),
      "requestPictureInPicture",
      { configurable: true, value: requestPictureInPicture },
    );
    fireEvent.click(named(other, "Picture in picture") as HTMLElement);
    expect(requestPictureInPicture).toHaveBeenCalledTimes(1);
  });

  it("leaves keys to the bar's open ⋯ menu there", async () => {
    const other = openWindow();
    renderThere(other, <VideoPlayer src="clip.webm" title="clip.webm" />);
    const video = other.querySelector("video") as HTMLVideoElement;
    set(video, { duration: 100, currentTime: 20 });
    fire(video, "durationchange");
    fire(video, "timeupdate");
    fireEvent.pointerDown(named(other, "More controls") as HTMLElement, {
      button: 0,
      pointerType: "mouse",
    });
    const item = await vi.waitFor(() => {
      const found = named(other, "2×");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    // The menu's typeahead takes a letter or a digit itself.
    fireEvent.keyDown(item, { key: "ArrowLeft" });
    expect(video.currentTime).toBe(20);
  });
});
