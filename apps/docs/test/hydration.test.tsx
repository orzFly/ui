// @vitest-environment happy-dom
import { act } from "react";
import type { Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { pages } from "../src/pages.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const routes = pages.map((page) => page.route).sort();

/** Where the build prerenders the page an unknown path is answered with. */
const MISSING = "/404/";

/**
 * Every page as the prerender writes it: one after another in one module graph, as the build
 * does, with no document and no window, as on the server, so a fixture makes no blob: URL.
 */
const served = new Map<string, string>();

beforeAll(async () => {
  vi.resetModules();
  vi.stubGlobal("document", undefined);
  vi.stubGlobal("window", undefined);
  try {
    const { render } = await import("../src/entry-server.tsx");
    for (const route of [...routes, MISSING]) {
      served.set(route, (await render(route)).html);
    }
  } finally {
    vi.unstubAllGlobals();
  }
}, 600_000);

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
 * page opened on its own. Returns what React reported of a mismatch.
 */
async function hydrate(route: string, html: string): Promise<string[]> {
  vi.resetModules();
  window.history.replaceState(null, "", route);
  const { StrictMode } = await import("react");
  const { hydrateRoot } = await import("react-dom/client");
  const { builtinThemes } = await import("@orz/themes");
  const { createThemeStore, ThemeProvider } = await import("@orz/ui/theme");
  const { App } = await import("../src/app.tsx");
  const { SITE_STYLES, THEME_STORAGE_KEY } = await import("../src/head.ts");
  const { loadPage } = await import("../src/pages.ts");
  const { Router } = await import("../src/router.tsx");
  const themes = createThemeStore({
    storageKey: THEME_STORAGE_KEY,
    themes: builtinThemes,
    terminalThemes: builtinThemes,
    styles: SITE_STYLES,
  });
  await loadPage(route);
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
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

describe("every prerendered page", () => {
  it.each(routes)("%s hydrates as prerendered", async (route) => {
    expect(await hydrate(route, served.get(route) ?? "")).toEqual([]);
  });

  it("the page for an unknown path hydrates at any path", async () => {
    expect(await hydrate("/no-such-page/", served.get(MISSING) ?? "")).toEqual(
      [],
    );
  });
});
