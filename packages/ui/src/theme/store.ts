import {
  type AnyCustomTheme,
  type ColorScheme,
  composeTerminalTheme,
  composeTheme,
  isCustomTerminalTheme,
  isUiTheme,
  renderDeclarations,
  renderPageAnsiDeclarations,
  renderTerminalDeclarations,
  resolvePalette,
  resolveTerminal,
  type TerminalTheme,
  type TerminalTokens,
  type Theme,
  type Tokens,
} from "@orz/themes";
import { parseCustomThemes } from "./custom.ts";
import { atOnce, fadeOver } from "./fade.ts";
import {
  optionsOf,
  type PaintCache,
  type PaintSide,
  paintCacheOf,
  schemesFor,
} from "./paint-cache.ts";
import type { PaintCookie } from "./paint-guard.ts";
import {
  fitPick,
  normalizePref,
  readStoredPref,
  type ThemeMode,
  type ThemePick,
  type ThemePref,
} from "./pref.ts";
import { hasSkin, loadSkin } from "./skin.ts";

const DARK_QUERY = "(prefers-color-scheme: dark)";
// The <html> rule's element carries an empty value, as the paint guard's
// does; a store on its own root marks its element with that root's id.
const STYLE_SELECTOR = 'style[data-orz-theme=""]';
// Shared, so a missing slot's getter is as stable a snapshot as the others.
const NO_THEMES: readonly Theme[] = Object.freeze([]);
const NO_TERMINAL_THEMES: readonly TerminalTheme[] = Object.freeze([]);
let nextRootId = 0;

/** What is on screen. While a pick waits for its skin's stylesheet, that is what was there before it. */
export interface ResolvedTheme {
  theme: Theme;
  colorScheme: ColorScheme;
  /** The variant the active side shows ("default" when the picked one is not defined there). */
  variant: string;
  /** True when the side on screen is drawn in AMOLED. */
  amoled: boolean;
  /** The pick shown, fitted to `theme`: the committed one, or a preview's. */
  pick: ThemePick;
  /** The skin on screen; null for the default look. */
  skin: string | null;
}

export interface ResolvedTerminalTheme {
  /** True when no terminal pick exists and the terminal shows the UI palette's terminal tokens. */
  following: boolean;
  theme: TerminalTheme;
  colorScheme: ColorScheme;
  variant: string;
  /** True when the terminal on screen is drawn in AMOLED. */
  amoled: boolean;
  tokens: TerminalTokens;
}

/** A pick by id, or an unsaved theme carried as an object (the editor's draft). */
export type PreviewPick =
  | ThemePick
  | {
      theme: TerminalTheme;
      mode: ThemeMode;
      variant?: string;
      amoled?: boolean;
    };

export interface ThemePreview {
  ui?: PreviewPick;
  /** "follow" previews the terminal following the (shown) UI. */
  terminal?: PreviewPick | "follow";
}

export interface ThemeStoreOptions {
  /** localStorage key holding the pref as JSON. Name it after the app; there is no default. */
  storageKey: string;
  /** localStorage key holding the paint cache. Default `${storageKey}-paint`. */
  paintKey?: string;
  /** The UI slot. Non-empty when given; on a duplicate id the first entry wins. */
  themes?: readonly Theme[];
  /** The terminal slot. Same rules. */
  terminalThemes?: readonly TerminalTheme[];
  /**
   * Where the attributes and `.dark` are written. Default `<html>`. Another element, given a UI
   * slot, is a root of its own: what is inside it takes this store's theme rather than the
   * page's, and is drawn as `<body>` is. Classes on the element itself still answer to the
   * page, so make it a wrapper.
   */
  root?: HTMLElement;
  /** localStorage key holding the custom themes as JSON. Default `${storageKey}-custom`. */
  customStorageKey?: string;
  /** false: the store never reads or writes custom themes in localStorage; the app owns them. Default true. */
  persistCustomThemes?: boolean;
  /**
   * false: the store never reads, writes or follows the pref in localStorage (`storageKey`); the
   * app owns the committed pick, for example in a URL or on its server. Until the app's first
   * `setPref`, the store shows the pick the paint cache last painted. The paint cache and custom
   * themes are unaffected. Default true.
   */
  persistPref?: boolean;
  /**
   * A cookie name: the store also writes the committed UI pick's background and color scheme
   * there, for a server to paint with `themePaintCookieStyle()` before any script runs. Default:
   * no cookie.
   */
  paintCookie?: string;
}

export interface ThemeStore {
  /** Normalized; the same object until it changes. Its mode is the one asked for, which a theme with one side may not show: `getResolved().pick` is what shows. A pick is here at once, though its skin's stylesheet may keep it off the screen for a while. */
  getPref(): ThemePref;
  /** What is shown, the preview included. null in a terminal-only store. The same object until it changes. */
  getResolved(): ResolvedTheme | null;
  /** What is shown, the preview included. The same object until it changes. */
  getTerminal(): ResolvedTerminalTheme;
  /** [] without a UI slot. The composed custom themes first, then the base list. */
  getThemes(): readonly Theme[];
  /** [] without a terminal slot. The composed custom themes first (UI ones only when there is a UI slot too), then the base list. */
  getTerminalThemes(): readonly TerminalTheme[];
  /**
   * Normalizes, persists, applies, notifies. Clears the preview. Where the page can be faded over to
   * the new theme, it is on screen, on the root and in `getResolved()` a frame later, and
   * subscribers are told again then.
   */
  setPref(next: ThemePref): void;
  /**
   * Shows `next` without persisting it; `null` shows the committed pick again.
   * A slot absent from `next` shows its committed pick. Throws when `next.ui`
   * carries an object that is not a UI theme (`isUiTheme`).
   */
  preview(next: ThemePreview | null): void;
  /** The active preview, or null. The same object until it changes. */
  getPreview(): ThemePreview | null;
  /** Loads what `preview(next)` or a pick of it would need, a skin's stylesheet, and shows nothing. */
  prepare(next: ThemePreview): void;
  /** Only on a store with a UI slot; non-empty. Replaces the base list. */
  setThemes(next: readonly Theme[]): void;
  /** Only on a store with a terminal slot; non-empty. Replaces the base list. */
  setTerminalThemes(next: readonly TerminalTheme[]): void;
  /** Every stored custom theme of both kinds, including those that compose to null. The same array until it changes. */
  getCustomThemes(): readonly AnyCustomTheme[];
  /**
   * Replaces the list, persists it (unless `persistCustomThemes: false`),
   * re-composes the theme lists, notifies. Throws on an id that repeats or
   * equals a base theme's id.
   */
  setCustomThemes(next: readonly AnyCustomTheme[]): void;
  subscribe(listener: () => void): () => void;
  /**
   * Where overlays opened inside a root of its own portal: an element at the end of `<body>` that
   * the store marks and paints as it does the root. null for a store on `<html>`, a terminal-only
   * store, and outside a browser. `ThemeProvider` hands it to every `@orz/ui` overlay.
   */
  getPortalContainer(): HTMLElement | null;
  /**
   * Detaches the media-query and cross-tab listeners, and clears the preview. On a root of its
   * own, removes the rule, the root's marks as a root and of its skin, and the portal container.
   */
  dispose(): void;
}

function slot<T extends { id: string }>(
  list: readonly T[] | undefined,
  name: string,
): T[] | undefined {
  if (list === undefined) return undefined;
  if (list.length === 0) throw new Error(`createThemeStore: ${name} is empty`);
  const seen = new Set<string>();
  return list.filter((t) => !seen.has(t.id) && seen.add(t.id) !== undefined);
}

/** A pick and the theme it names (or carries), fitted to each other. */
interface Shown<T extends TerminalTheme> {
  theme: T;
  pick: ThemePick;
}

function find<T extends TerminalTheme>(
  list: readonly T[],
  pick: PreviewPick,
): Shown<T> | null {
  const theme =
    typeof pick.theme === "string"
      ? list.find((t) => t.id === pick.theme)
      : (pick.theme as T);
  if (theme === undefined) return null;
  const fitted: ThemePick = { theme: theme.id, mode: pick.mode };
  if (pick.variant !== undefined) fitted.variant = pick.variant;
  if (pick.amoled === true) fitted.amoled = true;
  return { theme, pick: fitPick(fitted, theme) };
}

/** What is drawn, and what it was chosen from. */
interface Screen {
  ui: Shown<Theme> | null;
  resolved: ResolvedTheme | null;
  uiTokens: Tokens | null;
  uiTerminal: TerminalTokens | null;
  /** null for a terminal that follows the UI. */
  ownTerminal: Shown<TerminalTheme> | null;
  /** null until the store has drawn once. */
  terminal: ResolvedTerminalTheme | null;
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * The theme state for one app: the pref, its persistence, and the
 * `<style data-orz-theme>` rule and root attributes that paint it. Applies
 * the stored theme as soon as it is created, which is the one side effect
 * importing this package never has.
 *
 * Outside a browser it only remembers the pref, so server rendering and
 * tests can create one.
 */
export function createThemeStore({
  storageKey,
  paintKey = `${storageKey}-paint`,
  themes: initialThemes,
  terminalThemes: initialTerminalThemes,
  root,
  customStorageKey = `${storageKey}-custom`,
  persistCustomThemes = true,
  persistPref = true,
  paintCookie,
}: ThemeStoreOptions): ThemeStore {
  if (initialThemes === undefined && initialTerminalThemes === undefined) {
    throw new Error("createThemeStore: pass themes, terminalThemes or both");
  }
  let baseThemes = slot(initialThemes, "themes");
  let baseTerminalThemes = slot(initialTerminalThemes, "terminalThemes");
  let customs: readonly AnyCustomTheme[] = [];
  // What the slots show: the composed custom themes, then the base list.
  let themes = baseThemes;
  let terminalThemes = baseTerminalThemes;

  const browser = typeof window !== "undefined";
  const media =
    browser && typeof window.matchMedia === "function"
      ? window.matchMedia(DARK_QUERY)
      : null;
  const target = root ?? (browser ? document.documentElement : null);
  const ownRoot =
    browser && root !== undefined && root !== document.documentElement;
  // Each store on its own root scopes its rule to that root, so two such
  // stores never repaint each other's.
  const rootId = ownRoot ? `r${nextRootId++}` : "";
  const listeners = new Set<() => void>();

  // What was asked for, kept apart from the normalized pref so a theme that
  // arrives later through setThemes (a custom one) gets its pick back.
  let requested: ThemePref = {};
  let pref: ThemePref = {};
  let screen: Screen = {
    ui: null,
    resolved: null,
    uiTokens: null,
    uiTerminal: null,
    ownTerminal: null,
    terminal: null,
  };
  // Whether the page is about to change, once the browser has its picture of it as it is.
  let changing = false;
  let shown: ThemePreview | null = null;
  // The UI pick asked for, which is not on screen while its skin's stylesheet is on its way.
  let wantedUi: Shown<Theme> | null = null;
  let waitingFor: string | null = null;
  // The stylesheet that did not come for the pick on screen, which only another pick asks for again.
  let gaveUp: string | null = null;

  const slots = () => ({ themes, terminalThemes });
  // A missing pick falls back to the first base theme: adding a custom theme
  // must not change what a user who never picked sees.
  const fallback = () => ({
    themes: baseThemes,
    terminalThemes: baseTerminalThemes,
  });
  const persistsCustom = browser && persistCustomThemes;
  const persists = browser && persistPref;
  const baseIds = () =>
    new Set(
      [...(baseThemes ?? []), ...(baseTerminalThemes ?? [])].map((t) => t.id),
    );

  function recompose() {
    const base = [...(baseThemes ?? []), ...(baseTerminalThemes ?? [])];
    const taken = baseIds();
    const uiRun: Theme[] = [];
    const terminalRun: TerminalTheme[] = [];
    for (const custom of customs) {
      // A stored list skips setCustomThemes' checks, and a base list may gain
      // a custom's id later: the id stays with whichever theme had it first.
      if (taken.has(custom.id)) continue;
      if (isCustomTerminalTheme(custom)) {
        const theme = composeTerminalTheme(custom, base);
        if (theme === null) continue;
        taken.add(theme.id);
        terminalRun.push(theme);
      } else {
        const theme = composeTheme(custom, base);
        if (theme === null) continue;
        taken.add(theme.id);
        uiRun.push(theme);
        // Without a UI slot a UI custom theme shows nowhere, as a terminal
        // one does without a terminal: the editor there cannot open it.
        if (baseThemes) terminalRun.push(theme);
      }
    }
    themes = baseThemes && [...uiRun, ...baseThemes];
    terminalThemes = baseTerminalThemes && [
      ...terminalRun,
      ...baseTerminalThemes,
    ];
  }

  function readCustom(): readonly AnyCustomTheme[] {
    try {
      return parseCustomThemes(localStorage.getItem(customStorageKey));
    } catch {
      return [];
    }
  }

  function readStored(): ThemePref {
    try {
      return readStoredPref(localStorage.getItem(storageKey));
    } catch {
      // storage may be unavailable (private mode)
      return {};
    }
  }

  /**
   * The pick the paint cache records. A side cached under both schemes was
   * under system; fitted to its theme, this is the pick that was painted.
   */
  function readPainted(): ThemePref {
    const pickOf = (side: PaintSide | undefined): ThemePick | undefined => {
      if (typeof side?.theme !== "string") return undefined;
      const mode: ThemeMode =
        side.light && side.dark ? "system" : side.light ? "light" : "dark";
      const pick: ThemePick = { theme: side.theme, mode };
      if (typeof side.variant === "string") pick.variant = side.variant;
      if (side.amoled === true) pick.amoled = true;
      return pick;
    };
    try {
      const cache: PaintCache | null = JSON.parse(
        localStorage.getItem(paintKey) ?? "null",
      );
      const out: ThemePref = {};
      const ui = pickOf(cache?.ui);
      const terminal = pickOf(cache?.terminal);
      if (ui) out.ui = ui;
      if (terminal) out.terminal = terminal;
      return out;
    } catch {
      return {};
    }
  }

  function renormalize() {
    const next = normalizePref(requested, slots(), fallback());
    if (!same(next, pref)) pref = next;
  }

  function schemeOf(mode: ThemeMode): ColorScheme {
    if (mode !== "system") return mode;
    return media?.matches ? "dark" : "light";
  }

  /** The preview's pick for a slot where it names one that exists, else the committed one. */
  function pickFor<T extends TerminalTheme>(
    list: readonly T[],
    previewed: PreviewPick | undefined,
    committed: ThemePick | undefined,
  ): Shown<T> | null {
    return (
      (previewed && find(list, previewed)) ??
      (committed ? find(list, committed) : null)
    );
  }

  /**
   * Puts the UI pick asked for in `next`, its colours and its skin together. False while the skin's
   * stylesheet is on its way: what is on screen stays whole, and `onSkin` tries again.
   */
  function resolveUi(next: Screen): boolean {
    waitingFor = null;
    if (wantedUi === null) return true;
    const { theme, pick } = wantedUi;
    const colorScheme = schemeOf(pick.mode);
    const palette = resolvePalette(
      theme,
      colorScheme,
      pick.variant,
      optionsOf(pick),
    );
    if (palette === null) return true;
    const { skin } = palette;
    const href = skin?.href ?? null;
    if (href !== gaveUp) gaveUp = null;
    const ready = !browser || skin === undefined || hasSkin(skin);
    if (!ready && gaveUp === null && !disposed) {
      waitingFor = href;
      loadSkin(skin, onSkin);
      // As a store starts there is nothing on screen to keep.
      if (next.resolved !== null) return false;
    }
    next.ui = wantedUi;
    next.uiTokens = palette.tokens;
    next.uiTerminal = palette.terminal;
    const resolved: ResolvedTheme = {
      theme,
      colorScheme,
      variant: palette.variant,
      amoled: palette.amoled,
      pick,
      skin: ready && skin !== undefined ? skin.name : null,
    };
    // Keep the old object when nothing moved, so useSyncExternalStore
    // readers do not re-render on an OS switch that changes nothing.
    if (!sameResolved(next.resolved, resolved)) next.resolved = resolved;
    return true;
  }

  function onSkin(href: string, ok: boolean) {
    if (disposed || waitingFor !== href) return;
    if (!ok) gaveUp = href;
    show(shown === null);
    notify();
  }

  /** What the picks, and the preview over them, ask to have on screen. */
  function resolve(): Screen {
    const next = { ...screen };
    wantedUi = themes ? pickFor(themes, shown?.ui, pref.ui) : null;
    const isShown = resolveUi(next);
    const terminalPreview = shown?.terminal;
    // Following needs a UI to follow; a terminal-only store ignores it.
    const own =
      !terminalThemes || (terminalPreview === "follow" && themes)
        ? null
        : pickFor(
            terminalThemes,
            terminalPreview === "follow" ? undefined : terminalPreview,
            pref.terminal,
          );
    // One that follows waits with the UI, or it would change twice.
    if (own === null && !isShown) return next;
    next.ownTerminal = own;

    let terminal: ResolvedTerminalTheme;
    if (own) {
      const { theme, pick } = own;
      const colorScheme = schemeOf(pick.mode);
      const palette = resolveTerminal(
        theme,
        colorScheme,
        pick.variant,
        optionsOf(pick),
      );
      terminal = {
        following: false,
        theme,
        colorScheme,
        variant: palette?.variant ?? "default",
        amoled: palette?.amoled ?? false,
        tokens: palette?.terminal ?? (next.uiTerminal as TerminalTokens),
      };
    } else {
      const ui = next.resolved as ResolvedTheme;
      terminal = {
        following: true,
        theme: ui.theme,
        colorScheme: ui.colorScheme,
        variant: ui.variant,
        amoled: ui.amoled,
        tokens: next.uiTerminal as TerminalTokens,
      };
    }
    if (!sameTerminal(next.terminal, terminal)) next.terminal = terminal;
    return next;
  }

  let style: HTMLStyleElement | null = null;
  function styleElement(): HTMLStyleElement {
    if (style?.isConnected) return style;
    // The paint guard's element is adopted rather than doubled; a store on
    // its own root keeps an element of its own, so it never repaints <html>.
    const found = ownRoot
      ? null
      : document.head.querySelector<HTMLStyleElement>(STYLE_SELECTOR);
    style = found ?? document.createElement("style");
    style.setAttribute("data-orz-theme", rootId);
    // Last in <head>, so the rule outranks the stylesheet's own :root/.dark
    // baseline, which ties with it on specificity.
    document.head.append(style);
    return style;
  }

  function paint() {
    if (target === null || screen.terminal === null) return;
    const { resolved, uiTokens, uiTerminal, ownTerminal, terminal } = screen;
    const declarations: string[] = [];
    if (resolved !== null && uiTokens !== null) {
      declarations.push(renderDeclarations(uiTokens, resolved.colorScheme));
    }
    declarations.push(renderTerminalDeclarations(terminal.tokens));
    if (ownTerminal && uiTerminal !== null) {
      declarations.push(renderPageAnsiDeclarations(uiTerminal));
    }
    const selector = ownRoot ? `[data-orz-theme-root="${rootId}"]` : ":root";
    const rule = `${selector} { ${declarations.join(" ")} }`;
    const element = styleElement();
    // The same rule written again restyles the page all the same, as a pick of what the menu
    // previews would.
    if (element.textContent !== rule) element.textContent = rule;

    mark(target);
    if (portal !== null) mark(portal);
  }

  function mark(el: HTMLElement) {
    const { ui, resolved, ownTerminal } = screen;
    if (ownRoot) el.setAttribute("data-orz-theme-root", rootId);
    // A terminal-only store leaves the page's own colours alone.
    if (resolved !== null && ui) {
      el.classList.toggle("dark", resolved.colorScheme === "dark");
      el.dataset.theme = resolved.theme.id;
      if (ui.pick.variant) el.dataset.variant = ui.pick.variant;
      else delete el.dataset.variant;
      // An element of its own says it wears none: what a look asks is its nearest root's.
      const skin = resolved.skin ?? (ownRoot ? "" : undefined);
      // Written only when it changes, as a bar measures itself again on each write.
      if (skin === undefined) delete el.dataset.skin;
      else if (el.dataset.skin !== skin) el.dataset.skin = skin;
    }
    if (ownTerminal) el.dataset.terminalTheme = ownTerminal.theme.id;
    else delete el.dataset.terminalTheme;
  }

  // Overlays portal out of the root, to the end of <body>, where nothing the
  // root sits in clips them or moves their fixed boxes; this element carries
  // the root's marks there, and the root's rule paints it too. Made when first
  // asked for, so a store that is made and dropped (React runs a state
  // initializer twice) leaves nothing in <body>.
  let portal: HTMLElement | null = null;
  let disposed = false;
  function portalContainer(): HTMLElement | null {
    if (!ownRoot || themes === undefined || disposed) return null;
    if (portal === null) {
      if (!document.body) return null;
      portal = document.createElement("div");
      portal.setAttribute("data-orz-theme-portal", "");
      mark(portal);
    }
    if (!portal.isConnected) document.body.append(portal);
    return portal;
  }

  /** True while a pick names a theme that has not arrived (a custom one the app loads later). */
  function awaiting(): boolean {
    const missing = (
      pick: ThemePick | undefined,
      list: readonly TerminalTheme[] | undefined,
    ) =>
      list !== undefined &&
      typeof pick?.theme === "string" &&
      !list.some((t) => t.id === pick.theme);
    return (
      missing(requested.ui, themes) ||
      missing(requested.terminal, terminalThemes)
    );
  }

  function writePaintCache() {
    // The cache still paints the pick from before the reload; the fallback
    // shown meanwhile would overwrite it, and flash on the next load.
    if (awaiting()) return;
    try {
      localStorage.setItem(
        paintKey,
        JSON.stringify(paintCacheOf(pref, slots())),
      );
    } catch {
      // the next load just paints late
    }
    if (paintCookie !== undefined) writePaintCookie(paintCookie);
  }

  function writePaintCookie(name: string) {
    const theme = themes?.find((t) => t.id === pref.ui?.theme);
    if (!pref.ui || !theme) return;
    const ui = fitPick(pref.ui, theme);
    const value: PaintCookie = {};
    for (const scheme of schemesFor(ui)) {
      const palette = resolvePalette(theme, scheme, ui.variant, optionsOf(ui));
      if (palette !== null) value[scheme] = palette.tokens.background;
    }
    // biome-ignore lint/suspicious/noDocumentCookie: synchronous like the localStorage cache beside it, and the Cookie Store API is missing from older Firefox and Safari
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(
      JSON.stringify(value),
    )}; path=/; max-age=31536000; samesite=lax`;
  }

  /** Puts what is asked for on screen: at once, or, where `fades`, as the page fades over to it. */
  function show(fades: boolean) {
    const next = resolve();
    const moves =
      next.resolved !== screen.resolved || next.terminal !== screen.terminal;
    if (browser && moves && fades && target !== null) {
      if (changing || fadeOver(target, onPicture)) {
        changing = true;
        return;
      }
    }
    changing = false;
    const draw = () => {
      screen = next;
      if (browser) paint();
    };
    if (browser && moves && screen.terminal !== null && target !== null) {
      atOnce(portal === null ? [target] : [target, portal], draw);
    } else draw();
  }

  /** The browser has its picture: the page takes what is asked for by now, which may be a later pick. */
  function onPicture() {
    if (!changing) return;
    show(false);
    notify();
  }

  /** Shows the commit, and keeps it for the next load to paint. */
  function apply(fades = false) {
    show(fades);
    if (browser) writePaintCache();
  }

  function notify() {
    for (const l of listeners) l();
  }

  const onMediaChange = () => {
    if (
      wantedUi?.pick.mode === "system" ||
      screen.ownTerminal?.pick.mode === "system"
    ) {
      apply(true);
      notify();
    }
  };
  // Keep multiple open tabs in step.
  const onStorage = (e: StorageEvent) => {
    if (persists && e.key === storageKey) {
      gaveUp = null;
      requested = readStored();
      renormalize();
      apply(true);
      notify();
    } else if (persistsCustom && e.key === customStorageKey) {
      customs = readCustom();
      recompose();
      renormalize();
      apply();
      notify();
    }
  };

  // Read before the first normalization, so a stored pick naming a custom
  // theme paints on creation. Never written back from here: a list this
  // version cannot fully read may be a newer version's.
  if (persistsCustom) customs = readCustom();
  recompose();
  // Booting on the first theme instead would repaint over the guard until
  // the app's pick arrives, and cache that fallback for the next load.
  requested = persists ? readStored() : browser ? readPainted() : {};
  pref = normalizePref(requested, slots(), fallback());
  apply();
  if (browser) {
    media?.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
  }

  function setPref(next: ThemePref) {
    shown = null;
    gaveUp = null;
    requested = next;
    renormalize();
    if (persists) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(pref));
      } catch {
        // preference just won't persist
      }
    }
    apply(true);
    notify();
  }

  return {
    getPref: () => pref,
    getResolved: () => screen.resolved,
    // There from the store's first draw, which it makes as it is created.
    getTerminal: () => screen.terminal as ResolvedTerminalTheme,
    getThemes: () => themes ?? NO_THEMES,
    getTerminalThemes: () => terminalThemes ?? NO_TERMINAL_THEMES,
    setPref,
    setThemes(next) {
      if (themes === undefined) {
        throw new Error("setThemes: this store has no UI slot");
      }
      baseThemes = slot(next, "themes");
      recompose();
      renormalize();
      apply();
      notify();
    },
    setTerminalThemes(next) {
      if (terminalThemes === undefined) {
        throw new Error("setTerminalThemes: this store has no terminal slot");
      }
      baseTerminalThemes = slot(next, "terminalThemes");
      recompose();
      renormalize();
      apply();
      notify();
    },
    preview(next) {
      if (next === shown) return;
      const ui = next?.ui;
      if (ui && typeof ui.theme !== "string" && !isUiTheme(ui.theme)) {
        throw new Error(`preview: ${ui.theme.id} is not a UI theme`);
      }
      shown = next;
      show(false);
      notify();
    },
    getPreview: () => shown,
    prepare({ ui }) {
      const asked = browser && themes && ui ? find(themes, ui) : null;
      if (asked === null) return;
      const { theme, pick } = asked;
      const { skin } = theme[schemeOf(pick.mode)] ?? {};
      if (skin !== undefined) loadSkin(skin);
    },
    getCustomThemes: () => customs,
    setCustomThemes(next) {
      const taken = baseIds();
      const ids = new Set<string>();
      for (const { id } of next) {
        if (ids.has(id)) {
          throw new Error(`setCustomThemes: id ${id} appears twice`);
        }
        if (taken.has(id)) {
          throw new Error(`setCustomThemes: id ${id} is a base theme's`);
        }
        ids.add(id);
      }
      customs = [...next];
      if (persistsCustom) {
        try {
          localStorage.setItem(customStorageKey, JSON.stringify(customs));
        } catch {
          // the list just won't persist
        }
      }
      recompose();
      renormalize();
      apply();
      notify();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getPortalContainer: () => (browser ? portalContainer() : null),
    dispose() {
      disposed = true;
      if (shown !== null || changing) {
        shown = null;
        show(false);
      }
      media?.removeEventListener("change", onMediaChange);
      if (browser) window.removeEventListener("storage", onStorage);
      if (ownRoot) {
        style?.remove();
        target?.removeAttribute("data-orz-theme-root");
        target?.removeAttribute("data-skin");
        portal?.remove();
        portal = null;
      }
      listeners.clear();
    },
  };
}

function sameResolved(a: ResolvedTheme | null, b: ResolvedTheme | null) {
  return (
    a === b ||
    (a !== null &&
      b !== null &&
      a.theme === b.theme &&
      a.colorScheme === b.colorScheme &&
      a.variant === b.variant &&
      a.amoled === b.amoled &&
      a.skin === b.skin &&
      a.pick.theme === b.pick.theme &&
      a.pick.mode === b.pick.mode &&
      a.pick.variant === b.pick.variant &&
      a.pick.amoled === b.pick.amoled)
  );
}

function sameTerminal(
  a: ResolvedTerminalTheme | null,
  b: ResolvedTerminalTheme,
) {
  return (
    a !== null &&
    a.following === b.following &&
    a.theme === b.theme &&
    a.colorScheme === b.colorScheme &&
    a.variant === b.variant &&
    a.amoled === b.amoled &&
    same(a.tokens, b.tokens)
  );
}
