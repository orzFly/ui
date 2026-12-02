// @vitest-environment happy-dom
import { recognizeCommandLine } from "@orz/query";
import { builtinThemes } from "@orz/themes";
import { createThemeStore, type ThemeStore } from "@orz/ui/theme";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SITE_STYLES } from "../src/head.ts";
import {
  runSiteCommand,
  type SiteState,
  siteCommands,
  siteExamples,
  siteProviders,
  summaryOf,
} from "../src/site-commands.ts";
import { type Sizes, setSizes } from "../src/site-sizes.ts";

let store: ThemeStore;
let sizes: Sizes;

beforeEach(() => {
  store = createThemeStore({
    storageKey: "site-commands-test",
    themes: builtinThemes,
    terminalThemes: builtinThemes,
    styles: SITE_STYLES,
  });
  sizes = "auto";
});
afterEach(() => {
  store.dispose();
  setSizes("auto");
  localStorage.clear();
});

/** The site as it stands, as the header's box reads it. */
function state(): SiteState {
  return {
    pref: store.getPref(),
    themes: store.getThemes(),
    styles: store.getStyles(),
    style: store.getStyle(),
    sizes,
    setPref: (next) => store.setPref(next),
    setStyle: (id) => store.setStyle(id),
    setSizes: (next) => {
      sizes = next;
      setSizes(next);
    },
  };
}

function line(text: string) {
  const now = state();
  return recognizeCommandLine(text, siteCommands(now), siteProviders(now));
}

/** Runs a line that compiles; returns its undo. */
function run(text: string): () => void {
  const compiled = line(text)?.compiled;
  if (compiled == null) throw new Error(`${text} does not run`);
  return runSiteCommand(compiled, state());
}

const look = () => {
  const pref = store.getPref();
  return {
    style: store.getStyle(),
    theme: pref.ui?.theme,
    mode: pref.ui?.mode,
    pointer: document.documentElement.getAttribute("data-pointer"),
  };
};

describe("the site's commands", () => {
  it.each([
    ["/theme dracula", { theme: "dracula" }],
    ["/style raymond", { style: "raymond", theme: "windows-standard" }],
    ["/mode dark", { mode: "dark" }],
    ["/dark", { mode: "dark" }],
    ["/light", { mode: "light" }],
    ["/sizes touch", { pointer: "coarse" }],
    ["/touch", { pointer: "coarse" }],
    ["/pointer", { pointer: "fine" }],
  ])("run %s, and undo it to the look before", (text, after) => {
    const before = look();
    const undo = run(text);
    expect(look()).toMatchObject(after);
    undo();
    expect(look()).toEqual(before);
  });

  it("switch style along with a theme of another style, and back", () => {
    run("/theme nord");
    run("/theme windows-standard");
    expect(look()).toMatchObject({
      style: "raymond",
      theme: "windows-standard",
      mode: "light",
    });
    run("/style default");
    expect(look()).toMatchObject({ style: "default", theme: "nord" });
  });

  it("refuse a mode the theme has no palette for", () => {
    run("/style raymond");
    expect(line("/dark")).toMatchObject({
      compiled: null,
      reason: "Windows Standard has no dark palette.",
    });
    expect(line("/mode auto")?.reason).toBe(
      "Windows Standard has no dark palette.",
    );
  });

  it("refuse what would change nothing, saying it is so already", () => {
    run("/theme dracula");
    expect(line("/theme dracula")?.reason).toBe("Theme is already Dracula.");
    expect(line("/style default")?.reason).toBe("Style is already Default.");
    run("/touch");
    expect(line("/sizes touch")?.reason).toBe("Sizes are already Touch.");
  });

  it("say what each is set to now, and what one found by a word does", () => {
    run("/theme dracula");
    const commands = siteCommands(state());
    expect(commands.commands.map((c) => [c.name, c.detail])).toEqual([
      ["theme", "Dracula"],
      ["style", "Default"],
      ["mode", "Dark"],
      ["sizes", "Auto"],
      ["light", "Light mode"],
      ["dark", "Dark mode"],
      ["touch", "Touch sizes"],
      ["pointer", "Pointer sizes"],
    ]);
    const nord = line("/theme nord");
    expect(nord?.command.summarize(nord.args)).toBe("Nord theme");
  });

  it("offer the style's themes first, the others with their style's name", () => {
    const options = siteProviders(state()).theme;
    const values =
      options && "options" in options ? (options.options ?? []) : [];
    const at = (id: string) => values.findIndex((o) => o.value === id);
    expect(at("dracula")).toBeLessThan(at("windows-standard"));
    expect(values.find((o) => o.value === "dracula")?.hint).toBeUndefined();
    expect(values.find((o) => o.value === "vs")?.hint).toBe("Visual Studio");
    expect(values.find((o) => o.value === "windows-standard")?.hint).toBe(
      "Windows Standard · Raymond",
    );
  });

  it("put what ran in the toast's words", () => {
    const compiled = line("/theme dracula")?.compiled;
    expect(compiled && summaryOf(compiled, state())).toBe("Theme: Dracula");
    const touch = line("/touch")?.compiled;
    expect(touch && summaryOf(touch, state())).toBe("Sizes: Touch");
  });
});

describe("the examples", () => {
  const lines = (coarse = false) =>
    siteExamples(state(), coarse).map((e) => `${e.line} · ${e.hint}`);

  it("are a style, a theme, touch sizes and a demo, at first", () => {
    expect(lines()).toEqual([
      "/style raymond · Raymond style",
      "/theme dracula · Dracula theme",
      "/touch · Touch sizes",
      "in:demos mail · Mail demo",
    ]);
  });

  it("turn to the way back once there", () => {
    run("/style raymond");
    expect(lines()[0]).toBe("/style default · Default style");
    // Dracula is a default-style theme: the example says it takes the style along.
    expect(lines()[1]).toBe("/theme dracula · Dracula theme · Default style");
    run("/theme dracula");
    expect(lines()[1]).toBe("/theme default · Tessera theme");
    run("/touch");
    expect(lines()[2]).toBe("/sizes auto · Auto sizes");
  });

  it("leave touch sizes out where the device is coarse already", () => {
    expect(lines(true)).toEqual([
      "/style raymond · Raymond style",
      "/theme dracula · Dracula theme",
      "in:demos mail · Mail demo",
    ]);
  });
});
