import {
  type AnyCustomTheme,
  builtinThemes,
  type CustomTheme,
  DEFAULT_STYLE,
  themesForStyle,
} from "@orz/themes";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import {
  type LucideIcon,
  MonitorIcon,
  MoonIcon,
  SquareTerminalIcon,
  SunIcon,
} from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../src/components/button.tsx";
import {
  ThemeMenu,
  type ThemeMenuProps,
} from "../src/components/theme-menu.tsx";
import {
  type ThemePref,
  ThemeProvider,
  type ThemeStore,
} from "../src/theme/index.ts";
import { drawnIconSize } from "./icon-size.ts";
import {
  bothStyles,
  dusk,
  ink,
  paper,
  resetThemeEnvironment,
  store,
  stubDarkQuery,
  styledThemes,
  styleText,
  sunrise,
} from "./theme-helpers.ts";

resetThemeEnvironment();

afterEach(() => {
  vi.useRealTimers();
});

/** The UI list's themes: a store offering only the default style lists only its own. */
const uiThemes = themesForStyle(builtinThemes, DEFAULT_STYLE);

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
  return screen.getByRole("tree", { name: /^(Terminal )?[Tt]hemes$/ });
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
    `[data-slot="scheme-mark"][data-side="${side}"]`,
  );
  if (!found) throw new Error(`no ${side} mark`);
  return found;
}

/** A pick of a theme with no variants: no group opens with the menu. */
const PLAIN: ThemePref = { ui: { theme: "github", mode: "light" } };

const chevronOf = (el: HTMLElement) =>
  el.querySelector<HTMLElement>('[data-slot="submenu-trigger"]');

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
    expect(rows()).toEqual(uiThemes.map((t) => t.label));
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
    expect(rows()).toEqual(uiThemes.filter((t) => t.dark).map((t) => t.label));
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
    expect(rows()).toEqual(uiThemes.filter((t) => t.light).map((t) => t.label));
    expect(rows()).not.toContain("Dracula");
    type("dark");
    expect(rows()).toEqual(uiThemes.filter((t) => t.dark).map((t) => t.label));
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

  it("carries a mode the store normalized to the next pick", () => {
    const themes = setup({ pref: { ui: { theme: "vs", mode: "system" } } });
    open();
    fireEvent.click(row("Dracula"));
    expect(themes.getPref().ui).toEqual({ theme: "dracula", mode: "dark" });
    open();
    fireEvent.click(row("Solarized"));
    expect(themes.getPref().ui).toEqual({ theme: "solarized", mode: "dark" });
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
    key("ArrowDown");
    fireEvent.click(openOptions());
    expect(themes.getPref().ui).toEqual({
      theme: "vs",
      mode: "light",
      amoled: true,
    });
    expect(screen.queryByRole("menuitemcheckbox")).toBeNull();
    expect(segment("AMOLED").getAttribute("aria-pressed")).toBe("false");
    expect(
      segment("AMOLED").querySelector("svg")?.getAttribute("class"),
    ).toMatch(/fill-current/);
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
    expect(styleText()).toContain("--background: oklch(0 0 0);");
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
    expect(markOf(row("GitHub"), "light").className).not.toMatch(/opacity-25/);
    expect(markOf(row("GitHub"), "dark").className).not.toMatch(/opacity-25/);
    expect(markOf(row("Dracula"), "light").className).toMatch(/opacity-25/);
    expect(markOf(row("Dracula"), "dark").getAttribute("aria-hidden")).toBe(
      "true",
    );
    fireEvent.click(chevronOf(row("Catppuccin")) as HTMLElement);
    const frappe = row("Frappé");
    expect(markOf(frappe, "light").className).toMatch(/opacity-25/);
    expect(markOf(frappe, "dark").className).not.toMatch(/opacity-25/);
    expect(document.body.textContent).not.toMatch(/only\)/);
  });

  it("fills the moon under Use AMOLED", () => {
    setup({ pref: { ui: { theme: "github", mode: "light", amoled: true } } });
    open();
    const moon = markOf(row("Nord"), "dark").querySelector("svg");
    expect(moon?.getAttribute("class")).toMatch(/fill-current/);
    expect(markOf(row("Nord"), "dark").title).toBe("AMOLED");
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

describe("ThemeMenu: style switch", () => {
  const styled = { themes: styledThemes, styles: bothStyles };
  const segment = (name: string) =>
    within(screen.getByRole("group", { name: "Style" })).getByRole("button", {
      name,
    });

  it("is absent with one style offered, and from the terminal picker", () => {
    setup();
    open();
    expect(screen.queryByRole("group", { name: "Style" })).toBeNull();
    unmount();
    setup({
      slot: "terminal",
      options: { ...styled, terminalThemes: builtinThemes },
    });
    open("terminal");
    expect(screen.queryByRole("group", { name: "Style" })).toBeNull();
  });

  it("lists the offered styles above the modes, pressing the committed one", () => {
    setup({ options: styled });
    open();
    const fieldsets = [...document.querySelectorAll("fieldset")];
    expect(fieldsets.map((f) => f.getAttribute("aria-label"))).toEqual([
      "Style",
      "Mode",
    ]);
    expect(segment("Default").getAttribute("aria-pressed")).toBe("true");
    expect(segment("Bevel").getAttribute("aria-pressed")).toBe("false");
  });

  it("lists only the committed style's themes", () => {
    setup({ options: styled });
    open();
    expect(rows()).not.toContain("Bevel Day");
    expect(rows()).toContain("Nord");
    unmount();
    setup({
      options: styled,
      pref: { style: "bevel", ui: { theme: "bevel-night", mode: "dark" } },
    });
    open();
    expect(rows()).toEqual(["Bevel Day", "Bevel Night"]);
  });

  it("previews no style on hover or focus", () => {
    const themes = setup({ options: styled });
    open();
    fireEvent.pointerMove(segment("Bevel"), { clientX: 10, clientY: 10 });
    dwell();
    expect(themes.getPreview()).toBeNull();
    const bevel = segment("Bevel");
    expect(bevel.tabIndex).toBe(0);
    act(() => bevel.focus());
    dwell();
    expect(themes.getPreview()).toBeNull();
    expect(themes.getResolved()?.style).toBe("default");
  });

  it("commits a pick at once, remembering the theme of the style it leaves", () => {
    const themes = setup({
      options: styled,
      pref: { ui: { theme: "vs", mode: "light" } },
    });
    open();
    fireEvent.click(segment("Bevel"));
    expect(themes.getPref()).toEqual({
      style: "bevel",
      ui: { theme: "bevel-day", mode: "light" },
      uiByStyle: { default: { theme: "vs", mode: "light" } },
    });
    expect(segment("Bevel").getAttribute("aria-pressed")).toBe("true");
    expect(rows()).toEqual(["Bevel Day", "Bevel Night"]);
    settle();
    expect(themes.getPreview()).toBeNull();
    fireEvent.click(segment("Default"));
    expect(themes.getPref().ui).toEqual({ theme: "vs", mode: "light" });
  });
});

describe("ThemeMenu: trigger", () => {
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
    const view = render(<Icon data-testid="moon" />);
    expect(view.getByTestId("moon").getAttribute("class")).toMatch(
      /fill-current/,
    );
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
    expect(button.dataset.variant).toBe("ghost");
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
    const classes = edit.className.split(/\s+/);
    // A button's look, so it takes the style's xs size and a touch hit area.
    expect(classes).toContain("size-control-xs");
    // Hidden only where a pointer can hover onto the row to bring it up.
    expect(classes).toEqual(
      expect.arrayContaining([
        "can-hover:invisible",
        "can-hover:[:where([data-slot=filter-menu-row])[data-highlighted]_&]:visible",
      ]),
    );
    expect(classes).not.toContain("invisible");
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
