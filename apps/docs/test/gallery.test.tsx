// @vitest-environment happy-dom
import { resolveObjectURL } from "node:buffer";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { Window as HappyWindow } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { loadCsf } from "storybook/internal/csf-tools";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Gallery } from "../src/demos/gallery/gallery.tsx";
import { nameOf } from "../src/demos/gallery/tile.tsx";
import { GROUPS, TILES } from "../src/demos/gallery/tiles.ts";
import { storybookHref } from "../src/routes.ts";
import { until } from "./until.ts";

// Apart from demos.test.tsx, which draws the gallery at each width with the other demos: each
// test here draws every tile again, which takes seconds, so these run in a worker of their own.

// The asciinema player needs canvas and WASM, which happy-dom has neither of;
// left loading, the recording draws its frame and nothing more.
vi.mock("../../../packages/ui-asciinema/src/load-player.ts", () => ({
  loadPlayer: () => new Promise(() => {}),
}));

// No server answers a fixture's asset URL here; the file is read from disk instead. Nor does
// happy-dom fetch a blob: URL, which Node's own registry holds.
const realFetch = globalThis.fetch;
vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const blob = url.startsWith("blob:") ? resolveObjectURL(url) : undefined;
  if (blob) return blob.arrayBuffer().then((bytes) => new Response(bytes));
  if (!url.includes("/attachment/")) return realFetch(input, init);
  const name = basename(new URL(url, "http://localhost/").pathname);
  return Promise.resolve(
    new Response(
      readFileSync(
        join(import.meta.dirname, "../../fixtures/src/attachment", name),
      ),
    ),
  );
});

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = () => {};
afterEach(() => unmount());

async function draw() {
  (window as unknown as HappyWindow).happyDOM.setViewport({
    width: 1280,
    height: 900,
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<Gallery />));
  unmount = () => {
    act(() => root.unmount());
    container.remove();
  };
  return container;
}

describe("gallery", () => {
  // A browser moves a pulse at every frame it draws, out of view or not, and there are over a
  // hundred bars below the fold: each frame of a dialog's opening took twice as long (UI-667).
  it("keeps the bars of the tiles nobody has scrolled to still", async () => {
    const real = globalThis.IntersectionObserver;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    try {
      const container = await draw();
      const bars = [
        ...container.querySelectorAll(
          "article > div [aria-busy=true] > [data-slot=skeleton]",
        ),
      ];
      expect(bars.length).toBeGreaterThan(60);
      expect(
        bars.filter((bar) => !bar.classList.contains("animate-none")),
      ).toEqual([]);
    } finally {
      vi.stubGlobal("IntersectionObserver", real);
    }
  });

  /** Pages with a face that get no tile, each with the reason. */
  const GALLERY_EXEMPT: Record<string, string> = {
    "ui/Primitives/ModalPage":
      "it holds the app still and hands the page in it the window to scroll, which a tile, a box of its own on the sheet, has no part of",
    "ui/Primitives/PageScrollbar":
      "it is the window's own bar and hides the browser's, so a tile would put it on the whole site",
  };

  // A path, not a URL: happy-dom's URL will not read a file: one.
  const STORIES = join(import.meta.dirname, "../../storybook/src");
  const pages = readdirSync(STORIES)
    .filter((file) => file.endsWith(".stories.tsx"))
    .map((file) => {
      const text = readFileSync(join(STORIES, file), "utf8");
      const csf = loadCsf(text, {
        fileName: file,
        makeTitle: (title) => title,
      });
      return csf.parse().meta?.title ?? "";
    });
  /** Not one export, a hook, or a page whose export is a hook: nothing to draw. */
  const faceless = (title: string) =>
    title.startsWith("ui/Foundations/") ||
    title.startsWith("ui/Hooks/") ||
    /^use[A-Z]/.test(nameOf(title));
  const tiled = TILES.map((tile) => tile.title);

  it("has a tile for every component page, and one only", () => {
    const wanted = pages.filter(
      (title) => !faceless(title) && !(title in GALLERY_EXEMPT),
    );
    expect(
      wanted.filter((title) => !tiled.includes(title)),
      "pages with no tile",
    ).toEqual([]);
    expect(
      tiled.filter((title) => !pages.includes(title)),
      "tiles for a page that does not exist",
    ).toEqual([]);
    expect(
      tiled.filter((title, index) => tiled.indexOf(title) !== index),
      "pages with a second tile",
    ).toEqual([]);
  });

  it("exempts only pages that exist and have no tile, each for a reason", () => {
    for (const [title, reason] of Object.entries(GALLERY_EXEMPT)) {
      expect(pages, title).toContain(title);
      expect(tiled, title).not.toContain(title);
      expect(reason.trim(), title).not.toBe("");
    }
  });

  /** An observer that finds every element it watches in view at once. */
  class Seeing {
    callback: IntersectionObserverCallback;
    constructor(callback: IntersectionObserverCallback) {
      this.callback = callback;
    }
    observe(target: Element) {
      this.callback(
        [{ isIntersecting: true, target } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      );
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  /**
   * One that never reports, as if the reader never scrolled: what a test of the sheet itself
   * wants, since mounting every viewer costs seconds each time the tiles are drawn again.
   */
  class Blind {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  const original = globalThis.IntersectionObserver;
  beforeEach(() => vi.stubGlobal("IntersectionObserver", Blind));
  afterEach(() => vi.stubGlobal("IntersectionObserver", original));

  const tileOf = (container: ParentNode, title: string) => {
    const tile = container
      .querySelector(`a[href="${storybookHref("/", title)}"]`)
      ?.closest("article");
    if (!tile) throw new Error(`no tile for ${title}`);
    return tile;
  };
  const click = (element: Element | null | undefined) =>
    act(async () => {
      if (!element) throw new Error("nothing to click");
      (element as HTMLElement).click();
    });
  const type = (input: HTMLInputElement | null, value: string) =>
    act(async () => {
      if (!input) throw new Error("no field");
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set?.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const filter = (container: HTMLElement) =>
    container.querySelector<HTMLInputElement>(
      "input[aria-label='Filter components']",
    );
  /** The tiles, and not an article a tile's body draws (a mail message is one). */
  const tilesIn = (container: HTMLElement) => [
    ...container.querySelectorAll("section[data-pkg] > div > article"),
  ];
  const shownNames = (container: HTMLElement) =>
    tilesIn(container).map(
      (tile) =>
        document.getElementById(tile.getAttribute("aria-labelledby") ?? "")
          ?.textContent,
    );

  /**
   * Each package's `Content` page: the sample file its card names, and what only that package's
   * renderer draws, as the package's own content tests find it.
   */
  const CONTENT: Record<
    string,
    { file: string; show?: (tile: Element) => Promise<void>; mark: string }
  > = {
    "ui-ansi/Content": {
      file: "server.log",
      mark: "[aria-label='Search log']",
    },
    "ui-asciinema/Content": {
      file: "session.cast",
      mark: "[data-slot=cast-host]",
    },
    "ui-code/Content": {
      file: "series.patch",
      mark: "[aria-label='Collapse src/fetch-task.ts']",
    },
    "ui-hex/Content": { file: "cache.bin", mark: "[role=application]" },
    "ui-json/Content": {
      file: "pipeline.yaml",
      // A card shows the file's text first; the tree is a press of Source away, once the
      // renderer, fetched after the card's name, has put Source in the header.
      show: async (tile) => {
        const source = () =>
          [...tile.querySelectorAll("button")].find(
            (each) => each.textContent === "Source",
          );
        await until(() => source() !== undefined, "ui-json/Content's Source");
        await click(source());
      },
      mark: "[data-slot=json-view]",
    },
    "ui-mail/Content": {
      file: "v2-retry-once.eml",
      mark: "[aria-label='Message format']",
    },
    "ui-markdown/Content": { file: "appendix.md", mark: "h2 + p" },
    "ui-mermaid/Content": {
      file: "pipeline.mmd",
      mark: "svg.pele",
    },
  };

  it("draws each package's file in a card, by the package's own renderer", async () => {
    vi.stubGlobal("IntersectionObserver", Seeing);
    const container = await draw();
    for (const [title, { file, show, mark }] of Object.entries(CONTENT)) {
      const tile = tileOf(container, title);
      // A recording's strip names it by its own title, and downloads it by the file's name.
      const header = () => tile.querySelector("[data-slot=content-header]");
      await until(
        () =>
          header()?.textContent?.includes(file) === true ||
          header()?.querySelector(`[download="${file}"]`) != null,
        `${title} names ${file}`,
      );
      await show?.(tile);
      await until(() => tile.querySelector(mark) !== null, `${title}: ${mark}`);
    }
  });

  it("mounts a tile drawn in the browser once it nears the sheet's view", async () => {
    vi.stubGlobal("IntersectionObserver", Seeing);
    const container = await draw();
    for (const { title, client } of TILES) {
      const tile = tileOf(container, title);
      expect(
        tile.querySelector("[aria-busy=true]") !== null,
        `${title} is a skeleton`,
      ).toBe(false);
      if (client) {
        expect(tile.textContent?.trim(), title).not.toBe(nameOf(title));
      }
    }
  });

  it("leaves a tile drawn in the browser a skeleton until then, and draws the rest", async () => {
    const container = await draw();
    for (const { title, client } of TILES) {
      expect(
        tileOf(container, title).querySelector("[aria-busy=true]") !== null,
        `${title} is a skeleton`,
      ).toBe(client === true);
    }
  });

  it("names each tile after its export, linking its Storybook page", async () => {
    const container = await draw();
    const lids = tilesIn(container).map((tile) => {
      const link = document
        .getElementById(tile.getAttribute("aria-labelledby") ?? "")
        ?.querySelector("a");
      return { href: link?.getAttribute("href"), text: link?.textContent };
    });
    expect(lids).toEqual(
      GROUPS.flatMap((group) => group.tiles).map(({ title }) => ({
        href: storybookHref("/", title),
        text: nameOf(title),
      })),
    );
  });

  it("filters the tiles by name, and hides a package left with none", async () => {
    const container = await draw();
    await type(filter(container), "hex");
    expect(shownNames(container)).toEqual([
      "HexEditor",
      "HexView",
      "HexInspector",
    ]);
    expect(container.querySelector("#pkg-ui")).toBeNull();
    expect(container.querySelector("#pkg-ui-hex")).not.toBeNull();
  });

  it("counts each package's tiles in the Package menu, a link to its section", async () => {
    const container = await draw();
    await type(filter(container), "hex");
    await click(container.querySelector("button[data-slot=toolbar-menu]"));
    const row = (dir: string) =>
      document.querySelector<HTMLElement>(`a[href="#pkg-${dir}"]`);
    expect(row("ui-hex")?.textContent).toMatch(/@orz\/ui-hex\s*3$/);
    expect(row("ui")?.getAttribute("aria-disabled")).toBe("true");
  });

  it("says when nothing matches, and Clear filter brings every tile back", async () => {
    const container = await draw();
    await type(filter(container), "no such component");
    expect(tilesIn(container)).toHaveLength(0);
    expect(container.textContent).toContain("No components match");
    await click(
      [...container.querySelectorAll("button")].find(
        (each) => each.textContent === "Clear filter",
      ),
    );
    expect(tilesIn(container)).toHaveLength(TILES.length);
  });
});
