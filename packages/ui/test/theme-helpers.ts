import {
  builtinThemes,
  type CustomTerminalTheme,
  type CustomTheme,
  dracula,
  nord,
  type TerminalTheme,
  type TerminalTokens,
} from "@orz/themes";
import { afterEach, beforeEach, vi } from "vitest";
import { MD_UP } from "../src/hooks/use-media-query.ts";
import { createThemeStore, type ThemeStore } from "../src/theme/index.ts";

/** A `prefers-color-scheme: dark` list the test can flip. */
export function stubDarkQuery(initial: boolean) {
  const listeners = new Set<() => void>();
  const list = {
    matches: initial,
    media: "(prefers-color-scheme: dark)",
    addEventListener: (_type: string, listener: () => void) =>
      listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) =>
      listeners.delete(listener),
  };
  // At least md wide, so a ThemeMenu opens as the menu it is on a desktop
  // rather than a phone's sheet.
  const wide = { ...list, matches: true, media: MD_UP };
  vi.stubGlobal("matchMedia", (query: string) =>
    query === MD_UP ? wide : list,
  );
  return {
    set(matches: boolean) {
      list.matches = matches;
      for (const listener of listeners) listener();
    },
  };
}

const draculaTerminal = dracula.dark?.terminal as TerminalTokens;

/** Terminal-only themes: terminal tokens, no UI tokens. */
export const ink: TerminalTheme = {
  id: "ink",
  label: "Ink",
  dark: {
    terminal: { ...draculaTerminal, "terminal-background": "#050505" },
  },
};
export const paper: TerminalTheme = {
  id: "paper",
  label: "Paper",
  light: {
    terminal: { ...draculaTerminal, "terminal-background": "#fafaf5" },
  },
};

/** Based on built-ins, with one override on each side. */
export const sunrise: CustomTheme = {
  id: "custom-sunrise",
  label: "Sunrise",
  light: {
    base: { theme: "solarized" },
    tokens: { primary: "oklch(0.6 0.18 40)" },
  },
  dark: {
    base: { theme: "dracula", variant: "amoled" },
    terminal: { base: { theme: "nord" } },
  },
};
/** Dark only, its terminal based on the terminal-only `ink`. */
export const inkwell: CustomTheme = {
  id: "custom-inkwell",
  label: "Inkwell",
  dark: {
    base: { theme: "nord" },
    terminal: { base: { theme: "ink" } },
  },
};

/** A terminal custom theme: dark only, on the terminal-only `ink`, one override. */
export const dusk: CustomTerminalTheme = {
  id: "custom-dusk",
  kind: "terminal",
  label: "Dusk",
  dark: { base: { theme: "ink" }, tokens: { "ansi-red": "#e0533d" } },
};

export const nordTerminal = nord.dark?.terminal as TerminalTokens;

/**
 * The stylesheets of skins, each here, or not coming, when the test says: happy-dom loads none, and
 * answers each `<link>` as it is added.
 */
export function stubSkinSheets() {
  const { settings } = (
    window as unknown as {
      happyDOM: { settings: { handleDisabledFileLoadingAsSuccess: boolean } };
    }
  ).happyDOM;
  // Its other answer is an error in the console.
  settings.handleDisabledFileLoadingAsSuccess = true;
  const told = new WeakSet<Event>();
  const hold = (event: Event) => {
    if (event.target instanceof HTMLLinkElement && !told.has(event))
      event.stopImmediatePropagation();
  };
  document.addEventListener("load", hold, true);
  const links = () => [
    ...document.head.querySelectorAll<HTMLLinkElement>("link[data-orz-skin]"),
  ];
  const settle = (href: string, type: "load" | "error") => {
    const link = links().find((each) => each.getAttribute("href") === href);
    if (!link) throw new Error(`no stylesheet ${href} is on its way`);
    if (type === "load")
      Object.defineProperty(link, "sheet", {
        value: { cssRules: [] },
        configurable: true,
      });
    const event = new Event(type);
    told.add(event);
    link.dispatchEvent(event);
  };
  return {
    /** The addresses the page asked for, in document order. */
    asked: () => links().map((link) => link.getAttribute("href")),
    arrive: (href: string) => settle(href, "load"),
    fail: (href: string) => settle(href, "error"),
    restore: () => document.removeEventListener("load", hold, true),
  };
}

export const html = document.documentElement;
const stores: ThemeStore[] = [];

export function store(
  options: Partial<Parameters<typeof createThemeStore>[0]> = {},
) {
  const created = createThemeStore({
    storageKey: "app-theme",
    themes: builtinThemes,
    ...options,
  });
  stores.push(created);
  return created;
}

export const styleText = () =>
  document.head.querySelector("style[data-orz-theme]")?.textContent ?? "";

/** Clean storage, root and head before each test, and dispose stores after. */
export function resetThemeEnvironment() {
  beforeEach(() => {
    localStorage.clear();
    delete html.dataset.theme;
    delete html.dataset.variant;
    delete html.dataset.terminalTheme;
    delete html.dataset.skin;
    html.classList.remove("dark");
    for (const el of document.head.querySelectorAll("style, link")) el.remove();
  });
  afterEach(() => {
    for (const s of stores.splice(0)) s.dispose();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
}
