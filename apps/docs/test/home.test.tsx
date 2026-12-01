// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Window as HappyWindow } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "../src/content/index.mdx";
import { HomeWindow } from "../src/home/window.tsx";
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

describe("the home page, prerendered", () => {
  const page = prerendered();
  const linkTo = (href: string, text: string) => {
    const link = [...page.querySelectorAll(`a[href="${href}"]`)].find(
      (a) => a.textContent?.trim() === text,
    );
    if (!link) throw new Error(`no link "${text}" to ${href}`);
    return link;
  };

  it("has one h1, and an h2 for the window and each section of the sheet", () => {
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect([...page.querySelectorAll("h2")].map(wordsOf)).toEqual([
      metaOf(WINDOW).title,
      "By AI, for AI",
      "Packages",
      "For agents",
    ]);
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

  it("frames the demo as a window named after its page, opening that page", () => {
    const { title, description } = metaOf(WINDOW);
    const heading = [...page.querySelectorAll("h2")].find(
      (h2) => wordsOf(h2) === title,
    );
    const frame = heading?.closest("section");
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
    const frame = page.querySelector("section[aria-labelledby]");
    const { command } = installOf("@orz/ui");
    for (const [what, element] of [
      ["the window", frame],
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
    ] as const) {
      expect(element, what).not.toBeNull();
      expect(ignored(element as Element), what).toBe(true);
    }
    const paragraph = (words: string) => {
      const found = [...page.querySelectorAll("p")].find((p) =>
        p.textContent?.trimStart().startsWith(words),
      );
      if (!found) throw new Error(`no paragraph "${words}…"`);
      return found;
    };
    for (const [what, element] of [
      ["the h1", page.querySelector("h1")],
      ["the lede", paragraph("A UI library by AI, for AI:")],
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

/** One that never reports, as if the reader never scrolled down to the window. */
class Blind {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}

describe("the home window", () => {
  const original = globalThis.IntersectionObserver;
  let unmount = () => {};
  afterEach(() => {
    unmount();
    vi.stubGlobal("IntersectionObserver", original);
  });

  async function draw(width: number, Observer: typeof Seeing | typeof Blind) {
    (window as unknown as HappyWindow).happyDOM.setViewport({
      width,
      height: 900,
    });
    vi.stubGlobal("IntersectionObserver", Observer);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => root.render(<HomeWindow />));
    unmount = () => {
      act(() => root.unmount());
      container.remove();
    };
    return container;
  }

  const appIn = (container: Element) =>
    container.querySelector("[data-testid=releases]");

  /** Gives the console's chunk the time it ever takes to arrive here. */
  async function settle(container: Element) {
    for (let tries = 0; tries < 20 && appIn(container) === null; tries++) {
      await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    }
  }

  it("mounts no console on a phone, even with the window in view", async () => {
    const container = await draw(390, Seeing);
    await settle(container);
    expect(appIn(container)).toBeNull();
    expect(container.querySelector("[aria-busy=true]")).not.toBeNull();
  });

  it("waits on a skeleton until the window nears the view", async () => {
    const container = await draw(1280, Blind);
    await settle(container);
    expect(appIn(container)).toBeNull();
    expect(container.querySelector("[aria-busy=true]")).not.toBeNull();
  });

  it("mounts the console embedded once a wide window nears the view, leaving the address", async () => {
    const href = location.href;
    const container = await draw(1280, Seeing);
    await settle(container);
    expect(appIn(container)?.textContent).toBe('{"embedded":true}');
    expect(container.querySelector("[aria-busy=true]")).toBeNull();
    expect(location.href).toBe(href);
  });
});
