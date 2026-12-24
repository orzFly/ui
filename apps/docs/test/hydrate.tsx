import { act } from "react";
import type { Root } from "react-dom/client";
import { afterEach, vi } from "vitest";
import type { RenderedPage } from "../scripts/html.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/**
 * `routes` as the prerender writes them: one after another in one module graph, as the build
 * does, with no document and no window, as on the server, so a fixture makes no blob: URL.
 */
export async function prerendered(
  routes: readonly string[],
): Promise<Map<string, RenderedPage>> {
  const served = new Map<string, RenderedPage>();
  vi.resetModules();
  vi.stubGlobal("document", undefined);
  vi.stubGlobal("window", undefined);
  try {
    const { render } = await import("../src/entry-server.tsx");
    for (const route of routes) served.set(route, await render(route));
  } finally {
    vi.unstubAllGlobals();
  }
  return served;
}

const roots: Root[] = [];

afterEach(() => {
  act(() => {
    for (const root of roots.splice(0)) root.unmount();
  });
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/**
 * Hydrates `html` at `route` as main.tsx does, in modules loaded afresh, as a browser opening the
 * page loads them: state one page's hydration leaves in a module would make the next unlike a
 * page opened on its own. `opened` does what the page's inline scripts did first, at the address
 * `search` ends. Returns what React reported of a mismatch.
 */
export async function hydrate(
  route: string,
  html: string,
  { search = "", opened }: { search?: string; opened?: () => void } = {},
): Promise<string[]> {
  vi.resetModules();
  window.history.replaceState(null, "", route + search);
  const { StrictMode } = await import("react");
  const { hydrateRoot } = await import("react-dom/client");
  const { builtinThemes } = await import("@orz/themes");
  const { createThemeStore, ThemeProvider } = await import("@orz/ui/theme");
  const { App } = await import("../src/app.tsx");
  const { THEME_STORAGE_KEY } = await import("../src/theme-key.ts");
  const { loadPage } = await import("../src/pages.ts");
  const { Router } = await import("../src/router.tsx");
  const themes = createThemeStore({
    storageKey: THEME_STORAGE_KEY,
    themes: builtinThemes,
    terminalThemes: builtinThemes,
  });
  await loadPage(route);
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  opened?.();
  const errors: string[] = [];
  // Only what is about hydration: the server render and this one share the packages under
  // node_modules, and React warns of the two renderers' contexts.
  vi.spyOn(console, "error").mockImplementation((...args) => {
    const text = args.map(String).join(" ");
    if (/hydrat/i.test(text)) errors.push(text);
  });
  await act(async () => {
    roots.push(
      hydrateRoot(
        host,
        <StrictMode>
          <ThemeProvider store={themes}>
            <Router initial={route}>
              <App />
            </Router>
          </ThemeProvider>
        </StrictMode>,
        { onRecoverableError: (error) => errors.push(String(error)) },
      ),
    );
  });
  // A boundary waiting on a renderer's chunk hydrates once the chunk has come.
  await act(() => new Promise((done) => setTimeout(done, 300)));
  return errors;
}
