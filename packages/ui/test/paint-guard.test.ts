import {
  builtinThemes,
  dracula,
  INK_NAMES,
  inksOf,
  type Palette,
  type Skin,
  type TerminalTheme,
  type Theme,
} from "@orz/themes";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createThemeStore,
  type ThemePref,
  type ThemeStoreOptions,
  themePaintGuardScript,
} from "../src/theme/index.ts";
import { stubSkinSheets } from "./theme-helpers.ts";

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
  delete html.dataset.skin;
  html.classList.remove("dark");
  for (const el of document.querySelectorAll("style, link, script"))
    el.remove();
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

  // The tokens alone would leave these four at the default theme's, theme.css's own.
  it("paints the words worked out beside the tokens, from the cache and on a first visit", () => {
    const tokens = (dracula.dark as Palette).tokens;
    const inks = Object.fromEntries(
      Object.entries(inksOf(tokens, "dark")).map(([name, value]) => [
        `--orz-${name}`,
        value,
      ]),
    );
    expect(Object.keys(inks)).toEqual(INK_NAMES.map((name) => `--orz-${name}`));
    expect(inks["--orz-destructive-ink"]).not.toBe(tokens.destructive);

    const { guard, store } = paintBoth(
      ui,
      { ui: { theme: "dracula", mode: "dark" } },
      false,
    );
    expect(store.values).toMatchObject(inks);
    expect(guard.values).toMatchObject(inks);

    reset();
    localStorage.clear();
    new Function(
      themePaintGuardScript({ storageKey: "app-theme", themes: [dracula] }),
    )();
    expect(snapshot().values).toMatchObject(inks);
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

  describe("without a cache", () => {
    /** The default theme's two sides, each a theme of its own. */
    const day: Theme = {
      id: "day",
      label: "Day",
      light: builtinThemes[0].light as Palette,
    };
    const night: Theme = {
      id: "night",
      label: "Night",
      dark: builtinThemes[0].dark as Palette,
    };
    const solarized = builtinThemes.find(({ id }) => id === "solarized");
    const lists: [string, Partial<ThemeStoreOptions>][] = [
      ["the default theme", ui],
      ["another theme", { themes: [solarized as Theme, ...builtinThemes] }],
      ["a dark theme alone", { themes: [dracula] }],
      ["a theme with a light side alone", { themes: [day] }],
      ["a UI slot and a terminal's", both],
      ["a terminal slot alone", terminalOnly],
    ];

    /**
     * Paints a page nobody has picked a theme on, once with the guard and once with the store;
     * `cache` is what stands where the store keeps its own.
     */
    function paintFirst(
      slots: Partial<ThemeStoreOptions>,
      osDark: boolean,
      cache?: string,
    ) {
      const options = { storageKey: "app-theme", ...slots };
      localStorage.clear();
      if (cache !== undefined) localStorage.setItem("app-theme-paint", cache);
      reset();
      stubOsDark(osDark);
      new Function(themePaintGuardScript(options))();
      const guard = snapshot();
      createThemeStore(options).dispose();
      const rules = document.querySelectorAll("style").length;
      const adopted = snapshot();
      reset();
      createThemeStore(options).dispose();
      return { guard, store: snapshot(), adopted, rules };
    }

    /** What theme.css says of a side, which theme-css.test.ts holds to the default theme. */
    function stylesheet(dark: boolean) {
      reset();
      createThemeStore({
        storageKey: "baseline",
        themes: [dark ? night : day],
      }).dispose();
      return snapshot().values;
    }

    it.each(lists)("paints what the store will, given %s first", (_, slots) => {
      for (const os of [false, true]) {
        const { guard, store, adopted, rules } = paintFirst(slots, os);
        const values = slots.themes
          ? { ...stylesheet(guard.dark), ...guard.values }
          : guard.values;
        expect({ ...guard, values }, `OS dark: ${os}`).toEqual(store);
        expect(adopted).toEqual(store);
        expect(rules).toBe(1);
      }
    });

    it.each(lists)(
      "does so where storage is off, given %s first",
      (_, slots) => {
        const kept = paintFirst(slots, true);
        const denied = () => {
          throw new DOMException("denied", "SecurityError");
        };
        vi.stubGlobal("localStorage", {
          getItem: denied,
          setItem: denied,
          clear() {},
        });
        const { guard, store } = paintFirst(slots, true);
        expect(guard).toEqual(kept.guard);
        expect(store).toEqual(kept.store);
      },
    );

    it("says of the default theme only what a page needs ahead of its stylesheet", () => {
      const { guard } = paintFirst(ui, true);
      expect(guard).toMatchObject({ dark: true, theme: "default" });
      expect(Object.keys(guard.values)).toEqual([
        "color-scheme",
        "--orz-background",
      ]);
    });

    it("paints it over a cache it cannot read", () => {
      const { guard } = paintFirst(ui, true, "{");
      expect(guard).toMatchObject({ dark: true, theme: "default" });
    });

    // A pick kept by a version that cached no declarations: which theme it names is known, its
    // colours are not, and the first theme's would be the wrong ones.
    it.each([
      ["light", { "app-theme": "light", "app-theme-kind": "light" }],
      ["JSON", { "app-theme": '{"ui":{"theme":"nord","mode":"dark"}}' }],
    ])("leaves the page of a reader whose %s pick has no cache", (_, kept) => {
      for (const [key, value] of Object.entries(kept))
        localStorage.setItem(key, value);
      stubOsDark(true);
      new Function(themePaintGuardScript({ storageKey: "app-theme", ...ui }))();
      expect(html.classList.contains("dark")).toBe(false);
      expect(document.head.querySelector("style")).toBeNull();
    });

    it("paints nothing without the store's lists either", () => {
      stubOsDark(true);
      new Function(themePaintGuardScript({ storageKey: "app-theme" }))();
      expect(html.classList.contains("dark")).toBe(false);
      expect(document.head.querySelector("style")).toBeNull();
    });

    it("dresses the page in the first theme's skin, on the side that has one", () => {
      const sheets = stubSkinSheets();
      try {
        const skin = { name: "retro", href: "/assets/retro-1.css" };
        const retro: Theme = {
          ...builtinThemes[0],
          id: "retro",
          dark: { ...(builtinThemes[0].dark as Palette), skin },
        };
        const script = themePaintGuardScript({
          storageKey: "app-theme",
          themes: [retro],
        });
        stubOsDark(false);
        new Function(script)();
        expect(html.hasAttribute("data-skin")).toBe(false);
        expect(sheets.asked()).toEqual([]);
        reset();
        stubOsDark(true);
        new Function(script)();
        expect(html.dataset.skin).toBe("retro");
        expect(sheets.asked()).toEqual([skin.href]);
      } finally {
        sheets.restore();
      }
    });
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

  describe("with a skin cached", () => {
    let sheets: ReturnType<typeof stubSkinSheets>;
    beforeEach(() => {
      sheets = stubSkinSheets();
      stubOsDark(false);
    });
    afterEach(() => {
      sheets.restore();
      vi.restoreAllMocks();
    });

    const HREF = "/assets/retro-1.css";
    /** Caches a pick of a theme whose light side wears `skin`, and clears the page of it. */
    function cache(skin: Skin | undefined, mode: "light" | "system" = "light") {
      const retro: Theme = {
        ...builtinThemes[0],
        id: "retro",
        light: {
          ...(builtinThemes[0].light as Palette),
          ...(skin && { skin }),
        },
        dark: builtinThemes[0].dark as Palette,
      };
      const writer = createThemeStore({
        storageKey: "app-theme",
        themes: [...builtinThemes, retro],
      });
      writer.setPref({ ui: { theme: "retro", mode } });
      writer.dispose();
      reset();
    }

    type Options = Omit<
      Parameters<typeof themePaintGuardScript>[0],
      "storageKey"
    >;
    const run = (options: Options = {}) =>
      new Function(
        themePaintGuardScript({ storageKey: "app-theme", ...options }),
      )();
    /**
     * Runs it as the page's own inline script, where the parser stands at it: nothing comes after.
     * `written` is what the browser does with what it writes.
     */
    function runInline(
      options: Options = {},
      script: HTMLScriptElement | null = pageScript(),
      written = (markup: string) =>
        document.head.insertAdjacentHTML("beforeend", markup),
    ) {
      vi.spyOn(document, "currentScript", "get").mockReturnValue(script);
      vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
      const write = vi.spyOn(document, "write").mockImplementation(written);
      run(options);
      return write;
    }
    /** The last element of the page as it runs, as one the parser waits for is. */
    function pageScript(
      attributes: Record<string, string> = {},
    ): HTMLScriptElement {
      const script = document.createElement("script");
      for (const [name, value] of Object.entries(attributes))
        script.setAttribute(name, value);
      document.body.append(script);
      return script;
    }

    it("dresses the page, and writes the stylesheet into it, which holds the first frame", () => {
      cache({ name: "retro", href: HREF });
      const write = runInline();
      expect(html.dataset.skin).toBe("retro");
      expect(html.dataset.theme).toBe("retro");
      expect(write).toHaveBeenCalledOnce();
      expect(sheets.asked()).toEqual([HREF]);
      const link = document.head.querySelector("link");
      expect(link?.rel).toBe("stylesheet");
      expect(link?.getAttribute("data-orz-skin")).toBe("retro");
    });

    it("writes an address and a name as they are, whatever they hold", () => {
      const href = `/a?b=1&amp;c='"><script>x</script>`;
      const name = `re"tro`;
      cache({ name, href });
      runInline();
      expect(document.querySelectorAll("head > *")).toHaveLength(2);
      expect(sheets.asked()).toEqual([href]);
      expect(
        document.head.querySelector("link")?.getAttribute("data-orz-skin"),
      ).toBe(name);
      expect(html.dataset.skin).toBe(name);
    });

    // Where a policy forbids inline scripts.
    it("writes it from a file the page is parsed with too", () => {
      cache({ name: "retro", href: HREF });
      const script = pageScript({ src: "/guard.js" });
      // What a tag manager adds while the file is on its way.
      document.body.append(document.createElement("script"));
      const write = runInline({}, script);
      expect(write).toHaveBeenCalledOnce();
      expect(sheets.asked()).toEqual([HREF]);
      expect(html.dataset.skin).toBe("retro");
    });

    // There `document.write` clears the page, or is ignored.
    it.each([
      ["a module", () => null],
      ["an `async` file", () => pageScript({ src: "/guard.js", async: "" })],
      ["a `defer` file", () => pageScript({ src: "/guard.js", defer: "" })],
      [
        "a file another script added",
        () => {
          const script = pageScript({ src: "/guard.js" });
          // A browser says so of any script made by hand.
          script.async = true;
          return script;
        },
      ],
      [
        "an inline script another added, the parser past it",
        () => {
          const script = document.createElement("script");
          document.head.append(script);
          return script;
        },
      ],
    ])("adds the stylesheet itself when it runs in %s", (_, script) => {
      cache({ name: "retro", href: HREF });
      const write = runInline({}, script());
      expect(write).not.toHaveBeenCalled();
      expect(sheets.asked()).toEqual([HREF]);
      expect(html.dataset.skin).toBe("retro");
    });

    it("writes nothing once the page is parsed", () => {
      cache({ name: "retro", href: HREF });
      vi.spyOn(document, "currentScript", "get").mockReturnValue(pageScript());
      const write = vi.spyOn(document, "write").mockImplementation(() => {});
      run();
      expect(write).not.toHaveBeenCalled();
      expect(sheets.asked()).toEqual([HREF]);
    });

    it.each([
      // A file another script added in order, `async = false`, looks like the page's own.
      ["ignores what it writes", () => {}],
      [
        "refuses it, as under Trusted Types",
        () => {
          throw new TypeError("This document requires 'TrustedHTML'");
        },
      ],
    ])("adds the stylesheet itself when the browser %s", (_, written) => {
      cache({ name: "retro", href: HREF });
      const write = runInline({}, pageScript({ src: "/guard.js" }), written);
      expect(write).toHaveBeenCalledOnce();
      expect(sheets.asked()).toEqual([HREF]);
      expect(html.dataset.skin).toBe("retro");
      expect(html.dataset.theme).toBe("retro");
    });

    it("adds none for a skin the page has already", () => {
      cache({ name: "retro" });
      const write = runInline();
      expect(html.dataset.skin).toBe("retro");
      expect(write).not.toHaveBeenCalled();
      expect(sheets.asked()).toEqual([]);
    });

    it("takes this build's address over the one cached by the last", () => {
      cache({ name: "retro", href: HREF });
      runInline({ skins: { retro: "/assets/retro-2.css" } });
      expect(sheets.asked()).toEqual(["/assets/retro-2.css"]);
      cache({ name: "constructor", href: HREF });
      runInline({ skins: { retro: "/assets/retro-2.css" } });
      expect(sheets.asked()).toEqual([HREF]);
    });

    it("dresses only the side that has one", () => {
      cache({ name: "retro", href: HREF }, "system");
      stubOsDark(true);
      runInline();
      expect(html.hasAttribute("data-skin")).toBe(false);
      expect(sheets.asked()).toEqual([]);
    });

    it("leaves the page in the default look when the stylesheet does not come", () => {
      cache({ name: "retro", href: HREF });
      runInline();
      sheets.fail(HREF);
      expect(html.hasAttribute("data-skin")).toBe(false);
      expect(html.dataset.theme).toBe("retro");
      // Out of the way of the store's own try.
      expect(sheets.asked()).toEqual([]);
    });

    it("leaves a skin picked since alone when its own does not come", () => {
      cache({ name: "retro", href: HREF });
      runInline();
      html.dataset.skin = "other";
      sheets.fail(HREF);
      expect(html.dataset.skin).toBe("other");
    });

    it("does as it did for a cache without one", () => {
      cache(undefined);
      const write = runInline();
      expect(html.dataset.theme).toBe("retro");
      expect(html.hasAttribute("data-skin")).toBe(false);
      expect(write).not.toHaveBeenCalled();
      expect(document.querySelectorAll("head > *")).toHaveLength(1);
    });

    it("cannot be closed early by an address holding </script>", () => {
      expect(
        themePaintGuardScript({
          storageKey: "app-theme",
          skins: { retro: "</script><b>" },
        }),
      ).not.toContain("</script>");
    });
  });

  it("cannot be closed early by a key holding </script>", () => {
    const script = themePaintGuardScript({ storageKey: "</script><b>" });
    expect(script).not.toContain("</script>");
    expect(() => new Function(script)()).not.toThrow();
  });
});
