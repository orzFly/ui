import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { createElement, createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  belowHeader,
  headerHidden,
  useAutoHideHeader,
  useVisualViewportInsets,
  VIEWPORT_CHROME_EVENT,
  visualViewportInsets,
} from "../src/hooks/viewport-chrome.ts";

const root = document.documentElement;

/** An element on the page, marked to read the chrome variables or not. */
function element(...marks: ("data-vv-follow" | "data-header-follow")[]) {
  const el = document.createElement("div");
  for (const mark of marks) el.setAttribute(mark, "");
  document.body.append(el);
  return el;
}

/** What the hooks wrote on `el`, a variable left off read as "". */
function chrome(el: HTMLElement) {
  return {
    top: el.style.getPropertyValue("--orz-vv-top"),
    bottom: el.style.getPropertyValue("--orz-vv-bottom"),
    hide: el.style.getPropertyValue("--orz-header-hide"),
  };
}

const NONE = { top: "", bottom: "", hide: "" };

function Insets() {
  useVisualViewportInsets();
  return null;
}

/** The mutation observer's records arrive in a microtask. */
const observed = () => Promise.resolve();

/** A visual viewport the tests can move, the way a keyboard or a pan does. */
function stubVisualViewport(state: {
  offsetTop: number;
  height: number;
  scale?: number;
}) {
  const vv = new EventTarget();
  Object.defineProperties(vv, {
    offsetTop: { get: () => state.offsetTop },
    height: { get: () => state.height },
    scale: { get: () => state.scale ?? 1 },
  });
  vi.stubGlobal("visualViewport", vv);
  return (
    next: Partial<typeof state>,
    type: "resize" | "scroll" = "resize",
  ) => {
    Object.assign(state, next);
    vv.dispatchEvent(new Event(type));
  };
}

// Firefox at 175% (1.7647), mid-scroll with a wheel: where the visual viewport
// sat against the layout one, frame after frame (UI-460).
const SHAKE = [0.083, -0.217, 0.267, 0.1, -0.283, 0.017, 0];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
  root.removeAttribute("style");
  root.removeAttribute("data-header-settling");
});

describe("visual viewport insets", () => {
  beforeEach(() => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(714);
  });

  it("reads a keyboard as the layout viewport's covered bottom", () => {
    stubVisualViewport({ offsetTop: 0, height: 377 });
    expect(visualViewportInsets()).toEqual({ top: 0, bottom: 337 });
  });

  it("splits a panned keyboard page between the two edges", () => {
    stubVisualViewport({ offsetTop: 300, height: 377 });
    expect(visualViewportInsets()).toEqual({ top: 300, bottom: 37 });
  });

  it("leaves the edges where they are under a pinch zoom", () => {
    stubVisualViewport({ offsetTop: 120, height: 357, scale: 2 });
    expect(visualViewportInsets()).toEqual({ top: 0, bottom: 0 });
  });

  it("reads an edge less than a pixel in as none", () => {
    vi.stubGlobal("devicePixelRatio", 1.7647);
    const move = stubVisualViewport({ offsetTop: 0, height: 714 });
    for (const offsetTop of SHAKE) {
      move({ offsetTop });
      expect(visualViewportInsets()).toEqual({ top: 0, bottom: 0 });
    }
    // The visual viewport a fraction taller or shorter than the window.
    move({ offsetTop: 0, height: 713.15 });
    expect(visualViewportInsets()).toEqual({ top: 0, bottom: 0 });
  });

  it("reads less than a device pixel as none where that is more than a CSS pixel", () => {
    // Zoomed out to 80%, one device pixel is 1.25 CSS pixels.
    vi.stubGlobal("devicePixelRatio", 0.8);
    stubVisualViewport({ offsetTop: 1.2, height: 714 });
    expect(visualViewportInsets()).toEqual({ top: 0, bottom: 0 });
  });

  it("rounds a keyboard's edges to whole pixels", () => {
    vi.stubGlobal("devicePixelRatio", 1.7647);
    const move = stubVisualViewport({ offsetTop: 300.4, height: 376.3 });
    expect(visualViewportInsets()).toEqual({ top: 300, bottom: 37 });
    move({ offsetTop: 299.6, height: 376.6 });
    expect(visualViewportInsets()).toEqual({ top: 300, bottom: 38 });
  });

  it("writes both edges on the elements marked to read them, and follows the keyboard", () => {
    const move = stubVisualViewport({ offsetTop: 0, height: 714 });
    const composer = element("data-vv-follow");
    const header = element("data-header-follow");
    const plain = element();
    const view = render(createElement(Insets));
    // At 0 nothing is written: a reader falls back to 0 itself.
    expect(chrome(composer)).toEqual(NONE);

    move({ height: 377 });
    expect(chrome(composer)).toEqual({ ...NONE, bottom: "337px" });
    move({ offsetTop: 300 });
    expect(chrome(composer)).toEqual({ ...NONE, top: "300px", bottom: "37px" });
    // A header rides the top edge only.
    expect(chrome(header)).toEqual({ ...NONE, top: "300px" });
    expect(chrome(plain)).toEqual(NONE);
    expect(root.getAttribute("style")).toBeNull();

    view.unmount();
    expect(chrome(composer)).toEqual(NONE);
    expect(chrome(header)).toEqual(NONE);
  });

  it("writes nothing while the viewport shakes by less than a pixel, and still follows the keyboard", () => {
    vi.stubGlobal("devicePixelRatio", 1.7647);
    const move = stubVisualViewport({ offsetTop: 0, height: 714 });
    const composer = element("data-vv-follow");
    render(createElement(Insets));
    const writes = vi.spyOn(composer.style, "setProperty");
    const announced = vi.fn();
    window.addEventListener(VIEWPORT_CHROME_EVENT, announced);
    for (const offsetTop of SHAKE) move({ offsetTop }, "scroll");
    expect(writes).not.toHaveBeenCalled();
    expect(announced).not.toHaveBeenCalled();
    expect(chrome(composer)).toEqual(NONE);

    move({ height: 377 });
    expect(chrome(composer).bottom).toBe("337px");
    move({ offsetTop: 300 }, "scroll");
    expect(chrome(composer)).toEqual({ ...NONE, top: "300px", bottom: "37px" });

    // The same shake over a panned keyboard page moves neither edge.
    writes.mockClear();
    announced.mockClear();
    for (const shake of SHAKE) move({ offsetTop: 300 + shake }, "scroll");
    expect(writes).not.toHaveBeenCalled();
    expect(announced).not.toHaveBeenCalled();
    expect(chrome(composer)).toEqual({ ...NONE, top: "300px", bottom: "37px" });
    window.removeEventListener(VIEWPORT_CHROME_EVENT, announced);
  });

  it("writes the edges on a reader that arrives while the keyboard is up, and takes them off one unmarked", async () => {
    const move = stubVisualViewport({ offsetTop: 0, height: 714 });
    render(createElement(Insets));
    move({ height: 377 });

    // Mounted with the keyboard up, deep in a part that arrived whole.
    const part = document.createElement("section");
    const late = document.createElement("div");
    late.setAttribute("data-vv-follow", "");
    part.append(late);
    document.body.append(part);
    await observed();
    expect(chrome(late)).toEqual({ ...NONE, bottom: "337px" });

    const marked = element();
    marked.setAttribute("data-vv-follow", "");
    await observed();
    expect(chrome(marked).bottom).toBe("337px");

    marked.removeAttribute("data-vv-follow");
    await observed();
    expect(chrome(marked)).toEqual(NONE);

    // Back at 0, a reader that arrives needs nothing written.
    move({ height: 714 });
    expect(chrome(late)).toEqual(NONE);
    const after = element("data-vv-follow");
    await observed();
    expect(chrome(after)).toEqual(NONE);
  });

  it("keeps the edges until the last of several mounts goes", () => {
    const move = stubVisualViewport({ offsetTop: 0, height: 714 });
    const composer = element("data-vv-follow");
    const one = render(createElement(Insets));
    const two = render(createElement(Insets));
    move({ height: 377 });
    one.unmount();
    expect(chrome(composer).bottom).toBe("337px");
    two.unmount();
    expect(chrome(composer)).toEqual(NONE);
  });

  it("keeps an edge written on an element React draws again with another style", () => {
    const move = stubVisualViewport({ offsetTop: 0, height: 714 });
    const Composer = ({ tall }: { tall: boolean }) =>
      createElement("form", {
        "data-vv-follow": "",
        style: tall
          ? { bottom: "var(--orz-vv-bottom, 0px)", minHeight: "10rem" }
          : { bottom: "var(--orz-vv-bottom, 0px)" },
      });
    const view = render(
      createElement(
        "div",
        null,
        createElement(Insets),
        createElement(Composer, { tall: false }),
      ),
    );
    move({ height: 377 });
    view.rerender(
      createElement(
        "div",
        null,
        createElement(Insets),
        createElement(Composer, { tall: true }),
      ),
    );
    const form = view.container.querySelector("form") as HTMLFormElement;
    expect(form.style.minHeight).toBe("10rem");
    expect(chrome(form).bottom).toBe("337px");
  });
});

describe("auto-hiding header", () => {
  const HEADER = 93;
  let y = 0;
  const header = createRef<HTMLElement>();

  // A layer pinned under the header, which rides it.
  let follower: HTMLElement;

  beforeEach(() => {
    vi.useFakeTimers();
    y = 2000;
    vi.spyOn(window, "scrollY", "get").mockImplementation(() => y);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(714);
    vi.spyOn(root, "scrollHeight", "get").mockReturnValue(5000);
    // Not marked: the header the hook moves is written whether or not.
    const el = document.createElement("header");
    Object.defineProperty(el, "offsetHeight", { value: HEADER });
    document.body.append(el);
    header.current = el;
    follower = element("data-header-follow");
  });

  function mount(enabled = true) {
    return render(
      createElement(() => {
        useAutoHideHeader(header, enabled);
        return null;
      }),
    );
  }
  /** The header's offset, the same on what rides it and in `headerHidden()`. */
  const hidden = () => {
    const value = header.current?.style.getPropertyValue("--orz-header-hide");
    expect(chrome(follower).hide).toBe(value);
    expect(headerHidden()).toBe(
      value === "" ? 0 : Number.parseFloat(value ?? ""),
    );
    expect(root.style.getPropertyValue("--orz-header-hide")).toBe("");
    return value;
  };
  const scrollTo = (next: number) => {
    y = next;
    window.dispatchEvent(new Event("scroll"));
  };
  const touch = (type: "touchstart" | "touchend") =>
    window.dispatchEvent(new Event(type));

  it("slides away with the reader's scroll and back as they turn round", () => {
    mount();
    touch("touchstart");
    scrollTo(2030);
    expect(hidden()).toBe("30px");
    scrollTo(2200);
    // Never further than its own height.
    expect(hidden()).toBe(`${HEADER}px`);
    scrollTo(2180);
    expect(hidden()).toBe(`${HEADER - 20}px`);
  });

  it("stays put while the page places itself", () => {
    mount();
    // A landing or an anchor jump with no input behind it.
    scrollTo(3500);
    expect(hidden()).toBe("");
  });

  it("settles fully out once the finger lifts, never under it", () => {
    mount();
    touch("touchstart");
    scrollTo(2060);
    vi.advanceTimersByTime(500);
    // A pause is not a release.
    expect(hidden()).toBe("60px");

    touch("touchend");
    vi.advanceTimersByTime(200);
    expect(hidden()).toBe(`${HEADER}px`);
    expect(root.hasAttribute("data-header-settling")).toBe(true);
  });

  it("settles back in from less than half way", () => {
    mount();
    touch("touchstart");
    scrollTo(2030);
    touch("touchend");
    vi.advanceTimersByTime(200);
    expect(hidden()).toBe("");
  });

  it("cannot stay hidden over the top of the page", () => {
    y = 0;
    mount();
    touch("touchstart");
    scrollTo(60);
    expect(hidden()).toBe("60px");
    // More than half out, but what it would cover is the page's own start.
    touch("touchend");
    vi.advanceTimersByTime(200);
    expect(hidden()).toBe("");
  });

  it("ignores the bounce past either end", () => {
    mount();
    touch("touchstart");
    scrollTo(5000 - 714 + 40);
    expect(hidden()).toBe("");
  });

  it("does nothing where it is not enabled, and cleans up on the way out", () => {
    const off = mount(false);
    touch("touchstart");
    scrollTo(2100);
    expect(hidden()).toBe("");
    off.unmount();

    const on = mount();
    touch("touchstart");
    scrollTo(2150);
    expect(hidden()).not.toBe("");
    on.unmount();
    expect(hidden()).toBe("");
  });

  it("brings the header back when its reset key changes", () => {
    const Page = ({ path }: { path: string }) => {
      useAutoHideHeader(header, true, path);
      return null;
    };
    const view = render(createElement(Page, { path: "/inbox" }));
    touch("touchstart");
    scrollTo(2200);
    expect(hidden()).toBe(`${HEADER}px`);
    // A new page arrives with the header in view, as a full load would.
    view.rerender(createElement(Page, { path: "/board" }));
    expect(hidden()).toBe("");
    touch("touchstart");
    scrollTo(2230);
    expect(hidden()).toBe("30px");
  });

  it("writes on a layer that arrives under a slid-away header", async () => {
    mount();
    touch("touchstart");
    scrollTo(2200);
    const heading = element("data-header-follow");
    await observed();
    expect(chrome(heading).hide).toBe(`${HEADER}px`);
  });

  it("writes each hook's own variables on an element both mark, and takes off only its own", () => {
    const move = stubVisualViewport({ offsetTop: 0, height: 714 });
    const both = element("data-vv-follow", "data-header-follow");
    const insets = render(createElement(Insets));
    const slide = mount();
    move({ offsetTop: 300, height: 377 });
    touch("touchstart");
    scrollTo(2030);
    expect(chrome(both)).toEqual({
      top: "300px",
      bottom: "37px",
      hide: "30px",
    });

    slide.unmount();
    expect(chrome(both)).toEqual({ top: "300px", bottom: "37px", hide: "" });
    insets.unmount();
    expect(chrome(both)).toEqual(NONE);
  });
});

describe("belowHeader", () => {
  it("pins a layer under the header as it follows the keyboard and slides", () => {
    expect(belowHeader(56)).toBe(
      "calc(56px + var(--orz-vv-top, 0px) - var(--orz-header-hide, 0px))",
    );
  });
});

describe("tailwind.css", () => {
  it("stops the variables at a reader's children", () => {
    const css = readFileSync(
      join(import.meta.dirname, "../tailwind.css"),
      "utf8",
    );
    const rule = css.match(
      /:where\(\[data-header-follow\], \[data-vv-follow\]\) > \* \{([^}]*)\}/,
    );
    const declarations = rule?.[1].replace(/\s+/g, " ").trim();
    expect(declarations).toBe(
      "--orz-vv-top: initial; --orz-vv-bottom: initial; --orz-header-hide: initial;",
    );
  });
});
