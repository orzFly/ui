import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import { PortalContainerContext } from "../src/lib/portal-container.ts";
import { dropSlideClicks } from "../src/lib/slide-click.ts";
import { iphone } from "./iphone.ts";
import { closeWindows, openWindow, renderThere } from "./other-window.tsx";

// The click Safari on an iPhone sends after a finger has scrolled (UI-795). No browser here sends one, so the
// events come as they did on iOS 26.4 and 27.3: a tap is down, up, touchend and the mouse's three; a scroll is
// down, cancel, touchend, and then, now and again, the mouse's three where the finger came down.

/** What reaches the page, each as `type target`. */
let got: string[] = [];
const MOUSE = ["mousedown", "mouseup", "click"] as const;

const send = (el: Element, type: string, pointerId?: number) =>
  el.dispatchEvent(
    Object.assign(
      new Event(type, { bubbles: true, cancelable: true, composed: true }),
      pointerId === undefined ? {} : { pointerId, pointerType: "touch" },
    ),
  );
/** Safari's own mouse events count the press, `detail` 1; a key's, a script's and a screen reader's do not. */
const mouse = (el: Element, detail = 1, types: readonly string[] = MOUSE) =>
  types.map((type) =>
    el.dispatchEvent(
      new MouseEvent(type, { bubbles: true, cancelable: true, detail }),
    ),
  );
const tap = (el: Element, id = 1) => {
  send(el, "pointerdown", id);
  send(el, "pointerup", id);
  send(el, "touchend");
  mouse(el);
};
const slide = (el: Element, id = 1) => {
  send(el, "pointerdown", id);
  send(el, "pointercancel", id);
  send(el, "touchend");
};
const ALL = (name: string) => MOUSE.map((type) => `${type} ${name}`);
const wait = (ms: number) => vi.advanceTimersByTime(ms);
const named = (name: string) => screen.getByRole("button", { name });

function Page() {
  return (
    <>
      <button type="button">Save</button>
      <button type="button">Role</button>
      <input aria-label="Name" />
      <Popover>
        <PopoverTrigger>Filter</PopoverTrigger>
        <PopoverContent>Words</PopoverContent>
      </Popover>
    </>
  );
}

const note = (event: Event) => {
  const el = event.target as HTMLElement;
  got.push(`${event.type} ${el.textContent || el.getAttribute("aria-label")}`);
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance", "setTimeout", "clearTimeout"] });
  iphone();
  got = [];
});
afterEach(async () => {
  await closeWindows();
  for (const type of MOUSE) document.removeEventListener(type, note, true);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const open = () => {
  render(<Page />);
  for (const type of MOUSE) document.addEventListener(type, note, true);
};

// First, as it stays on the page once it is there.
it("leaves someone else's page alone, whose overlay is in a container of its own", () => {
  const own = document.body.appendChild(document.createElement("div"));
  const { unmount } = render(
    <PortalContainerContext value={own}>
      <Page />
    </PortalContainerContext>,
  );
  for (const type of MOUSE) document.addEventListener(type, note, true);
  slide(named("Save"));
  mouse(named("Save"));
  expect(got).toEqual(ALL("Save"));
  unmount();
  own.remove();
});

it("is not there in any other browser", () => {
  vi.unstubAllGlobals();
  const view = openWindow().defaultView as Window;
  const added = vi.spyOn(view, "addEventListener");
  dropSlideClicks(view);
  expect(added).not.toHaveBeenCalled();
});

describe("on an iPhone, in a page with an overlay in it, open or not", () => {
  beforeEach(open);

  it.each([0, 60, 450])(
    "the click after a scroll does not reach the page, %i ms later, nor does it take the focus",
    (ms) => {
      const save = named("Save");
      slide(save);
      wait(ms);
      // Prevented as well: a `mousedown` moves the focus by its default.
      expect(mouse(save)).toEqual([false, false, false]);
      expect(got).toEqual([]);
    },
  );

  it("nor after any of several, one after another", () => {
    for (let i = 0; i < 5; i++) {
      slide(named("Save"), i);
      wait(80);
      mouse(named("Save"));
      wait(200);
    }
    expect(got).toEqual([]);
  });

  it("a tap does, and each of several that come fast", () => {
    for (let i = 0; i < 4; i++) {
      tap(named("Save"), i);
      wait(70);
    }
    expect(got).toEqual([1, 2, 3, 4].flatMap(() => ALL("Save")));
  });

  it("so does one somewhere else right after a scroll", () => {
    slide(named("Save"), 1);
    wait(30);
    tap(named("Role"), 2);
    expect(got).toEqual(ALL("Role"));
  });

  it("and one of a finger that rests while another scrolls", () => {
    send(named("Role"), "pointerdown", 1);
    slide(named("Save"), 2);
    send(named("Role"), "pointerup", 1);
    send(named("Role"), "touchend");
    mouse(named("Role"));
    expect(got).toEqual(ALL("Role"));
  });

  it("one that places the caret, in the field that has the focus", () => {
    tap(screen.getByLabelText("Name"));
    expect(got).toEqual(ALL("Name"));
  });

  it("and what no finger presses: a key, a screen reader, a script", () => {
    slide(named("Save"));
    mouse(named("Role"), 0, ["click"]);
    mouse(named("Role"), 0);
    act(() => named("Role").click());
    expect(got).toEqual(["click Role", ...ALL("Role"), "click Role"]);
  });

  it("a press long after a scroll is none of its", () => {
    slide(named("Save"));
    wait(1500);
    mouse(named("Save"));
    expect(got).toEqual(ALL("Save"));
  });

  it("an app that drops them itself goes on doing so, there first or after", () => {
    const dropped = vi.fn((event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    });
    window.addEventListener("click", dropped, true);
    slide(named("Save"));
    mouse(named("Save"));
    expect(dropped).not.toHaveBeenCalled();
    tap(named("Save"));
    expect(dropped).toHaveBeenCalledTimes(1);
    expect(got).toEqual(["mousedown Save", "mouseup Save"]);
    window.removeEventListener("click", dropped, true);
  });
});

it("brings no kind of listener that WebKit restyles the page for, but those that stand there already", () => {
  const other = openWindow();
  const view = other.defaultView as Window & typeof globalThis;
  const added = vi.spyOn(view, "addEventListener");
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  renderThere(other, <Page />);
  const kinds = [...new Set(added.mock.calls.map(([type]) => type))].sort();
  expect(kinds).toEqual([
    "click",
    "mousedown",
    "mouseup",
    "pointercancel",
    "pointerdown",
    "pointerup",
    "touchcancel",
    "touchend",
  ]);
});
