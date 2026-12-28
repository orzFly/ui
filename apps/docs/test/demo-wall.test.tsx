// @vitest-environment happy-dom
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Demos from "../src/content/demos/index.mdx";
import { leadClause, lookLabel } from "../src/demos/demo-wall.tsx";
import { mdxComponents } from "../src/mdx.tsx";
import { nav, pages } from "../src/pages.ts";
import { BASE } from "../src/router.tsx";

/** The page as the prerender writes it. */
function wall() {
  const root = document.createElement("div");
  root.innerHTML = renderToString(<Demos components={mdxComponents} />);
  return root;
}

const demoRoutes = (
  nav.children.find(({ route }) => route === "/demos/")?.children ?? []
).map(({ route }) => route);

const metaOf = (route: string) => {
  const meta = pages.find((page) => page.route === route)?.meta;
  if (!meta) throw new Error(route);
  return meta;
};

describe("the demo wall", () => {
  it("has a card for every demo, in the nav's order, the lead first", () => {
    const routes = [...wall().querySelectorAll("li h2 > a")].map((a) =>
      a.getAttribute("href"),
    );
    expect(routes).toEqual(demoRoutes.map((route) => BASE + route.slice(1)));
    expect(demoRoutes[0]).toBe("/demos/releases/");
    expect(metaOf("/demos/releases/").look).toBe("site");
  });

  it("names each demo in a heading link, then what it is in one clause", () => {
    for (const li of wall().querySelectorAll("li")) {
      const link = li.querySelector("h2 > a");
      const route = demoRoutes.find(
        (each) => link?.getAttribute("href") === BASE + each.slice(1),
      );
      if (!route) throw new Error(`no demo at ${link?.getAttribute("href")}`);
      const meta = metaOf(route);
      expect(link?.textContent).toBe(meta.title);
      expect(
        li.querySelector("[data-slot=preview-card-description]")?.textContent,
      ).toBe(leadClause(meta.description ?? ""));
      // Only the name takes the focus: one Tab stop a card.
      expect(li.querySelectorAll("a, button, [tabindex]")).toHaveLength(1);
    }
  });

  it("names the look a picture wears, from the theme and its side", () => {
    expect(lookLabel({ theme: "warm-ink", mode: "dark" })).toBe(
      "Warm Ink dark",
    );
    expect(lookLabel({ theme: "tokyo-night", mode: "dark" })).toBe(
      "Tokyo Night",
    );
    const labels = [...wall().querySelectorAll("li")].map(
      (li) =>
        li.querySelector("[data-slot=preview-card-label]")?.textContent ?? "",
    );
    expect(labels[0]).toBe("Tessera lightTessera dark");
    expect(labels).toContain("Visual Studio light");
  });

  it("shows each picture at its own size, for a phone below md, and loads it late", () => {
    const root = wall();
    const settings = [...root.querySelectorAll("li")].find(
      (li) => li.querySelector("h2")?.textContent === "Settings",
    );
    const img = settings?.querySelector("img");
    expect(img?.getAttribute("src")).toBe(`${BASE}demos/settings.svg`);
    expect([img?.getAttribute("width"), img?.getAttribute("height")]).toEqual([
      "1440",
      "900",
    ]);
    expect(img?.getAttribute("alt")).toBe("");
    expect(img?.getAttribute("loading")).toBe("lazy");
    const source = settings?.querySelector("source");
    expect(source?.getAttribute("srcset")).toBe(
      `${BASE}demos/settings-phone.svg`,
    );
    expect(source?.getAttribute("media")).toBe("(width < 48rem)");
    expect([
      source?.getAttribute("width"),
      source?.getAttribute("height"),
    ]).toEqual(["390", "844"]);
  });

  // A browser may lay the page out by the paper's width and keep the picture of the window's: a place
  // held at either's shape is wrong for the other (UI-722).
  it("holds a place at a picture's shape on a screen, and at none on paper", () => {
    const held = [...wall().querySelectorAll("li picture > img")].filter(
      (img) => img.closest("noscript") === null,
    );
    expect(held.length).toBeGreaterThan(demoRoutes.length);
    for (const img of held)
      expect(
        [...img.classList].filter((name) => name.includes("aspect-")),
      ).toEqual([
        "aspect-(--phone)",
        "md:aspect-(--desktop)",
        "print:aspect-auto",
      ]);
    // Nor is a card cut in two, its frame on one sheet and its picture on the next.
    for (const card of wall().querySelectorAll("li"))
      expect([...card.classList]).toContain("break-inside-avoid");
  });

  it("gives the lead a light picture and a dark one, the page's side showing one", () => {
    const lead = wall().querySelector("li");
    const pictures = [...(lead?.querySelectorAll("picture") ?? [])];
    expect(pictures.map((p) => p.className)).toEqual([
      "block dark:hidden",
      "hidden dark:block",
    ]);
    expect(
      pictures.map((p) => p.querySelector("img")?.getAttribute("src")),
    ).toEqual([`${BASE}demos/releases.svg`, `${BASE}demos/releases-dark.svg`]);
    expect(lead?.querySelector("img")?.getAttribute("height")).toBe("1040");
  });

  it("keeps the wall out of search and in the Markdown copy, its pictures and looks hidden from a screen reader", () => {
    const root = wall();
    const list = root.querySelector("ul");
    expect(list?.hasAttribute("data-pagefind-ignore")).toBe(true);
    expect(list?.hasAttribute("data-markdown-keep")).toBe(true);
    for (const li of root.querySelectorAll("li")) {
      expect(
        li
          .querySelector("[data-slot=preview-card-picture]")
          ?.getAttribute("aria-hidden"),
      ).toBe("true");
      expect(
        li
          .querySelector("[data-slot=preview-card-label]")
          ?.getAttribute("aria-hidden"),
      ).toBe("true");
    }
    // The page's own words stay in search.
    expect(root.querySelector("h1")?.textContent).toBe("Demos");
    expect(root.querySelector("header")?.textContent).toContain(
      "Code shows the files it is made of",
    );
  });
});
