import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { createElement, createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMenuSheetRoom } from "../src/components/menu-sheet/room.ts";
import {
  belowHeader,
  followViewport,
  headerHidden,
  scrollPageBy,
  useAutoHideHeader,
  useVisualViewportInsets,
  VIEWPORT_CHROME_EVENT,
  viewportStrips,
  visualViewportInsets,
} from "../src/hooks/viewport-chrome.ts";
import {
  AT_REST,
  DRAGGED,
  iphone,
  type PhoneNumbers,
  TYPING,
} from "./iphone.ts";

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

// iOS 26.4 on an iPhone 17, with the system's Pinyin keyboard (UI-730). The keyboard leaves 376 or
// 377 of the 714 pixels a sticky edge stands in.
const MEASURED: [
  label: string,
  from: PhoneNumbers,
  numbers: Partial<PhoneNumbers>,
  edges: { top: number; bottom: number },
][] = [
  [
    "a keyboard up, the page at its foot",
    AT_REST,
    TYPING,
    { top: 337, bottom: 0 },
  ],
  [
    "the page dragged back a little under it",
    TYPING,
    DRAGGED,
    { top: 277, bottom: 61 },
  ],
  [
    "the page dragged back further",
    TYPING,
    { innerHeight: 561, height: 376, offsetTop: 218, fixedTop: -218 },
    { top: 218, bottom: 120 },
  ],
  [
    "the first 400 ms of a keyboard, the page moved and `offsetTop` not",
    AT_REST,
    { innerHeight: 376, height: 376, offsetTop: 0, fixedTop: -338 },
    { top: 338, bottom: 0 },
  ],
  [
    "the 420 ms after it, the page back and the keyboard still in the numbers",
    TYPING,
    { innerHeight: 714, height: 376, offsetTop: 282, fixedTop: 0 },
    { top: 0, bottom: 0 },
  ],
  [
    "the bounce at the foot of a page",
    AT_REST,
    { innerHeight: 714, height: 714, offsetTop: 138, fixedTop: -138 },
    { top: 0, bottom: 0 },
  ],
];

describe("on an iPhone (UI-730)", () => {
  const px = (value: number) => (value === 0 ? "" : `${value}px`);
  const editor = () => {
    const field = document.createElement("textarea");
    document.body.append(field);
    return field;
  };
  const probes = () => document.querySelectorAll("orz-viewport").length;

  it.each(MEASURED)(
    "keeps the edges in sight: %s",
    (_, from, numbers, edges) => {
      const phone = iphone();
      const composer = element("data-vv-follow");
      const sheet = element();
      const surface = sheet.appendChild(document.createElement("div"));
      render(
        createElement(() => {
          useVisualViewportInsets();
          useMenuSheetRoom(surface, true);
          return null;
        }),
      );
      phone(from, "resize", "scroll");
      phone(numbers, "resize");
      expect(chrome(composer)).toEqual({
        ...NONE,
        top: px(edges.top),
        bottom: px(edges.bottom),
      });
      // A menu's sheet stands on the same edge, and takes the height between the two.
      expect(sheet.style.getPropertyValue("--orz-menu-sheet-bottom")).toBe(
        `${edges.bottom}px`,
      );
      expect(sheet.style.getPropertyValue("--orz-menu-sheet-room")).toBe(
        `${714 - edges.top - edges.bottom}px`,
      );
      // Client coordinates start at the top of what is in sight.
      expect(viewportStrips().shown).toEqual({
        top: (numbers.fixedTop ?? 0) + edges.top,
        foot: (numbers.fixedTop ?? 0) + 714 - edges.bottom,
      });
    },
  );

  it("follows the page each frame for a second as a field takes the focus and loses it, no event needed", () => {
    vi.useFakeTimers();
    const phone = iphone();
    const composer = element("data-vv-follow");
    const field = editor();
    render(createElement(Insets));
    const frames = vi.spyOn(window, "requestAnimationFrame");

    field.focus();
    vi.advanceTimersByTime(100);
    phone({ innerHeight: 376, height: 376, fixedTop: -338 });
    vi.advanceTimersByTime(20);
    expect(chrome(composer)).toEqual({ ...NONE, top: "338px" });

    phone({ ...TYPING }, "scroll");
    vi.advanceTimersByTime(1000);
    frames.mockClear();
    vi.advanceTimersByTime(1000);
    expect(frames).not.toHaveBeenCalled();

    field.blur();
    phone({ innerHeight: 714, height: 376, offsetTop: 282, fixedTop: 0 });
    vi.advanceTimersByTime(20);
    expect(chrome(composer)).toEqual(NONE);
    vi.advanceTimersByTime(1000);
    frames.mockClear();
    vi.advanceTimersByTime(1000);
    expect(frames).not.toHaveBeenCalled();
  });

  // The frames of one that closed on iOS 27.3: `offsetTop` right after 100 ms, the height after 490.
  describe("as the keyboard goes, its height given for longest (UI-758)", () => {
    const PANNED = {
      ...{ innerHeight: 714, height: 383, offsetTop: 134.4, fixedTop: -134.4 },
    };
    const BACK = { fixedTop: 0 };

    function typing() {
      vi.useFakeTimers();
      const phone = iphone();
      const composer = element("data-vv-follow");
      const field = editor();
      render(createElement(Insets));
      field.focus();
      phone(PANNED, "resize", "scroll");
      vi.advanceTimersByTime(1100);
      expect(chrome(composer)).toEqual({
        ...NONE,
        top: "134px",
        bottom: "197px",
      });
      return { phone, composer, field };
    }

    it("has the edges down once, and not up again", () => {
      const { phone, composer, field } = typing();
      field.blur();
      phone(BACK);
      vi.advanceTimersByTime(20);
      expect(chrome(composer)).toEqual(NONE);
      phone({ offsetTop: 0 }, "scroll");
      expect(chrome(composer)).toEqual(NONE);
      vi.advanceTimersByTime(380);
      expect(chrome(composer)).toEqual(NONE);
      phone({ height: 714 }, "resize");
      vi.advanceTimersByTime(1000);
      expect(chrome(composer)).toEqual(NONE);
    });

    it("has them down with a page the keyboard never moved, as well", () => {
      const { phone, composer, field } = typing();
      phone({ offsetTop: 0, fixedTop: 0 }, "scroll");
      // Still typed in: it is up.
      expect(chrome(composer).bottom).toBe("331px");
      field.blur();
      vi.advanceTimersByTime(20);
      expect(chrome(composer)).toEqual(NONE);
    });

    it("has them up where it has stayed after all, once it has had the time to go", () => {
      const { phone, composer, field } = typing();
      field.blur();
      phone({ offsetTop: 0, fixedTop: 0 }, "scroll");
      expect(chrome(composer)).toEqual(NONE);
      vi.advanceTimersByTime(1100);
      expect(chrome(composer).bottom).toBe("331px");
    });

    it.each(["iframe", "x-editor"])(
      "takes the focus in an %s, which does not say, for a field's",
      (name) => {
        const { phone, composer } = typing();
        const other = document.createElement(name);
        other.tabIndex = 0;
        document.body.append(other);
        other.focus();
        phone({ offsetTop: 0, fixedTop: 0 }, "scroll");
        expect(chrome(composer).bottom).toBe("331px");
      },
    );
  });

  // What was logged on iOS 26.4 and 27.3 as the ✓ over the keys was tapped on pinyin with no word picked: the
  // focus back after 4 to 41 ms, the word right after it, the page scrolled to the caret up to 118 ms later,
  // the height after some 465.
  describe("as the keyboard goes with a word of the input method still open (UI-769)", () => {
    const UP = { ...AT_REST, innerHeight: 448, height: 383 };

    function composing() {
      vi.useFakeTimers();
      const phone = iphone();
      const composer = element("data-vv-follow");
      const field = editor();
      render(createElement(Insets));
      field.focus();
      phone(UP, "resize", "scroll");
      vi.advanceTimersByTime(1100);
      const word = (type: "start" | "end") =>
        field.dispatchEvent(
          new CompositionEvent(`composition${type}`, { bubbles: true }),
        );
      word("start");
      const foot = () => chrome(composer).bottom;
      expect(foot()).toBe("331px");
      /** Safari's way back to the word: a selection in the field, which gives it the focus. */
      const take = async () => {
        field.focus();
        word("end");
        await observed();
      };
      return { phone, field, word, foot, take };
    }

    /** Where the bar's foot was, each time it was found elsewhere, over `ms`. */
    function followed(foot: () => string, ms: number) {
      const seen = [foot()];
      for (let i = 0; i < ms / 10; i++) {
        vi.advanceTimersByTime(10);
        if (foot() !== seen.at(-1)) seen.push(foot());
      }
      return seen;
    }

    it("keeps the bar over the keys until Safari has the word and has looked for the caret, then has it down once", async () => {
      const { phone, field, foot, take } = composing();
      field.blur();
      expect(followed(foot, 20)).toEqual(["331px"]);
      await take();
      expect(followed(foot, 100)).toEqual(["331px"]);
      expect(followed(foot, 100)).toEqual(["331px", ""]);
      expect(followed(foot, 250)).toEqual([""]);
      phone(AT_REST, "resize");
      expect(followed(foot, 2000)).toEqual([""]);
    });

    it("lets the field go again once it has the word, as where none was open", async () => {
      const { field, take } = composing();
      field.blur();
      vi.advanceTimersByTime(12);
      await take();
      expect(document.activeElement).toBe(document.body);
      // Come back to, it is a field like any other.
      field.focus();
      await observed();
      expect(document.activeElement).toBe(field);
    });

    it("leaves a reader who went on to another field where Safari has them, the bar over the keys", async () => {
      const { field, foot, take } = composing();
      const other = editor();
      other.focus();
      vi.advanceTimersByTime(10);
      await take();
      expect(document.activeElement).toBe(field);
      expect(followed(foot, 2000)).toEqual(["331px"]);
      other.focus();
      expect(followed(foot, 2000)).toEqual(["331px"]);
      other.blur();
      expect(followed(foot, 500)).toEqual(["331px", ""]);
    });

    it("waits no longer than a keyboard takes for a word that never comes", () => {
      const { phone, field, foot } = composing();
      field.blur();
      expect(followed(foot, 450)).toEqual(["331px"]);
      phone(AT_REST, "resize");
      expect(foot()).toBe("");
      expect(followed(foot, 2000)).toEqual([""]);
    });

    it("has the bar down at once where the word was picked, or the letters taken back", () => {
      const { field, word, foot } = composing();
      word("end");
      field.blur();
      expect(followed(foot, 500)).toEqual(["331px", ""]);
      vi.advanceTimersByTime(20);
      expect(foot()).toBe("");
    });
  });

  it("asks for no frame more once what follows has what it waited for", () => {
    vi.useFakeTimers();
    const phone = iphone();
    const field = editor();
    let seen = 0;
    const stop = followViewport(window, () => {
      seen += 1;
      if (seen === 3) stop();
    });
    field.focus();
    phone({}, "resize");
    vi.advanceTimersByTime(500);
    expect(seen).toBe(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  // A jump with the keyboard up, on iOS 26.4: where the page is now, `offsetTop` says two frames later.
  it("goes by where the page is, and not down to its foot, while `offsetTop` is late", () => {
    const phone = iphone();
    const composer = element("data-vv-follow");
    render(createElement(Insets));
    const bars = { innerHeight: 754, fixedHeight: 754 };
    phone(
      { ...TYPING, ...bars, height: 376, offsetTop: 378, fixedTop: -378 },
      "scroll",
    );
    phone({ fixedTop: -176 }, "scroll");
    expect(chrome(composer)).toEqual({
      ...NONE,
      top: "176px",
      bottom: "202px",
    });
  });

  it("asks for no frame for what brings no keyboard", () => {
    iphone();
    render(createElement(Insets));
    const frames = vi.spyOn(window, "requestAnimationFrame");
    const keyless = [
      document.createElement("button"),
      Object.assign(document.createElement("input"), { type: "checkbox" }),
      Object.assign(document.createElement("input"), { type: "date" }),
      Object.assign(document.createElement("input"), { readOnly: true }),
      Object.assign(document.createElement("textarea"), { inputMode: "none" }),
    ];
    for (const el of keyless) {
      document.body.append(el);
      el.focus();
      el.blur();
    }
    expect(frames).not.toHaveBeenCalled();

    const text = document.createElement("div");
    text.setAttribute("contenteditable", "true");
    text.tabIndex = 0;
    document.body.append(text);
    text.focus();
    expect(frames).toHaveBeenCalled();
  });

  it("measures nothing as the page scrolls", () => {
    const phone = iphone();
    render(createElement(Insets));
    const before = phone.measured();
    for (let i = 0; i < 5; i++) window.dispatchEvent(new Event("scroll"));
    expect(phone.measured()).toBe(before);
  });

  // An iPhone Duo unfolded with its keyboard up, on iOS 27.3.
  it.each([-73, -132, 0])(
    "keeps clear of the keyboard as before while Safari gives a height of %d",
    (height) => {
      const phone = iphone();
      const composer = element("data-vv-follow");
      render(createElement(Insets));
      // The first there is: nothing is known of a keyboard.
      phone({ height }, "resize");
      expect(chrome(composer)).toEqual(NONE);

      phone(DRAGGED, "resize");
      expect(chrome(composer)).toEqual({
        ...NONE,
        top: "277px",
        bottom: "61px",
      });
      phone({ innerHeight: 596, height }, "resize");
      expect(chrome(composer)).toEqual({
        ...NONE,
        top: "277px",
        bottom: "61px",
      });
      // The page is still followed, by as much as was covered.
      phone({ offsetTop: 218, fixedTop: -218 }, "scroll");
      expect(chrome(composer)).toEqual({
        ...NONE,
        top: "218px",
        bottom: "120px",
      });
      phone(
        { innerHeight: 714, height: 714, offsetTop: 0, fixedTop: 0 },
        "resize",
      );
      expect(chrome(composer)).toEqual(NONE);
    },
  );

  // Loads of a page as they were seen on iOS 26.4 and 27.3: Safari lays it out for the whole screen
  // first, 874, and for the window between its bars after, the fixed box last of all (UI-757).
  describe("with a fixed box that is still as tall as the whole screen", () => {
    const LATE = { ...AT_REST, fixedHeight: 874 };

    it.each<
      [string, (phone: ReturnType<typeof iphone>, mount: () => void) => void]
    >([
      [
        "mounted after the last event there is (27.3)",
        (phone, mount) => {
          phone(LATE, "resize");
          mount();
        },
      ],
      [
        "mounted before it (27.3)",
        (phone, mount) => {
          phone({ innerHeight: 0, height: 0, clientHeight: 874 }, "resize");
          mount();
          phone(LATE, "resize");
          window.dispatchEvent(new Event("resize"));
        },
      ],
      [
        "and caught up since, with no word of it (26.4)",
        (phone, mount) => {
          phone(LATE, "resize");
          mount();
          phone(AT_REST);
        },
      ],
    ])("has every edge where it is: %s", (_, load) => {
      vi.useFakeTimers();
      const phone = iphone();
      const composer = element("data-vv-follow");
      const frames = vi.spyOn(window, "requestAnimationFrame");
      load(phone, () => render(createElement(Insets)));
      expect(chrome(composer)).toEqual(NONE);
      expect(viewportStrips().layout).toMatchObject({ top: 0, foot: 714 });
      vi.advanceTimersByTime(1000);
      expect(chrome(composer)).toEqual(NONE);
      // With no keyboard there is nothing to follow.
      expect(frames).not.toHaveBeenCalled();
    });

    it("has them where they are with Safari's bars in, as well", () => {
      const phone = iphone();
      const composer = element("data-vv-follow");
      render(createElement(Insets));
      // Taller by the bars, which `clientHeight` never says.
      phone({ innerHeight: 754, height: 754, fixedHeight: 714 }, "resize");
      expect(chrome(composer)).toEqual(NONE);
      expect(viewportStrips().layout).toMatchObject({ top: 0, foot: 754 });
    });

    it("follows it for a moment under a keyboard, on its side or unfolded, until it has caught up", () => {
      vi.useFakeTimers();
      const phone = iphone();
      const composer = element("data-vv-follow");
      render(createElement(Insets));
      phone(TYPING, "resize", "scroll");
      const turned = {
        ...{ innerHeight: 180, clientHeight: 340, height: 115 },
        ...{ offsetTop: 0, fixedTop: 0 },
      };
      phone({ ...turned, fixedHeight: 714 }, "resize");
      // Late, and nothing but the box to go by.
      expect(chrome(composer).bottom).toBe("599px");
      phone({ fixedHeight: 340 });
      vi.advanceTimersByTime(20);
      expect(chrome(composer).bottom).toBe("225px");
      vi.advanceTimersByTime(400);
      const frames = vi.spyOn(window, "requestAnimationFrame");
      vi.advanceTimersByTime(1000);
      expect(frames).not.toHaveBeenCalled();
    });

    it("looks again as the page comes back, from another app or from the page after it", () => {
      const phone = iphone();
      const composer = element("data-vv-follow");
      render(createElement(Insets));
      for (const back of [
        () => window.dispatchEvent(new Event("pageshow")),
        () => document.dispatchEvent(new Event("visibilitychange")),
      ]) {
        phone(DRAGGED, "scroll");
        expect(chrome(composer).bottom).toBe("61px");
        phone(AT_REST);
        back();
        expect(chrome(composer)).toEqual(NONE);
      }
    });
  });

  it("moves the edges with the keyboard at once after a header has settled", () => {
    const phone = iphone();
    render(createElement(Insets));
    // `useAutoHideHeader` leaves it, and a marked edge would take 150 ms to the keyboard.
    root.setAttribute("data-header-settling", "");
    phone(TYPING, "scroll");
    expect(root.hasAttribute("data-header-settling")).toBe(false);
  });

  it("puts nothing in the body, and takes the box it measures by away with the last hook", () => {
    iphone();
    const one = render(createElement(Insets));
    const two = render(createElement(Insets));
    expect(probes()).toBe(1);
    expect(document.body.contains(document.querySelector("orz-viewport"))).toBe(
      false,
    );
    expect(document.body.matches(":last-child")).toBe(true);
    one.unmount();
    expect(probes()).toBe(1);
    two.unmount();
    expect(probes()).toBe(0);
    // Read by itself, it leaves none either.
    visualViewportInsets();
    expect(probes()).toBe(0);
  });

  it("puts the box back after something has emptied the document", () => {
    const phone = iphone();
    const composer = element("data-vv-follow");
    render(createElement(Insets));
    document.querySelector("orz-viewport")?.remove();
    phone(TYPING, "scroll");
    expect(probes()).toBe(1);
    expect(chrome(composer).top).toBe("337px");
  });
});

describe("where there is no iPhone (UI-730)", () => {
  it("puts nothing on the page and asks for no frame, though a field takes the focus", () => {
    stubVisualViewport({ offsetTop: 0, height: 714 });
    vi.stubGlobal("CSS", { supports: () => false });
    const measured = vi.spyOn(Element.prototype, "getBoundingClientRect");
    const field = document.createElement("textarea");
    document.body.append(field);
    render(createElement(Insets));
    const frames = vi.spyOn(window, "requestAnimationFrame");
    field.focus();
    field.blur();
    window.dispatchEvent(new Event("scroll"));
    expect(frames).not.toHaveBeenCalled();
    expect(measured).not.toHaveBeenCalled();
    expect(document.querySelector("orz-viewport")).toBeNull();
  });

  it("takes a test's DOM, which says yes to any property, for none", () => {
    vi.stubGlobal("CSS", { supports: () => true });
    render(createElement(Insets));
    expect(document.querySelector("orz-viewport")).toBeNull();
  });

  it("holds the edges to what the keyboard can cover, past the end of the page too", () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(714);
    stubVisualViewport({ offsetTop: 90, height: 714 });
    expect(visualViewportInsets()).toEqual({ top: 0, bottom: 0 });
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
  const touch = (type: "touchstart" | "touchmove" | "touchend") =>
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

  it("stays put for a scroll of the page's own that a tap asked for, until the reader scrolls again (UI-767)", () => {
    mount();
    const scrolled = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    touch("touchstart");
    touch("touchend");
    scrollPageBy(600);
    expect(scrolled).toHaveBeenCalledWith({ top: 600, behavior: "smooth" });
    for (let at = 2050; at <= 2600; at += 50) {
      vi.advanceTimersByTime(30);
      scrollTo(at);
      expect(hidden()).toBe("");
    }
    touch("touchstart");
    scrollTo(2630);
    expect(hidden()).toBe("30px");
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

  // A selection's handle dragged to the window's edge scrolls the page. iOS 27.3 tells nothing of its being let go.
  describe("under a finger that selects (UI-803)", () => {
    const pick = () => document.dispatchEvent(new Event("selectionchange"));
    /** A handle dragged down, the page a little way after it, every `every` ms. */
    function drag(by: number, every = 30) {
      touch("touchstart");
      for (let i = 1; i <= 5; i++) {
        vi.advanceTimersByTime(every);
        pick();
        scrollTo(2000 + (by / 5) * i);
      }
    }

    it.each([
      [30, ""],
      [60, `${HEADER}px`],
    ])(
      "settles once page and words hold still, with no end told (%i px out)",
      (by, settled) => {
        mount();
        drag(by);
        expect(hidden()).toBe(`${by}px`);
        vi.advanceTimersByTime(300);
        expect(hidden()).toBe(settled);
        expect(root.hasAttribute("data-header-settling")).toBe(true);
      },
    );

    it("not between two steps of a slow drag, and sooner where its end is told", () => {
      mount();
      drag(30, 200);
      expect(hidden()).toBe("30px");
      // The words go on, the page for now does not.
      for (let i = 0; i < 4; i++) {
        vi.advanceTimersByTime(200);
        pick();
        expect(hidden()).toBe("30px");
      }
      touch("touchend");
      vi.advanceTimersByTime(130);
      expect(hidden()).toBe("");
    });

    it("but never under one that scrolls, though the selection has changed", () => {
      mount();
      drag(60);
      // It held the words, and now moves the page.
      touch("touchmove");
      vi.advanceTimersByTime(400);
      expect(hidden()).toBe("60px");
      touch("touchmove");
      scrollTo(2050);
      vi.advanceTimersByTime(1000);
      expect(hidden()).toBe("50px");
      touch("touchend");
      vi.advanceTimersByTime(200);
      expect(hidden()).toBe(`${HEADER}px`);
    });

    it("nor under the next, just before which iOS 27.3 tells the last one's end", () => {
      mount();
      drag(30);
      vi.advanceTimersByTime(300);
      touch("touchend");
      touch("touchstart");
      for (let i = 1; i <= 3; i++) {
        vi.advanceTimersByTime(30);
        touch("touchmove");
        scrollTo(2030 + 20 * i);
      }
      vi.advanceTimersByTime(1000);
      expect(hidden()).toBe("60px");
    });

    it("and where one of two lifts, settles as it does without a selection", () => {
      mount();
      touch("touchstart");
      touch("touchstart");
      touch("touchmove");
      scrollTo(2030);
      touch("touchend");
      touch("touchmove");
      scrollTo(2035);
      vi.advanceTimersByTime(130);
      expect(hidden()).toBe("");
    });

    it("and words that change with no finger down put nothing off", () => {
      mount();
      window.dispatchEvent(new Event("wheel"));
      scrollTo(2030);
      vi.advanceTimersByTime(100);
      pick();
      vi.advanceTimersByTime(30);
      expect(hidden()).toBe("");
    });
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

  describe("with something in it in use (UI-735)", () => {
    /** Something in the header that takes the focus, with a ring or a caret or without. */
    function inHeader(shows: boolean) {
      const el = document.createElement("input");
      const matches = el.matches.bind(el);
      el.matches = ((selector: string) =>
        selector === ":focus-visible"
          ? shows && document.activeElement === el
          : matches(selector)) as typeof el.matches;
      header.current?.append(el);
      return el;
    }

    it("stays where it is, whatever the reader drags", () => {
      mount();
      const box = inHeader(true);
      box.focus();
      touch("touchstart");
      scrollTo(2300);
      expect(hidden()).toBe("");
      touch("touchend");
      vi.advanceTimersByTime(200);
      expect(hidden()).toBe("");

      // Let go of, it slides away from where the page is, not by what was scrolled since.
      box.blur();
      touch("touchstart");
      scrollTo(2330);
      expect(hidden()).toBe("30px");
    });

    it("comes back for what takes the focus in it, and says so once it is in", () => {
      mount();
      const box = inHeader(true);
      touch("touchstart");
      scrollTo(2200);
      expect(hidden()).toBe(`${HEADER}px`);
      const announced = vi.fn();
      window.addEventListener(VIEWPORT_CHROME_EVENT, announced);
      box.focus();
      expect(hidden()).toBe("");
      expect(root.hasAttribute("data-header-settling")).toBe(true);
      vi.advanceTimersByTime(200);
      expect(announced).toHaveBeenCalled();
      window.removeEventListener(VIEWPORT_CHROME_EVENT, announced);
    });

    it("is not held by a button a finger has pressed", () => {
      mount();
      inHeader(false).focus();
      touch("touchstart");
      scrollTo(2030);
      expect(hidden()).toBe("30px");
    });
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
