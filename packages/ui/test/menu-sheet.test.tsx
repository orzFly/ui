import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MENU_SHEET } from "../src/components/menu-sheet/classes.ts";
import { nameOf, sheetFormAt } from "../src/components/menu-sheet/form.ts";
import {
  inHandoff,
  markHandoff,
} from "../src/components/menu-sheet/handoff.ts";
import { useMenuSheetRoom } from "../src/components/menu-sheet/room.ts";
import { MenuSheetTitleBar } from "../src/components/menu-sheet/title-bar.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";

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
    expect(wrapper.style.getPropertyValue("--menu-sheet-bottom")).toBe("0px");
    expect(wrapper.style.getPropertyValue("--menu-sheet-room")).toBe("800px");

    viewport.keyboard(300);
    expect(wrapper.style.getPropertyValue("--menu-sheet-bottom")).toBe("300px");
    expect(wrapper.style.getPropertyValue("--menu-sheet-room")).toBe("500px");

    rerender({ active: false });
    expect(wrapper.style.getPropertyValue("--menu-sheet-bottom")).toBe("");
    expect(wrapper.style.getPropertyValue("--menu-sheet-room")).toBe("");
    viewport.keyboard(200);
    expect(wrapper.style.getPropertyValue("--menu-sheet-bottom")).toBe("");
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
  it("draws the marker, the title and a close button", () => {
    const onClose = vi.fn();
    const { container } = render(
      <MenuSheetTitleBar id="t" title="Actions for T-58" onClose={onClose} />,
    );
    expect(document.getElementById("t")?.textContent).toBe("Actions for T-58");
    expect(
      container.querySelector('[data-slot="module-marker"]'),
    ).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("leads with Back in place of the marker", () => {
    const onBack = vi.fn();
    const { container } = render(
      <MenuSheetTitleBar
        id="t"
        title="Assign to"
        onBack={onBack}
        onClose={() => {}}
      />,
    );
    expect(container.querySelector('[data-slot="module-marker"]')).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe("MENU_SHEET", () => {
  it("is one plain string the docs can read the duration from", () => {
    expect(MENU_SHEET).toMatch(/(^|\s)duration-\(--duration-sheet\)(\s|$)/);
  });

  it("transitions nothing, so a menu a submenu hid shows again at once", () => {
    // Its duration alone would transition every property, visibility with
    // it, and the trigger the focus goes back to would still be hidden.
    expect(MENU_SHEET.split(" ")).toContain("transition-none");
  });
});
