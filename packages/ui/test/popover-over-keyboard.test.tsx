import { act, cleanup, render, screen } from "@testing-library/react";
import type { CSSProperties } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Input } from "../src/components/input.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import { POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { AT_REST, iphone } from "./iphone.ts";
import { safariFocus } from "./safari-focus.ts";

// A popover's field over a phone's keyboard (UI-779): one that had the focus as the popover opened, low in the
// window, stood behind the keys, as neither Safari nor Chrome on Android scrolls for `preventScroll`.

const noop = () => {};
const UP = { ...AT_REST, innerHeight: 448, height: 383 };
/** Where each stands in the page, which is scrolled by `scrolled`; a pinned trigger stays. */
let places: {
  trigger: number;
  popover: number;
  tall: number;
  /** How tall Radix says it may be, by the room on its side of the trigger; no less than it is when left out. */
  room?: number;
};
/** How it says so, which the base file's `max-height` goes by. */
const ROOM = "--radix-popover-content-available-height";
let scrolled = 0;
let page = 5000;

beforeEach(() => {
  vi.useFakeTimers();
  scrolled = 0;
  page = 5000;
  places = { trigger: 600, popover: 636, tall: 140 };
  vi.spyOn(window, "scrollY", "get").mockImplementation(() => scrolled);
  vi.spyOn(window, "scrollBy").mockImplementation((by) => {
    scrolled += (by as ScrollToOptions).top ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return this === document.documentElement ? page : heightOf(this);
    },
  );
  measured();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const isTrigger = this.matches('[data-slot="popover-trigger"]');
      const isFixed = trigger()?.style.position === "fixed";
      const by = isFixed ? 0 : scrolled;
      if (isTrigger) return new DOMRect(16, places.trigger - by, 80, 32);
      if (this.matches('[data-slot="popover-content"]')) {
        const shift = /- (-?[\d.]+)px\)/.exec(
          (this as HTMLElement).style.translate,
        );
        const up = Number(shift?.[1] ?? 0);
        return new DOMRect(16, places.popover - by - up, 288, heightOf(this));
      }
      return new DOMRect(0, 0, 0, 0);
    },
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** After `iphone`, which says how tall the root is, and by the one property every element has. */
function measured() {
  for (const name of ["offsetHeight", "clientHeight"] as const)
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this === document.documentElement ? 714 : heightOf(this);
    });
}
const onPhone = () => {
  phone = iphone();
  measured();
};
const trigger = () =>
  document.querySelector<HTMLElement>('[data-slot="popover-trigger"]');
const heightOf = (el: Element) =>
  el.matches('[data-slot="popover-content"]')
    ? Math.min(
        places.tall,
        Number.parseFloat((el as HTMLElement).style.maxHeight) || places.tall,
        // What Radix writes there is a variable of its own, and no number.
        Number.parseFloat((el as HTMLElement).style.getPropertyValue(ROOM)) ||
          (places.room ?? places.tall),
      )
    : 0;
const content = () => screen.getByRole("dialog");

function Rename({
  style,
  waits = false,
}: {
  style?: CSSProperties;
  waits?: boolean;
}) {
  return (
    <Popover open>
      <PopoverTrigger style={style}>Rename</PopoverTrigger>
      <PopoverContent
        onOpenAutoFocus={waits ? (event) => event.preventDefault() : undefined}
      >
        <Input aria-label="Name" />
      </PopoverContent>
    </Popover>
  );
}
const PINNED: CSSProperties = { position: "fixed", bottom: 16 };

/** Opens it, and has the keyboard come `keyboard` later. */
async function opened(ui = <Rename />, keyboard = () => phone(UP, "resize")) {
  render(ui);
  await act(() => vi.advanceTimersByTimeAsync(300));
  expect(document.activeElement).toBe(screen.getByLabelText("Name"));
  act(keyboard);
  await act(() => vi.advanceTimersByTimeAsync(500));
}
let phone: ReturnType<typeof iphone>;

describe.each([26, 27] as const)("on an iPhone with Safari %i", (version) => {
  it.each([
    ["in the page", undefined],
    ["pinned to the window", PINNED],
  ])("Safari leaves the page to it, the trigger %s", async (_, style) => {
    onPhone();
    const safari = safariFocus(version);
    render(<Rename style={style} waits />);
    await act(() => vi.advanceTimersByTimeAsync(300));
    const field = screen.getByLabelText("Name");
    safari.tap(field);
    expect(document.activeElement).toBe(field);
    expect(safari.scrolls()).toBe(false);
    field.blur();
    field.focus();
    await Promise.resolve();
    safari.settle();
    expect(safari.scrolls()).toBe(false);
  });
});

describe("over an iPhone's keyboard", () => {
  beforeEach(onPhone);

  it("the page is scrolled to it and its trigger, midway in what is left, once", async () => {
    await opened();
    // 32 of the trigger, 4 between, and 140: 176 of 383, with 103.5 over it.
    expect(window.scrollBy).toHaveBeenCalledTimes(1);
    expect(scrolled).toBe(600 - (383 - 176) / 2);
    expect(content().style.cssText).not.toMatch(/translate|max-height/);
    phone({ height: 340 }, "resize");
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(window.scrollBy).toHaveBeenCalledTimes(1);
  });

  it("that has it over the trigger as well", async () => {
    places = { trigger: 600, popover: 456, tall: 140 };
    await opened();
    expect(scrolled).toBe(456 - (383 - 176) / 2);
  });

  it("one taller than what is left has all of it under its trigger", async () => {
    places.tall = 420;
    await opened();
    expect(scrolled).toBe(600 - 8);
  });

  it.each([
    ["that shows already", { trigger: 100, popover: 136, tall: 140 }, 0],
    [
      "the reader has scrolled for by then",
      { trigger: 600, popover: 636, tall: 140 },
      40,
    ],
  ])("nothing is scrolled for one %s", async (_, stand, by) => {
    places = stand;
    await opened(<Rename />, () => {
      scrolled += by;
      phone(UP, "resize");
    });
    expect(window.scrollBy).not.toHaveBeenCalled();
  });

  it("nor for a keyboard that is up for a field of the page", async () => {
    render(
      <>
        <input aria-label="Elsewhere" />
        <Rename waits />
      </>,
    );
    screen.getByLabelText("Elsewhere").focus();
    phone(UP, "resize");
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(window.scrollBy).not.toHaveBeenCalled();
  });

  it("is scrolled to again for the next keyboard", async () => {
    await opened();
    const field = screen.getByLabelText("Name");
    field.blur();
    phone(AT_REST, "resize");
    await act(() => vi.advanceTimersByTimeAsync(1200));
    scrolled = 0;
    field.focus();
    await act(() => vi.advanceTimersByTimeAsync(300));
    phone(UP, "resize");
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(window.scrollBy).toHaveBeenCalledTimes(2);
  });

  it("one against a trigger pinned to the window comes up itself, and goes back", async () => {
    places = { trigger: 666, popover: 522, tall: 140 };
    await opened(<Rename style={PINNED} />);
    expect(window.scrollBy).not.toHaveBeenCalled();
    // From 522 to 662, up to 8 over the keys.
    expect(content().style.translate).toBe(`0px calc(0px - ${662 - 375}px)`);
    expect(content().getBoundingClientRect().bottom).toBe(375);
    expect(content().style.maxHeight).toBe("");
    screen.getByLabelText("Name").blur();
    phone(AT_REST, "resize");
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(content().style.translate).toBe("");
  });

  it("and is no taller there than what is left", async () => {
    places = { trigger: 666, popover: 62, tall: 600 };
    await opened(<Rename style={PINNED} />);
    expect(content().style.maxHeight).toBe("367px");
    const { top, bottom } = content().getBoundingClientRect();
    expect([top, bottom]).toEqual([8, 375]);
  });
});

it("on its side a phone has room for the popover alone, which comes up itself", async () => {
  onPhone();
  places = { trigger: 300, popover: 156, tall: 140 };
  await opened(<Rename />, () => phone({ height: 126 }, "resize"));
  expect(window.scrollBy).not.toHaveBeenCalled();
  expect(content().style.maxHeight).toBe("110px");
  const { top, bottom } = content().getBoundingClientRect();
  expect([top, bottom]).toEqual([8, 118]);
});

describe("beside a trigger near the window's upper edge, a phone on its side (UI-784)", () => {
  const SIDE = { height: 106 };
  const room = () => content().style.getPropertyValue(ROOM);
  const edges = () => {
    const { top, bottom } = content().getBoundingClientRect();
    return [top, bottom];
  };
  beforeEach(onPhone);

  it("it has all the room there is, not the strip over the trigger", async () => {
    places = { trigger: 55, popover: 8, tall: 82, room: 43 };
    await opened(<Rename style={PINNED} />, () => phone(SIDE, "resize"));
    expect(room()).toBe("90px");
    expect(edges()).toEqual([8, 90]);
    // By the room, not by a height that would beat the caller's own cap.
    expect(content().style.maxHeight).toBe("");
  });

  it("its field was scrolled to in the strip, and its label shows again in all that room (UI-794)", async () => {
    const sheet = document.createElement("style");
    sheet.textContent = ".orz-popover-content { overflow-y: auto }";
    document.head.append(sheet);
    places = { trigger: 55, popover: 8, tall: 110, room: 43 };
    render(<Rename style={PINNED} />);
    const field = screen.getByLabelText("Name");
    // Under its label, 33 down what is in the popover.
    field.getBoundingClientRect = () =>
      new DOMRect(29, 41 - content().scrollTop, 262, 32);
    await act(() => vi.advanceTimersByTimeAsync(300));
    const seen: number[] = [];
    let at = 0;
    Object.defineProperty(content(), "scrollTop", {
      get: () => at,
      set: (to: number) => {
        at = to;
        seen.push(to);
      },
    });
    act(() => phone(SIDE, "resize"));
    await act(() => vi.advanceTimersByTimeAsync(500));
    sheet.remove();
    // Midway in 43, which leaves 5.5 round it.
    expect(seen[0]).toBe(33 + 32 - (43 - 5.5));
    expect(edges()).toEqual([8, 98]);
    expect(at).toBe(0);
  });

  it("one taller than that is as tall as that", async () => {
    places = { trigger: 55, popover: 8, tall: 210, room: 43 };
    await opened(<Rename style={PINNED} />, () => phone(SIDE, "resize"));
    expect(edges()).toEqual([8, 98]);
  });

  it("Radix has its own say again once the keyboard has gone", async () => {
    places = { trigger: 55, popover: 8, tall: 82, room: 43 };
    render(<Rename style={PINNED} />);
    await act(() => vi.advanceTimersByTimeAsync(300));
    const was = room();
    act(() => phone(SIDE, "resize"));
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(room()).not.toBe(was);
    screen.getByLabelText("Name").blur();
    phone(AT_REST, "resize");
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(room()).toBe(was);
  });

  it("one with room for a field beside its trigger stays beside it, and scrolls", async () => {
    // Held upright, under a bar at the top of the window: 100 are left there, of 367.
    places = { trigger: 240, popover: 275, tall: 300, room: 100 };
    await opened(<Rename style={PINNED} />);
    expect(room()).not.toMatch(/px$/);
    expect(edges()).toEqual([275, 375]);
  });
});

describe("on another phone, or none", () => {
  const vv = () => {
    const now = Object.assign(new EventTarget(), {
      ...{ height: 714, offsetTop: 0, scale: 1 },
    });
    vi.stubGlobal("visualViewport", now);
    vi.stubGlobal("innerHeight", 714);
    return () => {
      now.height = 383;
      now.dispatchEvent(new Event("resize"));
    };
  };
  const pointer = (isFine: boolean) =>
    vi.stubGlobal("matchMedia", (media: string) => ({
      matches: isFine && media === POINTER_FINE,
      media,
      addEventListener: noop,
      removeEventListener: noop,
    }));

  it("Chrome on Android has the same", async () => {
    pointer(false);
    await opened(<Rename />, vv());
    expect(scrolled).toBe(600 - (383 - 176) / 2);
  });

  it("where its page ends before that, the popover comes up itself", async () => {
    pointer(false);
    page = 760;
    await opened(<Rename />, vv());
    expect(window.scrollBy).not.toHaveBeenCalled();
    expect(content().getBoundingClientRect().bottom).toBe(375);
  });

  it("a mouse's window is left alone", async () => {
    pointer(true);
    await opened(<Rename />, vv());
    expect(window.scrollBy).not.toHaveBeenCalled();
    expect(content().style.cssText).not.toMatch(/translate|max-height/);
  });
});
