import { writeClipboard } from "@orz/ui/lib/clipboard";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  drawn,
  partCascaded,
  partDeclaration,
} from "../../../ui/test/part-css.ts";
import { CompareBar } from "../../src/attachment/compare-canvas.tsx";
import {
  AttachmentViewer,
  AttachmentViewerProvider,
  type AttachmentViewerState,
  type CompareItem,
  type ComparePair,
  useAttachmentViewer,
} from "../../src/attachment/index.ts";
import {
  type CompareMode,
  CompareModeProvider,
  useCompareMode,
} from "../../src/compare/index.ts";
import { sel } from "../../src/names.ts";
import { file } from "./fixtures.tsx";

// Its own toast on a failure is @orz/ui's to test; the footer only has to
// claim nothing when it fails.
vi.mock("@orz/ui/lib/clipboard", () => ({ writeClipboard: vi.fn() }));

// happy-dom lays nothing out; the canvas measures as 800×600, which puts a
// 400-wide pair side by side with the second pane from x = 404.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  Element.prototype.setPointerCapture ??= () => {};
  vi.mocked(writeClipboard).mockReset().mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const image = (
  label: string,
  name: string,
  extra: Partial<CompareItem> = {},
): CompareItem => ({
  label,
  file: file(name, { mime: "image/png", size: label === "v1" ? 49152 : 53248 }),
  size: { width: 400, height: 300 },
  ...extra,
});

const pair = (name: string, afterName = name): ComparePair => ({
  before: image("v1", name),
  after: image("v2", afterName, { size: { width: 400, height: 340 } }),
});

// Wider than tall by far: images this shape stack, drawings never do.
const DRAWINGS: ComparePair = {
  title: "flow.mmd",
  before: {
    label: "v1",
    content: <svg data-side-svg="before" />,
    size: { width: 2000, height: 400 },
  },
  after: {
    label: "v2",
    content: <svg data-side-svg="after" />,
    size: { width: 2000, height: 400 },
  },
  footer: <p>mermaid · sequence</p>,
};

function Viewer({
  pairs,
  index = 0,
  mode,
  solo,
}: {
  pairs: ComparePair[];
  index?: number;
  mode?: CompareMode;
  solo?: "before" | "after";
}) {
  const [state, setState] = useState<AttachmentViewerState | null>({
    compare: pairs,
    index,
    solo,
  });
  return (
    <CompareModeProvider defaultMode={mode}>
      <AttachmentViewer
        state={state}
        onNavigate={(i) => setState((s) => s && { ...s, index: i })}
        onClose={() => setState(null)}
      />
    </CompareModeProvider>
  );
}

/**
 * Presses a slider's track at `from` and drags it to `to`, both in percent:
 * happy-dom lays nothing out, so the track is given 100px to read them off.
 */
function drag(thumb: HTMLElement, from: number, to: number) {
  const root = thumb.closest<HTMLElement>('[data-slot="slider"]');
  const track = root?.querySelector<HTMLElement>('[data-slot="slider-track"]');
  if (!root || !track) throw new Error("no slider track");
  vi.spyOn(root, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({ x: 0, y: 0, width: 100, height: 12 }),
  );
  let captured = false;
  track.setPointerCapture = () => {
    captured = true;
  };
  track.hasPointerCapture = () => captured;
  track.releasePointerCapture = () => {
    captured = false;
  };
  const at = (clientX: number) => ({
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    clientX,
    clientY: 6,
  });
  fireEvent.pointerDown(track, at(from));
  fireEvent.pointerMove(track, at(to));
  fireEvent.pointerUp(track, at(to));
}

const canvas = () => screen.getByTestId("compare-canvas");
const transforms = () =>
  [...canvas().querySelectorAll("img")].map((img) => img.style.transform);
const title = () => screen.getByRole("heading").textContent;

describe("the viewer's comparison", () => {
  it("draws both panes side by side with one transform", () => {
    render(<Viewer pairs={[pair("shot.png")]} />);
    expect(canvas().dataset.direction).toBe("row");
    const [a, b] = transforms();
    expect(a).toMatch(/^translate\(.+\) scale\(.+\)$/);
    expect(b).toBe(a);
  });

  it("keeps the side before at the left on any page, its label with it", () => {
    render(<Viewer pairs={[pair("shot.png")]} />);
    expect(canvas().getAttribute("dir")).toBe("ltr");
    expect(
      document.querySelector("[data-slot=compare-bar]")?.getAttribute("dir"),
    ).toBe("ltr");
  });

  it("draws an image at its own size once it is there, whatever the pair said", () => {
    render(<Viewer pairs={[pair("shot.png", "next.png")]} />);
    const sizes = () =>
      [...canvas().querySelectorAll("img")].map((img) => [
        img.style.width,
        img.style.height,
      ]);
    const arrive = (
      img: Element | undefined,
      width: number,
      height: number,
    ) => {
      Object.defineProperty(img, "naturalWidth", { value: width });
      Object.defineProperty(img, "naturalHeight", { value: height });
      fireEvent.load(img as Element);
    };
    const [before, after] = canvas().querySelectorAll("img");
    arrive(before, 400, 300);
    arrive(after, 800, 200);
    expect(sizes()).toEqual([
      ["400px", "300px"],
      ["800px", "200px"],
    ]);
    // The bar's labels go by it too.
    expect(screen.getByRole("dialog").textContent).toContain("800×200");
  });

  it("stacks a pair far wider than tall", () => {
    const wide: ComparePair = {
      before: image("v1", "a.png", { size: { width: 2000, height: 300 } }),
      after: image("v2", "a.png", { size: { width: 2000, height: 300 } }),
    };
    render(<Viewer pairs={[wide]} />);
    expect(canvas().dataset.direction).toBe("column");
  });

  it("zooms both panes from a wheel over the second", () => {
    render(<Viewer pairs={[pair("shot.png")]} />);
    const [start] = transforms();
    fireEvent.wheel(canvas(), { clientX: 600, clientY: 150, deltaY: -200 });
    const [a, b] = transforms();
    expect(a).not.toBe(start);
    expect(b).toBe(a);
    expect(Number(canvas().dataset.zoom)).toBeGreaterThan(
      Number(canvas().dataset.fit),
    );
  });

  it("moves the swipe split from its slider, never from a drag", () => {
    render(<Viewer pairs={[pair("shot.png")]} mode="swipe" />);
    const cut = () => canvas().style.getPropertyValue("--orz-cut");
    expect(cut()).toBe("50%");
    fireEvent.change(
      screen.getByRole("slider", {
        name: "Swipe between v1 (left) and v2 (right)",
      }),
      { target: { value: "30" } },
    );
    expect(cut()).toBe("30%");
    const at = (clientX: number) => ({
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX,
      clientY: 100,
    });
    fireEvent.pointerDown(canvas(), at(100));
    fireEvent.pointerMove(canvas(), at(300));
    fireEvent.pointerUp(canvas(), at(300));
    expect(cut()).toBe("30%");
  });

  it("fades the new side in onion skin", () => {
    render(<Viewer pairs={[pair("shot.png")]} mode="onion" />);
    expect(screen.getByRole("slider", { name: "Opacity of v2" })).toBeTruthy();
    const layer = canvas().querySelector<HTMLElement>(
      sel("orz-compare-layer--side-after"),
    );
    expect(layer?.style.opacity).toBe("0.5");
  });

  it("fades the new side as the onion skin's slider is dragged", () => {
    render(<Viewer pairs={[pair("shot.png")]} mode="onion" />);
    drag(screen.getByRole("slider", { name: "Opacity of v2" }), 50, 20);
    const layer = canvas().querySelector<HTMLElement>(
      sel("orz-compare-layer--side-after"),
    );
    expect(layer?.style.opacity).toBe("0.2");
  });

  it("writes a mode chosen in the bar to the shared mode", () => {
    let seen = "";
    function Reader() {
      [seen] = useCompareMode();
      return null;
    }
    render(
      <CompareModeProvider>
        <AttachmentViewer
          state={{ compare: [pair("shot.png")], index: 0 }}
          onNavigate={() => {}}
          onClose={() => {}}
        />
        <Reader />
      </CompareModeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Difference" }));
    expect(seen).toBe("diff");
    expect(canvas().dataset.mode).toBe("diff");
  });

  // The render that switches to side by side runs before the canvas is
  // measured again, against the single pane an overlay mode is cut into.
  it.each(["swipe", "onion", "diff"] as const)(
    "goes from %s to side by side with both panes",
    (mode) => {
      render(<Viewer pairs={[pair("shot.png")]} mode={mode} />);
      fireEvent.click(screen.getByRole("button", { name: "Side by side" }));
      expect(canvas().dataset.mode).toBe("2up");
      expect(canvas().dataset.direction).toBe("row");
      const [a, b] = transforms();
      expect(b).toBe(a);
      fireEvent.click(screen.getByRole("button", { name: "Swipe" }));
      fireEvent.click(screen.getByRole("button", { name: "Side by side" }));
      expect(transforms()).toHaveLength(2);
    },
  );

  it("disables the zoom controls once an image fails to load", () => {
    render(<Viewer pairs={[pair("shot.png")]} />);
    const readout = () =>
      screen.getByRole("button", { name: "Zoom and display options" });
    expect(readout()).not.toHaveProperty("disabled", true);
    act(() => {
      fireEvent.error(canvas().querySelectorAll("img")[1] as Element);
    });
    expect(readout()).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Zoom in" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("titles a pair by the new name, or by both when they differ", () => {
    const { unmount } = render(<Viewer pairs={[pair("login.png")]} />);
    expect(title()).toBe("login.png");
    unmount();
    render(<Viewer pairs={[pair("login.png", "sign-in.png")]} />);
    expect(title()).toBe("login.png → sign-in.png");
  });

  it("offers each side for download under its own name", () => {
    render(<Viewer pairs={[pair("login.png", "sign-in.png")]} />);
    const before = screen.getByRole("link", { name: "Download v1" });
    const after = screen.getByRole("link", { name: "Download v2" });
    expect(before.getAttribute("href")).toBe(
      "https://app.example/files/login.png",
    );
    expect(before.getAttribute("download")).toBe("login.png");
    expect(after.getAttribute("download")).toBe("sign-in.png");
    expect(screen.getByText("image/png · 48 KB → 52 KB")).toBeTruthy();
    // The pair is what is looked at: no new tab, and no Download that would
    // not say which side it takes.
    expect(screen.queryByRole("link", { name: "Open in new tab" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
  });

  it("pages through the comparisons in order and wraps round", () => {
    render(<Viewer pairs={[pair("a.png"), pair("b.png"), pair("c.png")]} />);
    expect(title()).toBe("a.png");
    expect(screen.getByText("1 / 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next comparison" }));
    expect(title()).toBe("b.png");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    expect(title()).toBe("c.png");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    expect(title()).toBe("a.png");
    fireEvent.click(
      screen.getByRole("button", { name: "Previous comparison" }),
    );
    expect(title()).toBe("c.png");
  });

  it("has no paging for a lone comparison", () => {
    render(<Viewer pairs={[pair("a.png")]} />);
    expect(
      screen.queryByRole("button", { name: "Next comparison" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Previous comparison" }),
    ).toBeNull();
    expect(screen.queryByText("1 / 1")).toBeNull();
  });

  it("leaves the arrows to a focused swipe slider", () => {
    render(<Viewer pairs={[pair("a.png"), pair("b.png")]} mode="swipe" />);
    const slider = screen.getByRole("slider", {
      name: "Swipe between v1 (left) and v2 (right)",
    });
    slider.focus();
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(title()).toBe("a.png");
    // Off the slider the same key pages.
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    expect(title()).toBe("b.png");
  });

  it("opens from the provider's openCompare", () => {
    function Opener() {
      const viewer = useAttachmentViewer();
      return (
        <button
          type="button"
          onClick={() => viewer?.openCompare([pair("a.png"), pair("b.png")], 1)}
        >
          open
        </button>
      );
    }
    render(
      <AttachmentViewerProvider>
        <Opener />
      </AttachmentViewerProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "open" }));
    expect(title()).toBe("b.png");
    expect(screen.getByText("2 / 2")).toBeTruthy();
  });

  it("cuts both sides at the split in swipe, and blends the new one in difference", () => {
    const drawn = (mode: CompareMode) => {
      const { unmount } = render(
        <Viewer pairs={[pair("shot.png")]} mode={mode} />,
      );
      const at = (selector: string) =>
        canvas().querySelector(selector) as Element;
      const before = at(sel("orz-compare-layer--side-before"));
      const after = at(sel("orz-compare-layer--side-after"));
      const read = {
        cut: [before, after].map((layer) => partCascaded(layer, "clip-path")),
        blend: [before, after].map((layer) =>
          partCascaded(layer, "mix-blend-mode"),
        ),
        isolation: partCascaded(at(sel("orz-compare-overlay")), "isolation"),
        ground: partCascaded(canvas(), "background-color"),
        picture: partCascaded(at("img"), "background-color"),
      };
      unmount();
      return read;
    };
    expect(drawn("swipe")).toEqual({
      cut: [
        "inset(0 calc(100% - var(--orz-cut, 50%)) 0 0)",
        "inset(0 0 0 var(--orz-cut, 50%))",
      ],
      blend: [undefined, undefined],
      isolation: undefined,
      ground: "var(--orz-color-groove)",
      picture: undefined,
    });
    expect(drawn("diff")).toEqual({
      cut: [undefined, undefined],
      blend: [undefined, "difference"],
      isolation: "isolate",
      ground: "#000",
      picture: "#fff",
    });
  });

  it("cuts a pane a side into the dialog, each with a trace of its colour, or the whole canvas for both", () => {
    const { unmount } = render(<Viewer pairs={[pair("shot.png")]} />);
    const panes = [...canvas().querySelectorAll(sel("orz-compare-pane"))];
    // Laid out by the canvas's own size, which happy-dom gives none.
    canvas().setAttribute("data-direction", "row");
    expect(partCascaded(canvas(), "--tw-shadow")).toBeUndefined();
    expect(panes.map((pane) => partCascaded(pane, "background-color"))).toEqual(
      ["var(--orz-background)", "var(--orz-background)"],
    );
    expect(
      panes.map((pane) =>
        partCascaded(pane, "--orz-background")?.replace(/\s+/g, " "),
      ),
    ).toEqual(
      ["deletion", "addition"].map(
        (side) =>
          `color-mix(in oklab, var(--orz-diff-${side}) 4%, var(--orz-color-groove))`,
      ),
    );
    unmount();
    render(<Viewer pairs={[pair("shot.png")]} mode="onion" />);
    expect(partCascaded(canvas(), "--tw-shadow")).not.toBeUndefined();
  });

  it("puts a side drawn as content on white too in difference, where black blends to no change", () => {
    const both = { ...DRAWINGS, modes: ["2up", "diff"] as const };
    render(<Viewer pairs={[both]} mode="diff" />);
    const drawings = canvas().querySelectorAll(sel("orz-compare-drawing"));
    expect(
      [...drawings].map((el) => partCascaded(el, "background-color")),
    ).toEqual(["#fff", "#fff"]);
  });

  it("is no taller than its pane, and fills a maximized viewer", () => {
    render(<Viewer pairs={[pair("shot.png")]} />);
    expect(partCascaded(canvas(), "max-height")).toBe(
      "var(--orz-attachment-pane-height, none)",
    );
    expect(partCascaded(canvas(), "height")).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Maximize" }));
    expect(canvas().hasAttribute("data-maximized")).toBe(true);
    expect(partCascaded(canvas(), "height")).toBe("100%");
    expect(partCascaded(canvas(), "max-height")).toBeUndefined();
  });

  // Held in the base file: with the look off, a drag over a drawing's words would still select
  // them, and the browser cancels the next pan that starts on a selection.
  it("lets nothing in it be selected, and takes every touch, with its look on or off", () => {
    render(<Viewer pairs={[DRAWINGS]} />);
    for (const property of ["user-select", "touch-action"])
      expect(partDeclaration(canvas(), property), property).toMatchObject({
        value: "none",
        layer: "orz.base",
      });
  });

  it("holds each picture that failed to half the pane", () => {
    render(<Viewer pairs={[pair("shot.png")]} />);
    fireEvent.error(canvas().querySelector("img") as Element);
    const failed = canvas().querySelector("img") as Element;
    expect(partCascaded(failed, "max-height")).toBe(
      "calc(var(--orz-attachment-pane-height, calc(infinity * 1px)) / 2)",
    );
  });

  // The slider is visually hidden, so the grip is all that shows the focus.
  it("rings swipe's grip while its slider has the keyboard's focus", () => {
    render(<Viewer pairs={[pair("shot.png")]} mode="swipe" />);
    const slider = screen.getByRole("slider", { name: /^Swipe between/ });
    const grip = canvas().querySelector(".lucide-chevrons-left-right")
      ?.parentElement as HTMLElement;
    expect(partCascaded(grip, "outline-width")).toBeUndefined();
    // As the cascade's reader spells :focus-visible.
    slider.setAttribute("data-focus-visible", "");
    expect(partCascaded(grip, "outline-width")).toBe(
      drawn("toggle", "focus-ring", "outline-width"),
    );
  });
});

describe("the viewer's comparison, one side alone", () => {
  const layer = (which: "before" | "after") =>
    canvas().querySelector<HTMLElement>(
      sel(`orz-compare-layer--side-${which}`),
    );

  it("draws both in one pane, the other unseen, with nothing of the mode", () => {
    render(<Viewer pairs={[pair("shot.png")]} mode="swipe" solo="after" />);
    expect(canvas().querySelector('[data-slot="compare-pane"]')).toBeNull();
    expect(layer("before")?.getAttribute("aria-hidden")).toBe("true");
    expect(layer("before")?.hasAttribute("inert")).toBe(true);
    expect(partCascaded(layer("before") as Element, "opacity")).toBe("0");
    expect(partCascaded(layer("after") as Element, "opacity")).toBeUndefined();
    for (const which of ["before", "after"] as const)
      expect(
        partCascaded(layer(which) as Element, "clip-path"),
      ).toBeUndefined();
    expect(layer("after")?.hasAttribute("inert")).toBe(false);
    expect(layer("after")?.hasAttribute("aria-hidden")).toBe(false);
    expect(canvas().querySelector(".lucide-chevrons-left-right")).toBeNull();
    expect(screen.queryByRole("slider")).toBeNull();
  });

  it("trades the sides at the same zoom and position", () => {
    render(<Viewer pairs={[pair("shot.png")]} solo="after" />);
    fireEvent.wheel(canvas(), { clientX: 300, clientY: 150, deltaY: -200 });
    const zoom = canvas().dataset.zoom;
    const was = transforms();
    fireEvent.click(screen.getByRole("button", { name: /^Show only v1 / }));
    expect(layer("after")?.hasAttribute("inert")).toBe(true);
    expect(layer("before")?.hasAttribute("inert")).toBe(false);
    expect(canvas().dataset.zoom).toBe(zoom);
    expect(transforms()).toEqual(was);
  });

  it("shows both again from the pressed label, side by side", () => {
    render(<Viewer pairs={[pair("shot.png")]} solo="after" />);
    fireEvent.click(screen.getByRole("button", { name: /^Show only v2 / }));
    expect(
      canvas().querySelectorAll('[data-slot="compare-pane"]'),
    ).toHaveLength(2);
  });
});

describe("CompareBar", () => {
  const bar = (
    props: Partial<Parameters<typeof CompareBar>[0]> = {},
  ): Parameters<typeof CompareBar>[0] => ({
    pair: pair("shot.png"),
    mode: "2up",
    onModeChange: () => {},
    fade: 50,
    onFade: () => {},
    solo: null,
    onSoloChange: () => {},
    ...props,
  });

  it("makes each side's label a toggle showing it alone", () => {
    const onSoloChange = vi.fn();
    const { rerender } = render(<CompareBar {...bar({ onSoloChange })} />);
    const after = screen.getByRole("button", { name: /^Show only v2 / });
    expect(after.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(after);
    expect(onSoloChange).toHaveBeenLastCalledWith("after");
    rerender(<CompareBar {...bar({ onSoloChange, solo: "after" })} />);
    expect(after.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(after);
    expect(onSoloChange).toHaveBeenLastCalledWith(null);
  });

  it("ends the solo before a mode is chosen", () => {
    const calls: string[] = [];
    render(
      <CompareBar
        {...bar({
          solo: "after",
          onSoloChange: (solo) => calls.push(`solo ${solo}`),
          onModeChange: (mode) => calls.push(`mode ${mode}`),
        })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Swipe" }));
    expect(calls).toEqual(["solo null", "mode swipe"]);
  });

  it("draws neither onion skin's slider nor difference's key while alone", () => {
    const { rerender } = render(
      <CompareBar {...bar({ mode: "onion", solo: "after" })} />,
    );
    expect(screen.queryByRole("slider")).toBeNull();
    rerender(<CompareBar {...bar({ mode: "diff", solo: "before" })} />);
    expect(screen.queryByText("Unchanged pixels are black.")).toBeNull();
  });
});

describe("the viewer's comparison of drawings", () => {
  const drawings = () => [
    ...canvas().querySelectorAll<HTMLElement>('[data-slot="compare-drawing"]'),
  ];

  const places = () =>
    [
      ...canvas().querySelectorAll<HTMLElement>('[data-slot="compare-pane"]'),
    ].map((pane) => [pane.style.left, pane.style.top]);
  // Narrower than the page's comparison stacks at, with no styles to read a
  // root font size from.
  const narrow = () =>
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(360);

  it("stays side by side whatever the shared mode, left and right in a wide canvas", () => {
    render(<Viewer pairs={[DRAWINGS]} mode="swipe" />);
    expect(canvas().dataset.mode).toBe("2up");
    expect(canvas().dataset.direction).toBe("row");
    expect(screen.queryByRole("group", { name: "Comparison" })).toBeNull();
    expect(places()).toEqual([
      ["0px", "0px"],
      ["404px", "0px"],
    ]);
  });

  it("leaves the shared mode as it found it", () => {
    let seen = "";
    function Reader() {
      [seen] = useCompareMode();
      return null;
    }
    render(
      <CompareModeProvider defaultMode="swipe">
        <AttachmentViewer
          state={{ compare: [DRAWINGS, pair("b.png")], index: 0 }}
          onNavigate={() => {}}
          onClose={() => {}}
        />
        <Reader />
      </CompareModeProvider>,
    );
    expect(canvas().dataset.mode).toBe("2up");
    expect(seen).toBe("swipe");
  });

  it("hands two images the shared mode back once paged to", () => {
    render(<Viewer pairs={[DRAWINGS, pair("b.png")]} mode="swipe" />);
    expect(canvas().dataset.mode).toBe("2up");
    fireEvent.click(screen.getByRole("button", { name: "Next comparison" }));
    expect(canvas().dataset.mode).toBe("swipe");
  });

  it("stacks one above the other in a canvas as narrow as a stacked page comparison", () => {
    narrow();
    render(<Viewer pairs={[DRAWINGS]} />);
    expect(canvas().dataset.direction).toBe("column");
    const [first, second] = places();
    expect(first).toEqual(["0px", "0px"]);
    expect(second?.[0]).toBe("0px");
    expect(Number.parseFloat(second?.[1] ?? "")).toBeGreaterThan(0);
  });

  it("stays stacked once maximized in a narrow canvas", () => {
    narrow();
    render(<Viewer pairs={[DRAWINGS]} />);
    const maximize = screen.getByRole("button", { name: "Maximize" });
    fireEvent.click(maximize);
    expect(maximize.getAttribute("aria-pressed")).toBe("true");
    expect(canvas().dataset.direction).toBe("column");
  });

  it("leaves two images to their own rule in a narrow canvas", () => {
    narrow();
    const tall: ComparePair = {
      before: image("v1", "a.png", { size: { width: 300, height: 2000 } }),
      after: image("v2", "a.png", { size: { width: 300, height: 2000 } }),
    };
    render(<Viewer pairs={[tall]} />);
    expect(canvas().dataset.direction).toBe("row");
  });

  it("draws each side's content at its natural size under one transform, with no checkerboard", () => {
    render(<Viewer pairs={[DRAWINGS]} />);
    const [a, b] = drawings();
    expect(a?.querySelector('svg[data-side-svg="before"]')).not.toBeNull();
    expect(b?.querySelector('svg[data-side-svg="after"]')).not.toBeNull();
    expect(a?.style.width).toBe("2000px");
    expect(a?.style.transform).toMatch(/^translate\(.+\) scale\(.+\)$/);
    expect(b?.style.transform).toBe(a?.style.transform);
    expect(canvas().querySelectorAll("img")).toHaveLength(0);
    for (const pane of canvas().querySelectorAll('[data-slot="compare-pane"]'))
      expect(pane.querySelector('[aria-hidden="true"]')).toBeNull();
    fireEvent.wheel(canvas(), { clientX: 600, clientY: 150, deltaY: -200 });
    const [c, d] = drawings();
    expect(Number(canvas().dataset.zoom)).toBeGreaterThan(
      Number(canvas().dataset.fit),
    );
    expect(d?.style.transform).toBe(c?.style.transform);
  });

  it("titles the pair, and draws its own footer instead of downloads", () => {
    render(<Viewer pairs={[DRAWINGS, pair("b.png")]} />);
    expect(title()).toBe("flow.mmd");
    expect(screen.getByText("mermaid · sequence")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Download/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next comparison" }));
    expect(title()).toBe("b.png");
    expect(screen.getByRole("link", { name: "Download v2" })).toBeTruthy();
  });

  it("offers only fit and 100% in the zoom menu", async () => {
    render(<Viewer pairs={[DRAWINGS]} />);
    const bar = screen
      .getByRole("heading")
      .closest("[data-slot=dialog-title-bar]") as HTMLElement;
    const readout = within(bar).getByRole("button", {
      name: "Zoom and display options",
    });
    fireEvent.pointerDown(readout, { button: 0, pointerType: "mouse" });
    await waitFor(() => expect(screen.getByRole("menu")).toBeTruthy());
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual(["Fit0", "100%1"]);
    expect(screen.queryByText("Background")).toBeNull();
  });
});

describe("the viewer's comparison footer", () => {
  const V1 = "flowchart LR\n  A --> B";
  const V2 = "sequenceDiagram\n  A->>B: hi";
  const drawing = (
    label: string,
    text: string | undefined,
    type?: string,
  ): CompareItem => ({
    label,
    content: <svg />,
    size: { width: 400, height: 300 },
    source:
      text === undefined
        ? undefined
        : { kind: "inline", text, lang: "mermaid", type },
  });
  const diagrams = (beforeType = "flowchart", afterType = "flowchart") => ({
    title: "flow.mmd",
    before: drawing("v1", V1, beforeType),
    after: drawing("v2", V2, afterType),
  });
  const copy = () =>
    screen.getByRole("button", { name: "Copy the source of v1" });
  const live = () =>
    [...screen.getByRole("dialog").querySelectorAll("[aria-live]")]
      .map((el) => el.textContent)
      .join("");

  it("names the drawings' language and type, and copies each side's source", () => {
    render(<Viewer pairs={[diagrams()]} />);
    expect(screen.getByText("mermaid · flowchart")).toBeTruthy();
    expect(copy().textContent).toBe("v1");
    expect(
      screen.getByRole("button", { name: "Copy the source of v2" }),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Download/ })).toBeNull();
  });

  it("names both types when the two draw different things", () => {
    render(<Viewer pairs={[diagrams("flowchart", "sequenceDiagram")]} />);
    expect(
      screen.getByText("mermaid · flowchart → sequenceDiagram"),
    ).toBeTruthy();
  });

  it("copies a side's source and says so for 1.5 s", async () => {
    vi.useFakeTimers();
    render(<Viewer pairs={[diagrams()]} />);
    await act(async () => {
      fireEvent.click(copy());
    });
    expect(writeClipboard).toHaveBeenCalledWith(V1);
    expect(copy().querySelector("[data-icon=copied]")).not.toBeNull();
    expect(live()).toBe("Copied");
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(copy().querySelector("[data-icon=copied]")).toBeNull();
    expect(live()).toBe("");
  });

  it("copies the new side's source from its own action", async () => {
    render(<Viewer pairs={[diagrams()]} />);
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Copy the source of v2" }),
      );
    });
    expect(writeClipboard).toHaveBeenCalledTimes(1);
    expect(writeClipboard).toHaveBeenCalledWith(V2);
  });

  it("leaves a copy's check behind when it pages", async () => {
    render(<Viewer pairs={[diagrams(), diagrams()]} />);
    await act(async () => {
      fireEvent.click(copy());
    });
    expect(copy().querySelector("[data-icon=copied]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next comparison" }));
    expect(copy().querySelector("[data-icon=copied]")).toBeNull();
  });

  it("claims nothing when there is no clipboard", async () => {
    vi.mocked(writeClipboard).mockResolvedValue(false);
    render(<Viewer pairs={[diagrams()]} />);
    await act(async () => {
      fireEvent.click(copy());
    });
    expect(copy().querySelector("[data-icon=copied]")).toBeNull();
    expect(live()).toBe("");
  });

  it("draws no footer for a pair with neither files nor sources", () => {
    render(
      <Viewer
        pairs={[
          {
            title: "flow.mmd",
            before: drawing("v1", undefined),
            after: drawing("v2", undefined),
          },
        ]}
      />,
    );
    const last = screen.getByRole("dialog").lastElementChild;
    expect(last?.querySelector('[data-slot="compare-bar"]')).not.toBeNull();
  });
});
