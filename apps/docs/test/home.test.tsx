// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Window as HappyWindow } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "../src/content/index.mdx";
import { LOOK_MS } from "../src/home/tour.tsx";
import { installOf, mdxComponents } from "../src/mdx.tsx";
import { hasPage, pages } from "../src/pages.ts";
import { storybookHref } from "../src/routes.ts";

// The console itself is the demos' to test; here it only says that it came, and with what.
vi.mock("../src/demos/releases/releases.tsx", () => ({
  Releases: (props: object) => (
    <p data-testid="releases">{JSON.stringify(props)}</p>
  ),
}));

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** The demo the home page shows in its window, and the one its cover opens. */
const WINDOW = "/demos/releases/";
const GALLERY = "/demos/gallery/";

/** The tour's claims, in order: what each shows in the window, and its heading. */
const CLAIMS = [
  ["pointer", "Dense with a mouse, generous with a thumb."],
  ["theme", "The theme is the user's."],
  ["viewers", "Viewers for what tools produce."],
] as const;

/** The controls under the claims, by their labels. */
const CONTROLS = [
  "The window's sizes",
  "The window's theme",
  "The window's viewer",
];

/** The page as the prerender draws it: no theme store, nothing hydrated. */
function prerendered() {
  const html = renderToString(<Home components={mdxComponents} />);
  const host = document.createElement("div");
  host.innerHTML = html;
  return host;
}

const metaOf = (route: string) => {
  const page = pages.find((entry) => entry.route === route);
  if (!page) throw new Error(`no page at ${route}`);
  return page.meta;
};

/** A heading's own words, without the link to its section a sheet's h2 carries. */
function wordsOf(heading: Element) {
  const copy = heading.cloneNode(true) as Element;
  copy.querySelector('a[aria-label="Link to this section"]')?.remove();
  return copy.textContent;
}

const ignored = (element: Element) =>
  element.closest("[data-pagefind-ignore]") !== null;

/** The window's frame: the section its h2 names. */
const frameIn = (root: ParentNode) =>
  [...root.querySelectorAll("section[aria-labelledby]")].find(
    (section) =>
      section.querySelector("h2")?.textContent === metaOf(WINDOW).title,
  );

describe("the home page, prerendered", () => {
  const page = prerendered();
  const linkTo = (href: string, text: string) => {
    const link = [...page.querySelectorAll(`a[href="${href}"]`)].find(
      (a) => a.textContent?.trim() === text,
    );
    if (!link) throw new Error(`no link "${text}" to ${href}`);
    return link;
  };
  const paragraph = (words: string) => {
    const found = [...page.querySelectorAll("p")].find((p) =>
      p.textContent?.trimStart().startsWith(words),
    );
    if (!found) throw new Error(`no paragraph "${words}…"`);
    return found;
  };

  it("has one h1, then an h2 for each claim, the window and each section of the sheet", () => {
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect([...page.querySelectorAll("h2")].map(wordsOf)).toEqual([
      ...CLAIMS.map(([, title]) => title),
      metaOf(WINDOW).title,
      "By AI, for AI",
      "Packages",
      "For agents",
    ]);
  });

  it("opens its lede with the brand line, and leaves the first claim to the tour", () => {
    const lede = paragraph("A UI library by AI, for AI:");
    expect(lede.textContent).not.toContain("Dense with a mouse");
  });

  it("carries @orz/ui's generated install line", () => {
    const { command } = installOf("@orz/ui");
    expect(page.querySelector(`[aria-label="Copy ${command}"]`)).not.toBeNull();
    expect(page.textContent).toContain(command);
  });

  it("lists the route for agents in order, each with its page's description", () => {
    const rows = [...page.querySelectorAll("ol > li")].map((li) => ({
      href: li.querySelector("a")?.getAttribute("href"),
      text: li.textContent,
    }));
    expect(rows.map((row) => row.href)).toEqual([
      "/llms.txt",
      "/skills/orz-ui/SKILL.md",
      "/start/",
      "/guidelines/principles/",
      "/guidelines/",
      storybookHref("/"),
      "/demos/",
    ]);
    for (const [index, route] of [
      "/start/",
      "/guidelines/principles/",
      "/guidelines/",
    ].entries()) {
      expect(rows[index + 2]?.text).toContain(metaOf(route).description);
    }
    expect(rows[6]?.text).toContain(metaOf("/demos/").description);
  });

  it("installs the skill from the site's homepage, as package.json names it", () => {
    const { homepage } = JSON.parse(
      readFileSync(join(import.meta.dirname, "../../../package.json"), "utf8"),
    ) as { homepage: string };
    const command = page
      .querySelector("ol button[aria-label^='Copy curl']")
      ?.getAttribute("aria-label");
    expect(command).toBe(
      `Copy curl -fsSL --create-dirs -o .claude/skills/orz-ui/SKILL.md ${homepage}skills/orz-ui/SKILL.md`,
    );
  });

  it("frames the demo as a window named after its page, opening that page, with a link card for narrow screens", () => {
    const { title, description } = metaOf(WINDOW);
    const frame = frameIn(page);
    const heading = frame?.querySelector("h2");
    expect(frame?.getAttribute("aria-labelledby")).toBe(heading?.id);
    expect(frame?.contains(linkTo(WINDOW, "Open"))).toBe(true);
    const card = page.querySelector(`[data-slot=link-card][href="${WINDOW}"]`);
    expect(card?.textContent).toContain(title);
    expect(card?.textContent).toContain(description);
    expect(frame?.contains(card ?? null)).toBe(false);
    expect(hasPage(WINDOW)).toBe(true);
  });

  it("opens the gallery, a page that exists, beside Get started", () => {
    expect(linkTo(GALLERY, "Open the gallery")).toBeDefined();
    expect(linkTo("/start/", "Get started")).toBeDefined();
    expect(hasPage(GALLERY)).toBe(true);
  });

  it("leaves the window, the controls and the route for agents out of search, and the words in", () => {
    const { command } = installOf("@orz/ui");
    for (const [what, element] of [
      ["the window", frameIn(page)],
      [
        "the link card",
        page.querySelector(`[data-slot=link-card][href="${WINDOW}"]`),
      ],
      [
        "the install line",
        page.querySelector(`[aria-label="Copy ${command}"]`),
      ],
      ["Get started", linkTo("/start/", "Get started")],
      ["Open the gallery", linkTo(GALLERY, "Open the gallery")],
      ["the route for agents", page.querySelector("ol")],
      ...CONTROLS.map(
        (label) =>
          [label, page.querySelector(`[aria-label="${label}"]`)] as const,
      ),
    ] as const) {
      expect(element, what).not.toBeNull();
      expect(ignored(element as Element), what).toBe(true);
    }
    const claims = CLAIMS.flatMap(([shows, title]) => {
      const section = page.querySelector(`[data-tour-stop=${shows}]`);
      return [
        [title, section?.querySelector("h2")],
        [`${shows}'s words`, section?.querySelector("p")],
      ] as const;
    });
    for (const [what, element] of [
      ["the h1", page.querySelector("h1")],
      ["the lede", paragraph("A UI library by AI, for AI:")],
      ...claims,
      ["By AI.", paragraph("By AI.")],
      ["For AI.", paragraph("For AI.")],
      ["For people.", paragraph("For people.")],
      [
        "the packages' paragraph",
        paragraph("Every package shares one version"),
      ],
      ["the packages' table", page.querySelector("table")],
    ] as const) {
      expect(element, what).not.toBeNull();
      expect(ignored(element as Element), what).toBe(false);
    }
  });

  it("shows none of the old mosaic's sample modules", () => {
    const headings = [...page.querySelectorAll("h1, h2, h3, h4, h5, h6")].map(
      wordsOf,
    );
    expect(headings).not.toContain("Tasks");
    for (const title of [
      "CI #1284",
      "feat: retry a failed fetch",
      "Install and test",
      "Your theme",
    ]) {
      expect(page.textContent, title).not.toContain(title);
    }
  });
});

/** The tour's own observer: a line across the middle of the screen. */
const MIDDLE = "-50% 0px -50% 0px";

/**
 * An observer that finds every element it watches in view at once, save the tour's: that one
 * reports only what `cross` says has reached the middle of the screen.
 */
class Scrolled {
  static middle: Scrolled | null = null;
  callback: IntersectionObserverCallback;
  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.callback = callback;
    if (options?.rootMargin === MIDDLE) Scrolled.middle = this;
  }
  observe(target: Element) {
    if (Scrolled.middle === this) return;
    this.report(target);
  }
  report(target: Element) {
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

/** One that never reports, as if the reader never scrolled down to the window. */
class Blind {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

describe("the home page in a browser", () => {
  const original = globalThis.IntersectionObserver;
  const originalMatchMedia = window.matchMedia;
  let unmount = () => {};
  afterEach(() => {
    unmount();
    vi.useRealTimers();
    vi.stubGlobal("IntersectionObserver", original);
    window.matchMedia = originalMatchMedia;
    Scrolled.middle = null;
  });

  async function draw(
    width: number,
    Observer: typeof Scrolled | typeof Blind = Scrolled,
  ) {
    (window as unknown as HappyWindow).happyDOM.setViewport({
      width,
      height: 900,
    });
    vi.stubGlobal("IntersectionObserver", Observer);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => root.render(<Home components={mdxComponents} />));
    unmount = () => {
      act(() => root.unmount());
      container.remove();
    };
    await settle(container);
    return container;
  }

  const appIn = (container: Element) =>
    container.querySelector("[data-testid=releases]");
  /** What the console was handed. */
  const propsIn = (container: Element) =>
    JSON.parse(appIn(container)?.textContent ?? "null") as {
      embedded: boolean;
      tab: string;
    } | null;
  /** The element the window's own theme store sits on, its pointer's sizes with it. */
  const ownIn = (container: Element) =>
    frameIn(container)?.parentElement as HTMLElement;

  /** Gives the console's chunk the time it ever takes to arrive here. */
  async function settle(container: Element) {
    for (let tries = 0; tries < 20 && appIn(container) === null; tries++) {
      await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    }
  }

  /** Scrolls the stop `shows` (`cover` or a claim's) to the middle of the screen. */
  const cross = (container: Element, shows: string) =>
    act(async () => {
      const stop = container.querySelector(`[data-tour-stop=${shows}]`);
      if (!stop || !Scrolled.middle) throw new Error(`cannot reach ${shows}`);
      Scrolled.middle.report(stop);
    });

  const press = (container: Element, control: string, label: string) =>
    act(async () => {
      const button = [
        ...container.querySelectorAll<HTMLElement>(
          `[aria-label="${control}"] button`,
        ),
      ].find((each) => each.textContent?.trim() === label);
      if (!button) throw new Error(`no ${label} in ${control}`);
      button.click();
    });

  it("mounts no console below xl and shows the link card's page instead", async () => {
    const container = await draw(1024);
    expect(appIn(container)).toBeNull();
    expect(
      container.querySelector(`[data-slot=link-card][href="${WINDOW}"]`),
    ).not.toBeNull();
  });

  it("waits on a skeleton until the window nears the view", async () => {
    const container = await draw(1280, Blind);
    expect(appIn(container)).toBeNull();
    expect(container.querySelector("[aria-busy=true]")).not.toBeNull();
  });

  it("mounts the console embedded on the overview, leaving the address", async () => {
    const href = location.href;
    const container = await draw(1280);
    expect(propsIn(container)).toEqual({ embedded: true, tab: "overview" });
    expect(location.href).toBe(href);
  });

  it("shows each claim in the window as it reaches the middle, and the visitor's own at the cover", async () => {
    const container = await draw(1280);
    const own = () => ownIn(container);
    await cross(container, "cover");
    expect(own().dataset.pointer).toBeUndefined();
    expect(own().dataset.theme).toBe("default");

    await cross(container, "pointer");
    expect(own().dataset.pointer).toBe("coarse");
    expect(propsIn(container)?.tab).toBe("overview");

    await cross(container, "theme");
    expect(own().dataset.pointer).toBeUndefined();
    expect(own().dataset.style).toBe("raymond");
    expect(own().dataset.theme).toBe("windows-standard");

    await cross(container, "viewers");
    expect(own().dataset.style).toBe("default");
    expect(propsIn(container)?.tab).toBe("log");
    await press(container, "The window's viewer", "Diff");
    expect(propsIn(container)?.tab).toBe("diff");

    await cross(container, "cover");
    expect(own().dataset.pointer).toBeUndefined();
    expect(own().dataset.theme).toBe("default");
    expect(propsIn(container)?.tab).toBe("overview");
  });

  it("takes the visitor's pick at a claim until the next one", async () => {
    const container = await draw(1280);
    await cross(container, "pointer");
    await press(container, "The window's sizes", "Mouse");
    expect(ownIn(container).dataset.pointer).toBe("fine");
    await cross(container, "theme");
    await cross(container, "pointer");
    expect(ownIn(container).dataset.pointer).toBe("coarse");
  });

  it("shows a claim whose control is used, though another is at the middle", async () => {
    const container = await draw(1280);
    await cross(container, "pointer");
    await press(container, "The window's viewer", "Diff");
    expect(propsIn(container)?.tab).toBe("diff");
    expect(ownIn(container).dataset.pointer).toBeUndefined();
    const heading = (shows: string) =>
      container.querySelector(`[data-tour-stop=${shows}] h2`);
    expect(heading("viewers")?.className).not.toContain(
      "xl:text-muted-foreground",
    );
    expect(heading("pointer")?.className).toContain("xl:text-muted-foreground");
  });

  it("walks the theme claim through its looks until the visitor picks one", async () => {
    const container = await draw(1280);
    vi.useFakeTimers();
    await cross(container, "theme");
    expect(ownIn(container).dataset.theme).toBe("windows-standard");
    await act(async () => vi.advanceTimersByTime(LOOK_MS));
    expect(ownIn(container).dataset.theme).toBe("dracula");
    expect(ownIn(container).classList.contains("dark")).toBe(true);
    await press(container, "The window's theme", "Warm Ink");
    await act(async () => vi.advanceTimersByTime(LOOK_MS * 5));
    expect(ownIn(container).dataset.theme).toBe("warm-ink");
  });

  it("holds the first look still when the visitor asks for less motion", async () => {
    window.matchMedia = ((query: string) =>
      query === "(prefers-reduced-motion: reduce)"
        ? ({ matches: true, media: query } as MediaQueryList)
        : originalMatchMedia.call(window, query)) as typeof window.matchMedia;
    const container = await draw(1280);
    vi.useFakeTimers();
    await cross(container, "theme");
    await act(async () => vi.advanceTimersByTime(LOOK_MS * 5));
    expect(ownIn(container).dataset.theme).toBe("windows-standard");
  });
});
