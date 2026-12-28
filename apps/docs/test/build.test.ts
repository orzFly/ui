import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { beforeAll, describe, expect, it } from "vitest";
import { shortName } from "../../../packages/ui/src/names/hash.ts";
import { skillText } from "../../../scripts/readme.ts";
import { siteUrl } from "../../../scripts/site.ts";
import { buildSite } from "../scripts/build.ts";
import { classesIn, draws, selectorsIn } from "../scripts/html.ts";
import { navOrder, SKILL_PATH } from "../scripts/llms.ts";
import { closeSearch, searchFiles } from "../scripts/search.ts";
import { demoPages, PUBLIC_DEMOS, wallShots } from "../scripts/wall.ts";
import { nav, pages } from "../src/pages.ts";
import { MOVED } from "../src/redirect.ts";
import { routeOf } from "../src/routes.ts";

const APP = fileURLToPath(new URL("..", import.meta.url));
const routes = readdirSync(join(APP, "src/content"), {
  recursive: true,
  encoding: "utf8",
})
  .filter((file) => file.endsWith(".mdx"))
  .map((file) => routeOf(`./content/${file}`));

const filesUnder = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).map((file) =>
    join(dir, file),
  );

/** Runs a page's inline redirect at `search` and returns where it went. */
function redirectOf(html: string, search: string): string | undefined {
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(([, body = ""]) => body)
    .find((body) => body.includes("storybook/"));
  expect(script, "the inline ?path= redirect").toBeDefined();
  let to: string | undefined;
  new Function("location", script ?? "")({
    search,
    hash: "",
    replace: (url: string) => {
      to = url;
    },
  });
  return to;
}

function expectEveryRoute(dist: string, missing = "") {
  for (const route of routes) {
    expect(existsSync(join(dist, route, "index.html")), route + missing).toBe(
      true,
    );
  }
  expect(existsSync(join(dist, "404.html"))).toBe(true);
}

// GitHub Pages serves the site under /ui/; nothing in the app writes /ui/,
// so this build is what holds every URL to the base.
describe("a build under /ui/", () => {
  const dist = join(APP, "node_modules/.cache/docs-prefix-test/dist");
  const pkg = join(APP, "node_modules/.cache/docs-prefix-test/package");
  beforeAll(() =>
    buildSite({
      base: "/ui/",
      outDir: dist,
      storybook: false,
      packageDir: pkg,
    }),
  );

  it("prerenders every route", () => expectEveryRoute(dist));

  it("points every link, script and stylesheet under /ui/", () => {
    const pages = filesUnder(dist).filter((file) => file.endsWith(".html"));
    expect(pages.length).toBeGreaterThan(routes.length);
    for (const page of pages) {
      // An inline script's text is no markup: the paint guard's holds the link it writes for a skin.
      const html = readFileSync(page, "utf8").replace(
        /(<script\b[^>]*>)[\s\S]*?<\/script>/g,
        "$1",
      );
      for (const [, url = ""] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
        if (/^(?:[a-z]+:|#|\/\/)/.test(url)) continue;
        expect(url, `${page}: ${url}`).toMatch(/^\/ui\//);
      }
    }
  });

  // A part's look comes with the module that draws the part: unlinked, the page would stand
  // without it until its scripts had run.
  it("links on every page the stylesheets that draw on it", () => {
    const sheets = filesUnder(join(dist, "assets"))
      .filter((file) => file.endsWith(".css"))
      .map((file) => ({
        href: `/ui/assets/${relative(join(dist, "assets"), file)}`,
        selectors: selectorsIn(readFileSync(file, "utf8")),
      }));
    expect(sheets.length).toBeGreaterThan(20);
    const missing = routes.flatMap((route) => {
      const html = readFileSync(join(dist, route, "index.html"), "utf8");
      const drawn = classesIn(html);
      return sheets
        .filter(({ href }) => !html.includes(`href="${href}"`))
        .filter(({ selectors }) => draws(selectors, drawn))
        .map(({ href }) => `${route}: ${href}`);
    });
    expect(missing).toEqual([]);
  });

  // The prerender's build works the address out for itself, and ships no stylesheet of its own.
  it("asks for the Drafting skin by the stylesheet the client's build wrote", () => {
    const html = readFileSync(join(dist, "demos/releases/index.html"), "utf8");
    const [, url = ""] = /href="([^"]*)" data-drafting/.exec(html) ?? [];
    expect(url).toMatch(/^\/ui\/assets\/[^/]+\.css$/);
    expect(existsSync(join(dist, url.slice("/ui/".length))), url).toBe(true);
  });

  it("names the site's icon on every page, a file under /ui/", () => {
    // Without the link the browser asks for /favicon.ico at the host's root,
    // which on GitHub Pages is not the site's.
    const pages = filesUnder(dist).filter((file) => file.endsWith(".html"));
    for (const page of pages) {
      const html = readFileSync(page, "utf8");
      const href = /<link rel="icon" href="([^"]*)"/.exec(html)?.[1];
      expect(href, page).toMatch(/^\/ui\//);
      expect(
        existsSync(join(dist, href?.slice("/ui/".length) ?? "")),
        page,
      ).toBe(true);
    }
  });

  it("carries the repository's demo pictures, which /demos/ shows under /ui/", () => {
    // The build itself takes none: `pnpm build` retakes them once it has ended (wall.ts --site).
    const shots = wallShots(demoPages());
    for (const { file } of shots) {
      const built = readFileSync(join(dist, "demos", file));
      expect(built.equals(readFileSync(join(PUBLIC_DEMOS, file))), file).toBe(
        true,
      );
    }
    const html = readFileSync(join(dist, "demos/index.html"), "utf8");
    const links = [...html.matchAll(/<h2[^>]*><a[^>]*href="([^"]*)"/g)].map(
      ([, href]) => href,
    );
    expect(links.sort()).toEqual(
      demoPages()
        .map(({ dir }) => `/ui/demos/${dir}/`)
        .sort(),
    );
    // One that waits its turn is a blank sheet, a data: address, with its file in a noscript.
    const pictures = [
      ...html.matchAll(/<(?:img[^>]*\ssrc|source[^>]*\ssrcset)="([^"]*)"/gi),
    ]
      .map(([, url]) => url)
      .filter((url) => !url.startsWith("data:"));
    expect(pictures.sort()).toEqual(
      shots.map(({ file }) => `/ui/demos/${file}`).sort(),
    );
  });

  it("writes no blob: URL into a page", () => {
    // The browser mints a blob: URL of its own for the same file, so hydration
    // never matches one the prerender wrote.
    const pages = filesUnder(dist).filter((file) => file.endsWith(".html"));
    for (const page of pages) {
      const match = /="blob:[^"]*"/.exec(readFileSync(page, "utf8"));
      expect(match?.[0], page).toBeUndefined();
    }
    // LongBlocks' runbook, a file held in memory: drawn in the page, and
    // given its download link by the browser once the page has hydrated.
    const html = readFileSync(
      join(dist, "guidelines/patterns/long-content/index.html"),
      "utf8",
    );
    expect(html).toContain(">runbook.md<");
    expect(html).not.toContain('download="runbook.md"');
  });

  it("refers to no root path outside /ui/", () => {
    // Whatever the site's root holds, written as a root path without the base.
    const escapeRegExp = (name: string) =>
      name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rootPath = (names: string[]) =>
      new RegExp(
        `[("'\`=]\\/(?:${names.map(escapeRegExp).join("|")})(?![\\w.-])`,
      );
    const roots = readdirSync(dist);
    // The bundle holds routes, base-less by design (`<Link to="/start/">`
    // adds the base, `/storybook/` included), so in JS only the paths that
    // are files count: assets/ and the like.
    const sections = new Set(routes.map((route) => route.split("/")[1]));
    const anywhere = rootPath([...roots, "storybook"]);
    const inScripts = rootPath(roots.filter((name) => !sections.has(name)));
    // Pagefind's scripts fall back to /pagefind/ only outside a browser; in
    // one they find themselves from their own URL.
    const pagefind = join(dist, "pagefind") + sep;
    for (const file of filesUnder(dist)) {
      if (!/\.(?:html|css|js)$/.test(file)) continue;
      if (file.startsWith(pagefind)) continue;
      const pattern = file.endsWith(".js") ? inScripts : anywhere;
      const match = pattern.exec(readFileSync(file, "utf8"));
      expect(match?.[0], file).toBeUndefined();
    }
  });

  it("indexes every page for search, by route", () => {
    const entry = JSON.parse(
      readFileSync(join(dist, "pagefind/pagefind-entry.json"), "utf8"),
    ) as { languages: Record<string, { page_count: number }> };
    expect(entry.languages.en?.page_count).toBe(routes.length);
    // A fragment is one page's record: gzipped JSON behind a signature.
    const fragments = join(dist, "pagefind/fragment");
    const urls = readdirSync(fragments).map((file) => {
      const text = gunzipSync(readFileSync(join(fragments, file))).toString();
      return (JSON.parse(text.slice(text.indexOf("{"))) as { url: string }).url;
    });
    // Base-less: pagefind.js adds the base it is told (search.ts).
    expect(urls.sort()).toEqual([...routes].sort());
  });

  it("writes every file of the search index whole", async () => {
    // Not only the entry: a write the build moved on from could leave any of
    // them empty. Pagefind builds the same bytes again from the same pages in
    // the same order, the order its hashes follow.
    const files = await searchFiles(
      pages.map(({ route }) => ({
        route,
        html: readFileSync(join(dist, route, "index.html"), "utf8"),
      })),
    );
    await closeSearch();
    const dir = join(dist, "pagefind");
    const written = filesUnder(dir).filter((file) => statSync(file).isFile());
    expect(written.map((file) => relative(dir, file)).sort()).toEqual(
      files.map(({ path }) => path).sort(),
    );
    for (const { path, content } of files) {
      expect(readFileSync(join(dir, path)).equals(content), path).toBe(true);
    }
  });

  it("draws a renderer whose component is a chunk of its own into the page", () => {
    // LongBlocks' patch fence: patchContent's view comes through loadComponent, which a
    // renderToString would have left as the wait.
    const html = readFileSync(
      join(dist, "guidelines/patterns/long-content/index.html"),
      "utf8",
    );
    const after = html.slice(
      html.indexOf("The series that changed the fetch task"),
    );
    const end = after.indexOf("retry a failed fetch once before giving up");
    expect(end).toBeGreaterThan(0);
    // The patch's own frame around its text, where the wait would otherwise stand.
    const fence = after.slice(0, end);
    expect(fence).toContain(shortName("orz-fence-frame"));
    expect(fence).not.toContain(shortName("orz-content-loading"));
    // In place, not written at the end of the page for a script to swap in.
    expect(html).not.toContain('<template id="B:');
  });

  it("sends ?path= links to /ui/storybook/", () => {
    const html = readFileSync(join(dist, "index.html"), "utf8");
    expect(redirectOf(html, "?path=/docs/ui-primitives-switch--docs")).toBe(
      "/ui/storybook/?path=/docs/ui-primitives-switch--docs",
    );
    expect(redirectOf(html, "")).toBeUndefined();
  });

  it("sends a moved route to its page, query and hash kept", () => {
    for (const [from, to] of Object.entries(MOVED)) {
      expect(routes, from).not.toContain(from);
      expect(routes, to).toContain(to);
      const html = readFileSync(join(dist, from, "index.html"), "utf8");
      const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
      let went: string | undefined;
      new Function("location", script ?? "")({
        search: "?thread=t1",
        hash: "#reply",
        replace: (url: string) => {
          went = url;
        },
      });
      expect(went).toBe(`/ui${to}?thread=t1#reply`);
    }
  });

  it("draws every page without a data-slot on any element", () => {
    for (const route of routes) {
      const html = readFileSync(join(dist, route, "index.html"), "utf8");
      // In a tag: a page may show the word in its text or its code.
      expect(html, route).not.toMatch(/<[a-z][^<>]*\sdata-slot=/);
    }
  });

  it("writes every page as Markdown beside its HTML", () => {
    for (const route of routes) {
      const md = readFileSync(join(dist, route, "index.md"), "utf8");
      expect(md, route).toMatch(/^# \S/);
      // The heading anchors are search-ignored, so they stay out.
      expect(md, route).not.toContain("Link to this section");
    }
  });

  it("shows a live example in its page's Markdown as the example's source", () => {
    const md = readFileSync(
      join(dist, "guidelines/principles/index.md"),
      "utf8",
    );
    const source = readFileSync(
      join(APP, "src/examples/principles/quiet-thread.tsx"),
      "utf8",
    );
    expect(md).toContain("```tsx");
    expect(md).toContain(source.trimEnd().split("\n")[0]);
  });

  it("lists in llms.txt every page the nav shows, each link a file under /ui/", () => {
    const llms = readFileSync(join(dist, "llms.txt"), "utf8");
    const links = [...llms.matchAll(/\]\(([^)]+)\)/g)].map(
      ([, url = ""]) => url,
    );
    for (const url of links) {
      expect(url, url).toMatch(/^\/ui\//);
      if (url.endsWith("/storybook/")) continue;
      expect(existsSync(join(dist, url.slice("/ui/".length))), url).toBe(true);
    }
    const shown = routes.filter((route) => {
      if (route === "/") return false;
      const file = route === "/" ? "index" : route.slice(1, -1);
      const mdx = [`${file}.mdx`, `${file}/index.mdx`]
        .map((name) => join(APP, "src/content", name))
        .find((path) => existsSync(path));
      return !readFileSync(mdx ?? "", "utf8").includes("nav: false");
    });
    for (const route of shown) {
      expect(links, route).toContain(`/ui${route}index.md`);
    }
    const full = readFileSync(join(dist, "llms-full.txt"), "utf8");
    for (const route of shown) {
      const title = readFileSync(join(dist, route, "index.md"), "utf8").split(
        "\n",
      )[0];
      expect(full, route).toContain(title);
    }
  });

  describe("the copy @orz/ui ships", () => {
    const docs = join(pkg, "docs");
    /** The Markdown links in `text`, without the ones inside code. */
    const linksIn = (text: string) =>
      [
        ...text
          .replace(/```[\s\S]*?```/g, "")
          .replace(/`[^`\n]*`/g, "")
          .matchAll(/\]\(([^)\s]+)\)/g),
      ].map(([, url = ""]) => url);
    const site = siteUrl();

    it("writes every route's page into docs/", () => {
      for (const route of routes) {
        expect(existsSync(join(docs, route, "index.md")), route).toBe(true);
      }
    });

    it("lists in llms.txt every page in nav order, relatively", () => {
      const links = linksIn(readFileSync(join(docs, "llms.txt"), "utf8"));
      expect(links.filter((url) => url.endsWith("index.md"))).toEqual(
        navOrder(nav)
          .filter((route) => route !== "/")
          .map((route) => `${route.slice(1)}index.md`),
      );
      expect(links).toContain(`../${SKILL_PATH}`);
    });

    it("links within docs/ relatively, and elsewhere on the site by its address", () => {
      const files = filesUnder(docs).filter((file) =>
        /\.(?:md|txt)$/.test(file),
      );
      for (const file of files) {
        for (const url of linksIn(readFileSync(file, "utf8"))) {
          const where = `${file}: ${url}`;
          expect(url, where).not.toMatch(/^\//);
          if (/^[a-z]+:/.test(url)) {
            if (new URL(url).host === new URL(site).host) {
              expect(url.startsWith(site), where).toBe(true);
            }
            continue;
          }
          if (url.startsWith("#") || url === `../${SKILL_PATH}`) continue;
          const path = url.split("#")[0] ?? "";
          expect(existsSync(join(dirname(file), path)), where).toBe(true);
        }
      }
    });

    it("ships a skill whose links stay in the package", () => {
      const skill = skillText("package");
      expect(skill).not.toContain("<!-- generated");
      expect(skill).not.toContain("<!-- /generated");
      const links = linksIn(skill).filter((url) => !/^[a-z]+:/.test(url));
      expect(links.length).toBeGreaterThan(0);
      for (const url of links) {
        // dist/ is the package's build, which this test does not make.
        if (url === "../../dist/") continue;
        expect(url, url).toMatch(/^\.\.\/\.\.\/docs\//);
        expect(
          existsSync(join(docs, url.slice("../../docs/".length))),
          url,
        ).toBe(true);
      }
    });
  });

  it("serves the skill from the repository's skills/", () => {
    expect(readFileSync(join(dist, "skills/orz-ui/SKILL.md"), "utf8")).toBe(
      readFileSync(join(APP, "../../skills/orz-ui/SKILL.md"), "utf8"),
    );
  });
});

// The site `pnpm build` made, when there is one: CI runs the tests after it.
const built = join(APP, "dist");
describe.skipIf(!existsSync(join(built, "index.html")))(
  "the built site",
  () => {
    // dist/ is whatever `pnpm build` last left behind, so a page added
    // since then is missing from it without anything being wrong.
    it("prerenders every route", () =>
      expectEveryRoute(
        built,
        " (missing from apps/docs/dist: rebuild with `pnpm build` if the page is newer than the build)",
      ));

    it("carries Storybook under storybook/", () => {
      expect(existsSync(join(built, "storybook/index.html"))).toBe(true);
      expect(existsSync(join(built, "storybook/iframe.html"))).toBe(true);
    });

    it("sends ?path= links to /storybook/", () => {
      const html = readFileSync(join(built, "index.html"), "utf8");
      expect(redirectOf(html, "?path=/docs/a--docs")).toBe(
        "/storybook/?path=/docs/a--docs",
      );
    });
  },
);
