import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AttachmentViewer, imageContent } from "../../src/attachment/index.ts";
import { ContentRenderers } from "../../src/index.ts";
import { file } from "./fixtures.tsx";

// On a phone each tap toggled the zoom, so a double tap zoomed in and straight back out (UI-749). A
// finger's two taps are one toggle now, and a mouse's click still is.

let clock = 0;

beforeEach(() => {
  clock = 1000;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(992);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(558);
  Element.prototype.setPointerCapture ??= () => {};
});

afterEach(() => vi.restoreAllMocks());

const RENDERERS = [imageContent()];
const FIT = "0.5167";
const ACTUAL = "1.0333";

const canvas = () => screen.getByTestId(/^(image|compare)-canvas$/);
const zoom = () => canvas().dataset.zoom;

function openImage() {
  render(
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewer
        state={{ items: [file("shot.png", { mime: "image/png" })], index: 0 }}
        onNavigate={() => {}}
        onClose={() => {}}
      />
    </ContentRenderers>,
  );
  const image = screen.getByRole("img", { name: "shot.png" });
  Object.defineProperty(image, "naturalWidth", { value: 1920 });
  Object.defineProperty(image, "naturalHeight", { value: 1080 });
  fireEvent.load(image);
  expect(zoom()).toBe(FIT);
}

function openComparison() {
  const side = (label: string) => ({
    label,
    file: file(`${label}.png`, { mime: "image/png" }),
    size: { width: 1920, height: 1080 },
  });
  render(
    <AttachmentViewer
      state={{
        compare: [{ before: side("v1"), after: side("v2") }],
        index: 0,
      }}
      onNavigate={() => {}}
      onClose={() => {}}
    />,
  );
}

interface At {
  x?: number;
  y?: number;
  pointerType?: string;
  pointerId?: number;
}

/** One pointer event at the test's own time, which a double tap is told by. */
function send(
  type: "pointerDown" | "pointerMove" | "pointerUp" | "pointerCancel",
  { x = 496, y = 279, pointerType = "touch", pointerId = 1 }: At = {},
) {
  const event = createEvent[type](canvas(), {
    pointerId,
    pointerType,
    button: 0,
    clientX: x,
    clientY: y,
  });
  Object.defineProperty(event, "timeStamp", { value: clock });
  fireEvent(canvas(), event);
}

/** Lands, rests 40ms and lifts, then waits `after`. */
function tap(at: At = {}, { rests = 40, after = 100 } = {}) {
  send("pointerDown", at);
  clock += rests;
  send("pointerUp", at);
  clock += after;
}

describe("a finger on a picture in the viewer", () => {
  it("zooms at a double tap and back at the next, and not at a single one", () => {
    openImage();
    tap({}, { after: 1000 });
    expect(zoom()).toBe(FIT);
    tap();
    tap();
    expect(zoom()).toBe(ACTUAL);
    // A third tap soon after is the first of a new pair.
    tap();
    expect(zoom()).toBe(ACTUAL);
    tap();
    expect(zoom()).toBe(FIT);
  });

  it("zooms to where the finger is", () => {
    openImage();
    const picture = document.querySelector<HTMLElement>(
      '[data-slot="zoom-canvas-picture"]',
    ) as HTMLElement;
    // With no layout the canvas is a point, its middle at the window's corner: this is its own corner.
    const corner = { x: -496, y: -279 };
    tap(corner);
    tap(corner);
    const at = /^translate\((\S+)px, (\S+)px\)/.exec(picture.style.transform);
    const [x, y] = [Number(at?.[1]), Number(at?.[2])];
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
  });

  it("takes a pen's double tap as a finger's", () => {
    openImage();
    tap({ pointerType: "pen" }, { after: 1000 });
    expect(zoom()).toBe(FIT);
    tap({ pointerType: "pen" });
    tap({ pointerType: "pen" });
    expect(zoom()).toBe(ACTUAL);
  });

  it("does not take two taps apart in time, or in place, for one double tap", () => {
    openImage();
    tap({}, { after: 600 });
    tap({}, { after: 600 });
    expect(zoom()).toBe(FIT);
    tap({ x: 100 });
    tap({ x: 300 }, { after: 600 });
    expect(zoom()).toBe(FIT);
  });

  it("does not count a drag, a long press or a pinch as a tap", () => {
    openImage();
    tap();
    send("pointerDown");
    send("pointerMove", { x: 520 });
    send("pointerUp", { x: 520 });
    clock += 100;
    expect(zoom()).toBe(FIT);
    tap({}, { rests: 700 });
    tap({}, { after: 600 });
    expect(zoom()).toBe(FIT);

    tap();
    send("pointerDown", { x: 400 });
    send("pointerDown", { x: 500, pointerId: 2 });
    send("pointerUp", { x: 500, pointerId: 2 });
    send("pointerUp", { x: 400 });
    clock += 100;
    tap({ x: 400 }, { after: 600 });
    expect(zoom()).toBe(FIT);
  });

  it("forgives a finger that rolls a little", () => {
    openImage();
    tap();
    send("pointerDown");
    send("pointerMove", { x: 503, y: 283 });
    send("pointerUp", { x: 503, y: 283 });
    expect(zoom()).toBe(ACTUAL);
  });

  it("goes by what pressed: a mouse's click on the same screen still zooms at once", () => {
    openImage();
    tap({ pointerType: "mouse" });
    expect(zoom()).toBe(ACTUAL);
    tap({ pointerType: "mouse" });
    expect(zoom()).toBe(FIT);
  });

  it("keeps the browser's click and double click from what is around it", () => {
    openImage();
    send("pointerDown");
    send("pointerUp");
    expect(fireEvent.touchEnd(canvas(), { touches: [] })).toBe(false);
    // One that did not begin on the canvas, Swipe's grip, is not its own.
    expect(fireEvent.touchEnd(canvas(), { touches: [] })).toBe(true);
  });

  it("does the same on a comparison", () => {
    openComparison();
    const fit = zoom();
    tap({ x: 200, y: 200 }, { after: 1000 });
    expect(zoom()).toBe(fit);
    tap({ x: 200, y: 200 });
    tap({ x: 200, y: 200 });
    expect(zoom()).not.toBe(fit);
    tap({ x: 200, y: 200 });
    tap({ x: 200, y: 200 });
    expect(zoom()).toBe(fit);
  });
});
