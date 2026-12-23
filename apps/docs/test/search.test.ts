import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { shortName } from "../../../packages/ui/src/names/hash.ts";
import { fillTemplate } from "../scripts/html.ts";
import { closeSearch, searchFiles } from "../scripts/search.ts";
import { render } from "../src/entry-server.tsx";
import { matchPages, type PageEntry } from "../src/page-match.ts";
import { excerptParts, hitOf, hitsFor, locationOf } from "../src/search.ts";

const page = (route: string, title: string, where = ""): PageEntry => ({
  route,
  title,
  where,
  section: route.split("/")[1] ?? "",
});

// In the nav's order, as the box hands them over.
const PAGES: PageEntry[] = [
  page("/start/", "Start"),
  page("/guidelines/", "Guidelines"),
  page(
    "/guidelines/foundations/theming/",
    "Theming",
    "Guidelines · Foundations",
  ),
  page(
    "/guidelines/foundations/custom-themes/",
    "Custom themes",
    "Guidelines · Foundations",
  ),
  page(
    "/guidelines/platforms/touch-and-mobile/",
    "Touch & mobile",
    "Guidelines · Platforms",
  ),
  page("/guidelines/foundations/themes/", "Themes", "Guidelines · Foundations"),
  page("/demos/", "Demos"),
  page("/demos/mail/", "Mail", "Demos"),
  page("/demos/settings/", "Settings", "Demos"),
  page("/settings/", "Settings"),
];

const titles = (query: string) =>
  matchPages(PAGES, query).map((entry) => `${entry.title} ${entry.route}`);

describe("matchPages", () => {
  it("finds a page by a word its title has, with the ending inflected", () => {
    expect(titles("theme")).toEqual([
      "Themes /guidelines/foundations/themes/",
      "Custom themes /guidelines/foundations/custom-themes/",
      "Theming /guidelines/foundations/theming/",
    ]);
  });

  it("matches the title alone, never where the page sits", () => {
    expect(titles("ui")).toEqual([]);
    expect(titles("foundations")).toEqual([]);
  });

  it("puts the titles a word begins, then those with a word it begins, then its stem's", () => {
    expect(titles("touch")).toEqual([
      "Touch & mobile /guidelines/platforms/touch-and-mobile/",
    ]);
    expect(titles("mob")).toEqual([
      "Touch & mobile /guidelines/platforms/touch-and-mobile/",
    ]);
    expect(titles("custom theme")).toEqual([
      "Custom themes /guidelines/foundations/custom-themes/",
    ]);
  });

  it("keeps to the section `in:` names, and counts pages outside the nav", () => {
    expect(titles("in:demos settings")).toEqual(["Settings /demos/settings/"]);
    expect(titles("settings")).toEqual([
      "Settings /demos/settings/",
      "Settings /settings/",
    ]);
    expect(titles("in:demos")).toEqual([]);
  });
});

describe("hitsFor", () => {
  const pagefind = (urls: string[]) => ({
    search: async () => ({
      results: urls.map((url) => ({
        id: url,
        data: async () => ({
          url,
          meta: { title: url },
          excerpt: "",
          sub_results: [],
        }),
      })),
    }),
  });

  it("keeps the first eight results", async () => {
    const urls = Array.from({ length: 12 }, (_, i) => `/guidelines/p${i}/`);
    expect((await hitsFor(pagefind(urls), "x")).length).toBe(8);
  });

  it("looks for a section's results among the first twenty", async () => {
    const urls = [
      ...Array.from({ length: 15 }, (_, i) => `/guidelines/p${i}/`),
      "/demos/mail/",
      ...Array.from({ length: 10 }, (_, i) => `/demos/d${i}/`),
    ];
    const hits = await hitsFor(pagefind(urls), "x", "demos");
    expect(hits.map((hit) => hit.route)).toEqual([
      "/demos/mail/",
      "/demos/d0/",
      "/demos/d1/",
      "/demos/d2/",
      "/demos/d3/",
    ]);
  });
});

describe("excerptParts", () => {
  it("splits at the marks and unescapes, so the excerpt renders as text", () => {
    expect(
      excerptParts("a <mark>Switch</mark> &lt;b&gt; &amp; <mark>it</mark>"),
    ).toEqual([
      { text: "a ", match: false },
      { text: "Switch", match: true },
      { text: " <b> & ", match: false },
      { text: "it", match: true },
    ]);
  });
});

describe("locationOf", () => {
  it("is the route and the hash the router takes", () => {
    expect(locationOf("/start/")).toEqual({ route: "/start/", hash: "" });
    expect(locationOf("/start/#install")).toEqual({
      route: "/start/",
      hash: "#install",
    });
  });
});

describe("hitOf", () => {
  it("keeps the headings, not the page's own top, as sections", () => {
    const hit = hitOf({
      url: "/start/",
      meta: { title: "Start" },
      excerpt: "<mark>Install</mark> it",
      sub_results: [
        { title: "Start", url: "/start/", excerpt: "top" },
        { title: "Install", url: "/start/#install", excerpt: "pnpm add" },
      ],
    });
    expect(hit.title).toBe("Start");
    expect(hit.route).toBe("/start/");
    expect(hit.sections).toEqual([
      {
        title: "Install",
        route: "/start/",
        hash: "#install",
        excerpt: [{ text: "pnpm add", match: false }],
      },
    ]);
  });
});

describe("the search index", () => {
  afterAll(closeSearch);

  const template = readFileSync(
    fileURLToPath(new URL("../index.html", import.meta.url)),
    "utf8",
  );

  /** The words Pagefind keeps of a page, from its fragment: gzipped JSON behind a signature. */
  const indexedText = async (route: string) =>
    indexed(route, fillTemplate(template, await render(route)));
  const indexed = async (route: string, html: string) => {
    const files = await searchFiles([{ route, html }]);
    const fragment = files.find(({ path }) => path.startsWith("fragment/"));
    if (!fragment) throw new Error(`no fragment for ${route}`);
    const text = gunzipSync(fragment.content).toString();
    return (JSON.parse(text.slice(text.indexOf("{"))) as { content: string })
      .content;
  };

  // `dev` names a part readably and a build in short; both are read the same.
  it("leaves a code block's strips out, however the build spells their parts", async () => {
    const block = (spell: (name: string) => string) =>
      `<html><body><article data-pagefind-body><h1>Forms</h1><div class="x ${spell("orz-fence-tools")}">Fencewords</div><div class="${spell("orz-content-header")}">Headerwords</div><pre>const kept = 1;</pre><button class="${spell("orz-content-collapse-bar")}">Barwords</button></article></body></html>`;
    for (const spell of [(name: string) => name, shortName]) {
      const text = await indexed("/forms/", block(spell));
      expect(text).toContain("const kept = 1;");
      expect(text).not.toMatch(/Fencewords|Headerwords|Barwords/);
    }
    expect(
      await indexed(
        "/forms/",
        block((name) => `not-${name}`),
      ),
    ).toContain("Fencewords");
  });

  it("takes a Do or a Don't by its caption, not by the controls on its stage", async () => {
    const text = await indexedText("/guidelines/patterns/destructive-actions/");
    expect(text).toContain("Ask a question that names the thing and the count");
    // The stages' dialogs, and a row of the trash with its button.
    expect(text).not.toContain("To keep them, move them back to the inbox");
    expect(text).not.toContain("This action cannot be undone.");
    expect(text).not.toContain("Touch sizes for the toolbar icons");
  });
});
