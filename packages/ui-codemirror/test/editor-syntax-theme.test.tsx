import { builtinThemes, defaultTheme } from "@orz/themes";
import {
  createThemeStore,
  ThemeProvider,
  type ThemeStore,
} from "@orz/ui/theme";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CodeEditor } from "../src/components/code-editor.tsx";
import { syntaxTheme } from "../src/lib/syntax-theme.ts";
import { cmView } from "./cm.ts";

let store: ThemeStore;

beforeEach(() => {
  store = createThemeStore({
    storageKey: "editor-theme",
    themes: builtinThemes,
  });
});

afterEach(() => {
  store.dispose();
  localStorage.clear();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.variant;
  document.documentElement.classList.remove("dark");
  for (const style of document.head.querySelectorAll("style")) style.remove();
});

describe("the editor's syntax theme", () => {
  it("follows the theme, its variant and its scheme without a new view", () => {
    store.setPref({ ui: { theme: "dracula", mode: "dark" } });
    const { container } = render(
      <ThemeProvider store={store}>
        <CodeEditor />
      </ThemeProvider>,
    );
    const view = cmView(container);
    expect(view.state.facet(syntaxTheme)).toBe("dracula");

    act(() =>
      store.setPref({
        ui: { theme: "catppuccin", mode: "dark", variant: "frappe" },
      }),
    );
    expect(view.state.facet(syntaxTheme)).toBe("catppuccin-frappe");

    act(() => store.setPref({ ui: { theme: "solarized", mode: "light" } }));
    expect(view.state.facet(syntaxTheme)).toBe("solarized-light");

    expect(cmView(container)).toBe(view);
  });

  it("takes the side on screen under system", () => {
    // The store reads the OS scheme as it is made.
    store.dispose();
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("dark"),
      addEventListener() {},
      removeEventListener() {},
    }));
    store = createThemeStore({
      storageKey: "editor-theme",
      themes: builtinThemes,
    });
    store.setPref({ ui: { theme: "solarized", mode: "system" } });
    const { container } = render(
      <ThemeProvider store={store}>
        <CodeEditor />
      </ThemeProvider>,
    );
    expect(cmView(container).state.facet(syntaxTheme)).toBe("solarized-dark");
  });

  it("is the default theme's light syntax outside a ThemeProvider", () => {
    const { container } = render(<CodeEditor />);
    const shown = cmView(container).state.facet(syntaxTheme);
    expect(shown).toBe(defaultTheme.light?.syntax);
    expect(typeof shown).toBe("object");
  });
});
