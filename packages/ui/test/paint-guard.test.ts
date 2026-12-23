import { builtinThemes, dracula, type TerminalTheme } from "@orz/themes";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createThemeStore,
  type ThemePref,
  type ThemeStoreOptions,
  themePaintGuardScript,
} from "../src/theme/index.ts";

const html = document.documentElement;

const ink: TerminalTheme = {
  id: "ink",
  label: "Ink",
  light: {
    terminal: {
      ...(dracula.dark?.terminal as NonNullable<
        TerminalTheme["light"]
      >["terminal"]),
      "terminal-background": "#fafafa",
    },
  },
  dark: {
    terminal: {
      ...(dracula.dark?.terminal as NonNullable<
        TerminalTheme["dark"]
      >["terminal"]),
      "terminal-background": "#050505",
    },
  },
};

function stubOsDark(matches: boolean) {
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener() {},
    removeEventListener() {},
  }));
}

function reset() {
  delete html.dataset.theme;
  delete html.dataset.variant;
  delete html.dataset.terminalTheme;
  html.classList.remove("dark");
  for (const el of document.head.querySelectorAll("style")) el.remove();
}

beforeEach(reset);
afterEach(() => {
  localStorage.clear();
  reset();
  vi.unstubAllGlobals();
});

const ruleText = () =>
  document.head.querySelector("style[data-orz-theme]")?.textContent ?? "";

/**
 * What a paint left on <html>: the value each property ends up with, and the
 * attributes. Values, not text: the guard replays the followed UI palette's
 * terminal tokens before a terminal pick's, where the store writes only the
 * pick's, and the later declaration wins either way.
 */
function snapshot() {
  const text =
    document.head.querySelector("style[data-orz-theme]")?.textContent ?? "";
  const values: Record<string, string> = {};
  const body = text.slice(text.indexOf("{") + 1);
  for (const m of body.matchAll(/([\w-]+):\s*([^;]+);/g)) values[m[1]] = m[2];
  // The guard's alone; "paints the page background" covers it.
  delete values["background-color"];
  return {
    values,
    dark: html.classList.contains("dark"),
    theme: html.dataset.theme,
    variant: html.dataset.variant,
    terminalTheme: html.dataset.terminalTheme,
  };
}

/**
 * Persist `pref` the way the app does under one OS setting, then paint once
 * with the guard and once with a fresh store under another, each from a
 * clean <html>.
 */
function paintBoth(
  slots: Partial<ThemeStoreOptions>,
  pref: ThemePref,
  osDark: boolean,
  writtenUnderDark = !osDark,
) {
  const options = { storageKey: "app-theme", ...slots };
  stubOsDark(writtenUnderDark);
  const writer = createThemeStore(options);
  writer.setPref(pref);
  writer.dispose();

  reset();
  stubOsDark(osDark);
  new Function(themePaintGuardScript(options))();
  const guard = snapshot();

  reset();
  createThemeStore(options).dispose();
  return { guard, store: snapshot() };
}

const ui = { themes: builtinThemes };
const both = { themes: builtinThemes, terminalThemes: [...builtinThemes, ink] };
const terminalOnly = { terminalThemes: [ink] };

describe("themePaintGuardScript", () => {
  it.each([
    ["system", { ui: { theme: "solarized", mode: "system" } }],
    ["light", { ui: { theme: "github", mode: "light" } }],
    ["dark", { ui: { theme: "catppuccin", mode: "dark", variant: "frappe" } }],
    ["AMOLED", { ui: { theme: "github", mode: "system", amoled: true } }],
    [
      "AMOLED over a variant",
      {
        ui: {
          theme: "catppuccin",
          mode: "dark",
          variant: "frappe",
          amoled: true,
        },
      },
    ],
    ["one-palette", { ui: { theme: "dracula", mode: "dark" } }],
  ] as const)("paints a UI pick under %s the way the store does", (_, pref) => {
    for (const os of [false, true]) {
      const { guard, store } = paintBoth(ui, pref, os);
      expect(guard, `OS dark: ${os}`).toEqual(store);
    }
  });

  it.each([
    ["following", { ui: { theme: "solarized", mode: "system" } }],
    [
      "system",
      {
        ui: { theme: "github", mode: "light" },
        terminal: { theme: "ink", mode: "system" },
      },
    ],
    [
      "pinned",
      {
        ui: { theme: "solarized", mode: "system" },
        terminal: { theme: "dracula", mode: "dark", amoled: true },
      },
    ],
  ] as const)("paints a terminal pick %s the way the store does", (_, pref) => {
    for (const os of [false, true]) {
      const { guard, store } = paintBoth(both, pref, os);
      expect(guard, `OS dark: ${os}`).toEqual(store);
    }
  });

  it.each([
    ["system", { terminal: { theme: "ink", mode: "system" } }],
    ["dark", { terminal: { theme: "ink", mode: "dark" } }],
  ] as const)(
    "paints a terminal-only store under %s the way the store does",
    (_, pref) => {
      for (const os of [false, true]) {
        const { guard, store } = paintBoth(terminalOnly, pref, os);
        expect(guard, `OS dark: ${os}`).toEqual(store);
        expect(guard.dark).toBe(false);
        expect(guard.theme).toBeUndefined();
      }
    },
  );

  it("paints the page background under a UI pick, where the store does not", () => {
    const options = { storageKey: "app-theme", ...ui };
    stubOsDark(true);
    createThemeStore(options).setPref({ ui: { theme: "nord", mode: "dark" } });
    reset();
    new Function(themePaintGuardScript(options))();
    expect(ruleText()).toContain("background-color: var(--orz-background);");
    createThemeStore(options).dispose();
    expect(ruleText()).not.toContain("background-color");
  });

  it("leaves the page background alone in a terminal-only store", () => {
    const options = { storageKey: "app-theme", ...terminalOnly };
    stubOsDark(true);
    createThemeStore(options).setPref({
      terminal: { theme: "ink", mode: "dark" },
    });
    reset();
    new Function(themePaintGuardScript(options))();
    expect(ruleText()).toContain("--orz-terminal-background");
    expect(ruleText()).not.toContain("background-color");
  });

  it("picks the side from the OS only when both are cached", () => {
    const { guard } = paintBoth(
      ui,
      { ui: { theme: "github", mode: "dark" } },
      false,
    );
    expect(guard.dark).toBe(true);
  });

  it("sets only .dark from a legacy kind key when there is no cache", () => {
    stubOsDark(false);
    localStorage.setItem("app-theme", "dracula");
    localStorage.setItem("app-theme-kind", "dark");
    new Function(themePaintGuardScript({ storageKey: "app-theme" }))();
    expect(html.classList.contains("dark")).toBe(true);
    expect(html.dataset.theme).toBeUndefined();
    expect(document.head.querySelector("style")).toBeNull();
  });

  it("paints a cache written before the names had their prefix, which the store then rewrites", () => {
    stubOsDark(false);
    const options = { storageKey: "app-theme", ...both };
    const writer = createThemeStore(options);
    writer.setPref({
      ui: { theme: "dracula", mode: "dark" },
      terminal: { theme: "ink", mode: "dark" },
    });
    writer.dispose();
    const now = localStorage.getItem("app-theme-paint") as string;
    const before = now.replaceAll("--orz-", "--");
    expect(before).not.toBe(now);

    const paint = (cache: string) => {
      reset();
      localStorage.setItem("app-theme-paint", cache);
      new Function(themePaintGuardScript(options))();
      return snapshot();
    };
    const names = Object.keys(paint(before).values).filter((name) =>
      name.startsWith("--"),
    );
    expect(names.length).toBeGreaterThan(50);
    expect(names.filter((name) => !name.startsWith("--orz-"))).toEqual([]);
    expect(paint(before)).toEqual(paint(now));

    localStorage.setItem("app-theme-paint", before);
    createThemeStore(options).dispose();
    expect(localStorage.getItem("app-theme-paint")).toBe(now);
  });

  it("paints nothing with neither a cache nor a kind", () => {
    stubOsDark(true);
    new Function(themePaintGuardScript({ storageKey: "app-theme" }))();
    expect(html.classList.contains("dark")).toBe(false);
    expect(document.head.querySelector("style")).toBeNull();
  });

  it("reads the paint key it was given", () => {
    stubOsDark(false);
    const options = { storageKey: "app-theme", paintKey: "my-paint", ...ui };
    const writer = createThemeStore(options);
    writer.setPref({ ui: { theme: "nord", mode: "dark" } });
    writer.dispose();
    reset();
    new Function(themePaintGuardScript(options))();
    expect(html.dataset.theme).toBe("nord");
  });

  it("cannot be closed early by a key holding </script>", () => {
    const script = themePaintGuardScript({ storageKey: "</script><b>" });
    expect(script).not.toContain("</script>");
    expect(() => new Function(script)()).not.toThrow();
  });
});
