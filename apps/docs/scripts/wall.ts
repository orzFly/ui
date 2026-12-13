// The pictures /demos/ shows: each demo's preview as its own page draws it, in the look its
// `meta.look` names, kept as an SVG that needs nothing from outside (wall-page.ts).
//
//   node scripts/wall.ts [dir…] [--screens <dir>]
//   node scripts/wall.ts --site <dist> [--screens <dir>]
//
// With no --site it starts the docs dev server in this process and writes every demo's pictures,
// or the named demos' (`mail`), into public/demos/, which the repository keeps: a new demo, a
// changed `look` and a release each take a run (`pnpm --filter @orz/docs wall`). With --site it
// serves a built site under DOCS_BASE and writes the pictures into that build's demos/, over the
// copies Vite brought from public/; `pnpm build` runs it once the site's build has ended, and
// keeps the repository's pictures where no Chromium is found. --screens also writes each preview
// as Chromium drew it, to hold a picture to the page.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import {
  type Cdp,
  findChromium,
  launchChromium,
} from "../../../scripts/chromium.ts";
import { serve } from "../../../scripts/static-server.ts";
import type { Pointer } from "../../../scripts/visual-pointer.ts";
import { type DemoPicture, picturesOf } from "../src/demos/demo-pictures.ts";
import type { PageMeta } from "../src/page.ts";
import { metaFrom } from "./plugins.ts";
import { cssUrls, pageScript, type Snapshot } from "./wall-page.ts";

const APP = fileURLToPath(new URL("..", import.meta.url));
const ROOT = resolve(APP, "../..");
const DEMOS = join(APP, "src/content/demos");
/** Where the repository keeps the pictures, which the dev server and the build serve at demos/. */
export const PUBLIC_DEMOS = join(APP, "public/demos");
/** A picture larger than this has taken in something it should not have. */
export const MAX_PICTURE_BYTES = 3 * 1024 * 1024;

// The site's theme store key, read from the site so the two never part.
const THEME_STORAGE_KEY = (() => {
  const head = readFileSync(join(APP, "src/head.ts"), "utf8");
  const match = /THEME_STORAGE_KEY = "([^"]+)"/.exec(head);
  if (!match?.[1])
    throw new Error("apps/docs/src/head.ts: no THEME_STORAGE_KEY");
  return match[1];
})();

export interface DemoPage {
  /** `mail`, for `/demos/mail/`. */
  dir: string;
  meta: PageMeta;
}

/** The demo pages, read as the nav reads them, in no order. */
export function demoPages(): DemoPage[] {
  return readdirSync(DEMOS)
    .filter((file) => file.endsWith(".mdx") && file !== "index.mdx")
    .map((file) => {
      const code = metaFrom(readFileSync(join(DEMOS, file), "utf8"), file);
      return {
        dir: file.replace(/\.mdx$/, ""),
        meta: new Function(
          code.replace(/^export const meta = /, "return "),
        )() as PageMeta,
      };
    });
}

export interface Shot extends DemoPicture {
  demo: string;
  pointer: Pointer;
}

/** Every picture the wall shows, from each demo page's `meta.look`. */
export function wallShots(pages: DemoPage[]): Shot[] {
  return pages
    .toSorted((a, b) => a.dir.localeCompare(b.dir))
    .flatMap(({ dir, meta }) => {
      if (meta.look === undefined) {
        throw new Error(
          `content/demos/${dir}.mdx: no meta.look for its picture on /demos/`,
        );
      }
      return picturesOf(dir, meta.look).map((picture) => ({
        ...picture,
        demo: dir,
        pointer: picture.phone ? ("coarse" as const) : ("fine" as const),
      }));
    });
}

/** What a picture says of itself in its `<desc>`: what made it, of what, and when. */
export interface Desc {
  by: string;
  demo: string;
  look: DemoPicture["look"];
  size: [number, number];
  commit: string;
  date: string;
}

export function descOf(
  shot: Shot,
  made: { commit: string; date: string },
): Desc {
  return {
    by: "apps/docs/scripts/wall.ts",
    demo: shot.demo,
    look: shot.look,
    size: [shot.size[0], shot.size[1]],
    ...made,
  };
}

/** The `<desc>` of a picture this script wrote; null for any other SVG. */
export function readDesc(svg: string): Desc | null {
  const text = /<desc>([^<]*)<\/desc>/.exec(svg)?.[1];
  if (text === undefined) return null;
  try {
    return JSON.parse(
      text
        .replaceAll("&quot;", '"')
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">")
        .replaceAll("&amp;", "&"),
    ) as Desc;
  } catch {
    return null;
  }
}

/** What is wrong with a picture of `size`: an empty list for one that stands on its own. */
export function pictureProblems(
  svg: string,
  size: readonly [number, number],
): string[] {
  const problems: string[] = [];
  const open = /^<svg\b[^>]*>/.exec(svg)?.[0];
  if (!open) return ["does not open with <svg>"];
  const width = /\swidth="([^"]*)"/.exec(open)?.[1];
  const height = /\sheight="([^"]*)"/.exec(open)?.[1];
  if (width !== String(size[0]) || height !== String(size[1]))
    problems.push(`is ${width}×${height}, not ${size[0]}×${size[1]}`);
  if (!svg.includes("<foreignObject"))
    problems.push("holds no <foreignObject>");
  if (/<script/i.test(svg)) problems.push("holds a <script>");
  if (/127\.0\.0\.1|localhost|\/@(?:fs|id|vite)\//.test(svg))
    problems.push("names the server it was taken from");
  for (const [, src] of svg.matchAll(/\ssrc="([^"]*)"/g)) {
    if (!src?.startsWith("data:")) problems.push(`loads ${src}`);
  }
  if (/\ssrcset="/.test(svg)) problems.push("has a srcset");
  for (const [, href] of svg.matchAll(
    /<(?:image|use)\b[^>]*?\s(?:xlink:)?href="([^"]*)"/g,
  )) {
    if (!/^(?:data:|#)/.test(href ?? "")) problems.push(`loads ${href}`);
  }
  // An attribute writes its quotes as &quot;.
  for (const url of cssUrls(svg.replaceAll("&quot;", '"')))
    problems.push(`loads ${url} from its CSS`);
  if (/@import\b/.test(svg)) problems.push("imports CSS");
  if (svg.length > MAX_PICTURE_BYTES)
    problems.push(`is ${svg.length} bytes, over ${MAX_PICTURE_BYTES}`);
  return problems;
}

const delay = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** A tab of its own, in a browser context of its own: its own localStorage. */
async function openTab(cdp: Cdp) {
  const { browserContextId } = await cdp.send<{ browserContextId: string }>(
    "Target.createBrowserContext",
  );
  const { targetId } = await cdp.send<{ targetId: string }>(
    "Target.createTarget",
    {
      url: "about:blank",
      browserContextId,
    },
  );
  const { sessionId } = await cdp.send<{ sessionId: string }>(
    "Target.attachToTarget",
    {
      targetId,
      flatten: true,
    },
  );
  const send = <T = Record<string, unknown>>(
    method: string,
    params?: Record<string, unknown>,
  ) => cdp.send<T>(method, params, sessionId);
  const evaluate = async <T>(expression: string): Promise<T> => {
    const { result, exceptionDetails } = await send<{
      result: { value: T };
      exceptionDetails?: { exception?: { description?: string }; text: string };
    }>("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(
        exceptionDetails.exception?.description ?? exceptionDetails.text,
      );
    }
    return result.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  return {
    send,
    evaluate,
    close: () => cdp.send("Target.disposeBrowserContext", { browserContextId }),
  };
}

type Tab = Awaited<ReturnType<typeof openTab>>;

async function waitFor(
  tab: Tab,
  expression: string,
  what: string,
  ms = 120_000,
) {
  const start = Date.now();
  while (!(await tab.evaluate<boolean>(expression).catch(() => false))) {
    if (Date.now() - start > ms) throw new Error(`${what} after ${ms / 1000}s`);
    await delay(200);
  }
}

/** The part of a demo's page its picture shows: the demo, under the page's bar. */
const PART = "[data-demo-preview]";
const PREVIEW = `document.querySelector(${JSON.stringify(PART)})`;
const MEASURE = `(() => {
  const r = ${PREVIEW}?.getBoundingClientRect();
  return r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null;
})()`;
// Nothing new fetched for a while: counted in the page, as visual-check.ts counts it.
const NETWORK_IDLE = `new Promise((resolve) => {
  const start = performance.now();
  let count = -1;
  let since = start;
  const tick = () => {
    const now = performance.now();
    const next = performance.getEntriesByType("resource").length;
    if (next !== count) {
      count = next;
      since = now;
    }
    if (now - since >= 500 || now - start >= 20000) resolve(true);
    else setTimeout(tick, 50);
  };
  tick();
})`;
const FRAMES = `new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`;
// The preview's box unchanged over 30 frames in a row. `load` can come before the page hydrates,
// and the bar above the preview changes height as it does and as its toolbar folds after: a
// window sized to the bar before then leaves the preview the wrong height. Counted in frames,
// which hydration's long task holds back, so the wait cannot run out across it.
const STEADY = `new Promise((resolve) => {
  const start = performance.now();
  let last = "";
  let frames = 0;
  const tick = () => {
    const r = ${PREVIEW}?.getBoundingClientRect();
    const box = r ? [r.x, r.y, r.width, r.height].join() : "";
    frames = box === last ? frames + 1 : 0;
    last = box;
    if (frames >= 30 || performance.now() - start >= 20000) resolve(true);
    else requestAnimationFrame(tick);
  };
  tick();
})`;

/**
 * Runs before the page's scripts: the frame round the site (`Pane purpose="viewport"`) is the
 * site's, not the demo's, so a picture leaves it out, its width, its drawing and the scroll bar's
 * gutter it keeps (which Chromium keeps with its bars hidden too), and takes the demo at the
 * window's left edge and its full width, as the wall's pictures always have.
 */
export const UNFRAMED = `(() => {
  const css = ":root { scrollbar-gutter: auto; } [data-slot=pane][data-purpose=viewport] { --viewport-gap: 0px; } [data-slot=pane][data-purpose=viewport]::before { display: none; }";
  const add = () => {
    const style = document.createElement("style");
    style.textContent = css;
    document.documentElement.append(style);
  };
  if (document.documentElement) add();
  else document.addEventListener("DOMContentLoaded", add);
})()`;

type Box = { x: number; y: number; width: number; height: number };

/** One picture: the demo opened in the look, its preview sized to the picture, then drawn. */
async function take(
  tab: Tab,
  shot: Shot,
  url: string,
  desc: Desc,
): Promise<{ snapshot: Snapshot; screen: Buffer }> {
  const [width, height] = shot.size;
  const pref = JSON.stringify({
    ui: { theme: shot.look.theme, mode: shot.look.mode },
    ...(shot.look.style === undefined ? {} : { style: shot.look.style }),
  });
  const key = JSON.stringify(THEME_STORAGE_KEY);
  await tab.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `try {
      localStorage.setItem(${key}, ${JSON.stringify(pref)});
      for (const suffix of ["-paint", "-kind", "-custom"]) localStorage.removeItem(${key} + suffix);
    } catch {}`,
  });
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: UNFRAMED });
  await tab.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await tab.send("Emulation.setTimezoneOverride", { timezoneId: "UTC" });
  await tab.send("Emulation.setLocaleOverride", { locale: "en-US" });
  if (shot.phone) {
    await tab.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    });
  }
  const metrics = (h: number) =>
    tab.send("Emulation.setDeviceMetricsOverride", {
      width,
      height: h,
      deviceScaleFactor: 1,
      mobile: shot.phone,
    });
  // The window first as tall as the picture, then taller by what stands above the preview.
  await metrics(height);
  await tab.send("Page.navigate", { url });
  await waitFor(
    tab,
    `document.readyState === "complete" && ${PREVIEW}?.firstElementChild != null`,
    `${shot.file}: no demo preview at ${url}`,
  );
  await tab.evaluate(STEADY);
  const first = await tab.evaluate<Box>(MEASURE);
  const total = Math.round(first.y) + height;
  await metrics(total);
  await tab.evaluate(FRAMES);
  const box = await tab.evaluate<Box>(MEASURE);
  if (
    box.x !== 0 ||
    box.y !== first.y ||
    box.width !== width ||
    box.height !== height
  ) {
    throw new Error(
      `${shot.file}: the preview is ${box.width}×${box.height} at ${box.x},${box.y} in a ${width}×${total} window, not ${width}×${height} under ${first.y}px`,
    );
  }
  // Settled once three looks in a row agree: a lazy part, a measured layout or a font arrives
  // over several frames.
  const clip = { ...box, scale: 1 };
  const look = async () => {
    await tab.evaluate("document.fonts.ready.then(() => true)");
    await tab.evaluate(NETWORK_IDLE);
    await tab.evaluate(FRAMES);
    const { data } = await tab.send<{ data: string }>(
      "Page.captureScreenshot",
      {
        format: "png",
        clip,
      },
    );
    return Buffer.from(data, "base64");
  };
  let screen = await look();
  for (let agreeing = 0, tries = 0; agreeing < 2; tries++) {
    if (tries === 30) throw new Error(`${shot.file}: the demo never settled`);
    await delay(400);
    const next = await look();
    agreeing = next.equals(screen) ? agreeing + 1 : 0;
    screen = next;
  }
  const snapshot = await tab.evaluate<Snapshot>(
    pageScript({ part: PART, box, desc: JSON.stringify(desc) }),
  );
  return { snapshot, screen };
}

export interface WallOptions {
  /** The server's origin, `http://127.0.0.1:5173`. */
  origin: string;
  /** The site's base, `/` or `/ui/`. */
  base: string;
  /** Where the pictures go, written once every one is taken. */
  outDir: string;
  shots: Shot[];
  /** The browser, as `findChromium` finds it. */
  chromium: string;
  /** Also write each preview as Chromium drew it, `<file>.png`, here. */
  screensDir?: string;
  log?: (line: string) => void;
}

/**
 * Takes every shot, a browser for each pointer and a tab at a time, then writes them all. Throws,
 * writing nothing, when a demo fails to open, its preview is not the picture's size, or a
 * picture would not stand on its own.
 */
export async function snapshotWall({
  origin,
  base,
  outDir,
  shots,
  chromium,
  screensDir,
  log = console.log,
}: WallOptions): Promise<{ file: string; bytes: number; gzip: number }[]> {
  const made = {
    commit: commitOf(),
    date: new Date().toISOString().slice(0, 10),
  };
  const taken: { shot: Shot; svg: string; screen: Buffer }[] = [];
  for (const pointer of ["fine", "coarse"] as const) {
    const mine = shots.filter((shot) => shot.pointer === pointer);
    if (mine.length === 0) continue;
    const browser = await launchChromium({
      path: chromium,
      pointer,
      profileDir: join(ROOT, ".tmp", `wall-profile-${process.pid}-${pointer}`),
    });
    try {
      for (const shot of mine) {
        const url = `${origin}${base}demos/${shot.demo}/`;
        const start = Date.now();
        let result: Awaited<ReturnType<typeof take>> | undefined;
        // The dev server reloads a page whose imports it has just optimized; a second go finds
        // them ready.
        for (let attempt = 1; result === undefined; attempt++) {
          const tab = await openTab(browser.cdp);
          try {
            result = await take(tab, shot, url, descOf(shot, made));
          } catch (error) {
            if (attempt === 3) throw error;
            log(
              `  ${shot.file}: ${(error as Error).message.split("\n")[0]}; again`,
            );
          } finally {
            await tab.close().catch(() => {});
          }
        }
        const problems = pictureProblems(result.snapshot.svg, shot.size);
        if (problems.length > 0) {
          throw new Error(`${shot.file}: ${problems.join("; ")}`);
        }
        taken.push({ shot, svg: result.snapshot.svg, screen: result.screen });
        const kb = (n: number) => Math.round(n / 1024);
        const { css, fonts, dom } = result.snapshot.bytes;
        log(
          `  ${shot.file}: ${kb(result.snapshot.svg.length)} KB (gzip ${kb(gzipSync(result.snapshot.svg).length)}; css ${kb(css)}, fonts ${kb(fonts)}, dom ${kb(dom)}), ${Date.now() - start} ms`,
        );
      }
    } finally {
      await browser.close();
    }
  }
  // Only now: a write under public/ while the dev server serves it reloads the page being taken.
  mkdirSync(outDir, { recursive: true });
  if (screensDir) mkdirSync(screensDir, { recursive: true });
  return taken.map(({ shot, svg, screen }) => {
    writeFileSync(join(outDir, shot.file), svg);
    if (screensDir)
      writeFileSync(
        join(screensDir, shot.file.replace(/\.svg$/, ".png")),
        screen,
      );
    return { file: shot.file, bytes: svg.length, gzip: gzipSync(svg).length };
  });
}

/** The commit the pictures are taken at, short; empty outside a repository. */
function commitOf(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      cwd: ROOT,
      encoding: "utf8",
    }).trim();
  } catch {
    return "";
  }
}

function summary(written: { bytes: number; gzip: number }[]) {
  const mb = (n: number) => (n / 1024 / 1024).toFixed(2);
  const all = written.reduce((sum, { bytes }) => sum + bytes, 0);
  const gzip = written.reduce((sum, { gzip }) => sum + gzip, 0);
  return `${written.length} pictures, ${mb(all)} MB (gzip ${mb(gzip)} MB)`;
}

async function main(argv: string[]) {
  const flags = new Map<string, string>();
  const dirs: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg.startsWith("--")) flags.set(arg.slice(2), argv[++i] ?? "");
    else dirs.push(arg);
  }
  const site = flags.get("site");
  const screensDir = flags.get("screens");
  const all = wallShots(demoPages());
  const unknown = dirs.filter((dir) => !all.some((shot) => shot.demo === dir));
  if (unknown.length > 0)
    throw new Error(`no demo named ${unknown.join(", ")}`);
  const shots =
    dirs.length === 0 ? all : all.filter((shot) => dirs.includes(shot.demo));
  const chromium = findChromium();

  if (site !== undefined) {
    const dist = resolve(site);
    if (chromium === null) {
      console.log(
        "wall: no Chromium (set CHROMIUM to its path): the site keeps the repository's pictures",
      );
      return;
    }
    const base = process.env.DOCS_BASE ?? "/";
    const { url, server } = await serve(dist, { port: 0, base });
    try {
      console.log(`wall: ${shots.length} pictures of ${dist}`);
      const written = await snapshotWall({
        origin: url,
        base,
        outDir: join(dist, "demos"),
        shots,
        chromium,
        screensDir,
      });
      console.log(`wall: ${summary(written)} into ${join(dist, "demos")}`);
    } finally {
      server.close();
    }
    return;
  }

  if (chromium === null) {
    throw new Error(
      "wall: no Chromium; set CHROMIUM to its path, or put chromium on PATH",
    );
  }
  const { createServer } = await import("vite");
  const server = await createServer({
    root: APP,
    configFile: join(APP, "vite.config.ts"),
    logLevel: "warn",
    server: { host: "127.0.0.1", port: 0 },
  });
  await server.listen();
  try {
    const address = server.httpServer?.address();
    if (typeof address !== "object" || address === null) {
      throw new Error("wall: the dev server has no address");
    }
    const origin = `http://127.0.0.1:${address.port}`;
    console.log(`wall: ${shots.length} pictures from the dev server`);
    const written = await snapshotWall({
      origin,
      base: server.config.base,
      outDir: PUBLIC_DEMOS,
      shots,
      chromium,
      screensDir,
    });
    console.log(`wall: ${summary(written)} into ${PUBLIC_DEMOS}`);
  } finally {
    await server.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main(process.argv.slice(2));
}
