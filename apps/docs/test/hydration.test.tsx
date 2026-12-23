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

/** What the server drew of one example, by its file. */
function example(route: string, file: string): Element {
  const page = document.createElement("div");
  page.innerHTML = served.get(route) ?? "";
  const found = page.querySelector(`[data-example$="/${file}"]`);
  if (found === null) throw new Error(`${route} has no ${file}`);
  return found;
}

// An example that is drawn otherwise once hydrated moves the page under a reader (UI-561). What
// the server draws of these is what they stay.
describe("a prerendered example that a browser alone could finish", () => {
  const LONG = "/guidelines/patterns/long-content/";
  const LOADING = "/guidelines/patterns/loading-empty-and-error/";

  it("is drawn in the default theme where it reads the reader's", () => {
    const text = example(
      "/guidelines/foundations/theming/",
      "appearance-settings.tsx",
    ).textContent;
    for (const part of ["Terminal theme", "Follows the theme", "Edit…"])
      expect(text).toContain(part);
  });

  it("has every file its note names, with no lookup under way", () => {
    const note = example(LOADING, "file-references.tsx");
    expect(note.textContent).toContain("Opened on its own");
    expect(note.textContent).toContain("not found");
    expect(note.querySelector("[data-slot=content-loading]")).toBeNull();
    const boxes = [
      ...note.querySelectorAll<HTMLElement>("[data-slot=compare-box]"),
    ];
    expect(boxes).toHaveLength(2);
    for (const box of boxes) expect(box.style.aspectRatio).not.toBe("");
  });

  it("draws the text it has and waits for the rest at its height", () => {
    const blocks = example(LONG, "long-blocks.tsx");
    expect(blocks.textContent).toContain("Before the tag");
    const waits = [...blocks.querySelectorAll("[data-slot=document-card-body]")]
      .filter((body) => body.querySelector("[data-slot=content-loading]"))
      .map((body) => body.getAttribute("data-wait"));
    expect(waits).toEqual(["view", "cut"]);
  });
});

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
