import {
  type AnyCustomTheme,
  builtinThemes,
  type CustomTheme,
} from "@orz/themes";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import {
  type LucideIcon,
  MonitorIcon,
  MoonIcon,
  SquareTerminalIcon,
  SunIcon,
} from "lucide-react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../src/components/button.tsx";
import {
  ThemeMenu,
  type ThemeMenuProps,
} from "../src/components/theme-menu.tsx";
import { readPart } from "../src/names/index.ts";
import {
  type ThemePref,
  ThemeProvider,
  type ThemeStore,
} from "../src/theme/index.ts";
import { buttonPx } from "./button-css.ts";
import { token } from "./control-box.ts";
import { drawnIconSize } from "./icon-size.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";
import {
  dusk,
  ink,
  paper,
  resetThemeEnvironment,
  store,
  stubDarkQuery,
  styleText,
  sunrise,
} from "./theme-helpers.ts";

resetThemeEnvironment();

afterEach(() => {
  vi.useRealTimers();
});

const creme: CustomTheme = {
  ...sunrise,
  id: "custom-creme",
  label: "Crème",
};

interface Setup extends ThemeMenuProps {
  pref?: ThemePref;
  customs?: AnyCustomTheme[];
  options?: Parameters<typeof store>[0];
  dark?: boolean;
}

function setup({
  pref,
  customs,
  options = { terminalThemes: [...builtinThemes, ink, paper] },
  dark = false,
  ...props
}: Setup = {}): ThemeStore {
  stubDarkQuery(dark);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  const themes = store(options);
  if (customs) themes.setCustomThemes(customs);
  if (pref) themes.setPref(pref);
  const view = render(
    <ThemeProvider store={themes}>
      <button type="button">outside</button>
      <ThemeMenu {...props} />
    </ThemeProvider>,
  );
  unmount = view.unmount;
  return themes;
}
let unmount = () => {};

function open(slot: "ui" | "terminal" = "ui") {
  const name = slot === "ui" ? "Theme" : "Terminal theme";
  fireEvent.click(screen.getByRole("button", { name }));
  // Radix registers its outside-pointer listener a tick after opening.
  act(() => vi.advanceTimersByTime(1));
  return screen.getByRole("combobox");
}

function list() {
  return within(
    screen.getByRole("dialog", { name: /^(Terminal )?[Tt]hemes$/ }),
  ).getByRole("tree");
}

/** The main list's rows, by visible text. */
function rows(): string[] {
  return within(list())
    .queryAllByRole("treeitem")
    .map((el) => el.textContent ?? "");
}

function groups(): string[] {
  return within(list())
    .queryAllByRole("group")
    .map((el) => el.getAttribute("aria-labelledby") ?? "")
    .map((id) => document.getElementById(id)?.textContent ?? "");
}

/** The rows of one group, by visible text. */
function groupRows(name: string): string[] {
  const group = within(list())
    .getAllByRole("group")
    .find(
      (el) =>
        document.getElementById(el.getAttribute("aria-labelledby") ?? "")
          ?.textContent === name,
    );
  if (!group) throw new Error(`no group ${name}`);
  return within(group)
    .getAllByRole("treeitem")
    .map((el) => el.textContent ?? "");
}

function highlighted() {
  const id = screen.getByRole("combobox").getAttribute("aria-activedescendant");
  return id ? document.getElementById(id)?.textContent : undefined;
}

function type(text: string) {
  fireEvent.change(screen.getByRole("combobox"), { target: { value: text } });
}

function key(k: string) {
  fireEvent.keyDown(screen.getByRole("combobox"), { key: k });
}

function row(text: string) {
  const found = within(list())
    .getAllByRole("treeitem")
    .find((el) => el.textContent === text);
  if (!found) throw new Error(`no row ${text}`);
  return found;
}

/** What the keys, or a pointer already previewing, wait before repainting. */
const settle = () => act(() => vi.advanceTimersByTime(80));
/** What a pointer waits on one place before the first preview. */
const dwell = () => act(() => vi.advanceTimersByTime(500));

/** A custom row's ✎, which is no button. */
const editOf = (el: HTMLElement) =>
  el.querySelector<HTMLElement>('[data-slot="theme-menu-edit"]');

/** A row's ☀ or ☾ mark. */
function markOf(el: HTMLElement, side: "light" | "dark") {
  const found = el.querySelector<HTMLElement>(
    `[data-slot="theme-menu-scheme-mark"][data-side="${side}"]`,
  );
  if (!found) throw new Error(`no ${side} mark`);
  return found;
}

/** A pick of a theme with no variants: no group opens with the menu. */
const PLAIN: ThemePref = { ui: { theme: "github", mode: "light" } };

const chevronOf = (el: HTMLElement) =>
  el.querySelector<HTMLElement>('[data-slot="filter-menu-submenu-trigger"]');

/** The size a plain Button of this size draws an icon at. */
function buttonIconSize(size: "icon-xs" | "icon-sm" | "icon") {
  const view = render(
    <Button size={size} aria-label="Plain">
      <SunIcon />
    </Button>,
  );
  const drawn = drawnIconSize(view.getByRole("button", { name: "Plain" }));
  view.unmount();
  return drawn;
}

describe("ThemeMenu: filtering", () => {
  it("lists the themes in store order, unfiltered", () => {
    setup({ pref: PLAIN });
    open();
    expect(rows()).toEqual(builtinThemes.map((t) => t.label));
  });

  it("matches a theme by its label or a palette's label, and marks the label", () => {
    setup();
    open();
    type("drac");
    expect(rows()).toEqual(["Dracula"]);
    expect(list().querySelector("mark")?.textContent).toBe("Drac");
    type("mocha");
    expect(rows()).toEqual(["Catppuccin · Mocha"]);
    expect(list().querySelector("mark")?.textContent).toBe("Mocha");
  });

  it("takes a keyword from three letters on, so a short query filters by label", () => {
    setup({ pref: PLAIN });
    open();
    type("d");
    expect(rows()).not.toContain("Picotera");
    type("dar");
    expect(rows()).toEqual(
      builtinThemes.filter((t) => t.dark).map((t) => t.label),
    );
  });

  it("matches Same as UI by same or follow only", () => {
    setup({ slot: "terminal" });
    open("terminal");
    type("s");
    expect(highlighted()).not.toBe("Same as UI (Tessera)");
    type("same");
    expect(highlighted()).toBe("Same as UI (Tessera)");
    type("follow");
    expect(rows()).toEqual(["Same as UI (Tessera)"]);
  });

  it("matches light and dark against the palettes a theme has", () => {
    setup({ pref: PLAIN });
    open();
    type("light");
    expect(rows()).toEqual(
      builtinThemes.filter((t) => t.light).map((t) => t.label),
    );
    expect(rows()).not.toContain("Dracula");
    type("dark");
    expect(rows()).toEqual(
      builtinThemes.filter((t) => t.dark).map((t) => t.label),
    );
  });

  it("matches custom to the Custom group", () => {
    setup({ customs: [sunrise] });
    open();
    expect(groups()).toEqual(["Custom", "Themes"]);
    type("custom");
    expect(groups()).toEqual(["Custom"]);
    expect(rows()).toEqual(["Sunrise"]);
  });

  it("keeps a base theme out of Custom when a stored custom theme had its id", () => {
    localStorage.setItem(
      "app-theme-custom",
      JSON.stringify([sunrise, { ...sunrise, id: "vs", label: "Clash" }]),
    );
    setup();
    open();
    expect(groups()).toEqual(["Custom", "Themes"]);
    expect(rows().slice(0, 2)).toEqual(["Sunrise", "Tessera"]);
  });

  it("matches terminal to the Terminal only group", () => {
    setup({ slot: "terminal" });
    open("terminal");
    type("terminal");
    expect(groups()).toEqual(["Terminal only"]);
    expect(rows()).toEqual(["Ink", "Paper"]);
  });

  it("shows a variant hit as a flat row when its theme did not match", () => {
    setup();
    open();
    type("frap");
    expect(rows()).toEqual([
      "Catppuccin › Frappé",
      "Catppuccin › Frappé (Gray)",
    ]);
    // The best hit is highlighted, so Enter takes it.
    expect(highlighted()).toBe(rows()[0]);
  });

  // Tessera's own look is Graphite, which said that nothing matched (UI-738).
  it.each(["ui", "terminal"] as const)(
    "finds a theme by its default variant's name, on its own row, in the %s menu",
    (slot) => {
      const themes = setup({ slot });
      const which = slot === "ui" ? undefined : "terminal";
      open(which);
      type("graph");
      expect(rows()[0]).toBe("Tessera · Graphite");
      expect(list().querySelector("mark")?.textContent).toBe("Graph");
      fireEvent.click(row("Tessera · Graphite"));
      expect(themes.getPref()[slot]).toEqual({
        theme: "default",
        mode: "system",
      });
    },
  );

  it("lists the variants a query finds beside the default one", () => {
    setup();
    open();
    // Graphite, and Green.
    type("gr");
    expect(rows()).toContain("Tessera · Graphite");
    expect(rows()).toContain("Tessera › Green");
  });

  it("finds no AMOLED variant, which is part of the pick", () => {
    setup();
    open();
    type("amoled");
    expect(rows()).toEqual([]);
  });

  it("folds diacritics", () => {
    setup({ customs: [creme] });
    open();
    type("creme");
    expect(rows()).toEqual(["Crème"]);
  });

  it("says when nothing matches", () => {
    setup();
    open();
    type("zzz");
    expect(rows()).toEqual([]);
    expect(screen.getByText('No themes match "zzz"')).toBeTruthy();
  });

  it("puts the highlight back on the committed row when the query clears", () => {
    setup({ pref: { ui: { theme: "nord", mode: "dark" } } });
    open();
    expect(highlighted()).toBe("Nord");
    type("sol");
    expect(highlighted()).toBe("Solarized");
    type("");
    expect(highlighted()).toBe("Nord");
  });
});

describe("ThemeMenu: groups per slot", () => {
  it("gives the terminal picker Same as UI, the themes and Terminal only", () => {
    setup({ slot: "terminal", pref: { ui: { theme: "nord", mode: "dark" } } });
    open("terminal");
    expect(rows()[0]).toBe("Same as UI (Nord)");
    expect(groups()).toEqual(["Themes", "Terminal only"]);
    expect(rows().slice(-2)).toEqual(["Ink", "Paper"]);
    expect(highlighted()).toBe("Same as UI (Nord)");
  });

  it("leaves Same as UI out of a terminal-only store", () => {
    setup({
      slot: "terminal",
      options: { themes: undefined, terminalThemes: [ink, ...builtinThemes] },
    });
    open("terminal");
    expect(rows()).not.toContain("Same as UI (Tessera)");
    expect(rows()[0]).toBe("Tessera");
  });

  it("leaves Same as UI and Terminal only out of the UI picker", () => {
    setup();
    open();
    expect(groups()).toEqual(["Themes"]);
    expect(rows()).not.toContain("Ink");
  });

  it("renders nothing for a slot the store lacks", () => {
    setup({ slot: "terminal", options: {} });
    expect(screen.queryByRole("button", { name: "Terminal theme" })).toBeNull();
    unmount();
    setup({ options: { themes: undefined, terminalThemes: [ink] } });
    expect(screen.queryByRole("button", { name: "Theme" })).toBeNull();
  });
});

describe("ThemeMenu: preview", () => {
  it("previews a row once the pointer has rested on it for 500 ms", () => {
    const themes = setup({ pref: { ui: { theme: "vs", mode: "dark" } } });
    open();
    fireEvent.pointerMove(row("Nord"));
    act(() => vi.advanceTimersByTime(499));
    expect(themes.getPreview()).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(themes.getPreview()).toEqual({
      ui: { theme: "nord", mode: "dark" },
    });
    expect(themes.getPref().ui?.theme).toBe("vs");
  });

  it("repaints nothing for a pointer passing through", () => {
    const themes = setup();
    open();
    fireEvent.pointerMove(row("Nord"));
    act(() => vi.advanceTimersByTime(300));
    fireEvent.pointerMove(row("One Dark"));
    act(() => vi.advanceTimersByTime(300));
    expect(themes.getPreview()).toBeNull();
    act(() => vi.advanceTimersByTime(200));
    expect(themes.getPreview()?.ui?.theme).toBe("one-dark");
  });

  it("once previewing, follows the pointer after 80 ms", () => {
    const themes = setup();
    open();
    fireEvent.pointerMove(row("Nord"));
    dwell();
    fireEvent.pointerMove(row("Monokai"));
    act(() => vi.advanceTimersByTime(79));
    expect(themes.getPreview()?.ui?.theme).toBe("nord");
    act(() => vi.advanceTimersByTime(1));
    expect(themes.getPreview()?.ui?.theme).toBe("monokai");
  });

  it("follows the keys after 80 ms, with no dwell", () => {
    const themes = setup({ pref: { ui: { theme: "vs", mode: "dark" } } });
    open();
    expect(themes.getPreview()).toBeNull();
    key("ArrowDown");
    act(() => vi.advanceTimersByTime(79));
    expect(themes.getPreview()).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(themes.getPreview()).toEqual({
      ui: { theme: "github", mode: "dark" },
    });
  });

  it("repaints once across a sweep", () => {
    const themes = setup();
    const preview = vi.spyOn(themes, "preview");
    open();
    for (let i = 0; i < 5; i++) {
      key("ArrowDown");
      act(() => vi.advanceTimersByTime(30));
    }
    settle();
    expect(preview).toHaveBeenCalledTimes(1);
  });

  it("reverts 300 ms after the pointer leaves, and waits its dwell again", () => {
    const themes = setup();
    open();
    fireEvent.pointerMove(row("Nord"));
    dwell();
    expect(themes.getResolved()?.theme.id).toBe("nord");
    fireEvent.pointerLeave(list(), { relatedTarget: document.body });
    act(() => vi.advanceTimersByTime(299));
    expect(themes.getResolved()?.theme.id).toBe("nord");
    act(() => vi.advanceTimersByTime(1));
    expect(themes.getPreview()).toBeNull();
    expect(themes.getResolved()?.theme.id).toBe("default");
    fireEvent.pointerMove(row("Monokai"));
    settle();
    expect(themes.getPreview()).toBeNull();
    act(() => vi.advanceTimersByTime(420));
    expect(themes.getPreview()?.ui?.theme).toBe("monokai");
  });

  it("keeps previewing for a pointer back within 300 ms", () => {
    const themes = setup();
    open();
    fireEvent.pointerMove(row("Nord"));
    dwell();
    fireEvent.pointerLeave(list(), { relatedTarget: document.body });
    act(() => vi.advanceTimersByTime(200));
    fireEvent.pointerMove(row("Monokai"));
    settle();
    expect(themes.getPreview()?.ui?.theme).toBe("monokai");
    act(() => vi.advanceTimersByTime(300));
    expect(themes.getPreview()?.ui?.theme).toBe("monokai");
  });

  it("reverts at once on Escape, and focuses the trigger", () => {
    const themes = setup();
    open();
    fireEvent.pointerMove(row("Nord"));
    dwell();
    key("Escape");
    expect(themes.getPreview()).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("reverts at once on a click outside", () => {
    const themes = setup();
    open();
    fireEvent.pointerMove(row("Monokai"));
    dwell();
    const outside = screen.getByRole("button", { name: "outside" });
    // Radix waits for the click that follows a primary-button pointerdown.
    fireEvent.pointerDown(outside);
    fireEvent.click(outside);
    expect(themes.getPreview()).toBeNull();
    expect(themes.getResolved()?.theme.id).toBe("default");
  });

  it("pins a variant's preview to a palette that has it under system", () => {
    const themes = setup({
      pref: { ui: { theme: "catppuccin", mode: "system" } },
    });
    open();
    expect(highlighted()).toBe("Mocha");
    key("ArrowDown");
    expect(highlighted()).toBe("Frappé");
    settle();
    expect(themes.getPreview()).toEqual({
      ui: { theme: "catppuccin", mode: "dark", variant: "frappe" },
    });
    expect(themes.getResolved()).toMatchObject({
      colorScheme: "dark",
      variant: "frappe",
    });
  });

  it("does not pin by night", () => {
    const themes = setup({
      dark: true,
      pref: { ui: { theme: "catppuccin", mode: "system" } },
    });
    open();
    key("ArrowDown");
    settle();
    expect(themes.getPreview()?.ui?.mode).toBe("system");
  });

  it("leaves the UI alone from the terminal picker", () => {
    const themes = setup({ slot: "terminal" });
    const resolved = themes.getResolved();
    open("terminal");
    fireEvent.pointerMove(row("Ink"));
    dwell();
    expect(themes.getPreview()).toEqual({
      terminal: { theme: "ink", mode: "system" },
    });
    expect(themes.getTerminal().theme).toBe(ink);
    expect(themes.getResolved()).toBe(resolved);
  });

  it("carries a following terminal along with a UI preview", () => {
    const themes = setup();
    open();
    fireEvent.pointerMove(row("Nord"));
    dwell();
    expect(themes.getTerminal()).toMatchObject({
      following: true,
      theme: { id: "nord" },
    });
  });

  it("previews Same as UI as following", () => {
    const themes = setup({
      slot: "terminal",
      pref: {
        ui: { theme: "vs", mode: "light" },
        terminal: { theme: "ink", mode: "dark" },
      },
    });
    open("terminal");
    fireEvent.pointerMove(row("Same as UI (Visual Studio)"));
    dwell();
    expect(themes.getPreview()).toEqual({ terminal: "follow" });
    expect(themes.getTerminal().following).toBe(true);
  });

  it("restores the committed style when unmounted mid-preview", () => {
    const themes = setup();
    const committed = styleText();
    open();
    fireEvent.pointerMove(row("Monokai"));
    dwell();
    expect(styleText()).not.toBe(committed);
    unmount();
    expect(themes.getPreview()).toBeNull();
    expect(styleText()).toBe(committed);
  });
});

describe("ThemeMenu: what a pick commits", () => {
  it("keeps the mode and AMOLED as stored for a theme row, with no variant", () => {
    const themes = setup({
      pref: {
        ui: {
          theme: "catppuccin",
          mode: "light",
          variant: "frappe",
          amoled: true,
        },
      },
    });
    open();
    fireEvent.click(row("Solarized"));
    expect(themes.getPref().ui).toEqual({
      theme: "solarized",
      mode: "light",
      amoled: true,
    });
    expect(themes.getPreview()).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  // Trying a theme with one side turned Auto into that side for good (UI-738).
  it("keeps Auto through a theme with one side, which shows that side", () => {
    const themes = setup({ pref: { ui: { theme: "vs", mode: "system" } } });
    const pressed = () =>
      within(screen.getByRole("group", { name: "Mode" }))
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-pressed") === "true")
        .map((b) => b.textContent);
    open();
    fireEvent.click(row("Dracula"));
    expect(themes.getPref().ui).toEqual({ theme: "dracula", mode: "system" });
    // The trigger and the mode row say what shows.
    expect(document.querySelector("button .lucide-moon")).not.toBeNull();
    open();
    expect(pressed()).toEqual(["Dark"]);
    fireEvent.click(row("Solarized"));
    expect(themes.getPref().ui).toEqual({ theme: "solarized", mode: "system" });
    open();
    expect(pressed()).toEqual(["Auto"]);
  });

  it("keeps the terminal's mode through a theme with one side too", () => {
    const themes = setup({
      slot: "terminal",
      pref: {
        ui: { theme: "vs", mode: "light" },
        terminal: { theme: "solarized", mode: "system" },
      },
    });
    open("terminal");
    fireEvent.click(row("Paper"));
    expect(themes.getTerminal().colorScheme).toBe("light");
    open("terminal");
    fireEvent.click(row("Solarized"));
    expect(themes.getPref().terminal).toEqual({
      theme: "solarized",
      mode: "system",
    });
  });

  it("keeps system for a variant one palette has, by Enter", () => {
    const themes = setup({
      pref: { ui: { theme: "catppuccin", mode: "system" } },
    });
    open();
    key("ArrowDown");
    key("Enter");
    expect(themes.getPref().ui).toEqual({
      theme: "catppuccin",
      mode: "system",
      variant: "frappe",
    });
  });

  it("moves a pinned mode to the variant's palette", () => {
    const themes = setup({
      pref: { ui: { theme: "catppuccin", mode: "light" } },
    });
    open();
    type("frap");
    fireEvent.click(row("Catppuccin › Frappé"));
    expect(themes.getPref().ui).toEqual({
      theme: "catppuccin",
      mode: "dark",
      variant: "frappe",
    });
  });

  it("drops the variant for the default one", () => {
    const themes = setup({
      pref: { ui: { theme: "catppuccin", mode: "dark", variant: "frappe" } },
    });
    open();
    expect(highlighted()).toBe("Frappé");
    key("ArrowUp");
    expect(highlighted()).toBe("Mocha");
    key("Enter");
    expect(themes.getPref().ui).toEqual({ theme: "catppuccin", mode: "dark" });
  });

  it("clears the terminal pick with Same as UI", () => {
    const themes = setup({
      slot: "terminal",
      pref: {
        ui: { theme: "vs", mode: "light" },
        terminal: { theme: "ink", mode: "dark" },
      },
    });
    open("terminal");
    fireEvent.click(row("Same as UI (Visual Studio)"));
    expect(themes.getPref()).toEqual({ ui: { theme: "vs", mode: "light" } });
  });

  it("starts a first terminal pick from the UI's mode", () => {
    const themes = setup({
      slot: "terminal",
      pref: { ui: { theme: "vs", mode: "light" } },
    });
    open("terminal");
    fireEvent.click(row("Solarized"));
    expect(themes.getPref()).toEqual({
      ui: { theme: "vs", mode: "light" },
      terminal: { theme: "solarized", mode: "light" },
    });
  });
});

describe("ThemeMenu: mode switch", () => {
  const mode = (name: string) =>
    within(screen.getByRole("group", { name: "Mode" })).getByRole("button", {
      name,
    });

  it("disables the segments a one-palette theme cannot use, saying why", () => {
    setup({ pref: { ui: { theme: "dracula", mode: "dark" } } });
    open();
    expect(mode("Auto")).toHaveProperty("disabled", true);
    expect(mode("Light")).toHaveProperty("disabled", true);
    expect(mode("Dark")).toHaveProperty("disabled", false);
    expect(mode("Mode options")).toHaveProperty("disabled", false);
    expect(mode("Light").title).toBe("Dracula has no light palette");
    expect(mode("Dark").getAttribute("aria-pressed")).toBe("true");
  });

  it("disables Auto, Dark and the ▾ for a theme with no dark side", () => {
    setup({
      slot: "terminal",
      pref: {
        ui: { theme: "vs", mode: "light" },
        terminal: { theme: "paper", mode: "light" },
      },
    });
    open("terminal");
    for (const name of ["Auto", "Dark", "Mode options"]) {
      expect(mode(name)).toHaveProperty("disabled", true);
    }
    expect(mode("Light")).toHaveProperty("disabled", false);
    expect(mode("Mode options").title).toBe("Paper has no dark palette");
  });

  it("disables all three and the ▾ while the terminal follows", () => {
    setup({ slot: "terminal" });
    open("terminal");
    for (const name of ["Auto", "Light", "Dark", "Mode options"]) {
      expect(mode(name)).toHaveProperty("disabled", true);
      expect(mode(name).title).toBe("Follows the UI theme");
    }
  });

  it("commits at once and leaves no preview pending", () => {
    const themes = setup({ pref: { ui: { theme: "vs", mode: "light" } } });
    const preview = vi.spyOn(themes, "preview");
    open();
    key("ArrowDown");
    fireEvent.click(mode("Dark"));
    expect(themes.getPref().ui).toEqual({ theme: "vs", mode: "dark" });
    expect(highlighted()).toBe("Visual Studio");
    settle();
    expect(preview).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox")).toBeTruthy();
  });

  it("sets the terminal's own mode", () => {
    const themes = setup({
      slot: "terminal",
      pref: {
        ui: { theme: "vs", mode: "light" },
        terminal: { theme: "solarized", mode: "dark" },
      },
    });
    open("terminal");
    fireEvent.click(mode("Light"));
    expect(themes.getPref().terminal).toEqual({
      theme: "solarized",
      mode: "light",
    });
    expect(themes.getPref().ui).toEqual({ theme: "vs", mode: "light" });
  });
});

describe("ThemeMenu: Use AMOLED", () => {
  const group = () => screen.getByRole("group", { name: "Mode" });
  const segment = (name: string) =>
    within(group()).getByRole("button", { name });

  /** Opens the ▾ as Enter does; the open menu hides the rest from a reader. */
  function openOptions() {
    const options = segment("Mode options");
    fireEvent.keyDown(options, { key: "Enter" });
    return screen.getByRole("menuitemcheckbox", { name: "Use AMOLED" });
  }

  it("waits behind the ▾ at the end of the mode row, unchecked", () => {
    setup();
    open();
    const options = segment("Mode options");
    expect(group().lastElementChild).toBe(options);
    expect(options.getAttribute("aria-haspopup")).toBe("menu");
    expect(openOptions().getAttribute("aria-checked")).toBe("false");
  });

  it("commits at once, turning Dark into AMOLED, and leaves no preview pending", () => {
    const themes = setup({ pref: { ui: { theme: "vs", mode: "light" } } });
    const preview = vi.spyOn(themes, "preview");
    open();
    expect(segment("Dark").querySelector("svg")?.getAttribute("fill")).toBe(
      "none",
    );
    key("ArrowDown");
    fireEvent.click(openOptions());
    expect(themes.getPref().ui).toEqual({
      theme: "vs",
      mode: "light",
      amoled: true,
    });
    expect(screen.queryByRole("menuitemcheckbox")).toBeNull();
    expect(segment("AMOLED").getAttribute("aria-pressed")).toBe("false");
    expect(segment("AMOLED").querySelector("svg")?.getAttribute("fill")).toBe(
      "currentColor",
    );
    expect(highlighted()).toBe("Visual Studio");
    settle();
    expect(preview).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox")).toBeTruthy();

    const off = openOptions();
    expect(off.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(off);
    expect(themes.getPref().ui).toEqual({ theme: "vs", mode: "light" });
    expect(segment("Dark")).toBeTruthy();
  });

  it("shows AMOLED wherever the pick shows dark", () => {
    const themes = setup({
      dark: true,
      pref: { ui: { theme: "github", mode: "system" } },
    });
    open();
    fireEvent.click(openOptions());
    expect(themes.getResolved()?.amoled).toBe(true);
    expect(styleText()).toContain("--orz-background: oklch(0 0 0);");
  });

  it("sets the terminal's own AMOLED", () => {
    const themes = setup({
      slot: "terminal",
      pref: {
        ui: { theme: "vs", mode: "light" },
        terminal: { theme: "solarized", mode: "dark" },
      },
    });
    open("terminal");
    fireEvent.click(openOptions());
    expect(themes.getPref()).toEqual({
      ui: { theme: "vs", mode: "light" },
      terminal: { theme: "solarized", mode: "dark", amoled: true },
    });
    expect(themes.getTerminal().tokens["terminal-background"]).toBe("#000000");
  });
});

describe("ThemeMenu: marks", () => {
  it("marks each side a row has, faded where it has none, with no words", () => {
    setup();
    open();
    const faded = drawn("theme-menu-scheme-mark", "opacity-25", "opacity");
    for (const side of ["light", "dark"] as const) {
      const mark = markOf(row("GitHub"), side);
      expect(mark.hasAttribute("data-missing"), side).toBe(false);
      expect(partCascaded(mark, "opacity"), side).toBeUndefined();
    }
    const missing = markOf(row("Dracula"), "light");
    expect(missing.getAttribute("data-missing")).toBe("");
    expect(partCascaded(missing, "opacity")).toBe(faded);
    expect(markOf(row("Dracula"), "dark").getAttribute("aria-hidden")).toBe(
      "true",
    );
    fireEvent.click(chevronOf(row("Catppuccin")) as HTMLElement);
    const frappe = row("Frappé");
    expect(partCascaded(markOf(frappe, "light"), "opacity")).toBe(faded);
    expect(partCascaded(markOf(frappe, "dark"), "opacity")).toBeUndefined();
    expect(document.body.textContent).not.toMatch(/only\)/);
  });

  it("fills the moon under Use AMOLED", () => {
    setup({ pref: { ui: { theme: "github", mode: "light", amoled: true } } });
    open();
    const moon = markOf(row("Nord"), "dark").querySelector("svg");
    expect(moon?.getAttribute("fill")).toBe("currentColor");
    expect(
      markOf(row("Nord"), "light").querySelector("svg")?.getAttribute("fill"),
    ).toBe("none");
    expect(markOf(row("Nord"), "dark").title).toBe("AMOLED");
  });

  // Any svg in a mark, sized by a rule that weighs a class and a type: a row sizes the icons
  // it holds at 16px by a rule of one class in the same layer, and a tie would be left to the
  // stylesheets' order (drawnIconSize throws on one).
  it("draws its marks' icons at 12px, over the 16px of a row's own icons", () => {
    setup({ onCustomize: () => {} });
    open();
    expect(drawnIconSize(markOf(row("GitHub"), "light"))).toBe("size-3");
    expect(drawnIconSize(markOf(row("Dracula"), "light"))).toBe("size-3");
    const palette = row("Custom themes…").querySelector(
      '[data-slot="theme-menu-customize-icon"]',
    ) as Element;
    expect(drawnIconSize(palette)).toBe("size-4");
  });

  it("previews the side a mark stands for, on the same dwell", () => {
    const themes = setup({ pref: { ui: { theme: "vs", mode: "system" } } });
    open();
    const solarized = row("Solarized");
    fireEvent.pointerEnter(markOf(solarized, "dark"));
    fireEvent.pointerMove(markOf(solarized, "dark"));
    act(() => vi.advanceTimersByTime(499));
    expect(themes.getPreview()).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(themes.getPreview()).toEqual({
      ui: { theme: "solarized", mode: "dark" },
    });
    // From one mark to the other, and back onto the row, inside the list.
    const sun = markOf(solarized, "light");
    const moon = markOf(solarized, "dark");
    fireEvent.pointerLeave(moon, { relatedTarget: sun });
    fireEvent.pointerEnter(sun, { relatedTarget: moon });
    settle();
    expect(themes.getPreview()).toEqual({
      ui: { theme: "solarized", mode: "light" },
    });
    fireEvent.pointerLeave(sun, { relatedTarget: solarized });
    settle();
    expect(themes.getPreview()).toEqual({
      ui: { theme: "solarized", mode: "system" },
    });
  });

  it("previews the moon's side in AMOLED under Use AMOLED", () => {
    const themes = setup({
      pref: { ui: { theme: "vs", mode: "light", amoled: true } },
    });
    open();
    fireEvent.pointerEnter(markOf(row("Nord"), "dark"));
    fireEvent.pointerMove(row("Nord"));
    dwell();
    expect(themes.getPreview()).toEqual({
      ui: { theme: "nord", mode: "dark", amoled: true },
    });
    expect(themes.getResolved()?.amoled).toBe(true);
  });

  it("picks the row from a mark, keeping the mode", () => {
    const themes = setup({ pref: { ui: { theme: "vs", mode: "light" } } });
    open();
    fireEvent.click(markOf(row("Solarized"), "dark"));
    expect(themes.getPref().ui).toEqual({ theme: "solarized", mode: "light" });
  });
});

describe("ThemeMenu: variants", () => {
  /** The rows from `theme`'s to the next theme's, its variants between. */
  function around(theme: string, next: string) {
    const all = rows();
    return all.slice(all.indexOf(theme), all.indexOf(next) + 1);
  }

  it("opens the picked theme's variants with the menu, under it, every other theme's closed", () => {
    setup({
      pref: { ui: { theme: "catppuccin", mode: "dark", variant: "frappe" } },
    });
    open();
    const variants = around("Catppuccin", "Gruvbox").slice(1, -1);
    expect(variants[0]).toBe("Mocha");
    expect(variants).toContain("Frappé");
    expect(variants).not.toContain("AMOLED");
    expect(rows()).not.toContain("Graphite");
    // By the state, which Testing Library refuses on a role without it.
    const expanded = (open: boolean) =>
      within(list()).getAllByRole("treeitem", { expanded: open });
    expect(expanded(true)).toHaveLength(1);
    expect(expanded(true)[0]).toBe(row("Catppuccin"));
    expect(expanded(false)).toContain(row("Tessera"));
    // The check is the variant's while the variant shows, the theme's once
    // its variants are closed.
    expect(highlighted()).toBe("Frappé");
    expect(row("Frappé").hasAttribute("data-selected")).toBe(true);
    expect(row("Catppuccin").hasAttribute("data-selected")).toBe(false);
    key("ArrowLeft");
    key("ArrowLeft");
    expect(rows()).not.toContain("Frappé");
    expect(row("Catppuccin").hasAttribute("data-selected")).toBe(true);
  });

  it("opens and closes a theme's variants in place from its ▾ only, without picking it", () => {
    const themes = setup({ pref: PLAIN });
    open();
    fireEvent.pointerMove(row("Catppuccin"));
    dwell();
    expect(rows()).not.toContain("Mocha");
    fireEvent.click(chevronOf(row("Catppuccin")) as HTMLElement);
    expect(around("Catppuccin", "Gruvbox")).toContain("Mocha");
    expect(screen.getAllByRole("tree")).toHaveLength(1);
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(themes.getPref().ui).toEqual(PLAIN.ui);
    fireEvent.click(chevronOf(row("Catppuccin")) as HTMLElement);
    expect(rows()).not.toContain("Mocha");
  });

  it("opens and closes them with → on the theme, and goes back to it with ←", () => {
    setup({ pref: PLAIN });
    open();
    type("catp");
    expect(highlighted()).toBe("Catppuccin");
    key("ArrowRight");
    expect(rows()[1]).toBe("Mocha");
    expect(highlighted()).toBe("Catppuccin");
    key("ArrowDown");
    expect(highlighted()).toBe("Mocha");
    // At the query's end ← moves the caret; at its start, the highlight.
    key("ArrowLeft");
    expect(highlighted()).toBe("Mocha");
    (screen.getByRole("combobox") as HTMLInputElement).setSelectionRange(0, 0);
    key("ArrowLeft");
    expect(highlighted()).toBe("Catppuccin");
    expect(rows()[1]).toBe("Mocha");
  });

  it("previews a variant under the pointer, and picks it with a click", () => {
    const themes = setup({ pref: PLAIN });
    open();
    fireEvent.click(chevronOf(row("Catppuccin")) as HTMLElement);
    fireEvent.pointerMove(row("Macchiato"));
    dwell();
    expect(themes.getPreview()?.ui).toMatchObject({
      theme: "catppuccin",
      variant: "macchiato",
    });
    fireEvent.click(row("Macchiato"));
    expect(themes.getPref().ui).toMatchObject({
      theme: "catppuccin",
      variant: "macchiato",
    });
  });

  it("gives no chevron to a theme whose only other variant is AMOLED", () => {
    setup();
    open();
    expect(chevronOf(row("GitHub"))).toBeNull();
    expect(row("GitHub").hasAttribute("aria-expanded")).toBe(false);
    expect(chevronOf(row("Tessera"))).not.toBeNull();
  });
});

describe("ThemeMenu: trigger", () => {
  it("is drawn by a server, which has no media query to ask", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(renderToString(<ThemeMenu />)).toContain("<button");
    vi.unstubAllGlobals();
  });

  const custom = vi.fn(
    ({ Icon, label }: { Icon: LucideIcon; label: string }) => (
      <button type="button" aria-label={label} data-custom="">
        <Icon />
      </button>
    ),
  );
  const lastInfo = () => custom.mock.lastCall?.[0];

  afterEach(() => custom.mockClear());

  it("renders the given trigger in place of the button, and opens the menu", () => {
    setup({ trigger: custom });
    const button = screen.getByRole("button", { name: "Theme" });
    expect(button.hasAttribute("data-custom")).toBe(true);
    expect(button.hasAttribute("title")).toBe(false);
    open();
    expect(list()).toBeTruthy();
  });

  it.each([
    ["system", MonitorIcon],
    ["light", SunIcon],
    ["dark", MoonIcon],
  ] as const)("hands it the %s mode's icon", (mode, Icon) => {
    setup({ trigger: custom, pref: { ui: { theme: "github", mode } } });
    expect(lastInfo()).toEqual({ Icon, label: "Theme" });
  });

  it("hands it a filled moon for dark in AMOLED", () => {
    setup({
      trigger: custom,
      pref: { ui: { theme: "github", mode: "dark", amoled: true } },
    });
    const Icon = lastInfo()?.Icon as LucideIcon;
    expect(Icon).not.toBe(MoonIcon);
    const view = render(<Icon data-testid="moon" className="size-3.5" />);
    const moon = view.getByTestId("moon");
    expect(moon.getAttribute("fill")).toBe("currentColor");
    // A trigger's own class still reaches it, as the README sizes it.
    expect(moon.getAttribute("class")?.split(/\s+/)).toContain("size-3.5");
  });

  it("hands the terminal slot its own icon and name", () => {
    setup({ trigger: custom, slot: "terminal" });
    expect(lastInfo()).toEqual({
      Icon: SquareTerminalIcon,
      label: "Terminal theme",
    });
    open("terminal");
    expect(list()).toBeTruthy();
  });

  it("keeps the ghost button without one", () => {
    setup();
    const button = screen.getByRole("button", { name: "Theme" });
    expect(button.getAttribute("title")).toBe("Theme");
    expect(readPart(button, "button")?.variant).toBe("ghost");
  });

  it("draws the ghost button's icon as any button of its size does", () => {
    setup();
    const button = screen.getByRole("button", { name: "Theme" });
    expect(drawnIconSize(button)).toBe(buttonIconSize("icon"));
  });
});

describe("ThemeMenu: onCustomize", () => {
  it("has no Custom themes… row and no edit marks without it", () => {
    setup({ customs: [sunrise] });
    open();
    expect(rows()).not.toContain("Custom themes…");
    expect(editOf(row("Sunrise"))).toBeNull();
  });

  it("opens the editor from the last row, and from a custom row's edit mark", () => {
    const onCustomize = vi.fn();
    const themes = setup({ customs: [sunrise], onCustomize });
    open();
    expect(rows().at(-1)).toBe("Custom themes…");
    key("End");
    expect(highlighted()).toBe("Custom themes…");
    key("Enter");
    expect(onCustomize).toHaveBeenLastCalledWith(undefined, "ui");

    open();
    const edit = editOf(row("Sunrise")) as HTMLElement;
    // No button inside the option, whose children are presentational.
    expect(edit.tagName).toBe("SPAN");
    expect(edit.getAttribute("aria-hidden")).toBe("true");
    expect(within(row("Sunrise")).queryByRole("button")).toBeNull();
    // A button's look, so it takes the xs control size and a touch hit area.
    expect(readPart(edit, "button")?.size).toBe("icon-xs");
    for (const side of ["width", "height"])
      expect(buttonPx(edit, side), side).toBe(token("spacing-control-xs"));
    // Hidden only where a pointer can hover onto the row to bring it up: the highlight rests
    // on the committed theme, not on this row.
    expect(highlighted()).not.toBe("Sunrise");
    expect(partCascaded(edit, "visibility")).toBe("hidden");
    expect(partCascaded(edit, "visibility", { touch: true })).toBeUndefined();
    // With no size of its own: the row's sizing leaves the button's alone.
    expect(edit.querySelector("svg")?.getAttribute("class")).not.toMatch(
      /size-/,
    );
    expect(drawnIconSize(edit)).toBe(buttonIconSize("icon-xs"));
    fireEvent.click(edit);
    expect(onCustomize).toHaveBeenLastCalledWith("custom-sunrise", "ui");
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(themes.getPreview()).toBeNull();
    expect(themes.getPref().ui?.theme).toBe("default");
  });

  // The probe puts no state on an ancestor, so the ✎ on a highlighted row is read here.
  it("brings the ✎ up on the row the pointer moves onto, and only there", () => {
    setup({ customs: [sunrise, creme], onCustomize: () => {} });
    open();
    const lit = editOf(row("Crème")) as HTMLElement;
    const other = editOf(row("Sunrise")) as HTMLElement;
    expect(partCascaded(lit, "visibility")).toBe("hidden");
    fireEvent.pointerMove(row("Crème"));
    expect(highlighted()).toBe("Crème");
    expect(partCascaded(lit, "visibility")).toBe("visible");
    expect(partCascaded(other, "visibility")).toBe("hidden");
    // With nothing to hover, on every custom row.
    expect(partCascaded(other, "visibility", { touch: true })).toBeUndefined();
  });

  it("draws the ✎ muted, the foreground's under the pointer, no taller than its row", () => {
    setup({ customs: [sunrise], onCustomize: () => {} });
    open();
    const edit = editOf(row("Sunrise")) as HTMLElement;
    expect(partCascaded(edit, "color")).toBe(
      drawn("button", "text-muted-foreground", "color"),
    );
    // Written again over the ghost button's own, which the muted colour beats in every state.
    expect(partCascaded(edit, "color", { hover: true })).toBe(
      drawn("button", "text-foreground", "color"),
    );
    for (const side of ["margin-top", "margin-bottom"])
      expect(partCascaded(edit, side), side).toBe(
        drawn("button", "-my-1", side),
      );
    // Not the button's `transition-all`, which would fade its visibility too and keep it on a
    // row the highlight has left.
    expect(partCascaded(edit, "transition-property")).toBe(
      drawn(
        "button",
        "transition-[color,background-color,box-shadow]",
        "transition-property",
      ),
    );
  });

  it("offers the row in the terminal picker too, passing its slot", () => {
    const onCustomize = vi.fn();
    setup({ slot: "terminal", customs: [sunrise, dusk], onCustomize });
    open("terminal");
    expect(rows().at(-1)).toBe("Custom themes…");
    key("End");
    key("Enter");
    expect(onCustomize).toHaveBeenLastCalledWith(undefined, "terminal");

    open("terminal");
    fireEvent.click(editOf(row("Dusk")) as HTMLElement);
    expect(onCustomize).toHaveBeenLastCalledWith("custom-dusk", "terminal");
  });

  it("still takes a callback of one argument", () => {
    const onCustomize = (_id?: string) => {};
    setup({ onCustomize });
    open();
    expect(rows().at(-1)).toBe("Custom themes…");
  });

  it("lists a terminal custom theme in the terminal menu's Custom group only", () => {
    setup({ customs: [sunrise, dusk], onCustomize: () => {} });
    open();
    expect(groupRows("Custom")).toEqual(["Sunrise"]);
    key("Escape");
    unmount();

    setup({ slot: "terminal", customs: [sunrise, dusk] });
    open("terminal");
    expect(groupRows("Custom")).toEqual(["Sunrise", "Dusk"]);
  });
});

// What the theme menu draws on the parts it is built from, attached in orz.context, read from
// its CSS (part-css.ts) and held to the classes it was written in.
describe("ThemeMenu: its look on the menu's parts", () => {
  it("sets the modes in from the menu's sides and the filter box as the rows are, three equal and the ▾ as narrow as its chevron", () => {
    setup();
    open();
    const run = screen.getByRole("group", { name: "Mode" });
    // Over the run's own columns for a menu's key, which its look writes for any run.
    expect(partCascaded(run, "grid-template-columns")).toBe(
      drawn(
        "segmented-control",
        "grid-cols-[1fr_1fr_1fr_auto]",
        "grid-template-columns",
      ),
    );
    for (const [side, from] of [
      ["margin-left", "mx-lip"],
      ["margin-right", "mx-lip"],
      ["margin-top", "mt-lip"],
    ] as const)
      expect(partCascaded(run, side), side).toBe(
        drawn("segmented-control", from, side),
      );
  });

  it("opens 20rem wide, over a FilterMenu's own width", () => {
    setup();
    const surface = open().closest('[data-slot="popover-content"]');
    if (surface === null) throw new Error("no surface");
    const won = partDeclaration(surface, "width");
    expect(won?.value).toBe(drawn("popover-content", "w-80", "width"));
    // At a class, over FilterMenu's own, which weighs nothing: not by the files' order, which
    // an app's imports decide.
    expect(won?.selector).toBe(".orz-theme-menu-content");
    expect(won?.weight).toEqual([0, 1, 0]);
  });

  it("draws a terminal theme's swatch as a bar of its six colours, inline", () => {
    setup({ slot: "terminal" });
    open("terminal");
    const swatch = row("Nord").querySelector<HTMLElement>(
      '[data-slot="theme-menu-terminal-swatch"]',
    );
    if (swatch === null) throw new Error("no terminal swatch");
    expect(swatch.style.backgroundColor).not.toBe("");
    expect(partCascaded(swatch, "height")).toBe(
      drawn("theme-menu-terminal-swatch", "h-4", "height"),
    );
    expect(partCascaded(swatch, "flex-shrink")).toBe("0");
    const chips = [...swatch.children] as HTMLElement[];
    expect(new Set(chips.map((chip) => chip.style.backgroundColor)).size).toBe(
      6,
    );
    for (const [side, from] of [
      ["width", "w-1"],
      ["height", "h-2.5"],
    ] as const)
      expect(partCascaded(chips[0] as HTMLElement, side), side).toBe(
        drawn("theme-menu-terminal-swatch-chip", from, side),
      );
  });

  it("cuts a long name short on its line, its marks kept whole beside it", () => {
    setup();
    open();
    const label = row("GitHub").querySelector(
      '[data-slot="theme-menu-row-label"]',
    ) as Element;
    expect(partCascaded(label, "min-width")).toBe("0");
    expect(partCascaded(label, "white-space")).toBe("nowrap");
    expect(partCascaded(label, "overflow")).toBe("hidden");
    expect(partCascaded(label, "text-overflow")).toBe("ellipsis");
    expect(partCascaded(label, "flex-grow")).toBe("1");
    const marks = row("GitHub").querySelector(
      '[data-slot="theme-menu-marks"]',
    ) as Element;
    expect(partCascaded(marks, "flex-shrink")).toBe("0");
  });
});
