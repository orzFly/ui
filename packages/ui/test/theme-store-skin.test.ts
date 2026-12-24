import {
  builtinThemes,
  type CustomTheme,
  defaultTheme,
  dracula,
  nord,
  type Palette,
  type Skin,
  solarized,
  type Theme,
} from "@orz/themes";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ThemeStore } from "../src/theme/index.ts";
import {
  html,
  ink,
  resetThemeEnvironment,
  store,
  stubDarkQuery,
  stubSkinSheets,
  styleText,
} from "./theme-helpers.ts";

resetThemeEnvironment();

let sheets: ReturnType<typeof stubSkinSheets>;
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  stubDarkQuery(false);
  sheets = stubSkinSheets();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => sheets.restore());

const HREF = "/assets/retro.css";
const dressed = (id: string, skin: Skin, sides = ["light", "dark"]): Theme => ({
  ...solarized,
  id,
  label: id,
  light: {
    ...(solarized.light as Palette),
    ...(sides.includes("light") && { skin }),
  },
  dark: {
    ...(solarized.dark as Palette),
    ...(sides.includes("dark") && { skin }),
  },
});
const retro = dressed("retro", { name: "retro", href: HREF });
const bundled = dressed("bundled", { name: "bundled" });
const themes = [...builtinThemes, retro, bundled];

const RETRO = { ui: { theme: "retro", mode: "light" } } as const;
const DRACULA = { ui: { theme: "dracula", mode: "dark" } } as const;

/** What the page shows, all of it from one pick or something is wrong. */
const shown = (s: ThemeStore) => {
  const resolved = s.getResolved();
  expect(html.dataset.theme).toBe(resolved?.theme.id);
  expect(html.dataset.skin).toBe(resolved?.skin ?? undefined);
  expect(html.classList.contains("dark")).toBe(
    resolved?.colorScheme === "dark",
  );
  return `${resolved?.theme.id}${resolved?.skin === null ? "" : ` in ${resolved?.skin}`}`;
};

describe("a pick of a theme with a skin", () => {
  it("shows at once where its stylesheet is on the page, or needs no address", () => {
    const s = store({ themes });
    s.setPref({ ui: { theme: "bundled", mode: "light" } });
    expect(shown(s)).toBe("bundled in bundled");
    expect(sheets.asked()).toEqual([]);
    s.setPref(RETRO);
    sheets.arrive(HREF);
    s.setPref(DRACULA);
    expect(shown(s)).toBe("dracula");
    s.setPref(RETRO);
    expect(shown(s)).toBe("retro in retro");
    expect(sheets.asked()).toEqual([HREF]);
  });

  it("leaves the page as it is until its stylesheet is here, then changes it all at once", () => {
    const s = store({ themes, terminalThemes: [...builtinThemes, ink] });
    s.setPref(DRACULA);
    const before = {
      resolved: s.getResolved(),
      terminal: s.getTerminal(),
      style: styleText(),
    };
    const listener = vi.fn();
    s.subscribe(listener);
    s.setPref(RETRO);
    // The menu's check follows the pick; what reads a colour, the page.
    expect(s.getPref().ui?.theme).toBe("retro");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(shown(s)).toBe("dracula");
    expect(s.getResolved()).toBe(before.resolved);
    expect(s.getTerminal()).toBe(before.terminal);
    expect(styleText()).toBe(before.style);

    sheets.arrive(HREF);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(shown(s)).toBe("retro in retro");
    expect(s.getTerminal().theme).toBe(retro);
    expect(styleText()).not.toBe(before.style);
  });

  it("holds a terminal that comes to follow it with it, and never one picked by itself", () => {
    const s = store({ themes, terminalThemes: [...builtinThemes, ink] });
    const own = { theme: "ink", mode: "dark" } as const;
    s.setPref({ ...DRACULA, terminal: own });
    s.setPref(RETRO);
    expect(s.getTerminal().theme).toBe(ink);
    expect(html.dataset.terminalTheme).toBe("ink");
    s.setPref({ ...RETRO, terminal: { theme: "nord", mode: "dark" } });
    expect(shown(s)).toBe("dracula");
    expect(s.getTerminal().theme).toBe(nord);
    expect(html.dataset.terminalTheme).toBe("nord");
    s.setPref(RETRO);
    sheets.arrive(HREF);
    expect(s.getTerminal()).toMatchObject({ following: true, theme: retro });
    expect(html.dataset.terminalTheme).toBeUndefined();
  });

  it("shows its colours in the default look where its stylesheet does not come, and asks again when next picked", () => {
    const s = store({ themes });
    s.setPref(DRACULA);
    s.setPref(RETRO);
    sheets.fail(HREF);
    expect(shown(s)).toBe("retro");
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toMatch(/"retro".*\/assets\/retro\.css/);
    // Nothing that is no pick asks again: another list, another tab's custom themes.
    s.setThemes([...themes]);
    expect(sheets.asked()).toEqual([]);

    s.setPref(RETRO);
    expect(sheets.asked()).toEqual([HREF]);
    sheets.arrive(HREF);
    expect(shown(s)).toBe("retro in retro");
  });

  it("asks once for a draft of it that changes while its stylesheet does not come", () => {
    const s = store({ themes });
    const draft = (primary: string): Theme => ({
      ...retro,
      light: {
        ...(retro.light as Palette),
        tokens: { ...(retro.light as Palette).tokens, primary },
      },
    });
    s.preview({ ui: { theme: draft("red"), mode: "light" } });
    sheets.fail(HREF);
    s.preview({ ui: { theme: draft("blue"), mode: "light" } });
    expect(sheets.asked()).toEqual([]);
    expect(styleText()).toContain("--orz-primary: blue");
    s.preview(null);
    s.preview({ ui: { theme: draft("red"), mode: "light" } });
    expect(sheets.asked()).toEqual([HREF]);
  });

  it("gives way to another pick made while it waits", () => {
    const s = store({ themes });
    s.setPref(RETRO);
    s.setPref(DRACULA);
    expect(shown(s)).toBe("dracula");
    const listener = vi.fn();
    s.subscribe(listener);
    sheets.arrive(HREF);
    expect(shown(s)).toBe("dracula");
    expect(listener).not.toHaveBeenCalled();
  });

  it("is cached for the next load as it is picked, with a skin's name and address for each side that has one", () => {
    const s = store({
      themes: [
        ...themes,
        dressed("half", { name: "half", href: "/half.css" }, ["dark"]),
      ],
    });
    const cached = () => JSON.parse(localStorage["app-theme-paint"]).ui;
    s.setPref(RETRO);
    expect(cached().skins).toEqual({ light: { name: "retro", href: HREF } });
    s.setPref({ ui: { theme: "half", mode: "system" } });
    expect(cached().skins).toEqual({
      dark: { name: "half", href: "/half.css" },
    });
    s.setPref(DRACULA);
    expect(cached()).not.toHaveProperty("skins");
  });
});

describe("a preview of a theme with a skin", () => {
  it("waits as a pick does, and is dropped when it ends first", () => {
    const s = store({ themes });
    const written = localStorage["app-theme-paint"];
    s.preview(RETRO);
    expect(shown(s)).toBe("default");
    s.preview(null);
    sheets.arrive(HREF);
    expect(shown(s)).toBe("default");
    s.preview(RETRO);
    expect(shown(s)).toBe("retro in retro");
    expect(localStorage["app-theme-paint"]).toBe(written);
    s.preview(null);
    expect(shown(s)).toBe("default");
  });

  it("is prepared for without showing anything", () => {
    const s = store({ themes });
    const listener = vi.fn();
    s.subscribe(listener);
    s.prepare(DRACULA);
    s.prepare({ terminal: "follow" });
    s.prepare({ ui: { theme: "gone", mode: "light" } });
    expect(sheets.asked()).toEqual([]);
    s.prepare(RETRO);
    s.prepare(RETRO);
    expect(sheets.asked()).toEqual([HREF]);
    sheets.arrive(HREF);
    expect(shown(s)).toBe("default");
    expect(s.getPreview()).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    s.preview(RETRO);
    expect(shown(s)).toBe("retro in retro");
  });
});

describe("a theme without a skin", () => {
  it("shows the moment it is picked or previewed, whatever was on its way", () => {
    const s = store({ themes });
    s.preview(RETRO);
    s.preview(DRACULA);
    expect(s.getResolved()?.theme).toBe(dracula);
    expect(shown(s)).toBe("dracula");
    s.preview(null);
    expect(shown(s)).toBe("default");
    s.setPref(DRACULA);
    expect(shown(s)).toBe("dracula");
    expect(html.hasAttribute("data-skin")).toBe(false);
  });
});

describe("the page as a store starts", () => {
  const stored = () => localStorage.setItem("app-theme", JSON.stringify(RETRO));
  const guardLink = () => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.setAttribute("data-orz-skin", "retro");
    link.href = HREF;
    document.head.append(link);
    html.dataset.skin = "retro";
  };

  it("keeps the skin the paint guard dressed it in", async () => {
    stored();
    guardLink();
    sheets.arrive(HREF);
    const changes: MutationRecord[] = [];
    const observer = new MutationObserver((records) => {
      changes.push(...records);
    });
    observer.observe(html, { attributeFilter: ["data-skin"] });
    const s = store({ themes });
    expect(shown(s)).toBe("retro in retro");
    s.setPref(RETRO);
    await Promise.resolve();
    observer.disconnect();
    expect(changes).toEqual([]);
    expect(sheets.asked()).toEqual([HREF]);
  });

  // Nothing was on screen before it to stay.
  it("shows the pick's colours in the default look where the guard brought no skin, then the skin", () => {
    stored();
    const s = store({ themes });
    expect(shown(s)).toBe("retro");
    sheets.arrive(HREF);
    expect(shown(s)).toBe("retro in retro");
  });

  it("takes the skin off again while the guard's stylesheet is on its way, and waits for that one", () => {
    stored();
    guardLink();
    const s = store({ themes });
    expect(shown(s)).toBe("retro");
    expect(sheets.asked()).toEqual([HREF]);
    sheets.arrive(HREF);
    expect(shown(s)).toBe("retro in retro");
  });
});

describe("the sides of a theme", () => {
  it("each have their own look, so the OS may change it", () => {
    const os = stubDarkQuery(false);
    const half = dressed("half", { name: "half" }, ["dark"]);
    const s = store({ themes: [...themes, half] });
    s.setPref({ ui: { theme: "half", mode: "system" } });
    expect(shown(s)).toBe("half");
    os.set(true);
    expect(shown(s)).toBe("half in half");
    os.set(false);
    expect(shown(s)).toBe("half");
  });

  it("answer the OS while a skin is on its way", () => {
    const os = stubDarkQuery(false);
    const half = dressed("half", { name: "half", href: HREF }, ["light"]);
    const s = store({ themes: [...themes, half] });
    s.setPref(DRACULA);
    s.setPref({ ui: { theme: "half", mode: "system" } });
    expect(shown(s)).toBe("dracula");
    os.set(true);
    expect(shown(s)).toBe("half");
  });

  it("bring their skin to a custom theme based on them", () => {
    const mine: CustomTheme = {
      id: "custom-mine",
      label: "Mine",
      light: { base: { theme: "bundled" }, tokens: { primary: "red" } },
      dark: { base: { theme: "dracula" } },
    };
    const s = store({ themes });
    s.setCustomThemes([mine]);
    s.setPref({ ui: { theme: "custom-mine", mode: "light" } });
    expect(shown(s)).toBe("custom-mine in bundled");
    s.setPref({ ui: { theme: "custom-mine", mode: "dark" } });
    expect(shown(s)).toBe("custom-mine");
  });
});

describe("the elements a store marks", () => {
  it("say which look they hold on a root of its own and its portal, the default one too", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const s = store({ themes, root, storageKey: "mine" });
    const portal = s.getPortalContainer();
    const marks = () => [root.dataset.skin, portal?.dataset.skin];
    expect(marks()).toEqual(["", ""]);
    s.setPref({ ui: { theme: "bundled", mode: "light" } });
    expect(marks()).toEqual(["bundled", "bundled"]);
    expect(html.hasAttribute("data-skin")).toBe(false);
    s.dispose();
    expect(root.hasAttribute("data-skin")).toBe(false);
    root.remove();
  });

  it("say nothing of it under a store with a terminal alone", () => {
    html.dataset.skin = "mine";
    const root = document.createElement("div");
    store({ themes: undefined, terminalThemes: [ink] });
    store({ themes: undefined, terminalThemes: [ink], root });
    expect(html.dataset.skin).toBe("mine");
    expect(root.hasAttribute("data-skin")).toBe(false);
  });
});

describe("a skin's stylesheet", () => {
  it("is on the page once for every store, ahead of their rules", () => {
    const root = document.createElement("div");
    const page = store({ themes });
    const other = store({ themes, root, storageKey: "mine" });
    page.setPref(RETRO);
    other.setPref(RETRO);
    expect(sheets.asked()).toEqual([HREF]);
    expect([...document.head.children].map((el) => el.localName)).toEqual([
      "link",
      "style",
      "style",
    ]);
    sheets.arrive(HREF);
    expect(shown(page)).toBe("retro in retro");
    expect(other.getResolved()?.skin).toBe("retro");
  });

  it("takes the place of the one its skin had at another address, once it is here", () => {
    const s = store({ themes });
    s.setPref(RETRO);
    sheets.arrive(HREF);
    const next = dressed("retro", { name: "retro", href: "/retro-2.css" });
    s.setThemes([defaultTheme, next]);
    expect(sheets.asked()).toEqual([HREF, "/retro-2.css"]);
    expect(shown(s)).toBe("retro in retro");
    expect(s.getResolved()?.theme).toBe(retro);
    sheets.arrive("/retro-2.css");
    expect(sheets.asked()).toEqual(["/retro-2.css"]);
    expect(s.getResolved()?.theme).toBe(next);
  });

  it("changes nothing under a store disposed of while it waited", () => {
    const s = store({ themes });
    s.setPref(DRACULA);
    s.setPref(RETRO);
    s.dispose();
    sheets.arrive(HREF);
    expect(html.dataset.theme).toBe("dracula");
  });
});
