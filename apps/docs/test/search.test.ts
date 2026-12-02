import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
import { fillTemplate } from "../scripts/html.ts";
import { closeSearch, searchFiles } from "../scripts/search.ts";
import { render } from "../src/entry-server.tsx";
import { excerptParts, hitOf, locationOf } from "../src/search.ts";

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
  const indexedText = async (route: string) => {
    const html = fillTemplate(template, await render(route));
    const files = await searchFiles([{ route, html }]);
    const fragment = files.find(({ path }) => path.startsWith("fragment/"));
    if (!fragment) throw new Error(`no fragment for ${route}`);
    const text = gunzipSync(fragment.content).toString();
    return (JSON.parse(text.slice(text.indexOf("{"))) as { content: string })
      .content;
  };

  it("takes a Do or a Don't by its caption, not by the controls on its stage", async () => {
    const text = await indexedText("/guidelines/patterns/destructive-actions/");
    expect(text).toContain("Ask a question that names the thing and the count");
    // The stages' dialogs, and a row of the trash with its button.
    expect(text).not.toContain("To keep them, move them back to the inbox");
    expect(text).not.toContain("This action cannot be undone.");
    expect(text).not.toContain("Touch sizes for the toolbar icons");
  });
});
