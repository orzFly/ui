import {
  type ColorScheme,
  defaultTheme,
  type TerminalTheme,
  type Theme,
} from "@orz/themes";
import { type PaintCache, paintCacheOf } from "./paint-cache.ts";
import { normalizePref, type ThemeSlots } from "./pref.ts";

/**
 * The guard's own: the canvas has the theme's background before the
 * stylesheet does. The store's rule leaves it out, because a background on
 * `<html>` stops body's from reaching the canvas.
 */
const PAGE_BACKGROUND = "background-color: var(--orz-background);";

/** The paint cookie's value, as JSON: each side's background the UI pick can show. */
export type PaintCookie = Partial<Record<ColorScheme, string>>;

// A colour as a token holds one: no `;`, braces, quotes or `<`, which could
// close the declaration, the rule or the <style> it lands in.
const COLOR = /^[\w#.,%()/+\- ]{1,100}$/;

/** An open `(` would swallow the rest of the stylesheet as a function's arguments. */
function balanced(color: string): boolean {
  let depth = 0;
  for (const c of color) {
    if (c === "(") depth++;
    else if (c === ")" && --depth < 0) return false;
  }
  return depth === 0;
}

function parseCookie(value: string): PaintCookie | null {
  // Frameworks hand a cookie over decoded or not; the store writes it encoded.
  for (const text of [value, safeDecode(value)]) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed === "object" && parsed !== null) {
        return parsed as PaintCookie;
      }
    } catch {
      // try the other form
    }
  }
  return null;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * CSS for a server to inline in `<head>`, from the value of the store's
 * `paintCookie`: the page's background and color scheme, chosen by the OS
 * when both sides are stored. Empty for a missing or malformed value.
 */
export function themePaintCookieStyle(
  value: string | null | undefined,
): string {
  if (!value) return "";
  const cookie = parseCookie(value);
  const side = (scheme: ColorScheme) => {
    const color = cookie?.[scheme];
    return typeof color === "string" && COLOR.test(color) && balanced(color)
      ? `html{background-color:${color};color-scheme:${scheme}}`
      : "";
  };
  const light = side("light");
  const dark = side("dark");
  if (light && dark) {
    return `${light}@media (prefers-color-scheme: dark){${dark}}`;
  }
  return light || dark;
}

/** Inside a `<script>`, so `<` is escaped: a key holding `</script>` would end it. */
function literal(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

const declarationsOf = (text = "") =>
  (text.match(/[^;]+;/g) ?? []).map((each) => each.trim());

/**
 * What the store shows a reader who never picked, as it would cache it. A UI side leaves out what
 * theme.css says of that side already, the default theme's own, but for the two a page is drawn
 * with before its stylesheet is here: most apps lead with that theme, and every page carries this.
 */
function firstPaint(slots: ThemeSlots): PaintCache | null {
  const first = paintCacheOf(normalizePref({}, slots), slots);
  const { ui, terminal } = first;
  if (ui === undefined) return terminal === undefined ? null : first;
  const baseline = paintCacheOf(
    { ui: { theme: defaultTheme.id, mode: "system" } },
    { themes: [defaultTheme] },
  ).ui;
  for (const scheme of ["light", "dark"] as const) {
    if (ui[scheme] === undefined) continue;
    const said = new Set(declarationsOf(baseline?.[scheme]));
    ui[scheme] = declarationsOf(ui[scheme])
      .filter(
        (each) =>
          /^(?:color-scheme|--orz-background):/.test(each) || !said.has(each),
      )
      .join(" ");
  }
  return first;
}

/**
 * A script for `<head>` that paints the persisted theme before the
 * bundle loads, so a dark-theme reload never flashes white. It replays the
 * declarations the store cached under `paintKey`, so neither it nor the page
 * needs the list it was picked from; the store adopts the `<style>` it inserts. A
 * theme's skin comes with it: the first frame waits for its stylesheet as for the
 * page's own, where the page is parsed with this script, inline or from a file that is
 * neither `async`, `defer` nor a module.
 *
 * A reader without a cache, on a first visit or where storage is off, is shown what the
 * store will show them, the first theme by the system's side, where the guard is given
 * the store's lists. Without them it cannot know, and leaves the page as the stylesheet
 * has it, light, until the store is up.
 */
export function themePaintGuardScript({
  storageKey,
  paintKey = `${storageKey}-paint`,
  themes,
  terminalThemes,
  skins = {},
}: {
  storageKey: string;
  paintKey?: string;
  /** The store's list for its UI slot. Only its first theme goes into the script. */
  themes?: readonly Theme[];
  /** The store's list for its terminal slot, read only without `themes`: beside a UI slot, a terminal nobody picked follows it. */
  terminalThemes?: readonly TerminalTheme[];
  /** Each skin's stylesheet in this build, by name. Absent, the guard takes the address the store last loaded, which a deploy may have removed. */
  skins?: Readonly<Record<string, string>>;
}): string {
  // `parsing`: of all that adds a stylesheet from a script, only a written one holds the first
  // frame in every browser, and only while the parser stands at this very script. Written from an
  // inline script at any other time it clears the page, so such a script has to be the last element
  // there is. From a file it is ignored then, never destructive, so `async` and `defer` are asked
  // only to spare the console a warning, and a write that left no link is made good below: a file
  // another script added in order (`async = false`) looks like one the parser waits for.
  // `document.write` throws where a page enforces Trusted Types.
  // `kind`: a pick without a cache was kept by a store that did not cache its declarations yet.
  // This one caches them as it is created, so such a page is painted late once.
  // On `error` the skin comes off, or its parts would be drawn by nobody; the store, once it is
  // here, tries again.
  return `(() => {
  try {
    const root = document.documentElement;
    const script = document.currentScript;
    const all = document.getElementsByTagName("*");
    const parsing =
      document.readyState === "loading" &&
      script &&
      (script.src
        ? !script.async && !script.defer
        : all[all.length - 1] === script);
    const read = (key) => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    };
    let cache = null;
    try {
      cache = JSON.parse(read(${literal(paintKey)}));
    } catch {}
    if (!cache) {
      const kind = read(${literal(`${storageKey}-kind`)});
      if (kind === "dark") root.classList.add("dark");
      if (kind !== null || read(${literal(storageKey)}) !== null) return;
      cache = ${literal(firstPaint({ themes, terminalThemes }))};
      if (!cache) return;
    }
    const pick = (side) => {
      if (!side) return null;
      const scheme =
        side.light && side.dark
          ? window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light"
          : side.light
            ? "light"
            : "dark";
      // A cache written before the names had their prefix; the store rewrites
      // it on creation, so one is read once.
      const text = (side[scheme] || "").replace(/--(?!orz-)/g, "--orz-");
      return { scheme, text };
    };
    const ui = pick(cache.ui);
    const terminal = pick(cache.terminal);
    const skin = ui && cache.ui.skins && cache.ui.skins[ui.scheme];
    if (skin) {
      const { name } = skin;
      const built = ${literal(skins)};
      const href = Object.hasOwn(built, name) ? built[name] : skin.href;
      if (href) {
        let link;
        if (parsing) {
          const text = (value) =>
            String(value).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
          try {
            document.write(
              '<link rel="stylesheet" data-orz-skin="' + text(name) + '" href="' + text(href) + '">',
            );
          } catch {}
          link = document.querySelector("link[data-orz-skin]");
        }
        if (!link) {
          link = document.createElement("link");
          link.rel = "stylesheet";
          link.setAttribute("data-orz-skin", name);
          link.href = href;
          document.head.append(link);
        }
        link.addEventListener("error", () => {
          link.remove();
          if (root.dataset.skin === name) delete root.dataset.skin;
        });
      }
      root.dataset.skin = name;
    }
    const style = document.createElement("style");
    style.setAttribute("data-orz-theme", "");
    // Doubled because a stylesheet <link> parsed after this script would
    // otherwise outrank it on order; the store rewrites it as plain :root
    // and moves it last.
    style.textContent =
      ":root:root { " + [ui && ui.text, ui && ${literal(PAGE_BACKGROUND)}, terminal && terminal.text].filter(Boolean).join(" ") + " }";
    document.head.append(style);
    if (ui) {
      root.classList.toggle("dark", ui.scheme === "dark");
      root.dataset.theme = cache.ui.theme;
      if (cache.ui.variant) root.dataset.variant = cache.ui.variant;
    }
    if (terminal) root.dataset.terminalTheme = cache.terminal.theme;
  } catch {}
})();`;
}
