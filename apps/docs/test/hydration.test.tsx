// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from "vitest";
import { pages } from "../src/pages.ts";
import { hydrate, prerendered } from "./hydrate.tsx";

const routes = pages.map((page) => page.route).sort();

/** Where the build prerenders the page an unknown path is answered with. */
const MISSING = "/404/";

/** Every page's HTML. */
const served = new Map<string, string>();

beforeAll(async () => {
  for (const [route, { html }] of await prerendered([...routes, MISSING]))
    served.set(route, html);
}, 600_000);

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
