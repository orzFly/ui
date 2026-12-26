import { builtinThemes, dracula, type Theme } from "@orz/themes";
import {
  createThemeStore,
  ThemeProvider,
  type ThemeStore,
} from "@orz/ui/theme";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PIERRE_THEME, useSyntaxTheme } from "../src/code-block.tsx";
import { loadPierre } from "../src/syntax-registry.ts";

const registerCustomTheme = vi.hoisted(() => vi.fn());

/** The names `useSyntaxTheme` gives, a held theme's by the one it is made from. */
const from = ({ light, dark }: { light: string; dark: string }) => {
  const plain = (name: string) =>
    /^orz-(.+)-on-[\da-f]{18,24}$/.exec(name)?.[1] ?? name;
  return { light: plain(light), dark: plain(dark) };
};
vi.mock("@pierre/diffs", () => ({ registerCustomTheme }));

let store: ThemeStore;

function stubOsDark(matches: boolean) {
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener() {},
    removeEventListener() {},
  }));
}

function createStore(themes: readonly Theme[] = builtinThemes) {
  store = createThemeStore({ storageKey: "app-theme", themes });
  return store;
}

afterEach(() => {
  store?.dispose();
  localStorage.clear();
  vi.unstubAllGlobals();
});

function wrapper({ children }: { children: ReactNode }) {
  return <ThemeProvider store={store}>{children}</ThemeProvider>;
}

describe("useSyntaxTheme", () => {
  it("takes the default theme's pair outside any ThemeProvider, as the page does", () => {
    const { result } = renderHook(() => useSyntaxTheme());
    expect(result.current).toEqual({
      light: "orz-default-light",
      dark: "orz-default-dark",
    });
  });

  it("takes the default theme's own syntax on both sides under system", () => {
    createStore();
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    expect(result.current).toEqual({
      light: "orz-default-light",
      dark: "orz-default-dark",
    });
  });

  it("fills each slot from its own palette under system", () => {
    stubOsDark(false);
    createStore().setPref({ ui: { theme: "solarized", mode: "system" } });
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    expect(from(result.current)).toEqual({
      light: "solarized-light",
      dark: "solarized-dark",
    });
  });

  it("fills both slots from the side on screen under a pinned mode", () => {
    stubOsDark(false);
    createStore().setPref({ ui: { theme: "solarized", mode: "dark" } });
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    expect(from(result.current)).toEqual({
      light: "solarized-dark",
      dark: "solarized-dark",
    });
  });

  it("fills both slots from a one-palette theme", () => {
    createStore().setPref({ ui: { theme: "dracula", mode: "dark" } });
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    expect(from(result.current)).toEqual({ light: "dracula", dark: "dracula" });
  });

  it("falls back to pierre per slot for a palette with no shiki theme", () => {
    const half: Theme = {
      id: "half",
      label: "Half",
      light: {
        ...(dracula.dark as NonNullable<Theme["dark"]>),
        syntax: undefined,
      },
      dark: dracula.dark as NonNullable<Theme["dark"]>,
    };
    createStore([half]).setPref({ ui: { theme: "half", mode: "system" } });
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    expect(from(result.current)).toEqual({
      light: PIERRE_THEME.light,
      dark: "dracula",
    });
  });

  it("takes a variant's syntax over its palette's", () => {
    const tinted: Theme = {
      id: "tinted",
      label: "Tinted",
      dark: {
        ...(dracula.dark as NonNullable<Theme["dark"]>),
        variants: {
          soft: { label: "Soft", syntax: "dracula-soft" },
        },
      },
    };
    createStore([tinted]).setPref({
      ui: { theme: "tinted", mode: "dark", variant: "soft" },
    });
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    expect(from(result.current)).toEqual({
      light: "dracula-soft",
      dark: "dracula-soft",
    });
  });

  it("takes the syntax of a dark side's own AMOLED form in AMOLED", () => {
    const tinted: Theme = {
      id: "tinted",
      label: "Tinted",
      dark: {
        ...(dracula.dark as NonNullable<Theme["dark"]>),
        variants: {
          amoled: { label: "AMOLED", syntax: "dracula-soft" },
        },
      },
    };
    createStore([tinted]).setPref({
      ui: { theme: "tinted", mode: "dark", amoled: true },
    });
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    expect(from(result.current)).toEqual({
      light: "dracula-soft",
      dark: "dracula-soft",
    });
  });

  it("follows a previewed variant of the committed theme", () => {
    stubOsDark(true);
    createStore().setPref({
      ui: { theme: "catppuccin", mode: "dark", variant: "macchiato" },
    });
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    const macchiato = result.current;
    expect(from(macchiato).dark).toBe("catppuccin-macchiato");
    act(() =>
      store.preview({
        ui: { theme: "catppuccin", mode: "dark", variant: "frappe" },
      }),
    );
    expect(from(result.current)).toEqual({
      light: "catppuccin-frappe",
      dark: "catppuccin-frappe",
    });
    act(() => store.preview(null));
    expect(result.current).toBe(macchiato);
  });

  it("follows a preview's pinned mode over a committed system one", () => {
    stubOsDark(false);
    createStore().setPref({ ui: { theme: "catppuccin", mode: "system" } });
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    // What hovering a dark-only variant by day previews (previewForVariant).
    act(() =>
      store.preview({
        ui: { theme: "catppuccin", mode: "dark", variant: "macchiato" },
      }),
    );
    expect(from(result.current)).toEqual({
      light: "catppuccin-macchiato",
      dark: "catppuccin-macchiato",
    });
  });

  it("returns one object per pair, so pierre sees stable options", () => {
    createStore().setPref({ ui: { theme: "dracula", mode: "dark" } });
    const first = renderHook(() => useSyntaxTheme(), { wrapper });
    const second = renderHook(() => useSyntaxTheme(), { wrapper });
    expect(first.result.current).toBe(second.result.current);
    first.rerender();
    expect(first.result.current).toBe(second.result.current);
    // AMOLED Dracula has no syntax of its own, but darker blocks to hold it to.
    const drawn = first.result.current;
    act(() =>
      store.setPref({
        ui: { theme: "dracula", mode: "dark", amoled: true },
      }),
    );
    expect(from(first.result.current)).toEqual(from(drawn));
    expect(first.result.current).not.toEqual(drawn);
    expect(first.result.current).toBe(second.result.current);
  });

  it("hands out a different object when the pair changes", () => {
    createStore().setPref({ ui: { theme: "nord", mode: "dark" } });
    const { result } = renderHook(() => useSyntaxTheme(), { wrapper });
    const nord = result.current;
    act(() => store.setPref({ ui: { theme: "monokai", mode: "dark" } }));
    expect(result.current).not.toBe(nord);
    expect(from(result.current).light).toBe("monokai");
  });
});

describe("a palette's own syntax theme", () => {
  const names = () => registerCustomTheme.mock.calls.map(([name]) => name);
  // The tests above picked the default theme before pierre loaded, so its own
  // light syntax waits in the same queue.
  const prohibitorum = () =>
    names().filter((name) => name.startsWith("orz-prohibitorum-"));

  it("is handed to pierre by name and registered once", async () => {
    stubOsDark(false);
    createStore().setPref({ ui: { theme: "prohibitorum", mode: "system" } });
    const { result, rerender } = renderHook(() => useSyntaxTheme(), {
      wrapper,
    });
    expect(result.current).toEqual({
      light: "orz-prohibitorum-graphite-light",
      dark: "orz-prohibitorum-graphite-dark",
    });
    // Picked before pierre loaded: queued, then registered by the loader.
    expect(names()).toEqual([]);
    await loadPierre();
    expect(prohibitorum()).toEqual([
      "orz-prohibitorum-graphite-light",
      "orz-prohibitorum-graphite-dark",
    ]);
    const [, load] =
      registerCustomTheme.mock.calls.find(
        ([name]) => name === "orz-prohibitorum-graphite-light",
      ) ?? [];
    await expect(load()).resolves.toMatchObject({
      name: "orz-prohibitorum-graphite-light",
      type: "light",
    });

    act(() => store.setPref({ ui: { theme: "prohibitorum", mode: "dark" } }));
    rerender();
    act(() =>
      store.setPref({
        ui: { theme: "prohibitorum", mode: "dark", amoled: true },
      }),
    );
    expect(result.current.dark).toBe("orz-prohibitorum-graphite-dark");
    expect(prohibitorum()).toHaveLength(2);

    // Picked after pierre loaded: registered at once.
    act(() =>
      store.setPref({
        ui: { theme: "prohibitorum", mode: "light", variant: "lagoon" },
      }),
    );
    expect(result.current.light).toBe("orz-prohibitorum-lagoon-light");
    expect(prohibitorum()).toEqual([
      "orz-prohibitorum-graphite-light",
      "orz-prohibitorum-graphite-dark",
      "orz-prohibitorum-lagoon-light",
    ]);
  });

  it("is not involved for a bundled name", () => {
    registerCustomTheme.mockClear();
    stubOsDark(false);
    createStore().setPref({ ui: { theme: "solarized", mode: "system" } });
    renderHook(() => useSyntaxTheme(), { wrapper });
    expect(names()).toEqual([]);
  });
});
