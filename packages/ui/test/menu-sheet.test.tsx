import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nameOf, sheetFormAt } from "../src/components/menu-sheet/form.ts";
import {
  inHandoff,
  markHandoff,
} from "../src/components/menu-sheet/handoff.ts";
import { useMenuSheetRoom } from "../src/components/menu-sheet/room.ts";
import { MenuSheetTitleBar } from "../src/components/menu-sheet/title-bar.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { cls, sel } from "../src/names/index.ts";
import { AT_REST, DRAGGED, iphone, TYPING } from "./iphone.ts";
import { closeWindows, openWindow } from "./other-window.tsx";
import { drawn, partCascaded } from "./part-css.ts";
import { safariFocus } from "./safari-focus.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A device whose primary pointer is fine or not, at a width at least md or not. */
function stubDevice({ fine, wide }: { fine: boolean; wide: boolean }) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE ? fine : query === MD_UP ? wide : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

describe("sheetFormAt", () => {
  it("is a sheet only narrower than md with no fine pointer", () => {
    const trigger = document.createElement("button");
    stubDevice({ fine: false, wide: false });
    expect(sheetFormAt(trigger)).toBe(true);
    stubDevice({ fine: false, wide: true });
    expect(sheetFormAt(trigger)).toBe(false);
    stubDevice({ fine: true, wide: false });
    expect(sheetFormAt(trigger)).toBe(false);
    stubDevice({ fine: true, wide: true });
    expect(sheetFormAt(trigger)).toBe(false);
  });

  it("asks a data-pointer ancestor of the trigger before the primary pointer", () => {
    const { container } = render(
      <div>
        <div data-pointer="coarse">
          <button type="button">coarse</button>
        </div>
        <div data-pointer="fine">
          <button type="button">fine</button>
        </div>
      </div>,
    );
    const [coarse, fine] = container.querySelectorAll("button");
    stubDevice({ fine: true, wide: false });
    expect(sheetFormAt(coarse ?? null)).toBe(true);
    stubDevice({ fine: false, wide: false });
    expect(sheetFormAt(fine ?? null)).toBe(false);
    // Forced coarse still needs the narrow screen.
    stubDevice({ fine: true, wide: true });
    expect(sheetFormAt(coarse ?? null)).toBe(false);
  });

  it("is never a sheet without matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(sheetFormAt(document.createElement("button"))).toBe(false);
  });
});

describe("a sheet in another window (UI-466)", () => {
  afterEach(closeWindows);

  /** A trigger in another window, that window `wide` or not. */
  function triggerThere(wide: boolean) {
    const other = openWindow();
    Object.assign(other.defaultView as object, {
      matchMedia: (query: string) => ({
        matches: query === MD_UP ? wide : false,
        media: query,
      }),
    });
    const trigger = other.createElement("button");
    other.body.append(trigger);
    return trigger;
  }

  it("is one in a narrow window beside a wide one, and none in a wide one beside a narrow", () => {
    stubDevice({ fine: false, wide: true });
    expect(sheetFormAt(triggerThere(false))).toBe(true);
    stubDevice({ fine: false, wide: false });
    expect(sheetFormAt(triggerThere(true))).toBe(false);
  });

  it("still needs no fine pointer", () => {
    stubDevice({ fine: true, wide: true });
    expect(sheetFormAt(triggerThere(false))).toBe(false);
  });

  it("takes the room of the window it opens in", () => {
    stubVisualViewport(800);
    const other = openWindow();
    const target = new EventTarget();
    const vv = Object.assign(target, { height: 400, offsetTop: 0, scale: 1 });
    Object.defineProperty(other.defaultView, "visualViewport", { value: vv });
    Object.defineProperty(other.defaultView, "innerHeight", { value: 400 });
    const wrapper = other.createElement("div");
    const surface = other.createElement("div");
    wrapper.append(surface);
    other.body.append(wrapper);
    renderHook(() => useMenuSheetRoom(surface, true));
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-room")).toBe(
      "400px",
    );

    vv.height = 250;
    target.dispatchEvent(new Event("resize"));
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-bottom")).toBe(
      "150px",
    );
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-room")).toBe(
      "250px",
    );
  });
});

describe("a sheet over an iPhone's keyboard (UI-730)", () => {
  afterEach(async () => {
    vi.restoreAllMocks();
    await closeWindows();
  });

  it("stands on it in the window it opens in, and measures that window alone", () => {
    const other = openWindow();
    const phone = iphone(other.defaultView as Window & typeof globalThis);
    const wrapper = other.createElement("div");
    const surface = other.createElement("div");
    const field = other.createElement("input");
    surface.append(field);
    wrapper.append(surface);
    other.body.append(wrapper);
    const at = () => [
      wrapper.style.getPropertyValue("--orz-menu-sheet-bottom"),
      wrapper.style.getPropertyValue("--orz-menu-sheet-room"),
    ];
    const { unmount } = renderHook(() => useMenuSheetRoom(surface, true));
    expect(at()).toEqual(["0px", "714px"]);
    expect(other.querySelector("orz-viewport")).not.toBeNull();
    expect(document.querySelector("orz-viewport")).toBeNull();

    phone(DRAGGED, "scroll");
    expect(at()).toEqual(["61px", "376px"]);

    unmount();
    expect(other.querySelector("orz-viewport")).toBeNull();
  });

  it("goes back down with the page as its field lets the focus go, no event needed", () => {
    vi.useFakeTimers();
    const phone = iphone();
    const wrapper = document.createElement("div");
    const surface = document.createElement("div");
    const field = document.createElement("input");
    surface.append(field);
    wrapper.append(surface);
    document.body.append(wrapper);
    const { unmount } = renderHook(() => useMenuSheetRoom(surface, true));
    field.focus();
    phone(TYPING, "resize", "scroll");
    phone(DRAGGED, "scroll");
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-bottom")).toBe(
      "61px",
    );
    field.blur();
    phone({ ...AT_REST, height: 376, offsetTop: 277 });
    vi.advanceTimersByTime(20);
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-bottom")).toBe(
      "0px",
    );
    // When it let go is remembered for the document, by these timers' clock, which starts at 0. By the real
    // one, in a worker less than a second old, the tests after this had a keyboard still on its way out.
    field.focus();
    unmount();
    wrapper.remove();
  });
});

describe("a sheet with little room over the keyboard (UI-734)", () => {
  /** A FilterMenu's sheet as it lays itself out: a title of 42, the filter, 45 of options, the rows. */
  function filterSheet(viewport = stubVisualViewport(340)) {
    const wrapper = document.createElement("div");
    wrapper.innerHTML = `<div><input class="${cls("orz-dropdown-menu-filter-box")}" style="top: 5px"><div class="${cls("orz-filter-menu-list")}"></div></div>`;
    document.body.append(wrapper);
    const [surface, filter, list] = [
      wrapper.firstElementChild,
      wrapper.querySelector("input"),
      wrapper.querySelector(sel("orz-filter-menu-list")),
    ] as [HTMLElement, HTMLInputElement, HTMLElement];
    const at = (el: Element, top: number, height: number) => {
      el.getBoundingClientRect = () => new DOMRect(0, top, 390, height);
      el.getClientRects = () => [new DOMRect(0, top, 390, height)] as never;
    };
    at(surface, 8, 118);
    at(filter, 55, 32);
    at(list, 147, 900);
    const view = renderHook(() => useMenuSheetRoom(surface, true));
    return {
      ...{ viewport, wrapper, surface, filter },
      leave: () => {
        view.unmount();
        wrapper.remove();
      },
    };
  }

  it("scrolls whole and takes nearly all of it, while there is little", () => {
    const { viewport, wrapper, surface, leave } = filterSheet();
    const strip = () =>
      wrapper.style.getPropertyValue("--orz-menu-sheet-strip");
    expect([surface.hasAttribute("data-short"), strip()]).toEqual([false, ""]);
    viewport.keyboard(214);
    expect([surface.hasAttribute("data-short"), strip()]).toEqual([
      true,
      "8px",
    ]);
    viewport.keyboard(0);
    expect([surface.hasAttribute("data-short"), strip()]).toEqual([false, ""]);
    viewport.keyboard(214);
    leave();
    expect([surface.hasAttribute("data-short"), strip()]).toEqual([false, ""]);
  });

  it("says while it stands over a keyboard, whose gap its ground fills", () => {
    const { viewport, surface, leave } = filterSheet();
    const isOver = () => surface.hasAttribute("data-over-keyboard");
    expect(isOver()).toBe(false);
    viewport.keyboard(100);
    expect(isOver()).toBe(true);
    viewport.keyboard(0);
    expect(isOver()).toBe(false);
    viewport.keyboard(100);
    leave();
    expect(isOver()).toBe(false);
  });

  it("comes to its rows under the filter for a reader who types there, and stays put otherwise", () => {
    const { viewport, surface, filter, leave } = filterSheet();
    viewport.keyboard(214);
    expect(surface.scrollTop).toBe(0);
    viewport.keyboard(0);
    filter.focus();
    viewport.keyboard(214);
    // The rows from 147 to under the filter, held 5 down the sheet's 8 and 32 tall.
    expect(surface.scrollTop).toBe(147 - 8 - 32 - 5);
    leave();
  });

  describe("whose filter a finger comes to with the keyboard up already (UI-768)", () => {
    /** On its side, 126 left; its filter stands at 55, and is held 5 down the sheet, over rows of 32 from 97. */
    function onItsSide(isPhone = true) {
      vi.useFakeTimers();
      vi.spyOn(window, "innerWidth", "get").mockReturnValue(750);
      const phone = iphone();
      if (!isPhone) vi.stubGlobal("CSS", { supports: () => false });
      phone({
        ...{ innerHeight: 402, height: 402 },
        ...{ clientHeight: 402, fixedHeight: 402 },
      });
      const { surface, filter, leave } = filterSheet({ keyboard: () => {} });
      surface.style.overflowY = "auto";
      filter.style.position = "sticky";
      Object.defineProperty(surface, "clientHeight", { value: 118 });
      const stands = (el: Element, top: () => number, height: number) => {
        el.getBoundingClientRect = () => new DOMRect(0, top(), 750, height);
        el.getClientRects = () => [el.getBoundingClientRect()] as never;
      };
      const list = surface.querySelector(sel("orz-filter-menu-list"));
      stands(filter, () => Math.max(55 - surface.scrollTop, 13), 32);
      stands(list as Element, () => 92 - surface.scrollTop, 900);
      for (let i = 0; i < 20; i++) {
        const row = document.createElement("div");
        row.className = cls("orz-filter-menu-row");
        stands(row, () => 97 + 32 * i - surface.scrollTop, 32);
        list?.append(row);
      }
      // Past the second in which a field that was left may still have its keyboard on its way down.
      vi.advanceTimersByTime(2000);
      phone({ innerHeight: 126, height: 126 }, "resize");
      vi.advanceTimersByTime(2000);
      expect(surface.hasAttribute("data-short")).toBe(true);
      expect(surface.scrollTop).toBe(0);
      return { surface, filter, leave };
    }

    afterEach(() => vi.restoreAllMocks());

    describe.each([26, 27] as const)("on Safari %i", (version) => {
      it("comes to its rows where none was in sight, once the finger is through", () => {
        const { surface, filter, leave } = onItsSide();
        const safari = safariFocus(version);
        safari.showKeyboard();
        safari.tap(filter, 71);
        expect(surface.scrollTop).toBe(0);
        vi.advanceTimersByTime(20);
        // The rows from 92 to under the filter, held 5 down the sheet's 8 and 32 tall.
        expect(surface.scrollTop).toBe(92 - 8 - 32 - 5);
        // And stays there, with the filter kept in sight as well.
        vi.advanceTimersByTime(1500);
        expect(surface.scrollTop).toBe(92 - 8 - 32 - 5);
        expect(safari.scrolls()).toBe(false);
        leave();
      });

      it.each([30, 300])(
        "stays where the reader has it with a row in sight, at %i",
        (scrollTop) => {
          const { surface, filter, leave } = onItsSide();
          const safari = safariFocus(version);
          safari.showKeyboard();
          surface.scrollTop = scrollTop;
          const { top, height } = filter.getBoundingClientRect();
          safari.tap(filter, top + height / 2);
          vi.advanceTimersByTime(1500);
          expect(surface.scrollTop).toBe(scrollTop);
          leave();
        },
      );
    });

    it("scrolls nothing in another browser", () => {
      const { surface, filter, leave } = onItsSide(false);
      filter.focus();
      vi.advanceTimersByTime(1500);
      expect(surface.scrollTop).toBe(0);
      leave();
    });
  });

  it("is not scrolled for a submenu's sheet that stands inside it (UI-770)", () => {
    const { viewport, surface: sub, filter, wrapper, leave } = filterSheet();
    const menu = document.createElement("div");
    const outer = document.createElement("div");
    outer.append(menu);
    document.body.append(outer);
    menu.append(wrapper);
    menu.getBoundingClientRect = () => new DOMRect(0, 8, 390, 118);
    const view = renderHook(() => useMenuSheetRoom(menu, true));
    filter.focus();
    viewport.keyboard(214);
    expect(menu.hasAttribute("data-short")).toBe(true);
    expect(sub.scrollTop).toBe(147 - 8 - 32 - 5);
    expect(menu.scrollTop).toBe(0);
    view.unmount();
    leave();
    outer.remove();
  });

  it.each([26, 27] as const)(
    "has Safari %i leave the page behind it where it is, as a finger comes to its field",
    (version) => {
      iphone();
      const safari = safariFocus(version);
      const { filter, leave } = filterSheet();
      safari.tap(filter);
      expect(document.activeElement).toBe(filter);
      expect(safari.scrolls()).toBe(false);
      leave();
      safari.forget();
      // Out of the sheet it is a field like any other.
      document.body.append(filter);
      safari.tap(filter);
      expect(safari.scrolls()).toBe(true);
      filter.remove();
      vi.restoreAllMocks();
    },
  );
});

describe("nameOf", () => {
  it("takes aria-label, then aria-labelledby, then a label, then the text", () => {
    render(
      <div>
        <span id="far">Far name</span>
        <label htmlFor="field">Field label</label>
        <button id="field" type="button" aria-labelledby="far" aria-label="Own">
          Text
        </button>
        <button id="b" type="button" aria-labelledby="far">
          Text
        </button>
        <label htmlFor="c">Time zone</label>
        <button id="c" type="button">
          Berlin
        </button>
        <button id="d" type="button">
          <span>Status</span>
          <span>Open</span>
          <svg aria-hidden="true">
            <text>x</text>
          </svg>
        </button>
        <button id="e" type="button" aria-label="  " />
      </div>,
    );
    const at = (id: string) => document.getElementById(id);
    expect(nameOf(at("field"))).toBe("Own");
    expect(nameOf(at("b"))).toBe("Far name");
    expect(nameOf(at("c"))).toBe("Time zone");
    expect(nameOf(at("d"))).toBe("Status Open");
    expect(nameOf(at("e"))).toBe("");
    expect(nameOf(null)).toBe("");
  });

  it("finds no name in a trigger hidden from assistive technology", () => {
    render(
      <span id="hidden" aria-hidden="true">
        ⋯
      </span>,
    );
    expect(nameOf(document.getElementById("hidden"))).toBe("");
  });

  it("still names a trigger a modal menu has hidden the page around", () => {
    render(
      <div aria-hidden="true">
        <button id="behind" type="button">
          Actions
        </button>
      </div>,
    );
    expect(nameOf(document.getElementById("behind"))).toBe("Actions");
  });
});

/** A visual viewport that a keyboard shrinks, with its resize and scroll events. */
function stubVisualViewport(height: number) {
  const target = new EventTarget();
  const vv = Object.assign(target, { height, offsetTop: 0, scale: 1 });
  vi.stubGlobal("visualViewport", vv);
  vi.stubGlobal("innerHeight", height);
  return {
    keyboard(rise: number) {
      vv.height = height - rise;
      target.dispatchEvent(new Event("resize"));
    },
  };
}

describe("useMenuSheetRoom", () => {
  it("follows the visual viewport on the surface's wrapper while active", () => {
    const viewport = stubVisualViewport(800);
    const wrapper = document.createElement("div");
    const surface = document.createElement("div");
    wrapper.append(surface);
    const { rerender } = renderHook(
      ({ active }) => useMenuSheetRoom(surface, active),
      { initialProps: { active: true } },
    );
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-bottom")).toBe(
      "0px",
    );
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-room")).toBe(
      "800px",
    );

    viewport.keyboard(300);
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-bottom")).toBe(
      "300px",
    );
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-room")).toBe(
      "500px",
    );

    rerender({ active: false });
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-bottom")).toBe("");
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-room")).toBe("");
    viewport.keyboard(200);
    expect(wrapper.style.getPropertyValue("--orz-menu-sheet-bottom")).toBe("");
  });
});

describe("markHandoff", () => {
  it("marks the next moment as a handover, and only that", () => {
    vi.useFakeTimers();
    expect(inHandoff()).toBe(false);
    markHandoff();
    expect(inHandoff()).toBe(true);
    vi.advanceTimersByTime(499);
    expect(inHandoff()).toBe(true);
    vi.advanceTimersByTime(2);
    expect(inHandoff()).toBe(false);
  });
});

describe("MenuSheetTitleBar", () => {
  it("draws the title and a close button", () => {
    const onClose = vi.fn();
    render(
      <MenuSheetTitleBar id="t" title="Actions for T-58" onClose={onClose} />,
    );
    expect(document.getElementById("t")?.textContent).toBe("Actions for T-58");
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("leads with Back", () => {
    const onBack = vi.fn();
    render(
      <MenuSheetTitleBar
        id="t"
        title="Assign to"
        onBack={onBack}
        onClose={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("is the touch spacing tall, its title over the rows' words unless Back leads, on one line", () => {
    const { unmount } = render(
      <MenuSheetTitleBar id="t" title="Actions" onClose={() => {}} />,
    );
    const bar = () =>
      document.querySelector("[data-slot=menu-sheet-title-bar]") as Element;
    expect(partCascaded(bar(), "min-height")).toMatch(
      /^var\(--orz-spacing-touch\b/,
    );
    expect(partCascaded(bar(), "padding-left")).toBe(
      // The lip the rows stand in, and a row's own 9px.
      drawn("menu-sheet-title-bar", "pl-[14px]", "padding-left"),
    );
    // It is the sheet's first line: nothing rules it off.
    expect(partCascaded(bar(), "border-bottom-width")).toBeUndefined();
    const title = document.getElementById("t") as Element;
    expect(partCascaded(title, "white-space")).toBe("nowrap");
    expect(partCascaded(title, "text-overflow")).toBe("ellipsis");
    expect(partCascaded(title, "min-width")).toBe("0");
    unmount();
    render(
      <MenuSheetTitleBar
        id="t"
        title="Assign to"
        onBack={() => {}}
        onClose={() => {}}
      />,
    );
    // The ‹ stands where the rows' corners are.
    expect(partCascaded(bar(), "padding-left")).toBe(
      drawn("menu-sheet-title-bar", "pl-lip", "padding-left"),
    );
  });
});

// The sheet itself is the shared look DropdownMenu's, Select's and Popover's looks apply.
const MENU_SHEET = /@utility menu-sheet\s*\{\s*@apply ([^;]+);/.exec(
  readFileSync(
    join(import.meta.dirname, "../src/css/shared/menu-sheet.css"),
    "utf8",
  ),
)?.[1];

describe("the menu-sheet look", () => {
  it("is one @apply list the docs can read the duration from", () => {
    expect(MENU_SHEET).toMatch(/(^|\s)duration-\(--orz-duration-sheet\)(\s|$)/);
  });

  it("transitions nothing, so a menu a submenu hid shows again at once", () => {
    // Its duration alone would transition every property, visibility with
    // it, and the trigger the focus goes back to would still be hidden.
    expect(MENU_SHEET?.split(" ")).toContain("transition-none");
  });
});
