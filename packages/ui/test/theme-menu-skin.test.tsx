import {
  builtinThemes,
  dracula,
  type Palette,
  solarized,
  type Theme,
} from "@orz/themes";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeMenu } from "../src/components/theme-menu.tsx";
import { sel } from "../src/names/index.ts";
import {
  type ThemePref,
  ThemeProvider,
  type ThemeStore,
} from "../src/theme/index.ts";
import {
  html,
  ink,
  resetThemeEnvironment,
  store,
  stubDarkQuery,
  stubSkinSheets,
} from "./theme-helpers.ts";

resetThemeEnvironment();

const HREF = "/assets/retro.css";
const retro: Theme = {
  id: "retro",
  label: "Retro",
  light: {
    ...(solarized.light as Palette),
    skin: { name: "retro", href: HREF },
  },
  dark: { ...(solarized.dark as Palette), variants: undefined },
};
const themes = [...builtinThemes, retro];
const PLAIN: ThemePref = { ui: { theme: "github", mode: "light" } };
const RETRO: ThemePref = { ui: { theme: "retro", mode: "light" } };

let sheets: ReturnType<typeof stubSkinSheets>;
/** Where the trigger stands on the page, which a skin moves. */
let triggerTop: number;

beforeEach(() => {
  stubDarkQuery(false);
  sheets = stubSkinSheets();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  triggerTop = 40;
  const real = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function rect(this: Element) {
      return this.getAttribute("aria-haspopup") === "dialog"
        ? new DOMRect(600, triggerTop, 28, 28)
        : real.call(this);
    },
  );
});
afterEach(() => {
  sheets.restore();
  vi.useRealTimers();
});

function setup(
  pref: ThemePref,
  wrap: (menu: ReactNode) => ReactNode = (menu) => menu,
) {
  const s = store({ themes, terminalThemes: [...builtinThemes, ink] });
  s.setPref(pref);
  if (pref === RETRO) sheets.arrive(HREF);
  const view = render(
    <ThemeProvider store={s}>{wrap(<ThemeMenu />)}</ThemeProvider>,
  );
  return { s, unmount: view.unmount };
}

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));
function open(name = "Theme") {
  fireEvent.click(screen.getByRole("button", { name }));
  pass(1);
}
const list = () =>
  within(screen.getByRole("dialog", { name: /[Tt]hemes$/ })).getByRole("tree");
function row(text: string) {
  const found = within(list())
    .getAllByRole("treeitem")
    .find((el) => el.textContent === text);
  if (!found) throw new Error(`no row ${text}`);
  return found;
}
const menu = () => {
  const found = document.querySelector<HTMLElement>(
    sel("orz-filter-menu-content"),
  );
  if (!found) throw new Error("no menu");
  return found;
};
/** The look the menu is drawn in: its nearest root's. */
const look = () => menu().closest("[data-skin]")?.getAttribute("data-skin");
const page = (s: ThemeStore) => [s.getResolved()?.theme.id, html.dataset.skin];
const hover = (text: string) => fireEvent.pointerMove(row(text));

describe("ThemeMenu over a theme with a skin", () => {
  it("asks for the stylesheet as the pointer comes onto the row, and shows nothing yet", () => {
    const { s } = setup(PLAIN);
    open();
    expect(sheets.asked()).toEqual([]);
    hover("Retro");
    expect(sheets.asked()).toEqual([HREF]);
    pass(499);
    expect(page(s)).toEqual(["github", undefined]);
  });

  it("changes the page at the end of the dwell, and keeps its own shape", () => {
    const { s } = setup(PLAIN);
    open();
    expect(look()).toBe("");
    hover("Retro");
    sheets.arrive(HREF);
    pass(500);
    expect(page(s)).toEqual(["retro", "retro"]);
    expect(look()).toBe("");
  });

  it("leaves the page alone past the dwell until the stylesheet is here, and for good once the pointer has gone", () => {
    const { s } = setup(PLAIN);
    open();
    hover("Retro");
    pass(700);
    expect(page(s)).toEqual(["github", undefined]);
    act(() => sheets.arrive(HREF));
    expect(page(s)).toEqual(["retro", "retro"]);

    // Off to another theme, a settle later.
    hover("Dracula");
    pass(80);
    expect(page(s)).toEqual(["dracula", undefined]);
    // Off the list: back to the pick.
    hover("Retro");
    pass(80);
    fireEvent.pointerLeave(row("Retro"));
    pass(300);
    expect(page(s)).toEqual(["github", undefined]);
  });

  it("drops one that was still on its way when the pointer left the list", () => {
    const { s } = setup(PLAIN);
    open();
    hover("Retro");
    pass(700);
    fireEvent.pointerLeave(row("Retro"));
    pass(300);
    act(() => sheets.arrive(HREF));
    expect(page(s)).toEqual(["github", undefined]);
  });

  it("follows the keys as it does the pointer", () => {
    const { s } = setup(PLAIN);
    open();
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "retro" },
    });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Home" });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    expect(sheets.asked()).toEqual([HREF]);
    act(() => sheets.arrive(HREF));
    pass(80);
    expect(page(s)).toEqual(["retro", "retro"]);
    expect(look()).toBe("");
  });

  it("closes on a pick, and opens in the new look the next time", () => {
    const { s } = setup(PLAIN);
    open();
    hover("Retro");
    act(() => sheets.arrive(HREF));
    fireEvent.click(row("Retro"));
    expect(page(s)).toEqual(["retro", "retro"]);
    pass(500);
    expect(document.querySelector(sel("orz-filter-menu-content"))).toBeNull();
    open();
    expect(look()).toBe("retro");
  });

  it("asks for nothing on a side without one", () => {
    setup({ ui: { theme: "github", mode: "dark" } });
    open();
    hover("Retro");
    pass(500);
    expect(sheets.asked()).toEqual([]);
  });

  it("holds the skin it opened in while it shows the default look", () => {
    const { s } = setup(RETRO);
    open();
    expect(look()).toBe("retro");
    hover("Dracula");
    pass(500);
    expect(page(s)).toEqual(["dracula", undefined]);
    expect(s.getResolved()?.theme).toBe(dracula);
    expect(look()).toBe("retro");
  });
});

describe("where ThemeMenu stands while the page changes its look", () => {
  /** Where floating-ui is told the menu's trigger is. */
  const anchored = async () => {
    // It places the menu in a microtask, then writes the transform.
    fireEvent(window, new Event("resize"));
    await act(async () => {});
    return menu().parentElement?.style.transform;
  };

  it("is where its trigger was as it opened, though the skin moves the trigger", async () => {
    const { s } = setup(PLAIN);
    open();
    const at = await anchored();
    expect(at).toMatch(/translate/);
    hover("Retro");
    act(() => sheets.arrive(HREF));
    // As the page is drawn anew, before anything has asked where the trigger is.
    const stop = s.subscribe(() => {
      triggerTop = 700;
    });
    pass(500);
    stop();
    expect(page(s)[1]).toBe("retro");
    expect(await anchored()).toBe(at);
    // Control: with no skin come or gone, it follows its trigger.
    triggerTop = 40;
    hover("Dracula");
    pass(80);
    triggerTop = 300;
    fireEvent.pointerLeave(row("Dracula"));
    pass(300);
    fireEvent.pointerMove(document.body, { clientX: 5, clientY: 5 });
    expect(await anchored()).not.toBe(at);
  });
});

describe("the element ThemeMenu's surface is held in", () => {
  const holder = () =>
    menu().closest<HTMLElement>("[data-skin]") as HTMLElement;

  it("is at the end of <body> while the menu is there, and gone with it", () => {
    const { unmount } = setup(PLAIN);
    const before = document.body.childElementCount;
    open();
    const at = holder();
    expect(at.parentElement).toBe(document.body);
    // No box of its own in a body laid out as a grid or a row.
    expect(at.style.display).toBe("contents");
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    pass(500);
    expect(at.isConnected).toBe(false);
    expect(document.body.childElementCount).toBe(before);
    open();
    expect(holder().isConnected).toBe(true);
    unmount();
    expect(document.querySelectorAll("body > [data-skin]")).toHaveLength(0);
  });

  it("holds what opens from the menu too", () => {
    setup(PLAIN);
    open();
    fireEvent.keyDown(screen.getByRole("button", { name: "Mode options" }), {
      key: "Enter",
    });
    pass(1);
    expect(holder().contains(screen.getByRole("menu"))).toBe(true);
  });

  it("is in the portal of a root of its own, in that root's look", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const s = store({ themes, root, storageKey: "mine" });
    s.setPref(RETRO);
    sheets.arrive(HREF);
    const { unmount } = render(
      <ThemeProvider store={s}>
        <ThemeMenu />
      </ThemeProvider>,
      { container: root },
    );
    open();
    expect(look()).toBe("retro");
    expect(holder().parentElement).toBe(s.getPortalContainer());
    hover("GitHub");
    pass(500);
    expect(root.dataset.skin).toBe("");
    expect(look()).toBe("retro");
    unmount();
    root.remove();
  });

  it("wears the skin of the region its trigger stands in, not the page's", () => {
    setup(PLAIN, (inside) => <div data-skin="mine">{inside}</div>);
    open();
    expect(look()).toBe("mine");
  });

  it("is not there for a menu of terminal themes, which change no look", () => {
    const s = store({ themes, terminalThemes: [...builtinThemes, ink] });
    render(
      <ThemeProvider store={s}>
        <ThemeMenu slot="terminal" />
      </ThemeProvider>,
    );
    open("Terminal theme");
    expect(menu().closest("[data-skin]")).toBeNull();
  });
});
