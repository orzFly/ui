import { createReadStream, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin, ViteDevServer } from "vite";
import { handedDown } from "../../../packages/ui/scripts/handed-down.ts";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { installs, installText, workspaces } from "../../../scripts/install.ts";
import { siteUrl } from "../../../scripts/site.ts";
import { themeTable } from "../../../scripts/themes.ts";
import { MOVED, movedPage } from "../src/redirect.ts";
import { hrefOf, routeFromPathname } from "../src/routes.ts";
import {
  buttonClasses,
  cssLengths,
  DEMOS,
  demoApis,
  internalClasses,
  packageLooks,
  packageSummaries,
  STORIES,
  styleTokens,
} from "./data.ts";
import { fillTemplate } from "./html.ts";
import { llmsFull, llmsIndex, navOrder, SKILLS } from "./llms.ts";
import { pageMarkdown } from "./markdown.ts";
import { closeSearch, searchFiles } from "./search.ts";

const APP = fileURLToPath(new URL("..", import.meta.url));
const EXAMPLES = join(APP, "src/examples/");
const REGISTRY = join(APP, "src/example-source.ts");
const STORYBOOK = join(APP, "../storybook/storybook-static");
const DRAFTING = join(APP, "dist/drafting");
const THEMES = join(APP, "../../packages/themes/src");
const UI = join(APP, "../../packages/ui");

const META_QUERY = "?meta";
const META = /^export const meta = /m;
const EXPORT = /^export (?:default )?function ([A-Z]\w*)/gm;

/**
 * `page.mdx?meta`: the page's `meta` export on its own. The nav needs every
 * page's meta up front; importing the pages themselves for it would pull
 * every page and every example it imports into the first chunk.
 */
export function metaFrom(source: string, file: string): string {
  const start = source.search(META);
  if (start < 0) throw new Error(`${file}: no \`export const meta = …\``);
  // MDX ends an export block at the first blank line.
  const end = source.indexOf("\n\n", start);
  return source.slice(start, end < 0 ? undefined : end);
}

/** The one component an example file exports; the site shows the file as its source. */
export function exampleExport(source: string, file: string): string {
  const names = [...source.matchAll(EXPORT)].map(([, name]) => name);
  const [name] = names;
  if (names.length !== 1 || name === undefined) {
    throw new Error(
      `${file}: an example exports exactly one component (export function Name), found ${names.length}`,
    );
  }
  return name;
}

const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".pagefind": "application/octet-stream",
  ".pf_meta": "application/octet-stream",
  ".pf_index": "application/octet-stream",
  ".pf_fragment": "application/octet-stream",
};

/** Serves what a build of its own wrote to `dir` under the base's `path`, so its links work in dev. */
function serveBuilt(
  server: ViteDevServer,
  { path: under, dir, missing }: { path: string; dir: string; missing: string },
) {
  const prefix = `${server.config.base}${under}`;
  server.middlewares.use((req, res, next) => {
    const path = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
    if (!path.startsWith(prefix)) return next();
    let file = resolve(dir, `./${path.slice(prefix.length)}`);
    if (!file.startsWith(dir)) return next();
    try {
      if (statSync(file).isDirectory()) file = join(file, "index.html");
      statSync(file);
    } catch {
      res.statusCode = 404;
      res.end(missing);
      return;
    }
    res.setHeader(
      "content-type",
      TYPES[extname(file)] ?? "application/octet-stream",
    );
    createReadStream(file).pipe(res);
  });
}

type DevEntry = typeof import("../src/entry-server.tsx");

/**
 * The search index in dev, built in memory from the pages as rendered now,
 * the first time a search asks for it after an edit.
 */
function serveSearch(server: ViteDevServer) {
  const prefix = `${server.config.base}pagefind/`;
  let files: Promise<Map<string, Uint8Array>> | undefined;
  const build = async () => {
    const template = readFileSync(join(APP, "index.html"), "utf8");
    const entry = (await server.ssrLoadModule(
      "/src/entry-server.tsx",
    )) as DevEntry;
    const pages = [];
    for (const { route } of entry.routes()) {
      const page = await entry.render(server.config.base + route.slice(1));
      pages.push({ route, html: fillTemplate(template, page) });
    }
    const built = await searchFiles(pages);
    return new Map(built.map(({ path, content }) => [path, content]));
  };
  server.watcher.on("all", () => {
    files = undefined;
  });
  server.httpServer?.on("close", () => void closeSearch());
  server.middlewares.use(async (req, res, next) => {
    const path = (req.url ?? "").split("?")[0] ?? "";
    if (!path.startsWith(prefix)) return next();
    try {
      files ??= build();
      const content = (await files).get(path.slice(prefix.length));
      if (!content) {
        res.statusCode = 404;
        res.end();
        return;
      }
      res.setHeader(
        "content-type",
        TYPES[extname(path)] ?? "application/octet-stream",
      );
      res.end(content);
    } catch (error) {
      files = undefined;
      next(error);
    }
  });
}

/**
 * What the build writes for agents, made on request in dev: `llms.txt`, `llms-full.txt`, each
 * page's `index.md`, and the skills from the repository's skills/.
 */
function serveAgents(server: ViteDevServer) {
  server.middlewares.use(async (req, res, next) => {
    const { base } = server.config;
    const path = decodeURIComponent((req.url ?? "").split("?")[0] ?? "");
    if (!path.startsWith(base)) return next();
    const rest = path.slice(base.length);
    const isPage = path.endsWith("/index.md");
    if (
      rest !== "llms.txt" &&
      rest !== "llms-full.txt" &&
      !isPage &&
      !rest.startsWith("skills/")
    ) {
      return next();
    }
    try {
      if (rest.startsWith("skills/")) {
        const file = resolve(SKILLS, `./${rest.slice("skills/".length)}`);
        if (!file.startsWith(SKILLS)) return next();
        res.setHeader("content-type", "text/markdown; charset=utf-8");
        res.end(readFileSync(file));
        return;
      }
      const entry = (await server.ssrLoadModule(
        "/src/entry-server.tsx",
      )) as DevEntry;
      const template = readFileSync(join(APP, "index.html"), "utf8");
      const routes = entry.routes();
      const markdownOf = async (route: string) => {
        const meta = routes.find((page) => page.route === route)?.meta;
        if (!meta) return undefined;
        const page = await entry.render(base + route.slice(1));
        return pageMarkdown(fillTemplate(template, page), meta, base);
      };
      let body: string | undefined;
      if (rest === "llms.txt") {
        const home = routes.find(({ route }) => route === "/")?.meta;
        body = llmsIndex({
          nav: entry.nav,
          home: home?.description ?? "",
          base,
        });
      } else if (rest === "llms-full.txt") {
        const pages = [];
        for (const route of navOrder(entry.nav)) {
          const md = await markdownOf(route);
          if (md) pages.push(md);
        }
        body = llmsFull(pages);
      } else {
        body = await markdownOf(`/${rest.slice(0, -"index.md".length)}`);
      }
      if (body === undefined) return next();
      res.setHeader(
        "content-type",
        `${isPage ? "text/markdown" : "text/plain"}; charset=utf-8`,
      );
      res.end(body);
    } catch (error) {
      if (error instanceof Error) server.ssrFixStacktrace(error);
      next(error);
    }
  });
}

/** Renders each page on the server in dev too, so hydration is exercised before a build. */
function serveRendered(server: ViteDevServer) {
  server.middlewares.use(async (req, res, next) => {
    if (req.method !== "GET" || !req.headers.accept?.includes("text/html")) {
      return next();
    }
    try {
      const url = req.originalUrl ?? "/";
      const { base } = server.config;
      const moved =
        MOVED[routeFromPathname(new URL(url, "http://dev").pathname, base)];
      if (moved) {
        res.setHeader("content-type", "text/html");
        res.end(movedPage(hrefOf(moved, base), base));
        return;
      }
      const template = await server.transformIndexHtml(
        url,
        readFileSync(join(APP, "index.html"), "utf8"),
      );
      const entry = (await server.ssrLoadModule(
        "/src/entry-server.tsx",
      )) as DevEntry;
      const page = await entry.render(new URL(url, "http://dev").pathname);
      res.statusCode = page.status;
      res.setHeader("content-type", "text/html");
      res.end(fillTemplate(template, page));
    } catch (error) {
      if (error instanceof Error) server.ssrFixStacktrace(error);
      next(error);
    }
  });
}

// Files only: Vite dev resolves every watched path as an import of the virtual module, and a
// directory does not resolve.
const filesUnder = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

/**
 * What the pages restate from the code, as virtual modules worked out from it (data.ts):
 * `virtual:orz-install` every package's install lines, as the READMEs have them;
 * `virtual:orz-packages` each package's description; `virtual:orz-looks` each package's looks;
 * `virtual:orz-handed-down` the tokens each look sets for what stands in its parts;
 * `virtual:orz-themes` the built-in themes' table; `virtual:orz-demo-api` the Storybook pages
 * each demo uses; and
 * `virtual:orz-ui-source` the class strings of `@orz/ui`'s internal parts, the lengths
 * its stylesheets set, and its style tokens' values.
 */
export function dataPlugin(): Plugin {
  const modules: Record<string, () => { data: unknown; watch: string[] }> = {
    "virtual:orz-install": () => {
      const all = workspaces();
      return {
        data: installs(all).map(installText),
        watch: [...all.values()].map(({ dir }) => join(dir, "package.json")),
      };
    },
    "virtual:orz-packages": () => ({
      data: packageSummaries(),
      watch: [...workspaces().values()].map(({ dir }) =>
        join(dir, "package.json"),
      ),
    }),
    "virtual:orz-looks": () => ({
      data: packageLooks(),
      watch: CONTRACTS.map(({ dir }) =>
        join(APP, "../..", dir, "src/contract.ts"),
      ),
    }),
    "virtual:orz-handed-down": () => ({
      data: handedDown(),
      watch: [
        ...CONTRACTS.flatMap(({ dir }) => [
          join(APP, "../..", dir, "src/contract.ts"),
          ...filesUnder(join(APP, "../..", dir, "src/css")),
        ]),
        join(UI, "theme.css"),
      ],
    }),
    "virtual:orz-site": () => ({
      data: { url: siteUrl() },
      watch: [join(APP, "../../package.json")],
    }),
    "virtual:orz-themes": () => ({
      data: themeTable(),
      watch: filesUnder(THEMES),
    }),
    "virtual:orz-demo-api": () => ({
      data: demoApis(),
      watch: [...filesUnder(DEMOS), ...filesUnder(STORIES)],
    }),
    "virtual:orz-ui-source": () => ({
      data: {
        classes: internalClasses(),
        button: buttonClasses(),
        css: cssLengths(),
        tokens: styleTokens(),
      },
      watch: [
        ...filesUnder(join(UI, "src/components")),
        ...filesUnder(join(UI, "src/css")),
        join(UI, "tailwind.css"),
        join(UI, "theme.css"),
      ],
    }),
  };
  return {
    name: "orz-docs:data",
    resolveId: (id) => (id in modules ? `\0${id}` : undefined),
    load(id) {
      const make = modules[id.slice(1)];
      if (!id.startsWith("\0") || !make) return;
      const { data, watch } = make();
      for (const file of watch) this.addWatchFile(file);
      return `export default ${JSON.stringify(data)};`;
    },
  };
}

export function docsPlugins(): Plugin[] {
  return [
    dataPlugin(),
    {
      name: "orz-docs:meta",
      enforce: "pre",
      load(id) {
        if (!id.endsWith(`.mdx${META_QUERY}`)) return;
        const file = id.slice(0, -META_QUERY.length);
        this.addWatchFile(file);
        return metaFrom(readFileSync(file, "utf8"), file);
      },
    },
    {
      name: "orz-docs:example-source",
      enforce: "pre",
      transform(code, id) {
        if (!id.startsWith(EXAMPLES) || !id.endsWith(".tsx")) return;
        const name = exampleExport(code, id);
        return `${code}
import { registerExampleSource as __registerExampleSource } from ${JSON.stringify(REGISTRY)};
import __exampleSource from ${JSON.stringify(`${id}?raw`)};
__registerExampleSource(${name}, __exampleSource, ${JSON.stringify(id.slice(EXAMPLES.length))});
`;
      },
    },
    {
      name: "orz-docs:dev",
      apply: (_config, { command, isPreview }) =>
        command === "serve" && !isPreview,
      // The pages are rendered by serveRendered, not served as index.html.
      config: () => ({ appType: "custom" }),
      configureServer(server) {
        serveBuilt(server, {
          path: "storybook/",
          dir: STORYBOOK,
          missing:
            "No Storybook build: run `pnpm --filter @orz/storybook build`, or `pnpm --filter @orz/storybook dev` for its own server.",
        });
        // Not all of drafting/: the skin's sources are under it too, which the Code view reads.
        for (const part of ["demos/", "assets/"])
          serveBuilt(server, {
            path: `drafting/${part}`,
            dir: join(DRAFTING, part),
            missing:
              "No build of the Drafting skin: run `pnpm --filter @orz/docs build:drafting`, or `pnpm --filter @orz/docs dev:drafting` for its own server.",
          });
        serveSearch(server);
        serveAgents(server);
        return () => serveRendered(server);
      },
    },
  ];
}
