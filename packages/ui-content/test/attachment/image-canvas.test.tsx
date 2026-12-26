import { POINTER_HOLD_DISTANCE } from "@orz/ui/hooks/use-pointer-hold";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { partCascaded } from "../../../ui/test/part-css.ts";
import {
  AttachmentViewer,
  type AttachmentViewerState,
  type FileSource,
  type ImageLook,
  imageContent,
} from "../../src/attachment/index.ts";
import {
  type ContentRenderer,
  ContentRenderers,
  ContentTitleBarControls,
  type ContentTitleBarSlot,
  type Placement,
  useContentTitleBar,
} from "../../src/index.ts";
import { readPart } from "../../src/names.ts";
import { file, stubText } from "./fixtures.tsx";

const RENDERERS = [imageContent(), stubText];
const SHOT = file("shot.png", { mime: "image/png" });

function Viewer({
  items,
  imageLook,
  onImageLookChange,
}: {
  items: FileSource[];
  imageLook?: ImageLook;
  onImageLookChange?: (look: ImageLook) => void;
}) {
  const [state, setState] = useState<AttachmentViewerState | null>({
    items,
    index: 0,
  });
  return (
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewer
        state={state}
        onNavigate={(index) => setState({ items, index })}
        onClose={() => setState(null)}
        imageLook={imageLook}
        onImageLookChange={onImageLookChange}
      />
    </ContentRenderers>
  );
}

/** happy-dom never decodes an image, so hand the canvas a size and a load. */
function load(img: HTMLImageElement, w = 1600, h = 1200) {
  Object.defineProperty(img, "naturalWidth", { value: w });
  Object.defineProperty(img, "naturalHeight", { value: h });
  act(() => {
    fireEvent.load(img);
  });
}

const canvas = () => screen.getByTestId("image-canvas");
const background = () => readPart(canvas(), "zoom-canvas")?.background;
const titleBar = () =>
  screen
    .getByRole("heading")
    .closest("[data-slot=dialog-title-bar]") as HTMLElement;

/** The title bar, the region − 100%▾ + and ‹ › share, laid out at (500, 10), 120×28. */
function controls() {
  const region = titleBar();
  region.getBoundingClientRect = () =>
    DOMRect.fromRect({ x: 500, y: 10, width: 120, height: 28 });
  return region;
}

/** Moves the pointer to `below` px under the region's bottom edge: inside it when negative. */
function pointTo(region: HTMLElement, below: number) {
  const { left, bottom } = region.getBoundingClientRect();
  const y = bottom + below;
  act(() => {
    window.dispatchEvent(
      new PointerEvent("pointermove", { clientX: left + 10, clientY: y }),
    );
  });
}

describe("the viewer's image", () => {
  it("draws on a canvas, with its zoom controls in the title bar", () => {
    render(<Viewer items={[SHOT]} />);
    const img = canvas().querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe(SHOT.url);
    expect(img.getAttribute("alt")).toBe("shot.png");
    const bar = within(titleBar());
    expect(bar.getByLabelText("Zoom in")).toBeTruthy();
    expect(bar.getByLabelText("Zoom out")).toBeTruthy();
    expect(bar.getByLabelText("Zoom and display options")).toBeTruthy();
    // Each a part of the title bar's own row: − and + themselves, the
    // readout in an item of its own.
    const row = titleBar().querySelector("[data-slot=toolbar-row]");
    expect(bar.getByLabelText("Zoom in").parentElement).toBe(row);
    expect(bar.getByLabelText("Zoom out").parentElement).toBe(row);
    expect(
      bar
        .getByLabelText("Zoom and display options")
        .closest("[data-slot=toolbar-item]")?.parentElement,
    ).toBe(row);
    expect(bar.queryByText("1 / 1")).toBeNull();
    expect(bar.queryByLabelText("Previous attachment")).toBeNull();
  });

  it("leaves the controls disabled until the image has a size", () => {
    render(<Viewer items={[SHOT]} />);
    const options = screen.getByLabelText("Zoom and display options");
    expect((options as HTMLButtonElement).disabled).toBe(true);
    load(canvas().querySelector("img") as HTMLImageElement);
    expect((options as HTMLButtonElement).disabled).toBe(false);
    expect(options.textContent).toMatch(/%$/);
  });

  it("falls back to a plain image with no controls when it fails to load", () => {
    render(<Viewer items={[SHOT]} />);
    act(() => {
      fireEvent.error(canvas().querySelector("img") as HTMLImageElement);
    });
    expect(screen.queryByTestId("image-canvas")).toBeNull();
    expect(screen.getByRole("dialog").querySelector("img")).toBeTruthy();
    expect(screen.queryByLabelText("Zoom in")).toBeNull();
  });

  it("takes the title bar away when paging to a file that is not an image", () => {
    render(<Viewer items={[SHOT, file("notes.txt", { size: 5 })]} />);
    expect(screen.getByLabelText("Zoom in")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(screen.getByTestId("stub")).toBeTruthy();
    expect(screen.queryByLabelText("Zoom in")).toBeNull();
  });

  it("grows with the zoom, but holds its height while the pointer is on the title-bar controls", () => {
    render(<Viewer items={[SHOT, file("other.png", { mime: "image/png" })]} />);
    const el = canvas();
    Object.defineProperty(el, "clientWidth", { value: 800 });
    Object.defineProperty(el, "clientHeight", { value: 600 });
    load(el.querySelector("img") as HTMLImageElement);
    expect(el.style.height).toBe("600px");

    pointTo(controls(), -10);
    fireEvent.click(screen.getByLabelText("Zoom in"));
    expect(el.style.height).toBe("600px");

    // Off the controls but near them, as on a trip over the image between
    // two of them, it still holds; gone further, it lets go.
    pointTo(controls(), POINTER_HOLD_DISTANCE);
    expect(el.style.height).toBe("600px");
    pointTo(controls(), POINTER_HOLD_DISTANCE + 1);
    expect(el.style.height).toBe("750px");
  });

  it("widens the dialog with the zoom, and gives the width back at fit", () => {
    render(<Viewer items={[SHOT]} />);
    const el = canvas();
    Object.defineProperty(el, "clientWidth", { value: 800 });
    Object.defineProperty(el, "clientHeight", { value: 600 });
    load(el.querySelector("img") as HTMLImageElement);
    const dialog = screen.getByRole("dialog");
    expect(dialog.style.minWidth).toBe("");

    // 0.5 → 0.625: the 1600px image is 1000px wide.
    fireEvent.click(screen.getByLabelText("Zoom in"));
    expect(dialog.style.minWidth).toBe("min(100% - 2rem, 1000px)");

    fireEvent.keyDown(window, { key: "0" });
    expect(dialog.style.minWidth).toBe("");
  });

  it("holds the width with the height while the pointer is on the title-bar controls", () => {
    render(<Viewer items={[SHOT, file("other.png", { mime: "image/png" })]} />);
    const el = canvas();
    Object.defineProperty(el, "clientWidth", { value: 800 });
    Object.defineProperty(el, "clientHeight", { value: 600 });
    load(el.querySelector("img") as HTMLImageElement);
    pointTo(controls(), -10);
    fireEvent.click(screen.getByLabelText("Zoom in"));
    const dialog = screen.getByRole("dialog");
    expect(dialog.style.minWidth).toBe("");
    // Off the controls, a key says the pointer is not on its way back.
    pointTo(controls(), 20);
    fireEvent.keyDown(window, { key: "Shift" });
    expect(dialog.style.minWidth).toBe("min(100% - 2rem, 1000px)");
  });

  it("gives the width back when paging to a file that is not an image", () => {
    render(<Viewer items={[SHOT, file("notes.txt", { size: 5 })]} />);
    const el = canvas();
    Object.defineProperty(el, "clientWidth", { value: 800 });
    Object.defineProperty(el, "clientHeight", { value: 600 });
    load(el.querySelector("img") as HTMLImageElement);
    fireEvent.click(screen.getByLabelText("Zoom in"));
    const dialog = screen.getByRole("dialog");
    expect(dialog.style.minWidth).not.toBe("");
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(dialog.style.minWidth).toBe("");
  });

  it("measures again when its own commit resized the canvas", () => {
    let observed: (() => void) | undefined;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          observed = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    try {
      render(<Viewer items={[SHOT]} />);
      const el = canvas();
      let width = 800;
      // Laid out as a browser would: the height the canvas asks for is the
      // height it gets, with no tween holding it.
      Object.defineProperty(el, "clientWidth", { get: () => width });
      Object.defineProperty(el, "clientHeight", {
        get: () => Number.parseFloat(el.style.height) || 600,
      });
      const img = el.querySelector("img") as HTMLImageElement;
      load(img);
      expect(el.style.height).toBe("600px");

      // Narrowed, the fitted image refits and asks for a shorter canvas,
      // which the same commit gives it.
      width = 400;
      act(() => observed?.());
      expect(el.style.height).toBe("300px");
      expect(img.parentElement?.style.transform).toBe(
        "translate(0px, 0px) scale(0.25)",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ["a key", () => fireEvent.keyDown(window, { key: "Shift" })],
    ["a wheel", () => fireEvent.wheel(window, { deltaY: 10 })],
    [
      "a press",
      () =>
        window.dispatchEvent(
          new PointerEvent("pointerdown", { clientX: 510, clientY: 58 }),
        ),
    ],
  ])("lets go of a held height at once on %s off the title bar", (_, send) => {
    render(<Viewer items={[SHOT, file("other.png", { mime: "image/png" })]} />);
    const el = canvas();
    Object.defineProperty(el, "clientWidth", { value: 800 });
    Object.defineProperty(el, "clientHeight", { value: 600 });
    load(el.querySelector("img") as HTMLImageElement);
    pointTo(controls(), -10);
    fireEvent.click(screen.getByLabelText("Zoom in"));
    // Off the bar but near it, where the hold still keeps the height.
    pointTo(controls(), 20);
    expect(el.style.height).toBe("600px");
    act(send);
    expect(el.style.height).toBe("750px");
  });

  it("holds the height while the pointer is in the zoom menu, and lets go once a choice there closes it", async () => {
    render(<Viewer items={[SHOT, file("other.png", { mime: "image/png" })]} />);
    const el = canvas();
    Object.defineProperty(el, "clientWidth", { value: 800 });
    Object.defineProperty(el, "clientHeight", { value: 600 });
    load(el.querySelector("img") as HTMLImageElement);
    const bar = controls();
    pointTo(bar, -10);
    fireEvent.click(screen.getByLabelText("Zoom in"));
    fireEvent.pointerDown(screen.getByLabelText("Zoom and display options"), {
      button: 0,
      pointerType: "mouse",
      clientX: 510,
      clientY: 28,
    });
    // Drawn at the body under the readout, reaching far below the bar.
    screen.getByRole("menu").getBoundingClientRect = () =>
      DOMRect.fromRect({ x: 500, y: 42, width: 176, height: 300 });
    pointTo(bar, 4 * POINTER_HOLD_DISTANCE);
    expect(el.style.height).toBe("600px");
    fireEvent.click(screen.getByRole("menuitem", { name: /100%/ }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve));
    });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(el.style.height).toBe("1200px");
  });
});

describe("the canvas's look", () => {
  it("shows its picture only once it is placed, filling the box it is given", () => {
    render(<Viewer items={[SHOT]} />);
    const image = canvas().querySelector("img") as HTMLImageElement;
    const picture = image.parentElement as HTMLElement;
    expect(partCascaded(picture, "visibility")).toBe("hidden");
    expect(partCascaded(image, "width")).toBe("100%");
    expect(partCascaded(image, "max-width")).toBe("none");
  });
});

describe("image look", () => {
  it("paints the checkerboard under the image by default", () => {
    render(<Viewer items={[SHOT]} />);
    load(canvas().querySelector("img") as HTMLImageElement);
    expect(screen.getByTestId("image-checker")).toBeTruthy();
    expect(background()).toBe("checker");
    // The canvas is a groove, and hands that down as the ground.
    expect(partCascaded(canvas(), "background-color")).toBe(
      "var(--orz-color-groove)",
    );
    expect(partCascaded(canvas(), "--orz-background")).toBe(
      "var(--orz-color-groove)",
    );
  });

  it("fills the canvas black when the controlled look says so", () => {
    render(
      <Viewer
        items={[SHOT]}
        imageLook={{ background: "black", smoothing: "smooth" }}
      />,
    );
    load(canvas().querySelector("img") as HTMLImageElement);
    expect(screen.queryByTestId("image-checker")).toBeNull();
    expect(partCascaded(canvas(), "background-color")).toBe("#000");
    expect(background()).toBe("black");
  });

  it("reports a choice from the menu, and keeps it across paging when uncontrolled", () => {
    const onChange = vi.fn();
    render(
      <Viewer
        items={[SHOT, file("other.png", { mime: "image/png" })]}
        onImageLookChange={onChange}
      />,
    );
    load(canvas().querySelector("img") as HTMLImageElement);
    const trigger = screen.getByLabelText("Zoom and display options");
    fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Black" }));
    expect(onChange).toHaveBeenCalledWith({
      background: "black",
      smoothing: "smooth",
    });
    expect(background()).toBe("black");
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(background()).toBe("black");
  });

  it("pages on no arrow key pressed in a menu the title bar opened", () => {
    render(<Viewer items={[SHOT, file("other.png", { mime: "image/png" })]} />);
    load(canvas().querySelector("img") as HTMLImageElement);
    const trigger = screen.getByLabelText("Zoom and display options");
    fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
    fireEvent.keyDown(screen.getByRole("menuitem", { name: /Fit/ }), {
      key: "ArrowRight",
    });
    expect(screen.getByRole("heading", { hidden: true }).textContent).toBe(
      "shot.png",
    );
  });
});

describe("the viewer's title bar", () => {
  it("is lent to the renderer drawing the file, and to nothing nested in it", () => {
    const seen: Record<string, ContentTitleBarSlot | undefined> = {};
    const outer = file("x.bin");
    const probe: ContentRenderer = {
      name: "probe",
      accepts: (source, placement: Placement) =>
        source.kind === "file" && placement === "viewer",
      Component: ({ source }) => {
        const slot = useContentTitleBar(source);
        seen.outer = slot;
        return (
          <>
            {slot && (
              <ContentTitleBarControls slot={slot}>
                <button type="button">probe</button>
              </ContentTitleBarControls>
            )}
            <Nested />
          </>
        );
      },
    };
    function Nested() {
      seen.nested = useContentTitleBar({ ...outer });
      return null;
    }
    render(
      <ContentRenderers renderers={[probe]}>
        <AttachmentViewer
          state={{ items: [outer], index: 0 }}
          onNavigate={() => {}}
          onClose={() => {}}
        />
      </ContentRenderers>,
    );
    expect(seen.nested).toBeUndefined();
    expect(seen.outer).toBeTruthy();
    // A part of the title bar's own row.
    expect(
      screen.getByRole("button", { name: "probe" }).parentElement?.dataset.slot,
    ).toBe("toolbar-row");
    expect(
      titleBar().contains(screen.getByRole("button", { name: "probe" })),
    ).toBe(true);
  });
});
