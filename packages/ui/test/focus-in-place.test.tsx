import { defineQuerySchema } from "@orz/query";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryBox } from "../src/components/query-box.tsx";
import { SearchInput } from "../src/components/search-input.tsx";
import { useVisualViewportInsets } from "../src/hooks/viewport-chrome.ts";
import { holdFocusInPlace } from "../src/lib/focus-in-place.ts";
import { iphone } from "./iphone.ts";
import { safariFocus } from "./safari-focus.ts";

// Safari on an iPhone scrolls the page to the middle of what a keyboard leaves for a field that takes the
// focus, and never back. In a bar pinned to the window that moves the page behind and nothing else
// (UI-762). What the two Safaris go by is in lib/focus-in-place.ts; that they do was measured on both.

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const undo of cleanups.splice(0)) undo();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const at = (el: Element, top: number, height: number) => {
  el.getBoundingClientRect = () => new DOMRect(0, top, 390, height);
};

/** A bar of `style` with a field of `height` in it, both at `top`, on an iPhone's page 714 tall. */
function bar(style: string, top: number, { height = 40, marked = false } = {}) {
  const el = document.createElement("div");
  el.style.cssText = style;
  el.toggleAttribute("data-vv-follow", marked);
  const field = document.createElement("textarea");
  el.append(field);
  document.body.append(el);
  at(el, top, height);
  at(field, top, height);
  return { el, field };
}
const hold = () => cleanups.push(holdFocusInPlace());

const PINNED: [string, () => HTMLElement][] = [
  [
    "a bar at the foot that rides the keyboard",
    () => bar("position: sticky; bottom: 0px", 674, { marked: true }).field,
  ],
  [
    "one that rides it and has not come to the foot",
    () => bar("position: sticky; bottom: 0px", 560, { marked: true }).field,
  ],
  [
    "a box over the page that rides it",
    () => bar("position: fixed; bottom: 8px", 500, { marked: true }).field,
  ],
  ["a header at the top", () => bar("position: sticky; top: 0px", 0).field],
  ["one fixed there", () => bar("position: fixed; top: 0px", 0).field],
  [
    "a list's own bar, in a panel fixed at the top",
    () => {
      const { el } = bar("position: fixed; top: 0px", 0);
      const inner = bar("position: sticky; top: 0px", 60);
      const scroller = document.createElement("div");
      scroller.style.overflowY = "auto";
      scroller.append(inner.el);
      el.append(scroller);
      return inner.field;
    },
  ],
];
const IN_THE_PAGE: [string, () => HTMLElement][] = [
  ["a field in the page", () => bar("", 100).field],
  [
    "a sticky bar that has not come to its edge",
    () => bar("position: sticky; top: 0px", 200).field,
  ],
  [
    "one stuck to a scroller in the page",
    () => {
      const inner = bar("position: sticky; top: 0px", 0);
      const scroller = document.createElement("div");
      scroller.style.overflowY = "scroll";
      document.body.append(scroller);
      scroller.append(inner.el);
      return inner.field;
    },
  ],
  // The keys would cover them, and only Safari's scroll shows them.
  [
    "a bar at the foot that stays under the keyboard",
    () => bar("position: fixed; bottom: 0px", 674).field,
  ],
  [
    "a field in the lower half of a box over the page",
    () => bar("position: fixed; top: 200px", 420).field,
  ],
  // It is over the sheet, which rises, and does not rise itself (UI-770), as the library's own does.
  [
    "a box that an app draws over a menu's sheet",
    () => {
      const { el } = bar("", 400);
      cleanups.push(holdFocusInPlace(document, el));
      const dialog = bar("position: fixed; top: 100px", 420);
      el.append(dialog.el);
      return dialog.field;
    },
  ],
];

describe.each([26, 27] as const)("on an iPhone with Safari %i", (version) => {
  const phone = () => {
    const numbers = iphone();
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(390);
    hold();
    return { numbers, safari: safariFocus(version) };
  };

  describe.each(PINNED)("in %s", (_, place) => {
    it("the page stays where it is for a finger", () => {
      const { safari } = phone();
      const field = place();
      safari.tap(field);
      expect(document.activeElement).toBe(field);
      expect(safari.scrolls()).toBe(false);
    });

    it("and for a script", async () => {
      const { safari } = phone();
      place().focus();
      await Promise.resolve();
      safari.settle();
      expect(safari.scrolls()).toBe(false);
    });
  });

  it("stays for a finger on the field's label, which gives it the focus last of all", () => {
    const { safari } = phone();
    const { el, field } = bar("position: fixed; top: 0px", 0);
    field.id = "field";
    const label = document.createElement("label");
    label.htmlFor = "field";
    el.prepend(label);
    safari.tapLabel(label);
    expect(document.activeElement).toBe(field);
    expect(safari.scrolls()).toBe(false);
  });

  it.each(IN_THE_PAGE)("%s is scrolled to as ever", async (_, place) => {
    const { safari } = phone();
    const field = place();
    safari.tap(field);
    expect(safari.scrolls()).toBe(true);
    field.blur();
    field.focus();
    await Promise.resolve();
    expect(safari.scrolls()).toBe(true);
  });

  it("stays for a finger on a field that had the focus and no keyboard", async () => {
    const { safari } = phone();
    const { field } = bar("position: fixed; top: 0px", 0);
    field.focus();
    await Promise.resolve();
    safari.forget();
    safari.tap(field);
    expect(safari.scrolls()).toBe(false);
  });

  it("stays as the focus goes on to the next field, the keyboard up", async () => {
    const { safari } = phone();
    const one = bar("position: fixed; top: 0px", 0);
    const next = bar("position: fixed; top: 0px", 40);
    safari.tap(one.field);
    safari.showKeyboard();
    next.field.focus();
    await Promise.resolve();
    expect(safari.scrolls()).toBe(false);
    safari.tap(one.field);
    expect(safari.scrolls()).toBe(false);
  });

  it("stays for an editor that sets its selection once it has the focus", async () => {
    const { safari } = phone();
    const { el } = bar("position: fixed; top: 0px", 0);
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    el.replaceChildren(editor);
    at(editor, 0, 40);
    const take = () => {
      editor.focus({ preventScroll: true });
      document.getSelection()?.collapse(editor, 0);
    };
    for (const undo of cleanups.splice(0)) undo();
    take();
    await Promise.resolve();
    // Held by nothing, 27 is told last by the selection.
    expect(safari.scrolls()).toBe(version === 27);
    editor.blur();
    hold();
    take();
    await Promise.resolve();
    expect(safari.scrolls()).toBe(false);
  });

  it("places the caret by the finger still", () => {
    const { safari } = phone();
    const { field } = bar("position: fixed; top: 0px", 0);
    const pressed = vi.fn((event: Event) => event.defaultPrevented);
    document.addEventListener("click", pressed, { once: true });
    safari.tap(field);
    expect(pressed).toHaveReturnedWith(false);
  });

  // Nothing holds it but the component, and React focuses the field before its layout effects.
  it.each([
    ["SearchInput", <SearchInput key="" autoFocus aria-label="Search" />],
    [
      "QueryBox",
      <QueryBox
        key=""
        value=""
        onValueChange={() => {}}
        onSubmit={() => {}}
        schema={defineQuerySchema({ qualifiers: {} })}
        providers={{}}
        inputProps={{ autoFocus: true, "aria-label": "Search" }}
      />,
    ],
  ])("stays for a %s in a header, focused as it is mounted", async (_, box) => {
    iphone();
    const safari = safariFocus(version);
    await act(async () => {
      render(<header style={{ position: "fixed", top: 0 }}>{box}</header>);
    });
    expect(document.activeElement?.localName).toBe("input");
    expect(safari.scrolls()).toBe(false);
  });

  it("is held for the app's own bars by useVisualViewportInsets", () => {
    iphone();
    const safari = safariFocus(version);
    const Root = () => {
      useVisualViewportInsets();
      return null;
    };
    const { unmount } = render(<Root />);
    const { field } = bar("position: sticky; bottom: 0px", 674, {
      marked: true,
    });
    safari.tap(field);
    expect(safari.scrolls()).toBe(false);
    field.blur();
    unmount();
    safari.tap(field);
    expect(safari.scrolls()).toBe(true);
  });
});

describe("the line a finger comes to", () => {
  let numbers: ReturnType<typeof iphone>;
  /** A bar 500 tall over the keyboard, whose field scrolls: its text 900 tall, 400 of it over the top. */
  function tall(clientY: number) {
    vi.useFakeTimers();
    numbers = iphone();
    hold();
    const safari = safariFocus(27);
    const { el, field } = bar("position: sticky; bottom: 0px", 214, {
      marked: true,
      height: 500,
    });
    field.style.overflowY = "auto";
    field.style.lineHeight = "24px";
    field.scrollTop = 400;
    safari.tap(field, clientY);
    // Up by the keyboard's 331, the bar's top at -117.
    at(el, -117, 500);
    at(field, -117, 500);
    numbers({ height: 383, innerHeight: 383 }, "resize");
    vi.advanceTimersByTime(40);
    return field;
  }

  it("comes down in its field where the bar has risen over the top with it", () => {
    // 40 down in the field, it is at -77 now: a line's height over that and 8 clear of the top needs 109.
    expect(tall(254).scrollTop).toBe(400 - 109);
  });

  it("is left where it is seen", () => {
    expect(tall(500).scrollTop).toBe(400);
  });

  // Measured on 26.4 and 27.3: 80 down a long text, a finger on its fourth line, and nothing left to scroll
  // that would bring it down from over the top of the window.
  describe("in a bar taller than the keyboard leaves", () => {
    /** The bar stands on the keys or the window's foot, 16 taller than the field, which is 500 where it may be. */
    function fitted(scrollTop: number, clientY: number) {
      vi.useFakeTimers();
      numbers = iphone();
      hold();
      const safari = safariFocus(26);
      const { el, field } = bar("position: sticky; bottom: 0px", 198, {
        marked: true,
      });
      field.style.overflowY = "auto";
      field.style.lineHeight = "24px";
      let foot = 714;
      const height = () =>
        Math.min(500, parseFloat(field.style.maxHeight) || 500);
      Object.defineProperty(field, "offsetHeight", { get: height });
      el.getBoundingClientRect = () =>
        new DOMRect(0, foot - height() - 16, 390, height() + 16);
      field.getBoundingClientRect = () =>
        new DOMRect(0, foot - height() - 8, 390, height());
      field.scrollTop = scrollTop;
      const tapped = clientY - field.getBoundingClientRect().top + scrollTop;
      safari.tap(field, clientY);
      foot = 383;
      numbers({ height: 383, innerHeight: 383 }, "resize");
      vi.advanceTimersByTime(40);
      return {
        el,
        field,
        /** Where the line that was tapped stands now. */
        line: () =>
          field.getBoundingClientRect().top + tapped - field.scrollTop,
        close() {
          field.blur();
          const between = field.style.maxHeight;
          // The bar is let down in the next frame, before Safari gives the height again (UI-758).
          foot = 714;
          vi.advanceTimersByTime(20);
          const down = field.style.maxHeight;
          numbers({ height: 714, innerHeight: 714 }, "resize");
          vi.advanceTimersByTime(20);
          return [between, down];
        },
      };
    }

    it.each([
      ["near the start of the text", 80, 230],
      ["halfway down it", 500, 450],
      ["at its end", 1500, 690],
    ])("is in sight %s", (_, scrollTop, clientY) => {
      const { el, field, line } = fitted(scrollTop, clientY);
      expect(el.getBoundingClientRect().top).toBe(0);
      const { top, bottom } = field.getBoundingClientRect();
      expect(line()).toBeGreaterThanOrEqual(top + 8);
      expect(line()).toBeLessThanOrEqual(bottom - 8);
    });

    // A text field gives where the finger was, and not the line: 24px of it, wherever on it that is.
    it.each([
      ["its upper edge", 1],
      ["its middle", 12],
      ["its lower edge", 23],
    ])("shows the last line whole, tapped on %s", (_, down) => {
      // The line from 674 to 698, the field's foot at 706.
      const { field, line } = fitted(1500, 674 + down);
      const { top, bottom } = field.getBoundingClientRect();
      expect(line() - down).toBeGreaterThanOrEqual(top);
      expect(line() - down + 24).toBeLessThanOrEqual(bottom);
    });

    it.each([80, 500])(
      "scrolls nothing for a line well inside it, %i down the text",
      (scrollTop) => {
        expect(fitted(scrollTop, 420).field.scrollTop).toBe(scrollTop);
      },
    );

    it("grows again with the bar on its way down, and scrolls no more", () => {
      const { field, close } = fitted(1500, 690);
      const { maxHeight } = field.style;
      const { scrollTop } = field;
      expect(maxHeight).toBe("367px");
      // Not as the focus goes, with the bar still up on the keys.
      expect(close()).toEqual([maxHeight, ""]);
      expect(field.style.maxHeight).toBe("");
      expect(field.scrollTop).toBe(scrollTop);
      vi.advanceTimersByTime(2000);
      expect(field.scrollTop).toBe(scrollTop);
    });

    it("leaves a bar as it is that has a height of its own", () => {
      vi.useFakeTimers();
      numbers = iphone();
      hold();
      const { el, field } = bar("position: sticky; bottom: 0px", 214, {
        marked: true,
        height: 500,
      });
      field.style.overflowY = "auto";
      field.style.maxHeight = "70vh";
      Object.defineProperty(field, "offsetHeight", { value: 500 });
      field.focus();
      at(el, -117, 500);
      at(field, -117, 500);
      numbers({ height: 383, innerHeight: 383 }, "resize");
      vi.advanceTimersByTime(40);
      expect(field.style.maxHeight).toBe("70vh");
    });
  });

  // A mail being written fills the window down to the keys, its fields one under another.
  it("is a whole field, where a script comes to one lower down in its box", () => {
    vi.useFakeTimers();
    numbers = iphone();
    hold();
    const { el, field } = bar("position: fixed; top: 0px; bottom: 0px", 0, {
      marked: true,
    });
    const body = document.createElement("div");
    body.style.overflowY = "auto";
    el.append(body);
    body.append(field);
    at(body, 0, 714);
    field.getBoundingClientRect = () =>
      new DOMRect(0, 500 - body.scrollTop, 390, 40);
    field.focus();
    numbers({ height: 383, innerHeight: 383 }, "resize");
    vi.advanceTimersByTime(40);
    expect(body.scrollTop).toBe(540 - (383 - 8));
  });

  // Safari shows a field again as the phone is turned with the keyboard up, one it was to leave alone not.
  it("is brought back as the phone is turned", () => {
    vi.useFakeTimers();
    numbers = iphone();
    const width = vi.spyOn(window, "innerWidth", "get").mockReturnValue(390);
    hold();
    const { el } = bar("position: sticky; bottom: 0px", 414, { marked: true });
    const editor = document.createElement("div");
    editor.contentEditable = "true";
    const line = document.createElement("p");
    editor.append(line);
    el.replaceChildren(editor);
    editor.style.overflowY = "auto";
    editor.scrollTop = 400;
    at(editor, 83, 300);
    let top = 200;
    line.getBoundingClientRect = () =>
      new DOMRect(0, top + 400 - editor.scrollTop, 390, 20);
    document.getSelection()?.collapse(line, 0);
    editor.focus();
    numbers({ height: 383, innerHeight: 383 }, "resize");
    vi.advanceTimersByTime(3000);
    expect(editor.scrollTop).toBe(400);

    width.mockReturnValue(844);
    top = -60;
    at(editor, -140, 300);
    numbers(
      { height: 160, innerHeight: 160, clientHeight: 390, fixedHeight: 390 },
      "resize",
    );
    vi.advanceTimersByTime(20);
    expect(editor.scrollTop).toBe(400 - 68);
  });

  it("is the reader's own once they have touched the bar again", () => {
    const field = tall(254);
    field.dispatchEvent(new Event("touchstart", { bubbles: true }));
    field.scrollTop = 400;
    vi.advanceTimersByTime(500);
    expect(field.scrollTop).toBe(400);
  });
});

// A phone on its side, 126 of its window left over the keyboard: a menu that scrolls whole there, its filter
// held 5 down it over the rows, the picked one of which is in sight with the menu scrolled to 102 (UI-766).
describe("in what holds the field at its edge and scrolls the rest", () => {
  const SHEET = { top: 8, height: 118 };
  const UP = { innerHeight: 126, height: 126 };

  /** The filter's own place is `place` down the page with nothing scrolled; `edge` is where it is held. */
  function menu(version: 26 | 27, { place = 55, edge = "top: 5px" } = {}) {
    vi.useFakeTimers();
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(750);
    const numbers = iphone();
    numbers({
      ...{ innerHeight: 402, height: 402 },
      ...{ clientHeight: 402, fixedHeight: 402 },
    });
    const { el: box, field } = bar(`position: sticky; ${edge}`, 0);
    field.style.lineHeight = "24px";
    const sheet = document.createElement("div");
    sheet.style.overflowY = "auto";
    sheet.append(box);
    document.body.append(sheet);
    cleanups.push(holdFocusInPlace(document, sheet));
    at(sheet, SHEET.top, SHEET.height);
    Object.defineProperty(sheet, "clientHeight", { value: SHEET.height });
    const inset = Number.parseFloat(edge.split(":")[1] ?? "");
    const stands = () => {
      const top = place - sheet.scrollTop;
      return edge.startsWith("top")
        ? Math.max(top, SHEET.top + inset)
        : Math.min(top, SHEET.top + SHEET.height - inset - 32);
    };
    for (const el of [box, field])
      el.getBoundingClientRect = () => new DOMRect(0, stands(), 750, 32);
    const safari = safariFocus(version);
    return {
      ...{ numbers, sheet, field, safari },
      /** The keyboard, up before the finger comes. */
      up() {
        numbers(UP, "resize");
        safari.showKeyboard();
        vi.advanceTimersByTime(2000);
      },
    };
  }

  describe.each([26, 27] as const)("on Safari %i", (version) => {
    // It comes to its edge at 42.
    it.each([102, 43])(
      "nothing is scrolled for a finger on it, the keyboard up already, from %i",
      (scrollTop) => {
        const { up, sheet, field, safari } = menu(version);
        up();
        sheet.scrollTop = scrollTop;
        safari.tap(field, 29);
        vi.advanceTimersByTime(500);
        expect(sheet.scrollTop).toBe(scrollTop);
        expect(safari.scrolls()).toBe(false);
      },
    );

    it("nor as the keyboard comes, which has the menu scroll", () => {
      const { numbers, sheet, field, safari } = menu(version);
      sheet.style.overflowY = "hidden";
      safari.tap(field, 71);
      numbers(UP, "resize");
      sheet.style.overflowY = "auto";
      sheet.scrollTop = 102;
      vi.advanceTimersByTime(500);
      expect(sheet.scrollTop).toBe(102);
    });

    it("nor once it is held there after the focus came", () => {
      const { up, numbers, sheet, field, safari } = menu(version);
      up();
      safari.tap(field, 71);
      sheet.scrollTop = 102;
      numbers({}, "resize");
      vi.advanceTimersByTime(500);
      expect(sheet.scrollTop).toBe(102);
    });

    it("nor for one held at the foot", () => {
      const { up, sheet, field, safari } = menu(version, {
        place: 400,
        edge: "bottom: 5px",
      });
      up();
      sheet.scrollTop = 40;
      safari.tap(field, 105);
      vi.advanceTimersByTime(500);
      expect(sheet.scrollTop).toBe(40);
    });

    it("one that has not come to its edge is brought into sight", () => {
      const { up, sheet, field } = menu(version, { place: 200 });
      up();
      field.focus();
      vi.advanceTimersByTime(500);
      expect(sheet.scrollTop).toBe(200 + 32 - (126 - 8));
    });
  });
});

it("listens for nothing in any other browser", () => {
  const listened = vi.spyOn(document, "addEventListener");
  hold();
  render(<SearchInput autoFocus aria-label="Search" />);
  expect(listened.mock.calls.filter(([type]) => type === "focus")).toEqual([]);
});
