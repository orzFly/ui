import { builtinThemes, dracula, type TerminalTokens } from "@orz/themes";
import { PortalContainerContext } from "@orz/ui/lib/portal-container";
import {
  createThemeStore,
  ThemeProvider,
  type ThemeStore,
} from "@orz/ui/theme";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { Options, Player } from "asciinema-player";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drawnInDocument } from "../../ui/test/in-document.ts";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "../../ui/test/other-window.tsx";
import {
  drawn,
  partCascaded,
  partDeclaration,
  partPx,
} from "../../ui/test/part-css.ts";
import { AsciinemaPlayer } from "../src/asciinema-player.tsx";
import { readPart } from "../src/names.ts";
import { playerThemeVars } from "../src/player-theme.ts";

/** The element whose whole text is `text`, though its parts are spans of their own. */
const wholeText = (text: string) => (_: string, el: Element | null) =>
  el?.textContent === text && el.parentElement?.textContent !== text;

type Stub = Player & {
  opts: Options;
  time: number;
  emit: (name: string) => void;
  keys: string[];
};

// The real player needs canvas and WASM; the module is the seam. Each create
// hands back a stub that records what was asked of it.
const created = vi.hoisted(() => [] as Stub[]);
const create = vi.hoisted(() =>
  vi.fn((_src: unknown, host: HTMLElement, opts: Options = {}) => {
    const el = document.createElement("div");
    el.className = "ap-wrapper";
    const term = document.createElement("pre");
    term.className = "ap-term-text";
    term.tabIndex = 0;
    el.append(term);
    host.append(el);
    const listeners = new Map<string, (() => void)[]>();
    const stub = {
      el,
      opts,
      time: 0,
      keys: [] as string[],
      emit(name: string) {
        for (const listener of listeners.get(name) ?? []) listener();
      },
      dispose: vi.fn(() => el.remove()),
      getCurrentTime: () => stub.time,
      getDuration: () => 7,
      play: vi.fn(async () => {
        stub.emit("play");
        stub.emit("playing");
      }),
      pause: vi.fn(async () => stub.emit("pause")),
      seek: vi.fn(async (to: unknown) => {
        if (typeof to === "number") stub.time = to;
      }),
      addEventListener: (name: string, listener: () => void) => {
        listeners.set(name, [...(listeners.get(name) ?? []), listener]);
      },
    } as unknown as Stub;
    // Stands in for the player's own key handler.
    el.addEventListener("keydown", (event) => stub.keys.push(event.key));
    created.push(stub);
    return stub;
  }),
);
const loadPlayer = vi.hoisted(() =>
  vi.fn(
    async () => ({ create }) as unknown as typeof import("asciinema-player"),
  ),
);
vi.mock("../src/load-player.ts", () => ({ loadPlayer }));

const CAST = [
  { version: 2, width: 80, height: 20, idle_time_limit: 2 },
  [0.5, "o", "$ "],
  [1, "m", "install"],
  [30, "o", "done\r\n"],
  [31, "m", "tests"],
  [32, "o", "$ "],
]
  .map((row) => JSON.stringify(row))
  .join("\n");
const NO_MARKERS = [
  { version: 2, width: 80, height: 20 },
  [0.5, "o", "$ "],
  [3, "o", "ok\r\n"],
]
  .map((row) => JSON.stringify(row))
  .join("\n");

const latest = () => {
  const stub = created.at(-1);
  if (stub === undefined) throw new Error("no player was created");
  return stub;
};

let store: ThemeStore;

/** happy-dom has no Fullscreen API at all. */
function stubFullscreenEnabled(enabled: boolean) {
  Object.defineProperty(document, "fullscreenEnabled", {
    configurable: true,
    value: enabled,
  });
}

beforeEach(() => {
  created.length = 0;
  create.mockClear();
  loadPlayer.mockClear();
  store = createThemeStore({
    storageKey: "cast-theme",
    themes: builtinThemes,
    terminalThemes: builtinThemes,
  });
  store.setPref({
    ui: { theme: "default", mode: "light" },
    terminal: { theme: "dracula", mode: "dark" },
  });
});

afterEach(() => {
  store.dispose();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.variant;
  delete document.documentElement.dataset.terminalTheme;
  document.documentElement.classList.remove("dark");
  for (const style of document.head.querySelectorAll("style")) style.remove();
  vi.unstubAllGlobals();
  delete (document as { fullscreenEnabled?: unknown }).fullscreenEnabled;
});

function mount(node: ReactNode) {
  return render(<ThemeProvider store={store}>{node}</ThemeProvider>);
}

async function built(count = 1) {
  await waitFor(() => expect(create).toHaveBeenCalledTimes(count));
  return latest();
}

describe("AsciinemaPlayer", () => {
  it("builds the player without its controls, on our palette, with the final frame as poster", async () => {
    const { container } = mount(<AsciinemaPlayer cast={CAST} />);
    // Before the module arrives: the bar already knows the scanned length.
    expect(screen.getByText(wholeText("0:00 / 0:05"))).toBeTruthy();
    const player = await built();
    expect(create.mock.calls[0]?.[0]).toEqual({ data: CAST });
    expect(player.opts).toMatchObject({
      controls: false,
      preload: true,
      fit: "width",
      theme: "orz",
      speed: 1,
      autoPlay: false,
      poster: "npt:6",
    });

    const frame = container.querySelector<HTMLElement>("[data-orz-cast]");
    const id = frame?.dataset.orzCast;
    const css = container.querySelector("style")?.textContent ?? "";
    expect(css.startsWith(`[data-orz-cast="${id}"] .ap-player{`)).toBe(true);
    const vars = playerThemeVars(dracula.dark?.terminal as TerminalTokens);
    for (const [name, value] of Object.entries(vars)) {
      expect(css).toContain(`${name}:${value};`);
    }
  });

  it("keeps a cast's own palette only when asked to", async () => {
    mount(<AsciinemaPlayer cast={CAST} useEmbeddedTheme />);
    expect((await built()).opts.theme).toBe("auto/orz");
  });

  it("fits the terminal to a capped frame both ways", async () => {
    const { container } = mount(
      <AsciinemaPlayer cast={CAST} fit="both" className="max-h-96" />,
    );
    expect((await built()).opts.fit).toBe("both");
    const frame = container.querySelector<HTMLElement>("[data-orz-cast]");
    expect(frame?.classList).toContain("max-h-96");
    expect(readPart(frame as Element, "asciinema-player")?.fit).toBe("both");
    // Over the frame's own flow root.
    expect(partCascaded(frame as Element, "display")).toBe("flex");
    expect(partCascaded(frame as Element, "flex-direction")).toBe("column");
    // The player sizes itself to its box, which therefore has a size first.
    const host = container.querySelector("[data-slot=cast-host]") as Element;
    expect(partCascaded(host, "position")).toBe("absolute");
  });

  it("is as tall as the terminal where only the width is given", async () => {
    const { container } = mount(<AsciinemaPlayer cast={CAST} />);
    await built();
    const frame = container.querySelector("[data-orz-cast]") as Element;
    expect(readPart(frame, "asciinema-player")?.fit).toBe("width");
    expect(partCascaded(frame, "display")).toBe("flow-root");
    const host = container.querySelector("[data-slot=cast-host]") as Element;
    expect(partCascaded(host, "position")).toBeUndefined();
  });

  it("holds the terminal's place until the player comes", () => {
    const placeholderOf = (fit: "width" | "both") => {
      loadPlayer.mockReturnValueOnce(new Promise(() => {}));
      const { container, unmount } = mount(
        <AsciinemaPlayer cast={CAST} fit={fit} />,
      );
      const place = container.querySelector(
        ".orz-asciinema-player-placeholder",
      ) as HTMLElement;
      const drawnAs = [
        partCascaded(place, "position"),
        place.style.aspectRatio !== "",
        partCascaded(place, "background-color"),
      ];
      unmount();
      return drawnAs;
    };
    expect(placeholderOf("width")).toEqual([undefined, true, undefined]);
    // Fitted both ways the box round it has the shape, and it lies over it.
    expect(placeholderOf("both")).toEqual(["absolute", false, undefined]);
  });

  it("plays, pauses and seeks through the bar, and to a marker", async () => {
    mount(<AsciinemaPlayer cast={CAST} />);
    const player = await built();
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Play" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(player.play).toHaveBeenCalledTimes(1);
    // The overlay goes once playing has started.
    expect(screen.queryByRole("button", { name: "Play recording" })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Pause" }));
    expect(player.pause).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "tests at 0:04" }));
    expect(player.seek).toHaveBeenLastCalledWith(4);
    await waitFor(() =>
      expect(screen.getByText(wholeText("0:04 / 0:07"))).toBeTruthy(),
    );

    fireEvent.keyDown(screen.getByRole("slider", { name: "Seek" }), {
      key: "End",
    });
    // Past the end, which the player clamps to its own last frame.
    expect(player.seek).toHaveBeenLastCalledWith(8);
    await waitFor(() =>
      expect(screen.getByText(wholeText("0:07 / 0:07"))).toBeTruthy(),
    );

    // A whole step back from the end is a time like any other.
    fireEvent.keyDown(screen.getByRole("slider", { name: "Seek" }), {
      key: "ArrowLeft",
    });
    expect(player.seek).toHaveBeenLastCalledWith(6.9);
  });

  it("draws one tick per marker, and none for a cast without them", async () => {
    const { container, unmount } = mount(<AsciinemaPlayer cast={CAST} />);
    await built();
    const ticks = container.querySelectorAll<HTMLElement>(
      '[data-slot="media-marker"]',
    );
    expect([...ticks].map((tick) => tick.getAttribute("aria-label"))).toEqual([
      "install at 0:01",
      "tests at 0:04",
    ]);
    expect(ticks[1]?.style.left).toBe("80%");
    unmount();

    const bare = mount(<AsciinemaPlayer cast={NO_MARKERS} />);
    await built(2);
    expect(
      bare.container.querySelector('[data-slot="media-marker"]'),
    ).toBeNull();
  });

  it("starts from the poster's play overlay", async () => {
    mount(<AsciinemaPlayer cast={CAST} />);
    const player = await built();
    const overlay = await screen.findByRole("button", {
      name: "Play recording",
    });
    // Floating over the picture, as the video's disc is, and clearing under the pointer.
    const disc = overlay.firstElementChild as Element;
    expect(partCascaded(disc, "--tw-shadow")).toBe(
      drawn("asciinema-player-play-disc", "shadow-overlay", "--tw-shadow"),
    );
    expect(partCascaded(disc, "background-color")).not.toBe(
      partCascaded(disc, "background-color", { hover: true }),
    );
    expect(partPx(disc, "width")).toBe(56);
    // Held by a finger, it picks no words of the page round it on iOS (UI-755).
    expect(partCascaded(overlay, "user-select", { touch: true })).toBe("none");
    expect(partPx(disc.firstElementChild as Element, "width")).toBe(24);
    fireEvent.click(overlay);
    expect(player.play).toHaveBeenCalledTimes(1);
  });

  it("stands in a block's frame, on the terminal's ground", () => {
    const { container } = mount(<AsciinemaPlayer cast={CAST} />);
    const frame = container.querySelector<HTMLElement>("[data-orz-cast]");
    if (frame === null) throw new Error("no player frame");
    expect(frame.dataset.slot).toBe("content-frame");
    // The player's ground over the frame's card.
    expect(partDeclaration(frame, "background-color")?.layer).toBe(
      "orz.context",
    );
    expect(partCascaded(frame, "background-color")).toBe(
      drawn("frame", "bg-terminal-background", "background-color"),
    );
    expect(partCascaded(frame, "background-color")).not.toBe(
      drawn("frame", "bg-card", "background-color"),
    );
  });

  it("rebuilds on a new terminal theme, at the same time and still playing", async () => {
    const { container } = mount(<AsciinemaPlayer cast={CAST} />);
    const first = await built();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Play" }));
    });
    first.time = 2.5;

    await act(async () => {
      store.setPref({
        ui: { theme: "default", mode: "light" },
        terminal: { theme: "nord", mode: "dark" },
      });
    });
    const second = await built(2);
    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(second.opts).toMatchObject({ autoPlay: false, poster: undefined });
    expect(second.seek).toHaveBeenCalledWith(2.5);
    expect(second.play).toHaveBeenCalledTimes(1);
    const vars = playerThemeVars(
      builtinThemes.find((t) => t.id === "nord")?.dark
        ?.terminal as TerminalTokens,
    );
    const css = container.querySelector("style")?.textContent ?? "";
    expect(css).toContain(
      `--term-color-background:${vars["--term-color-background"]};`,
    );
  });

  it("rebuilds on a new speed, at the same time and still paused", async () => {
    const view = mount(<AsciinemaPlayer cast={CAST} />);
    const first = await built();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "install at 0:01" })),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "install at 0:01" }));
    });
    view.rerender(
      <ThemeProvider store={store}>
        <AsciinemaPlayer cast={CAST} speed={2} />
      </ThemeProvider>,
    );
    const second = await built(2);
    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(second.opts.speed).toBe(2);
    expect(second.seek).toHaveBeenCalledWith(1);
    expect(second.play).not.toHaveBeenCalled();
  });

  it("keeps the poster through a rebuild before anything was played", async () => {
    const view = mount(<AsciinemaPlayer cast={CAST} />);
    await built();
    view.rerender(
      <ThemeProvider store={store}>
        <AsciinemaPlayer cast={CAST} speed={1.5} />
      </ThemeProvider>,
    );
    const second = await built(2);
    expect(second.opts.poster).toBe("npt:6");
    expect(second.seek).not.toHaveBeenCalled();
  });

  it("leaves the poster through 0 before its first seek", async () => {
    mount(<AsciinemaPlayer cast={CAST} />);
    const player = await built();
    await act(async () => {
      fireEvent.click(
        await screen.findByRole("button", { name: "tests at 0:04" }),
      );
    });
    expect(vi.mocked(player.seek).mock.calls).toEqual([[0], [4]]);
    expect(screen.queryByRole("button", { name: "Play recording" })).toBeNull();
    // A key the player seeks with, too, but only the first time.
    await act(async () => {
      fireEvent.keyDown(player.el.querySelector("pre") as HTMLElement, {
        key: "]",
      });
    });
    expect(player.seek).toHaveBeenCalledTimes(2);
  });

  it("puts focus back on the terminal after a rebuild", async () => {
    const view = mount(<AsciinemaPlayer cast={CAST} />);
    const first = await built();
    (first.el.querySelector("pre") as HTMLElement).focus();
    view.rerender(
      <ThemeProvider store={store}>
        <AsciinemaPlayer cast={CAST} speed={2} />
      </ThemeProvider>,
    );
    const second = await built(2);
    expect(document.activeElement).toBe(second.el.querySelector("pre"));
  });

  it("hands a v1 cast to the player as its object", async () => {
    const v1 = JSON.stringify({
      version: 1,
      width: 80,
      height: 24,
      stdout: [[1, "x"]],
    });
    mount(<AsciinemaPlayer cast={v1} />);
    await built();
    expect(create.mock.calls[0]?.[0]).toEqual({ data: JSON.parse(v1) });
  });

  describe("fullscreen", () => {
    let fullscreenElement: Element | null;

    beforeEach(() => {
      fullscreenElement = null;
      const change = () =>
        document.dispatchEvent(new Event("fullscreenchange"));
      stubFullscreenEnabled(true);
      Object.defineProperty(document, "fullscreenElement", {
        configurable: true,
        get: () => fullscreenElement,
      });
      HTMLElement.prototype.requestFullscreen = vi.fn(async function (
        this: HTMLElement,
      ) {
        fullscreenElement = this;
        change();
      });
      document.exitFullscreen = vi.fn(async () => {
        fullscreenElement = null;
        change();
      });
    });

    afterEach(() => {
      delete (document as { fullscreenElement?: unknown }).fullscreenElement;
    });

    it("puts the whole frame in fullscreen and refits the player to it", async () => {
      const { container } = mount(<AsciinemaPlayer cast={CAST} />);
      await built();
      await act(async () => {
        fireEvent.click(
          await screen.findByRole("button", { name: "Full screen" }),
        );
      });
      expect(fullscreenElement).toBe(
        container.querySelector("[data-orz-cast]"),
      );
      const second = await built(2);
      expect(second.opts.fit).toBe("both");
      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", { name: "Exit full screen" }),
        );
      });
      expect((await built(3)).opts.fit).toBe("width");
    });

    it("keeps a player that already fits both ways through fullscreen", async () => {
      const { container } = mount(<AsciinemaPlayer cast={CAST} fit="both" />);
      const player = await built();
      await act(async () => {
        fireEvent.click(
          await screen.findByRole("button", { name: "Full screen" }),
        );
      });
      expect(fullscreenElement).toBe(
        container.querySelector("[data-orz-cast]"),
      );
      expect(player.dispose).not.toHaveBeenCalled();
      expect(create).toHaveBeenCalledTimes(1);
    });

    it("takes f for itself, and leaves the player's other keys to it", async () => {
      const { container } = mount(<AsciinemaPlayer cast={CAST} />);
      const player = await built();
      const term = player.el.querySelector("pre") as HTMLElement;
      await act(async () => {
        fireEvent.keyDown(term, { key: "f" });
      });
      expect(fullscreenElement).toBe(
        container.querySelector("[data-orz-cast]"),
      );
      const second = await built(2);
      const secondTerm = second.el.querySelector("pre") as HTMLElement;
      for (const key of ["?", "k", "m", " ", "]"]) {
        await act(async () => {
          fireEvent.keyDown(secondTerm, { key });
        });
      }
      expect(second.keys).toEqual([" ", "]"]);
      expect(player.keys).toEqual([]);
    });

    it("leaves keys pressed in the bar's ⋯ menu to the menu", async () => {
      mount(<AsciinemaPlayer cast={CAST} />);
      await built();
      fireEvent.pointerDown(
        await screen.findByRole("button", { name: "More controls" }),
        { button: 0, pointerType: "mouse" },
      );
      const item = await screen.findByRole("menuitemradio", { name: "2×" });
      const reached: string[] = [];
      item.addEventListener("keydown", (event) => reached.push(event.key));
      for (const key of ["f", "?", "k", "m"]) {
        await act(async () => {
          fireEvent.keyDown(item, { key });
        });
      }
      expect(fullscreenElement).toBeNull();
      expect(reached).toEqual(["f", "?", "k", "m"]);
    });
  });

  it("hides the fullscreen button where fullscreen is not available", async () => {
    stubFullscreenEnabled(false);
    const requestFullscreen = vi.fn(async () => {});
    HTMLElement.prototype.requestFullscreen = requestFullscreen;
    mount(<AsciinemaPlayer cast={CAST} />);
    const player = await built();
    expect(screen.queryByRole("button", { name: "Full screen" })).toBeNull();
    fireEvent.keyDown(player.el.querySelector("pre") as HTMLElement, {
      key: "f",
    });
    expect(requestFullscreen).not.toHaveBeenCalled();
    expect(player.keys).toEqual([]);
  });

  it("disposes the player on unmount", async () => {
    const { unmount } = mount(<AsciinemaPlayer cast={CAST} />);
    const player = await built();
    unmount();
    expect(player.dispose).toHaveBeenCalledTimes(1);
  });

  it("offers Retry when the player's module fails to load", async () => {
    loadPlayer.mockRejectedValueOnce(new Error("chunk failed"));
    mount(<AsciinemaPlayer cast={CAST} />);
    // What failed as the title, the module's own words beneath it, on the
    // frame's ground rather than the terminal's.
    const failure = await screen.findByRole("status");
    expect(failure.textContent).toContain("Couldn't load the player.");
    expect(screen.getByText("chunk failed")).toBeTruthy();
    const place = failure.parentElement as Element;
    expect(partCascaded(place, "background-color")).toBe(
      "var(--orz-background)",
    );
    expect(partCascaded(place, "color")).toBe("var(--orz-foreground)");
    expect(partPx(failure, "padding-top")).toBe(16);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await built();
    expect(loadPlayer).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/chunk failed/)).toBeNull();
  });

  it("shows why a cast cannot play, and never builds a player", () => {
    mount(<AsciinemaPlayer cast="not a cast" />);
    const why = screen.getByText("Line 1: not JSON");
    const { outside, inside } = drawnInDocument(
      why.parentElement as HTMLElement,
    );
    expect(Object.keys(outside)).toEqual(["0 p.orz-asciinema-player-error"]);
    expect(inside).toEqual(outside);
    expect(loadPlayer).not.toHaveBeenCalled();
  });
});

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("AsciinemaPlayer in another window$where (UI-466)", ({ realm }) => {
  afterEach(async () => {
    delete (document as { fullscreenEnabled?: unknown }).fullscreenEnabled;
    Reflect.deleteProperty(HTMLElement.prototype, "requestFullscreen");
    await closeWindows();
  });
  if (realm) ownRealm();

  const named = (other: Document, name: string) =>
    [
      ...other.querySelectorAll<HTMLElement>("button, [role=menuitemradio]"),
    ].find(
      (el) =>
        (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
    ) ?? null;

  it("offers full screen as that window's document does", async () => {
    // This window offers it; a Picture-in-Picture window does not.
    stubFullscreenEnabled(true);
    const other = openWindow();
    renderThere(
      other,
      <ThemeProvider store={store}>
        {/* Inside the provider, which gives its own container otherwise. */}
        <PortalContainerContext value={other.body}>
          <AsciinemaPlayer cast={CAST} />
        </PortalContainerContext>
      </ThemeProvider>,
    );
    await built();
    expect(named(other, "Full screen")).toBeNull();
  });

  it("leaves keys pressed in the bar's ⋯ menu there to the menu", async () => {
    stubFullscreenEnabled(true);
    const other = openWindow();
    Object.defineProperty(other, "fullscreenEnabled", { value: true });
    const requestFullscreen = vi.fn(async () => {});
    HTMLElement.prototype.requestFullscreen = requestFullscreen;
    renderThere(
      other,
      <ThemeProvider store={store}>
        {/* Inside the provider, which gives its own container otherwise. */}
        <PortalContainerContext value={other.body}>
          <AsciinemaPlayer cast={CAST} />
        </PortalContainerContext>
      </ThemeProvider>,
    );
    await built();
    fireEvent.pointerDown(named(other, "More controls") as HTMLElement, {
      button: 0,
      pointerType: "mouse",
    });
    const item = await waitFor(() => {
      const found = named(other, "2×");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await act(async () => {
      fireEvent.keyDown(item, { key: "f" });
    });
    expect(requestFullscreen).not.toHaveBeenCalled();
  });
});
