import { readPart as readUiPart } from "@orz/ui/names";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { WorkflowIcon } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { drawn, partCascaded } from "../../../ui/test/part-css.ts";
import {
  CompareLabel,
  type CompareMode,
  CompareModeProvider,
  CompareModes,
  type CompareSide,
  MediaCompare,
  type MediaCompareProps,
} from "../../src/compare/index.ts";
import { STACKED_BELOW_REM } from "../../src/compare/media-compare.tsx";
import { readPart, sel } from "../../src/names.ts";

// happy-dom never fires `load`, so these hand the sizes over directly.
const side = (
  label: string,
  size: CompareSide["size"],
  failed?: boolean,
): CompareSide => ({
  label,
  content: <img src={`/${label}.png`} alt={label} />,
  size,
  failed,
});

const SAME = { width: 720, height: 400 };

function renderCompare(props: Partial<MediaCompareProps> = {}) {
  return render(
    <MediaCompare
      before={side("v2", SAME)}
      after={side("v5", SAME)}
      {...props}
    />,
  );
}

/** The modes' own keys: on a toolbar the control also holds a dropdown's trigger and its probe. */
const MODES = '[aria-label="Comparison"] [data-slot="segmented-control-item"]';

const mode = (name: string, scope: HTMLElement | Document = document) =>
  [...scope.querySelectorAll<HTMLButtonElement>(MODES)].find(
    (button) => button.getAttribute("aria-label") === name,
  ) ??
  (() => {
    throw new Error(`no ${name} button`);
  })();

const slot = (name: string, scope: ParentNode = document) =>
  scope.querySelector<HTMLElement>(`[data-slot="${name}"]`);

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

describe("MediaCompare", () => {
  it("starts side by side, with every mode available once both sizes are known", () => {
    renderCompare();
    expect(mode("Side by side").getAttribute("aria-pressed")).toBe("true");
    for (const name of ["Swipe", "Onion skin", "Difference"]) {
      expect(mode(name).getAttribute("aria-pressed")).toBe("false");
      expect(mode(name).disabled).toBe(false);
    }
  });

  it("offers only side by side while a size is unknown, or a side failed", () => {
    for (const [before, after] of [
      [side("v2", null), side("v5", SAME)],
      [side("v2", SAME), side("v5", null, true)],
      [side("v2", SAME, true), side("v5", SAME)],
    ] as const) {
      const { unmount } = renderCompare({ before, after });
      expect(mode("Side by side").disabled).toBe(false);
      for (const name of ["Swipe", "Onion skin", "Difference"]) {
        expect(mode(name).disabled).toBe(true);
      }
      unmount();
    }
  });

  it("swipes with a range over the stage, cutting at its value", () => {
    renderCompare();
    fireEvent.click(mode("Swipe"));
    const range = screen.getByRole("slider", {
      name: "Swipe between v2 (left) and v5 (right)",
    });
    fireEvent.change(range, { target: { value: "30" } });
    expect(slot("compare-stage")?.style.getPropertyValue("--orz-cut")).toBe(
      "30%",
    );
  });

  // From the right a range counts from its right end, and the cut from the left: the line ran away
  // from the pointer, and each side's label stood under the other's picture (UI-720).
  it("keeps the side before at the left of the side after, on any page", () => {
    renderCompare();
    for (const name of ["Side by side", "Swipe", "Onion skin"]) {
      fireEvent.click(mode(name));
      expect(slot("compare-body")?.getAttribute("dir"), name).toBe("ltr");
    }
  });

  it("fades the newer side in onion skin", () => {
    renderCompare({ mode: "onion" });
    expect(screen.getByRole("slider", { name: "Opacity of v5" })).toBeTruthy();
    const layer = document.querySelector<HTMLElement>(
      sel("orz-compare-layer--side-after"),
    );
    expect(layer?.style.opacity).toBe("0.5");
  });

  it("fades the newer side as its slider is dragged, once onion skin is chosen", () => {
    renderCompare();
    fireEvent.click(mode("Onion skin"));
    drag(screen.getByRole("slider", { name: "Opacity of v5" }), 50, 20);
    const layer = document.querySelector<HTMLElement>(
      sel("orz-compare-layer--side-after"),
    );
    expect(layer?.style.opacity).toBe("0.2");
  });

  it("says what difference shows", () => {
    renderCompare({ mode: "diff" });
    expect(screen.getByText("Unchanged pixels are black.")).toBeTruthy();
    expect(slot("compare-stage")?.dataset.mode).toBe("diff");
  });

  it("marks only the dimension the two sides disagree on", () => {
    const { container } = renderCompare({
      before: side("v2", { width: 720, height: 400 }),
      after: side("v5", { width: 720, height: 460 }),
    });
    const marked = [...container.querySelectorAll("mark[data-changed]")].map(
      (mark) => mark.textContent,
    );
    expect(marked).toEqual(["400", "460"]);
  });

  it("labels a fractional size in whole pixels, and marks only what still differs", () => {
    const { container } = renderCompare({
      before: side("v2", { width: 639.3125, height: 190 }),
      after: side("v5", { width: 638.8, height: 212.5 }),
    });
    const sizes = [
      ...container.querySelectorAll('[data-slot="compare-label"]'),
    ].map((label) => label.lastElementChild?.textContent);
    expect(sizes).toEqual(["639×190", "639×213"]);
    const marked = [...container.querySelectorAll("mark[data-changed]")].map(
      (mark) => mark.textContent,
    );
    expect(marked).toEqual(["190", "213"]);
  });

  it("titles each side's name with all of it, for when a long one is cut", () => {
    const long = "Safari 18 on an iPhone 15 Pro";
    const { container } = renderCompare({ after: side(long, SAME) });
    const names = [
      ...container.querySelectorAll<HTMLElement>(
        '[data-slot="compare-label-name"]',
      ),
    ];
    expect(names.map((name) => name.title)).toEqual(["v2", long]);
    expect(names[1]?.textContent).toBe(long);
  });

  it("draws the replacement instead of a stage, with no mode pressed", () => {
    renderCompare({ replacement: <pre data-testid="source">diff</pre> });
    expect(screen.getByTestId("source")).toBeTruthy();
    expect(slot("compare-sides")).toBeNull();
    expect(
      document.querySelectorAll(
        '[aria-label="Comparison"] [aria-pressed="true"]',
      ),
    ).toHaveLength(0);
  });

  it("puts a title and actions in the head", () => {
    renderCompare({
      title: "flow.mmd",
      actions: <button type="button">Source</button>,
    });
    const head = screen
      .getByRole("button", { name: "Source" })
      .closest('[data-slot="content-header"]');
    expect(head?.textContent).toContain("flow.mmd");
  });

  it("is a block as any other: a frame with a header, the marker first", () => {
    const { container } = renderCompare({ title: "settings.svg" });
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.slot).toBe("media-compare");
    const frame = slot("media-compare-frame") as HTMLElement;
    expect(readUiPart(frame, "frame")).toEqual({});
    for (const [property, from] of [
      ["background-color", "bg-card"],
      ["border-top-width", "border-(length:--orz-spacing-lip)"],
    ] as const)
      expect(partCascaded(frame, property), property).toBe(
        drawn("frame", from, property),
      );
    const header = screen.getByRole("toolbar", { name: "settings.svg" });
    expect(header.dataset.slot).toBe("content-header");
    expect(
      header
        .querySelector("[data-slot=module-marker] svg")
        ?.classList.contains("lucide-image"),
    ).toBe(true);
  });

  it("takes the marker it is given", () => {
    renderCompare({ title: "flow.mmd", icon: WorkflowIcon });
    expect(
      screen
        .getByRole("toolbar", { name: "flow.mmd" })
        .querySelector("[data-slot=module-marker] svg")
        ?.classList.contains("lucide-workflow"),
    ).toBe(true);
  });

  it("names an untitled comparison as the viewer does, in the body face", () => {
    renderCompare({});
    const header = screen.getByRole("toolbar", { name: "Comparison" });
    const name = within(header).getByText("Comparison");
    expect(partCascaded(name, "font-family")).toBeUndefined();
  });

  it("sets a title in monospace, and an author's own words in the body face", () => {
    const { unmount } = renderCompare({ title: "settings.svg" });
    expect(partCascaded(screen.getByText("settings.svg"), "font-family")).toBe(
      drawn("toolbar-item-text", "font-mono", "font-family"),
    );
    unmount();
    renderCompare({ title: "The new settings", mono: false });
    expect(
      partCascaded(screen.getByText("The new settings"), "font-family"),
    ).toBeUndefined();
  });

  it("draws no header with nothing to put in it", () => {
    const { container } = renderCompare({ modes: ["2up"] });
    expect(container.querySelector("[data-slot=content-header]")).toBeNull();
  });

  it("names the modes in full on its header, and short in a narrow container off one", () => {
    renderCompare();
    const header = document.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    const keys = [
      ...header.querySelectorAll<HTMLElement>(
        "[data-slot=segmented-control-item]",
      ),
    ];
    expect(keys.map((key) => key.textContent)).toEqual([
      "Side by side",
      "Swipe",
      "Onion skin",
      "Difference",
    ]);
    for (const key of keys) expect(key.hasAttribute("title")).toBe(false);
    cleanup();

    render(<CompareModes mode="2up" onModeChange={() => {}} overlayable />);
    const side = mode("Side by side");
    expect(side.title).toBe("Side by side");
    expect(side.querySelector("[aria-hidden]")?.textContent).toBe("2-up");
  });

  it("draws both sides at one scale, the wider one filling the pane", () => {
    const { container } = renderCompare({
      before: side("v2", { width: 400, height: 300 }),
      after: side("v5", { width: 800, height: 300 }),
    });
    const boxes = [
      ...container.querySelectorAll<HTMLElement>('[data-slot="compare-box"]'),
    ];
    expect(boxes.map((box) => [box.style.width, box.style.maxWidth])).toEqual([
      ["50%", "400px"],
      ["100%", "800px"],
    ]);
  });

  it("sizes the side that drew when the other failed", () => {
    const { container } = renderCompare({
      before: side("v2", null, true),
      after: side("v5", { width: 1456, height: 781 }),
    });
    const [failed, drawn] = container.querySelectorAll<HTMLElement>(
      '[data-slot="compare-box"]',
    );
    expect(failed?.style.width).toBe("");
    expect(drawn?.style.maxWidth).toBe("1456px");
    expect(drawn?.style.width).toBe("100%");
  });

  // An inline grid template would beat the container query that stacks them.
  it("lays the two sides out by its classes alone", () => {
    renderCompare();
    const grid = slot("compare-sides");
    expect(grid?.hasAttribute("style")).toBe(false);
    expect([...(grid?.attributes ?? [])].map((a) => a.name).sort()).toEqual([
      "class",
      "data-slot",
    ]);
  });

  // The frame answers container queries, so nothing in it counts for its width: in a row or a table's
  // cell it was 10px wide (UI-682).
  it("is as wide in a row as its two pictures side by side, and asks for no less than nothing", () => {
    const width = (props: Partial<MediaCompareProps> = {}) => {
      cleanup();
      renderCompare(props);
      const root = slot("media-compare") as HTMLElement;
      return root.style.getPropertyValue("--orz-compare-pictures");
    };
    expect(width()).toBe("1440px");
    // The wider of the two, on either side; and of the one there is.
    const wide = side("v5", { width: 900, height: 400 });
    expect(width({ after: wide })).toBe("1800px");
    expect(width({ before: side("v2", null, true), after: wide })).toBe(
      "1800px",
    );
    // The same whichever mode draws them, so that a choice does not move the page.
    expect(width({ mode: "swipe" })).toBe("1440px");
    expect(width({ solo: "after" })).toBe("1440px");
    expect(width({ before: side("v2", null), after: side("v5", null) })).toBe(
      "0px",
    );

    const root = slot("media-compare") as Element;
    expect(partCascaded(root, "display")).toBe("grid");
    expect(partCascaded(root, "grid-template-columns")).toBe("minmax(0, auto)");
    expect(partCascaded(root, "container-type")).toBeUndefined();
    const frame = slot("media-compare-frame") as Element;
    expect(frame.parentElement).toBe(root);
    expect(partCascaded(frame, "container-type")).toBe("inline-size");
    const asked = partCascaded(root, "grid-template-columns", {
      pseudo: "::after",
    });
    // Never less than it takes to stand side by side, and nothing of it is the least.
    expect(asked).toContain(`max(${STACKED_BELOW_REM}rem,`);
    expect(asked).toMatch(/^minmax\(0, .*var\(--orz-compare-pictures, 0px\)/);
  });

  it("asks for a side's full width where it is drawn in less", () => {
    renderCompare({
      before: { ...side("v2", { width: 300, height: 400 }), fullWidth: 1200 },
      after: { ...side("v5", { width: 280, height: 400 }), fullWidth: 1100 },
    });
    expect(
      slot("media-compare")?.style.getPropertyValue("--orz-compare-pictures"),
    ).toBe("2400px");
  });

  it("puts className on its root, which places it", () => {
    renderCompare({ className: "mt-4" });
    expect(slot("media-compare")?.classList.contains("mt-4")).toBe(true);
    expect(slot("media-compare-frame")?.classList.contains("mt-4")).toBe(false);
  });

  // The query has to be a literal in a stylesheet; the viewer stacks a drawing at the constant.
  it("stacks the sides at the width the viewer stacks a drawing at", () => {
    renderCompare();
    const columns = (rem: number) =>
      partCascaded(slot("compare-sides") as Element, "grid-template-columns", {
        container: { "": rem },
      });
    expect(columns(STACKED_BELOW_REM)).toBe("repeat(2, minmax(0, 1fr))");
    expect(columns(STACKED_BELOW_REM - 0.1)).toBe("repeat(1, minmax(0, 1fr))");
  });

  it("lines the overlay's sides up at the top centre when asked", () => {
    renderCompare({
      mode: "swipe",
      align: "center",
      before: side("v2", { width: 400, height: 300 }),
      after: side("v5", { width: 800, height: 300 }),
    });
    const box = document.querySelector<HTMLElement>(
      `${sel("orz-compare-layer--side-before")} > :first-child`,
    );
    expect(box?.style.left).toBe("25%");
    expect(box?.style.width).toBe("50%");
  });
});

describe("CompareLabel", () => {
  it("has a line as tall as its words, and leaves a caller's text size its own", () => {
    render(
      <CompareLabel
        which="before"
        side={side("v1", SAME)}
        other={side("v2", SAME)}
      />,
    );
    const label = slot("compare-label") as Element;
    expect(partCascaded(label, "line-height")).toBe("1");
    expect(partCascaded(label, "--tw-leading")).toBeUndefined();
  });

  it("is a toggle given onSoloChange, named for what it shows alone", () => {
    const onSoloChange = vi.fn();
    const { rerender } = render(
      <CompareLabel
        which="before"
        side={side("v1", SAME)}
        other={side("v2", SAME)}
        onSoloChange={onSoloChange}
      />,
    );
    const key = screen.getByRole("button", { name: "Show only v1 720×400" });
    expect(key.dataset.slot).toBe("compare-label");
    expect(readPart(key, "compare-label")?.side).toBe("before");
    expect(key.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(key);
    expect(onSoloChange).toHaveBeenCalledWith(true);
    rerender(
      <CompareLabel
        which="before"
        side={side("v1", SAME)}
        other={side("v2", SAME)}
        soloed
        onSoloChange={onSoloChange}
      />,
    );
    expect(key.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(key);
    expect(onSoloChange).toHaveBeenLastCalledWith(false);
  });

  it("sets the size on a key in the key's own ink", () => {
    render(
      <CompareLabel
        which="after"
        side={side("v2", SAME)}
        other={side("v1", SAME)}
        onSoloChange={() => {}}
      />,
    );
    const size = screen.getByText("720×400");
    expect(partCascaded(size, "color")).toBeUndefined();
  });

  it("is text, as before, without onSoloChange", () => {
    render(
      <CompareLabel
        which="after"
        side={side("v2", SAME)}
        other={side("v1", SAME)}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    const label = slot("compare-label");
    expect(label?.tagName).toBe("SPAN");
    expect(partCascaded(screen.getByText("720×400"), "color")).toBe(
      drawn("compare-label-size", "text-muted-foreground", "color"),
    );
  });
});

describe("MediaCompare modes", () => {
  it("offers only the modes it is given, and none with one", () => {
    const { unmount } = renderCompare({ modes: ["2up", "swipe"] });
    expect(
      [...document.querySelectorAll(MODES)].map((button) =>
        button.getAttribute("aria-label"),
      ),
    ).toEqual(["Side by side", "Swipe"]);
    unmount();
    renderCompare({ modes: ["2up"], mode: "swipe" });
    expect(document.querySelector('[aria-label="Comparison"]')).toBeNull();
    expect(slot("compare-sides")).not.toBeNull();
  });

  it("is controlled by mode, reporting a choice", () => {
    const onModeChange = vi.fn();
    renderCompare({ mode: "2up", onModeChange });
    fireEvent.click(mode("Swipe"));
    expect(onModeChange).toHaveBeenCalledWith("swipe");
    expect(mode("Side by side").getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps its own mode outside a provider", () => {
    render(
      <>
        <div data-testid="one">
          <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />
        </div>
        <div data-testid="two">
          <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />
        </div>
      </>,
    );
    fireEvent.click(mode("Difference", screen.getByTestId("one")));
    expect(
      mode("Difference", screen.getByTestId("one")).getAttribute(
        "aria-pressed",
      ),
    ).toBe("true");
    expect(
      mode("Side by side", screen.getByTestId("two")).getAttribute(
        "aria-pressed",
      ),
    ).toBe("true");
  });

  it("switches every comparison under a CompareModeProvider together", () => {
    const changed: CompareMode[] = [];
    render(
      <CompareModeProvider onModeChange={(m) => changed.push(m)}>
        <div data-testid="one">
          <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />
        </div>
        <div data-testid="two">
          <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />
        </div>
      </CompareModeProvider>,
    );
    const one = screen.getByTestId("one");
    const two = screen.getByTestId("two");
    act(() => fireEvent.click(mode("Difference", one)));
    expect(mode("Difference", two).getAttribute("aria-pressed")).toBe("true");
    expect(
      document.querySelectorAll(
        '[data-slot="compare-stage"][data-mode="diff"]',
      ),
    ).toHaveLength(2);
    expect(changed).toEqual(["diff"]);
  });

  it("draws one side by side, without changing the shared mode, when it cannot overlay", () => {
    render(
      <CompareModeProvider>
        <div data-testid="ok">
          <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />
        </div>
        <div data-testid="broken">
          <MediaCompare
            before={side("v2", null, true)}
            after={side("v5", SAME)}
          />
        </div>
      </CompareModeProvider>,
    );
    const ok = screen.getByTestId("ok");
    const broken = screen.getByTestId("broken");
    fireEvent.click(mode("Swipe", ok));
    expect(mode("Side by side", broken).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(slot("compare-sides", broken)).not.toBeNull();
    expect(mode("Swipe", ok).getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps one offering only side by side so while the others switch", () => {
    render(
      <CompareModeProvider>
        <div data-testid="free">
          <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />
        </div>
        <div data-testid="fixed">
          <MediaCompare
            before={side("v2", SAME)}
            after={side("v5", SAME)}
            modes={["2up"]}
          />
        </div>
      </CompareModeProvider>,
    );
    const free = screen.getByTestId("free");
    const fixed = screen.getByTestId("fixed");
    fireEvent.click(mode("Swipe", free));
    expect(slot("compare-stage", free)?.dataset.mode).toBe("swipe");
    expect(slot("compare-sides", fixed)).not.toBeNull();
    expect(slot("compare-stage", fixed)).toBeNull();
  });

  it("opens the viewer from ⤢ and from either side's picture, given onOpen", () => {
    const onOpen = vi.fn();
    const { unmount } = renderCompare({ onOpen });
    const buttons = screen.getAllByRole("button", {
      name: "Open in the viewer",
    });
    expect(buttons).toHaveLength(3);
    const [open, ...boxes] = buttons;
    // ⤢, in the header after the modes; it opens no menu of its own.
    expect(open?.closest("[data-slot=content-header]")).not.toBeNull();
    expect(open?.hasAttribute("aria-haspopup")).toBe(false);
    // Each other is the picture's box itself, the picture directly inside it.
    for (const button of boxes) {
      expect(button.dataset.slot).toBe("compare-box");
      expect(button.querySelector("img")?.parentElement).toBe(button);
    }
    fireEvent.click(boxes[1] as HTMLElement);
    fireEvent.click(open as HTMLElement);
    expect(onOpen).toHaveBeenCalledTimes(2);
    unmount();

    renderCompare();
    expect(
      screen.queryByRole("button", { name: "Open in the viewer" }),
    ).toBeNull();
  });

  it("waits with a null onOpen: no ⤢, and a disabled button for a side whose size is known", () => {
    renderCompare({ onOpen: null, after: side("v5", null) });
    expect(slot("content-header")).not.toBeNull();
    const box = screen.getByRole<HTMLButtonElement>("button", {
      name: "Open in the viewer",
    });
    expect(box.dataset.slot).toBe("compare-box");
    expect(box.disabled).toBe(true);
    expect(partCascaded(box, "cursor")).toBeUndefined();
    const [, other] = document.querySelectorAll('[data-slot="compare-box"]');
    expect(other?.tagName).toBe("DIV");
  });

  it("cuts both layers at the split, and blends the newer on black in difference", () => {
    const drawnIn = (mode: CompareMode) => {
      const { unmount } = renderCompare({ mode });
      const stage = slot("compare-stage") as Element;
      const read = {
        cut: (["before", "after"] as const).map((which) =>
          layerDraws(which, "clip-path"),
        ),
        blend: layerDraws("after", "mix-blend-mode"),
        isolation: partCascaded(stage, "isolation"),
        ground: partCascaded(stage, "background-color"),
        checker: /conic-gradient/.test(
          partCascaded(stage, "background-image") ?? "",
        ),
        picture: partCascaded(
          slot("compare-picture") as Element,
          "background-color",
        ),
      };
      unmount();
      return read;
    };
    expect(drawnIn("swipe")).toEqual({
      cut: [
        "inset(0 calc(100% - var(--orz-cut, 50%)) 0 0)",
        "inset(0 0 0 var(--orz-cut, 50%))",
      ],
      blend: undefined,
      isolation: undefined,
      ground: "var(--orz-color-groove)",
      checker: true,
      picture: undefined,
    });
    expect(drawnIn("diff")).toEqual({
      cut: [undefined, undefined],
      blend: "difference",
      isolation: "isolate",
      ground: "#000",
      checker: false,
      picture: "#fff",
    });
  });

  it("fills each box with its picture, as tall as the box where it failed", () => {
    const height = (failed: boolean) => {
      const { unmount } = renderCompare({ before: side("v2", SAME, failed) });
      const img = screen.getByAltText("v2");
      expect(partCascaded(img, "width")).toBe("100%");
      expect(partCascaded(img, "max-width")).toBe("none");
      const read = partCascaded(
        img.parentElement as Element,
        "--orz-compare-picture-height",
      );
      expect(partCascaded(img, "height")).toBe(
        "var(--orz-compare-picture-height)",
      );
      unmount();
      return read;
    };
    expect(height(false)).toBe("auto");
    expect(height(true)).toBe("100%");
  });

  it("draws the same hairline round a picture that opens as round one that does not", () => {
    const edges = () => {
      const box = slot("compare-box") as HTMLElement;
      return ["style", "width", "color", "offset"].map((what) =>
        partCascaded(box, `outline-${what}`),
      );
    };
    const { unmount } = renderCompare();
    const plain = edges();
    expect(plain).not.toContain(undefined);
    unmount();
    renderCompare({ onOpen: vi.fn() });
    expect(slot("compare-box")?.tagName).toBe("BUTTON");
    expect(edges()).toEqual(plain);
  });
});

const labelOf = (which: "before" | "after", scope: ParentNode = document) =>
  scope.querySelector<HTMLElement>(sel(`orz-compare-label--side-${which}`)) ??
  (() => {
    throw new Error(`no ${which} label`);
  })();

const layerOf = (which: "before" | "after") =>
  document.querySelector<HTMLElement>(sel(`orz-compare-layer--side-${which}`));

/** What the cascade gives a layer. */
const layerDraws = (which: "before" | "after", property: string) =>
  partCascaded(layerOf(which) as Element, property);

const rect = (top: number) =>
  DOMRect.fromRect({ x: 0, y: top, width: 100, height: 100 });

describe("MediaCompare solo", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("makes each label a toggle once both sides have a size and neither failed", () => {
    const { unmount } = renderCompare();
    expect(labelOf("before").tagName).toBe("BUTTON");
    expect(labelOf("after").tagName).toBe("BUTTON");
    unmount();
    for (const [before, after] of [
      [side("v2", null), side("v5", SAME)],
      [side("v2", SAME), side("v5", SAME, true)],
    ] as const) {
      const { unmount } = renderCompare({ before, after });
      for (const which of ["before", "after"] as const) {
        expect(labelOf(which).tagName).toBe("SPAN");
      }
      unmount();
    }
  });

  it("shows the side whose label is pressed alone, in a stage, the mode still chosen", () => {
    renderCompare();
    fireEvent.click(labelOf("after"));
    const stage = slot("compare-stage");
    expect(stage).not.toBeNull();
    expect(slot("compare-sides")).toBeNull();
    expect(layerOf("before")?.getAttribute("aria-hidden")).toBe("true");
    expect(layerOf("before")?.hasAttribute("inert")).toBe(true);
    expect(layerDraws("before", "opacity")).toBe("0");
    expect(layerOf("after")?.hasAttribute("aria-hidden")).toBe(false);
    expect(layerOf("after")?.hasAttribute("inert")).toBe(false);
    expect(labelOf("after").getAttribute("aria-pressed")).toBe("true");
    expect(labelOf("before").getAttribute("aria-pressed")).toBe("false");
    expect(mode("Side by side").getAttribute("aria-pressed")).toBe("true");
  });

  it("shows both again when the pressed label is pressed again", () => {
    renderCompare();
    fireEvent.click(labelOf("after"));
    fireEvent.click(labelOf("after"));
    expect(slot("compare-sides")).not.toBeNull();
    expect(slot("compare-stage")).toBeNull();
  });

  it("trades one side for the other in the same stage", () => {
    renderCompare();
    fireEvent.click(labelOf("after"));
    const stage = slot("compare-stage");
    fireEvent.click(labelOf("before"));
    expect(slot("compare-stage")).toBe(stage);
    expect(layerOf("before")?.hasAttribute("inert")).toBe(false);
    expect(layerOf("after")?.hasAttribute("inert")).toBe(true);
    expect(labelOf("before").getAttribute("aria-pressed")).toBe("true");
    expect(labelOf("after").getAttribute("aria-pressed")).toBe("false");
  });

  it("draws nothing of swipe while alone, and keeps its split for after", () => {
    renderCompare({ mode: "swipe" });
    const swipe = { name: "Swipe between v2 (left) and v5 (right)" };
    fireEvent.change(screen.getByRole("slider", swipe), {
      target: { value: "30" },
    });
    fireEvent.click(labelOf("after"));
    const stage = slot("compare-stage");
    expect(stage?.querySelector('input[type="range"]')).toBeNull();
    expect(stage?.querySelector(".lucide-chevrons-left-right")).toBeNull();
    expect(layerDraws("before", "clip-path")).toBeUndefined();
    fireEvent.click(labelOf("after"));
    expect(screen.getByRole<HTMLInputElement>("slider", swipe).value).toBe(
      "30",
    );
    expect(slot("compare-stage")?.style.getPropertyValue("--orz-cut")).toBe(
      "30%",
    );
  });

  it("draws nothing of onion skin or difference while alone", () => {
    const { unmount } = renderCompare({ mode: "onion" });
    fireEvent.click(labelOf("after"));
    expect(screen.queryByRole("slider")).toBeNull();
    expect(layerOf("after")?.style.opacity).toBe("");
    unmount();
    renderCompare({ mode: "diff" });
    fireEvent.click(labelOf("before"));
    expect(screen.queryByText("Unchanged pixels are black.")).toBeNull();
    expect(
      partCascaded(slot("compare-stage") as Element, "background-color"),
    ).toBe("var(--orz-color-groove)");
    expect(layerDraws("after", "mix-blend-mode")).toBeUndefined();
  });

  it("ends the solo at any mode pressed, the one held down included", () => {
    renderCompare();
    fireEvent.click(labelOf("after"));
    fireEvent.click(mode("Side by side"));
    expect(slot("compare-sides")).not.toBeNull();
    fireEvent.click(labelOf("before"));
    fireEvent.click(mode("Swipe"));
    expect(slot("compare-stage")?.dataset.mode).toBe("swipe");
    expect(layerOf("before")?.hasAttribute("inert")).toBe(false);
    expect(labelOf("before").getAttribute("aria-pressed")).toBe("false");
    expect(mode("Swipe").getAttribute("aria-pressed")).toBe("true");
  });

  it("only reports a controlled solo, and draws as the mode does where it cannot be", () => {
    const onSoloChange = vi.fn();
    const { unmount } = renderCompare({ solo: null, onSoloChange });
    fireEvent.click(labelOf("after"));
    expect(onSoloChange).toHaveBeenCalledWith("after");
    expect(slot("compare-sides")).not.toBeNull();
    unmount();
    onSoloChange.mockClear();
    renderCompare({
      solo: "after",
      onSoloChange,
      before: side("v2", SAME, true),
    });
    expect(slot("compare-sides")).not.toBeNull();
    expect(slot("compare-stage")).toBeNull();
    expect(onSoloChange).not.toHaveBeenCalled();
  });

  it("keeps the solo through a replacement", () => {
    const { rerender } = renderCompare();
    fireEvent.click(labelOf("after"));
    rerender(
      <MediaCompare
        before={side("v2", SAME)}
        after={side("v5", SAME)}
        replacement={<pre>source</pre>}
      />,
    );
    expect(document.querySelector('[data-slot="compare-label"]')).toBeNull();
    rerender(
      <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />,
    );
    expect(labelOf("after").getAttribute("aria-pressed")).toBe("true");
    expect(layerOf("before")?.hasAttribute("inert")).toBe(true);
  });

  it("opens the viewer on the side shown alone, from the stage and from ⤢", () => {
    const onOpen = vi.fn();
    renderCompare({ onOpen });
    const [, box] = document.querySelectorAll<HTMLElement>(
      '[data-slot="compare-sides"] [data-slot="compare-box"]',
    );
    fireEvent.click(box as HTMLElement);
    expect(onOpen).toHaveBeenLastCalledWith(null);
    fireEvent.click(labelOf("after"));
    const stageBox = slot("compare-stage")?.querySelector<HTMLElement>(
      'button[data-slot="compare-box"]',
    );
    expect(stageBox?.getAttribute("aria-label")).toBe("Open in the viewer");
    fireEvent.click(stageBox as HTMLElement);
    expect(onOpen).toHaveBeenLastCalledWith("after");
    const header = slot("content-header") as HTMLElement;
    fireEvent.click(
      within(header).getByRole("button", { name: "Open in the viewer" }),
    );
    expect(onOpen).toHaveBeenLastCalledWith("after");
    expect(onOpen).toHaveBeenCalledTimes(3);
  });

  it("clips without scrolling, and sticks the row under a side alone, marked while stuck", () => {
    const observers: {
      callback: IntersectionObserverCallback;
      options?: IntersectionObserverInit;
    }[] = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(
          callback: IntersectionObserverCallback,
          options?: IntersectionObserverInit,
        ) {
          observers.push({ callback, options });
        }
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );
    renderCompare({ mode: "swipe" });
    const frame = slot("media-compare-frame") as HTMLElement;
    expect(partCascaded(frame, "overflow")).toBe(
      drawn("frame", "overflow-clip", "overflow"),
    );
    expect(partCascaded(frame, "overflow")).not.toBe(
      drawn("frame", "overflow-hidden", "overflow"),
    );
    expect(
      partCascaded(labelOf("after").parentElement as Element, "position"),
    ).toBeUndefined();
    expect(observers).toHaveLength(0);
    fireEvent.click(labelOf("after"));
    const row = labelOf("after").parentElement as HTMLElement;
    expect(partCascaded(row, "position")).toBe("sticky");
    const observer = observers.at(-1);
    expect(observer?.options?.root).toBeNull();
    expect(observer?.options?.threshold).toEqual([0, 1]);
    const report = (intersectionRatio: number) =>
      act(() =>
        observer?.callback(
          [{ intersectionRatio } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        ),
      );
    // Cut at its side, on a page that scrolls across, it is not stuck.
    expect(observer?.options?.rootMargin).toBe("0px 9999px");
    // Before it is told, too, no label lies on the picture with nothing under it.
    const under = { pseudo: "::before" } as const;
    expect(partCascaded(row, "background-color", under)).toBe(
      "var(--orz-background)",
    );
    report(0.5);
    expect(partCascaded(row, "background-color", under)).toBe(
      "var(--orz-popover)",
    );
    expect(row.hasAttribute("data-stuck")).toBe(true);
    report(1);
    expect(row.hasAttribute("data-stuck")).toBe(false);
    cleanup();

    // In a frame that hides its overflow the row sticks to that frame, which
    // holds it whole, so the frame is what it is seen through.
    render(
      <div data-testid="frame" style={{ overflow: "hidden" }}>
        <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />
      </div>,
    );
    fireEvent.click(labelOf("after"));
    expect(observers.at(-1)?.options?.root).toBe(screen.getByTestId("frame"));
  });

  it("scrolls the page so the side pressed stays where it stood", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        if (this.matches('[data-slot="compare-stage"]')) return rect(40);
        if (
          this.matches(
            `${sel("orz-compare-cell--side-after")} > ${sel("orz-compare-box")}`,
          )
        )
          return rect(800);
        return rect(0);
      },
    );
    const scroller = document.scrollingElement as Element;
    const scrollBy = vi
      .spyOn(scroller, "scrollBy")
      .mockImplementation(() => {});
    renderCompare();
    fireEvent.click(labelOf("after"));
    expect(scrollBy).toHaveBeenCalledWith({ top: -760 });
    scrollBy.mockClear();
    // Trading sides keeps the stage where it is.
    fireEvent.click(labelOf("before"));
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("takes the keyboard's focus along to the label's new place", () => {
    renderCompare();
    const pane = labelOf("after");
    pane.focus();
    fireEvent.click(pane);
    const moved = labelOf("after");
    expect(moved).not.toBe(pane);
    expect(document.activeElement).toBe(moved);
    expect(moved.getAttribute("aria-pressed")).toBe("true");
  });

  it("solos one comparison of several sharing a mode", () => {
    render(
      <CompareModeProvider>
        <div data-testid="one">
          <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />
        </div>
        <div data-testid="two">
          <MediaCompare before={side("v2", SAME)} after={side("v5", SAME)} />
        </div>
      </CompareModeProvider>,
    );
    const one = screen.getByTestId("one");
    const two = screen.getByTestId("two");
    fireEvent.click(labelOf("after", one));
    expect(slot("compare-stage", one)).not.toBeNull();
    expect(slot("compare-sides", two)).not.toBeNull();
    expect(labelOf("after", two).getAttribute("aria-pressed")).toBe("false");
  });
});

describe("a side whose picture is on its way", () => {
  const TALL = { width: 720, height: 460 };
  const skeletons = () => document.querySelectorAll("[data-slot=skeleton]");
  const box = (which: "before" | "after") =>
    document.querySelector<HTMLElement>(
      `${sel(`orz-compare-cell--side-${which}`)} > ${sel("orz-compare-box")}`,
    );

  it("holds its box under a skeleton, and offers every mode", () => {
    renderCompare({ after: { ...side("v5", TALL), loading: true } });
    expect(box("after")?.style.aspectRatio).toBe("720 / 460");
    expect(box("after")?.querySelector("[data-slot=skeleton]")).not.toBeNull();
    expect(skeletons()).toHaveLength(1);
    expect(mode("Swipe").disabled).toBe(false);
    expect(mode("Difference").disabled).toBe(false);
  });

  it("holds the box of a plain <img> too, once both sizes are known", () => {
    const { rerender } = renderCompare({ after: side("v5", TALL) });
    expect(box("before")?.style.aspectRatio).toBe("720 / 400");
    expect(box("after")?.style.aspectRatio).toBe("720 / 460");
    expect(skeletons()).toHaveLength(0);
    // Its share of the width waits on the other's, and its height with it.
    rerender(
      <MediaCompare before={side("v2", SAME)} after={side("v5", null)} />,
    );
    expect(box("before")?.style.aspectRatio).toBe("");
  });

  it.each(["swipe", "onion", "diff"] as const)(
    "shows neither picture in %s until both are there",
    (chosen) => {
      const layers = () =>
        [
          ...document.querySelectorAll<HTMLElement>(
            "[data-slot=compare-layer]",
          ),
        ].map((layer) => partCascaded(layer, "opacity") === "0");
      const { rerender } = renderCompare({
        mode: chosen,
        after: { ...side("v5", TALL), loading: true },
      });
      expect(slot("compare-stage")?.style.aspectRatio).toBe("720 / 460");
      expect(layers()).toEqual([true, true]);
      expect(skeletons()).toHaveLength(1);
      rerender(
        <MediaCompare
          before={side("v2", SAME)}
          after={side("v5", TALL)}
          mode={chosen}
        />,
      );
      expect(layers()).toEqual([false, false]);
      expect(skeletons()).toHaveLength(0);
    },
  );

  it("waits only for the side shown alone", () => {
    const after = { ...side("v5", TALL), loading: true };
    const { rerender } = renderCompare({ after, solo: "before" });
    expect(skeletons()).toHaveLength(0);
    rerender(
      <MediaCompare before={side("v2", SAME)} after={after} solo="after" />,
    );
    expect(skeletons()).toHaveLength(1);
  });

  it("keeps the room of a side that failed, its size known", () => {
    renderCompare({ before: side("v2", TALL, true) });
    expect(box("before")?.style.aspectRatio).toBe("720 / 460");
    expect(skeletons()).toHaveLength(0);
    expect(mode("Swipe").disabled).toBe(true);
  });
});
