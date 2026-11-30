import {
  AMOLED_VARIANT,
  builtinThemes,
  schemesOf,
  variantsOf,
} from "@orz/themes";
import {
  normalizePref,
  type ThemeMode,
  type ThemePick,
  type ThemePref,
} from "@orz/ui/theme";
import { describe, expect, it } from "vitest";
import {
  changedGlobals,
  decodePick,
  encodePick,
  encodeStyle,
  prefOf,
  type Slot,
  urlGlobals,
  withUrlGlobals,
} from "../.storybook/globals.ts";

const DEFAULT = builtinThemes[0].id;
const slots = { themes: builtinThemes, terminalThemes: builtinThemes };
const normalized = (pref: ThemePref) => normalizePref(pref, slots);

const pick = (theme: string, mode: ThemeMode, variant?: string): ThemePick =>
  variant === undefined ? { theme, mode } : { theme, mode, variant };
const amoled = (theme: string, mode: ThemeMode, variant?: string) => ({
  ...pick(theme, mode, variant),
  amoled: true,
});

// What the toolbar dropdowns offered before the real ThemeMenu, and the pick
// preview.tsx's prefOf made of each. Written out by hand: preview.tsx paints on
// import, so it cannot be loaded here.
const LEGACY_THEME: [string, ThemePick][] = [
  ["system", pick("default", "system")],
  ["default_light", pick("default", "light")],
  ["default_dark", pick("default", "dark")],
  ["picotera_light", pick("picotera", "light")],
  ["picotera_dark", pick("picotera", "dark")],
  ["solarized_light", pick("solarized", "light")],
  ["solarized_dark", pick("solarized", "dark")],
  ["vs_light", pick("vs", "light")],
  ["vs_dark", pick("vs", "dark")],
  ["github_light", pick("github", "light")],
  ["github_dark", pick("github", "dark")],
  ["catppuccin_light", pick("catppuccin", "light")],
  ["catppuccin_dark", pick("catppuccin", "dark")],
  ["gruvbox_light", pick("gruvbox", "light")],
  ["gruvbox_dark", pick("gruvbox", "dark")],
  ["dracula_dark", pick("dracula", "dark")],
  ["nord_dark", pick("nord", "dark")],
  ["tokyo-night_dark", pick("tokyo-night", "dark")],
  ["one-dark_dark", pick("one-dark", "dark")],
  ["monokai_dark", pick("monokai", "dark")],
  ["default_dark_amoled", amoled("default", "dark")],
  ["picotera_dark_amoled", amoled("picotera", "dark")],
  ["solarized_dark_amoled", amoled("solarized", "dark")],
  ["vs_dark_amoled", amoled("vs", "dark")],
  ["github_dark_amoled", amoled("github", "dark")],
  ["catppuccin_dark_amoled", amoled("catppuccin", "dark")],
  ["gruvbox_dark_amoled", amoled("gruvbox", "dark")],
  ["dracula_dark_amoled", amoled("dracula", "dark")],
  ["nord_dark_amoled", amoled("nord", "dark")],
  ["tokyo-night_dark_amoled", amoled("tokyo-night", "dark")],
  ["one-dark_dark_amoled", amoled("one-dark", "dark")],
  ["monokai_dark_amoled", amoled("monokai", "dark")],
];
// The terminal dropdown had "follow" and the plain palettes, no AMOLED.
const LEGACY_TERMINAL: [string, ThemePick | undefined][] = [
  ["follow", undefined],
  ...LEGACY_THEME.filter(
    ([value]) => value !== "system" && !value.endsWith("_amoled"),
  ),
];

/** Every pick ThemeMenu can commit on the built-ins, normalized. */
function everyPick(): ThemePick[] {
  const out: ThemePick[] = [];
  for (const theme of builtinThemes) {
    const schemes = schemesOf(theme);
    const modes: ThemeMode[] =
      schemes.length === 2 ? [...schemes, "system"] : schemes;
    for (const mode of modes) {
      for (const { id } of variantsOf(theme)) {
        if (id === AMOLED_VARIANT) continue;
        for (const each of [
          pick(theme.id, mode, id),
          amoled(theme.id, mode, id),
        ]) {
          const ui = normalized({ ui: each }).ui;
          if (ui && !out.some((p) => JSON.stringify(p) === JSON.stringify(ui)))
            out.push(ui);
        }
      }
    }
  }
  return out;
}

describe("legacy globals", () => {
  it.each(LEGACY_THEME)("theme %s decodes as before, and back", (value, p) => {
    expect(decodePick(value, "ui", DEFAULT)).toEqual(p);
    expect(encodePick(normalized({ ui: p }).ui, "ui", DEFAULT)).toBe(value);
  });

  it.each(LEGACY_TERMINAL)(
    "terminal %s decodes as before, and back",
    (value, p) => {
      expect(decodePick(value, "terminal", DEFAULT)).toEqual(p);
      const terminal = normalized({
        ui: pick(DEFAULT, "system"),
        terminal: p,
      }).terminal;
      expect(encodePick(terminal, "terminal", DEFAULT)).toBe(value);
    },
  );

  it("reads both globals at once, a missing one as its initial value", () => {
    expect(
      prefOf({ theme: "nord_dark", terminal: "github_light" }, DEFAULT),
    ).toEqual({
      ui: pick("nord", "dark"),
      terminal: pick("github", "light"),
    });
    expect(prefOf({}, DEFAULT)).toEqual({ ui: pick(DEFAULT, "system") });
  });
});

describe("round trip", () => {
  const picks = everyPick();

  it("covers the system mode, the variants and AMOLED", () => {
    expect(picks).toContainEqual(pick("github", "system"));
    expect(picks).toContainEqual(amoled("github", "system"));
    expect(picks).toContainEqual(amoled("nord", "dark"));
    expect(picks).toContainEqual(pick("catppuccin", "system", "frappe"));
    expect(picks).toContainEqual(amoled("catppuccin", "system", "frappe"));
    expect(picks.some((p) => p.theme === "nord" && p.mode === "system")).toBe(
      false,
    );
  });

  it.each(["ui", "terminal"] as Slot[])(
    "loses nothing in the %s slot",
    (slot) => {
      for (const p of picks) {
        const value = encodePick(p, slot, DEFAULT);
        expect(decodePick(value, slot, DEFAULT)).toEqual(p);
      }
    },
  );

  it("encodes the new values", () => {
    expect(encodePick(pick("github", "system"), "ui", DEFAULT)).toBe(
      "github_system",
    );
    expect(encodePick(amoled("github", "system"), "ui", DEFAULT)).toBe(
      "github_system_amoled",
    );
    expect(
      encodePick(amoled("catppuccin", "dark", "frappe"), "ui", DEFAULT),
    ).toBe("catppuccin_dark_frappe_amoled");
    expect(encodePick(amoled(DEFAULT, "system"), "ui", DEFAULT)).toBe(
      `${DEFAULT}_system_amoled`,
    );
    expect(encodePick(pick(DEFAULT, "system"), "terminal", DEFAULT)).toBe(
      `${DEFAULT}_system`,
    );
  });

  it("reads a variant and AMOLED together", () => {
    expect(decodePick("catppuccin_dark_frappe_amoled", "ui", DEFAULT)).toEqual(
      amoled("catppuccin", "dark", "frappe"),
    );
    expect(decodePick("catppuccin_dark_frappe", "ui", DEFAULT)).toEqual(
      pick("catppuccin", "dark", "frappe"),
    );
  });

  it.each([
    pick("custom-ab12cd34", "dark"),
    amoled("custom-ab12cd34", "system"),
    amoled("custom-ab12cd34", "dark", "dim"),
    pick("custom-z9", "light"),
  ])("carries custom id $theme", (p) => {
    for (const slot of ["ui", "terminal"] as Slot[]) {
      expect(decodePick(encodePick(p, slot, DEFAULT), slot, DEFAULT)).toEqual(
        p,
      );
    }
  });

  it("stays inside Storybook's URL charset", () => {
    for (const p of picks) {
      for (const slot of ["ui", "terminal"] as Slot[]) {
        expect(encodePick(p, slot, DEFAULT)).toMatch(/^[a-zA-Z0-9 _-]*$/);
      }
    }
    expect(encodePick(undefined, "terminal", DEFAULT)).toBe("follow");
  });
});

describe("the style global", () => {
  it("reads the default style as no style, and another as the pref's", () => {
    expect(prefOf({ style: "default" }, DEFAULT)).toEqual({
      ui: pick(DEFAULT, "system"),
    });
    expect(prefOf({ theme: "nord_dark", style: "bevel" }, DEFAULT)).toEqual({
      ui: pick("nord", "dark"),
      style: "bevel",
    });
    expect(encodeStyle({})).toBe("default");
    expect(encodeStyle({ style: "bevel" })).toBe("bevel");
  });

  it("drops a value that is no style id", () => {
    expect(prefOf({ style: "a:b" }, DEFAULT)).not.toHaveProperty("style");
    expect(prefOf({ style: 3 }, DEFAULT)).not.toHaveProperty("style");
  });

  it("hands back the picks the store remembers per style", () => {
    const uiByStyle = { bevel: pick("nord", "dark") };
    expect(prefOf({}, DEFAULT, uiByStyle).uiByStyle).toBe(uiByStyle);
  });

  it("is written when the style changes, with the theme it lands on", () => {
    const ui = pick("nord", "dark");
    expect(
      changedGlobals(
        { ui },
        { ui: pick("bevel-day", "dark"), style: "bevel" },
        {},
        DEFAULT,
      ),
    ).toEqual({ theme: "bevel-day_dark", style: "bevel" });
    expect(changedGlobals({ ui, style: "bevel" }, { ui }, {}, DEFAULT)).toEqual(
      { style: "default" },
    );
    expect(
      changedGlobals(
        { ui },
        { ui, style: "bevel" },
        { style: "bevel" },
        DEFAULT,
      ),
    ).toEqual({});
  });

  it("travels in the URL", () => {
    const url = withUrlGlobals("iframe.html", { style: "bevel" });
    expect(urlGlobals(url.slice(url.indexOf("?")))).toEqual({ style: "bevel" });
  });
});

describe("urlGlobals", () => {
  it("reads the theme keys out of Storybook's globals parameter", () => {
    expect(
      urlGlobals(
        "?path=/story/x&globals=backgrounds.value:dark;theme:github_system_amoled;terminal:custom-ab12cd34_dark",
      ),
    ).toEqual({
      theme: "github_system_amoled",
      terminal: "custom-ab12cd34_dark",
    });
  });

  it("reads the encoded form an iframe URL carries", () => {
    expect(urlGlobals("?id=x&globals=theme%3Anord_dark")).toEqual({
      theme: "nord_dark",
    });
  });

  it("is empty without the parameter", () => {
    expect(urlGlobals("")).toEqual({});
    expect(urlGlobals("?globals=")).toEqual({});
  });
});

describe("withUrlGlobals", () => {
  const globals = { theme: "dracula_dark_amoled", terminal: "follow" };

  it("adds the parameter urlGlobals reads back", () => {
    const url = withUrlGlobals("iframe.html", globals);
    expect(url.startsWith("iframe.html?globals=")).toBe(true);
    expect(urlGlobals(url.slice(url.indexOf("?")))).toEqual(globals);
  });

  it("keeps the base URL's other parameters and replaces its globals", () => {
    const url = withUrlGlobals(
      "/sb/iframe.html?foo=1&globals=theme:nord_dark",
      { theme: "system" },
    );
    const params = new URLSearchParams(url.slice(url.indexOf("?")));
    expect(url.startsWith("/sb/iframe.html?")).toBe(true);
    expect(params.get("foo")).toBe("1");
    expect(params.get("globals")).toBe("theme:system");
  });

  it("leaves the parameter out with no globals", () => {
    expect(withUrlGlobals("iframe.html?globals=theme:x", {})).toBe(
      "iframe.html",
    );
  });
});

describe("garbage", () => {
  it.each(["", "x", "github_purple", "github_dark_", "_dark", 42, undefined])(
    "%j decodes to no pick",
    (value) => {
      expect(decodePick(value, "ui", DEFAULT)).toBeUndefined();
      expect(decodePick(value, "terminal", DEFAULT)).toBeUndefined();
    },
  );

  it("takes follow and system only in their own slot", () => {
    expect(decodePick("follow", "ui", DEFAULT)).toBeUndefined();
    expect(decodePick("system", "terminal", DEFAULT)).toBeUndefined();
  });
});

describe("changedGlobals", () => {
  const ui = pick("nord", "dark");
  const terminal = pick("github", "light");

  it("writes only the slot that changed", () => {
    expect(
      changedGlobals(
        { ui, terminal },
        { ui: pick("vs", "light"), terminal },
        {},
        DEFAULT,
      ),
    ).toEqual({ theme: "vs_light" });
    expect(changedGlobals({ ui }, { ui, terminal }, {}, DEFAULT)).toEqual({
      terminal: "github_light",
    });
    expect(changedGlobals({ ui, terminal }, { ui }, {}, DEFAULT)).toEqual({
      terminal: "follow",
    });
  });

  it("leaves a terminal pick normalization dropped alone on a UI commit", () => {
    // The URL holds terminal: custom-ab12cd34_dark, which this browser lacks,
    // so both normalized prefs have no terminal pick.
    const last = { theme: "nord_dark", terminal: "custom-ab12cd34_dark" };
    expect(
      changedGlobals({ ui }, { ui: pick("vs", "light") }, last, DEFAULT),
    ).toEqual({
      theme: "vs_light",
    });
  });

  it("writes nothing for an unchanged commit", () => {
    expect(
      changedGlobals({ ui, terminal }, { ui, terminal }, {}, DEFAULT),
    ).toEqual({});
  });

  it("drops a key already equal to last", () => {
    expect(
      changedGlobals(
        { ui, terminal },
        { ui: pick("vs", "light"), terminal: pick("vs", "dark") },
        { theme: "vs_light" },
        DEFAULT,
      ),
    ).toEqual({ terminal: "vs_dark" });
  });
});
