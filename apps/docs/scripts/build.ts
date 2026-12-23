import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { InlineConfig, Manifest } from "vite";
import { guardMemory } from "../../../scripts/memory-guard.ts";
import { siteUrl } from "../../../scripts/site.ts";
import { MOVED, movedPage } from "../src/redirect.ts";
import { hrefOf } from "../src/routes.ts";
import {
  chunksOf,
  fillTemplate,
  fontPreloads,
  selectorsIn,
  stylesOf,
} from "./html.ts";
import { llmsFull, llmsIndex, navOrder, SKILLS } from "./llms.ts";
import { pageMarkdown } from "./markdown.ts";
import { closeSearch, type IndexedPage, writeSearchIndex } from "./search.ts";

const APP = fileURLToPath(new URL("..", import.meta.url));
const STORYBOOK = resolve(APP, "../storybook/storybook-static");
const VITE_BUILD = fileURLToPath(new URL("vite-build.ts", import.meta.url));

/**
 * One Vite build, in a process of its own: rolldown keeps what it allocated until its process
 * ends, so a build run in this one would hold its gigabyte and more under the prerender. Without
 * transparent huge pages: on a kernel that backs every large mapping with 2 MB pages, its
 * allocator's arenas held a third more than it used.
 */
function viteBuild(name: string, config: InlineConfig) {
  return new Promise<void>((done, fail) => {
    const child = spawn(
      process.execPath,
      [VITE_BUILD, name, JSON.stringify(config)],
      { stdio: "inherit", env: { ...process.env, MIMALLOC_ALLOW_THP: "0" } },
    );
    child.on("error", fail);
    child.on("exit", (code, signal) => {
      if (code === 0) done();
      else
        fail(
          new Error(
            `the docs site's ${name} build failed (${signal ?? `exit ${code}`})`,
          ),
        );
    });
  });
}

export interface BuildOptions {
  /** Where the site is served from: "/" everywhere but GitHub Pages, which takes "/ui/". */
  base: string;
  outDir: string;
  /** Copy Storybook's build into storybook/. A deploy needs it; a test of the docs app alone skips it. */
  storybook: boolean;
  /** Builds the drafting skin into drafting/. build:package skips it: it only wants the Markdown. */
  drafting: boolean;
  /**
   * Where to write the copy of every page @orz/ui ships, into docs/ with its own llms.txt.
   * Only `build:package` and the tests ask for it, so the deployed site carries none.
   */
  packageDir?: string;
}

/**
 * The client build and the Drafting skin's, then a server build of entry-server.tsx that renders
 * every route into `<route>/index.html` and its Markdown copy `index.md`, the
 * llms.txt over them, the skills and a 404.html, then the search index of
 * those pages into pagefind/, then Storybook. Under a memory guard, as each
 * Vite build is in its own process.
 */
export async function buildSite(options: BuildOptions) {
  const stop = guardMemory("the docs site's build");
  try {
    await build(options);
  } finally {
    await stop();
  }
}

async function build({
  base,
  outDir,
  storybook,
  drafting,
  packageDir,
}: BuildOptions) {
  const out = resolve(APP, outDir);
  const packageDocs = packageDir && join(resolve(APP, packageDir), "docs");
  if (packageDir)
    rmSync(resolve(APP, packageDir), { recursive: true, force: true });
  if (storybook && !existsSync(join(STORYBOOK, "index.html"))) {
    throw new Error(
      `${STORYBOOK} has no build: pnpm -r build builds @orz/storybook first`,
    );
  }
  await viteBuild("client", {
    root: APP,
    base,
    logLevel: "warn",
    build: { outDir: out, emptyOutDir: true, manifest: true },
  });
  // After the client build, which empties out/. Its pages draw in the browser, so it is not
  // prerendered, nor searched, nor copied as Markdown: the demo page it is opened from is.
  if (drafting) {
    await viteBuild("drafting", {
      configFile: join(APP, "drafting/vite.config.ts"),
      base: `${base}drafting/`,
      logLevel: "warn",
      build: { outDir: join(out, "drafting"), emptyOutDir: true },
    });
  }
  // Inside the app, so the bundle's externals resolve from its node_modules.
  const ssrDir = join(
    APP,
    "node_modules/.cache/docs-ssr",
    encodeURIComponent(base),
  );
  await viteBuild("server", {
    root: APP,
    base,
    logLevel: "warn",
    // Bundled whole: the packages' own dependencies are not the app's, so
    // Node could not resolve them from the bundle.
    ssr: { noExternal: true },
    build: {
      ssr: "src/entry-server.tsx",
      outDir: ssrDir,
      emptyOutDir: true,
    },
  });
  // React's production build renders the pages, as when Vite, building in
  // this process, set NODE_ENV for it: the development build renders every
  // component twice under StrictMode, and took half again as long.
  process.env.NODE_ENV ??= "production";
  // Imported once per directory: a second copy of the entry would hold a
  // second set of module state from the chunks that import it.
  const entry = (await import(
    pathToFileURL(join(ssrDir, "entry-server.js")).href
  )) as typeof import("../src/entry-server.tsx");

  const manifestFile = join(out, ".vite/manifest.json");
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8")) as Manifest;
  const shared = chunksOf(manifest, "index.html");
  const sheets = new Map<string, ReturnType<typeof selectorsIn>>();
  const css = (file: string) => {
    let read = sheets.get(file);
    if (read === undefined) {
      read = selectorsIn(readFileSync(join(out, file), "utf8"));
      sheets.set(file, read);
    }
    return read;
  };
  const fonts = fontPreloads(manifest, base);
  const template = readFileSync(join(out, "index.html"), "utf8");
  const indexed: IndexedPage[] = [];
  const markdown = new Map<string, string>();
  for (const { route, file, meta } of entry.routes()) {
    const page = await entry.render(base + route.slice(1));
    // The page's chunk is fetched with the entry rather than after it, since
    // hydration waits for both.
    const preload = [...chunksOf(manifest, file, shared)].map(
      (key) =>
        `<link rel="modulepreload" crossorigin href="${base}${manifest[key]?.file}">`,
    );
    const styles = stylesOf(
      manifest,
      { file, html: page.html },
      shared,
      css,
    ).map(
      (sheet) => `<link rel="stylesheet" crossorigin href="${base}${sheet}">`,
    );
    const html = fillTemplate(template, {
      ...page,
      head: [page.head, ...fonts, ...styles, ...preload].join("\n    "),
    });
    const dir = join(out, route);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), html);
    indexed.push({ route, html });
    const md = await pageMarkdown(html, meta, base);
    writeFileSync(join(dir, "index.md"), md);
    markdown.set(route, md);
    if (packageDocs) {
      const into = join(packageDocs, route);
      mkdirSync(into, { recursive: true });
      writeFileSync(
        join(into, "index.md"),
        await pageMarkdown(html, meta, base, {
          kind: "package",
          route,
          site: siteUrl(),
        }),
      );
    }
  }
  const home = entry.routes().find(({ route }) => route === "/")?.meta;
  writeFileSync(
    join(out, "llms.txt"),
    llmsIndex({ nav: entry.nav, home: home?.description ?? "", base }),
  );
  if (packageDocs) {
    writeFileSync(
      join(packageDocs, "llms.txt"),
      llmsIndex({
        nav: entry.nav,
        home: home?.description ?? "",
        base,
        target: { kind: "package", site: siteUrl() },
      }),
    );
  }
  writeFileSync(
    join(out, "llms-full.txt"),
    llmsFull(navOrder(entry.nav).flatMap((route) => markdown.get(route) ?? [])),
  );
  cpSync(SKILLS, join(out, "skills"), { recursive: true });
  for (const [from, to] of Object.entries(MOVED)) {
    const dir = join(out, from);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), movedPage(hrefOf(to, base), base));
  }
  // GitHub Pages answers every unknown path with the root's 404.html.
  const missing = await entry.render(`${base}404/`);
  writeFileSync(
    join(out, "404.html"),
    fillTemplate(template, {
      ...missing,
      head: [missing.head, ...fonts].join("\n    "),
    }),
  );
  // The manifest served the prerender; the orz plugin's class map, which names each short
  // class name a page carries, stays with the build.
  rmSync(manifestFile);
  rmSync(ssrDir, { recursive: true, force: true });

  // Before Storybook lands in out/, so its pages are not indexed.
  await writeSearchIndex(indexed, join(out, "pagefind"));
  await closeSearch();

  if (storybook) {
    cpSync(STORYBOOK, join(out, "storybook"), { recursive: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await buildSite({
    base: process.env.DOCS_BASE ?? "/",
    outDir: "dist",
    storybook: true,
    drafting: true,
  });
}
