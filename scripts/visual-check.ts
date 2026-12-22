// Captures every Storybook story, or every page of the docs site, as PNGs, and compares two
// captures pixel for pixel, so a change that should draw nothing new can be shown to draw nothing
// new, and one that should can be looked over page by page.
//
//   node scripts/visual-check.ts <label> [--url <storybook>] [--static <dir> [--port <n>]]
//                                        [--theme <id>] [--filter <text>] [--stories <file>]
//                                        [--jobs <n>] [--allow-other-tree]
//   node scripts/visual-check.ts <label> --site <dir> [--port <n>] [--theme <id>]
//                                        [--filter <text>] [--jobs <n>]
//   node scripts/visual-check.ts --compare <a> <b>
//
// A capture opens each story's iframe at 1280×800 under a fine and a coarse pointer, light and
// dark, and writes .tmp/visual/<label>/<story>@<pointer>-<mode>.png. It builds nothing: --url
// names a running Storybook (default http://localhost:6006), which has to run from this working
// tree (served-tree.ts) unless --allow-other-tree is given; --static a built one it serves
// itself on --port (default 6199; two captures compared must use the same one). --site serves a
// built docs site (apps/docs/dist) the same way and captures each prerendered route instead,
// skipping the Storybook copied under storybook/, into .tmp/visual/<label>/site/; each pointer's
// captures run in a browser launched as that pointer (visual-pointer.ts), and a page drawn for
// the other one fails rather than being captured. --theme picks
// the theme (default "default"), --filter keeps the stories whose id, or the
// routes whose path, contains the text; --stories keeps the stories a file lists, one id a line
// (story-census.ts --select writes one), and with --filter keeps either. A comparison writes .tmp/visual/compare-<a>-<b>/
// (report.md and a diff image per capture that differs, and the same under site/ for the
// site's captures) and exits 1 when any capture differs.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import pixelmatch from "pixelmatch";
import pngjs from "pngjs";
import { type Cdp, findChromium, launchChromium } from "./chromium.ts";
import { assertServedFrom } from "./served-tree.ts";
import { serve } from "./static-server.ts";
import { readStoryList } from "./story-lists.ts";
import { loadAtStorySize } from "./story-viewport.ts";
import { type Pointer, pointerCheck } from "./visual-pointer.ts";

const { PNG } = pngjs;
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, ".tmp/visual");
const WIDTH = 1280;
const HEIGHT = 800;
// A story taller than this is cut here; nothing in the catalogue comes close.
const MAX_HEIGHT = 4000;
const DEFAULT_THEME = "default";
const SITE = "site";
// The docs site's theme store key, read from the site so the two never part.
const SITE_STORAGE_KEY = (() => {
  const head = readFileSync(join(ROOT, "apps/docs/src/head.ts"), "utf8");
  const match = /THEME_STORAGE_KEY = "([^"]+)"/.exec(head);
  if (!match) throw new Error("apps/docs/src/head.ts: no THEME_STORAGE_KEY");
  return match[1];
})();
const VARIANTS = [
  { pointer: "fine", mode: "light" },
  { pointer: "fine", mode: "dark" },
  { pointer: "coarse", mode: "light" },
  { pointer: "coarse", mode: "dark" },
] as const;

// Runs in every frame before any of the page's scripts: no transitions, no blinking caret, a
// clock that starts at one instant, so "3 hours ago" reads the same next week, and a seeded
// Math.random, so a diagram drawn with jitter jitters the same way each run.
// Animations are settled before each screenshot (SETTLE).
const FREEZE = `(() => {
  const css = "*, *::before, *::after { transition: none !important; caret-color: transparent !important; }";
  const add = () => {
    const style = document.createElement("style");
    style.textContent = css;
    document.documentElement.append(style);
  };
  if (document.documentElement) add();
  else document.addEventListener("DOMContentLoaded", add);
  const Real = Date;
  const shift = Real.UTC(2026, 0, 15, 12) - Real.now();
  class FrozenDate extends Real {
    constructor(...args) {
      if (args.length === 0) super(Real.now() + shift);
      else super(...args);
    }
    static now() {
      return Real.now() + shift;
    }
  }
  globalThis.Date = FrozenDate;
  let seed = 0x2f6b9a1d;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();`;

interface Story {
  id: string;
  title: string;
  name: string;
}

interface Options {
  label: string;
  url: string | undefined;
  staticDir: string | undefined;
  siteDir: string | undefined;
  port: number;
  theme: string;
  filter: string | undefined;
  /** The stories a --stories file lists. */
  stories: Set<string> | undefined;
  allowOtherTree: boolean;
  jobs: number;
}

function parseArgs(argv: string[]): { compare: [string, string] } | Options {
  const flags = new Map<string, string>();
  const rest: string[] = [];
  let allowOtherTree = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--compare") return { compare: [argv[i + 1], argv[i + 2]] };
    if (arg === "--allow-other-tree") allowOtherTree = true;
    else if (arg.startsWith("--")) flags.set(arg.slice(2), argv[++i]);
    else rest.push(arg);
  }
  if (rest.length !== 1) {
    throw new Error(
      "usage: visual-check.ts <label> [--url u | --static dir | --site dir] [--theme id] [--filter t] [--stories file] [--jobs n] [--allow-other-tree] | --compare <a> <b>",
    );
  }
  return {
    label: rest[0],
    url: flags.get("url"),
    staticDir: flags.get("static"),
    siteDir: flags.get("site"),
    port: Number(flags.get("port") ?? 6199),
    theme: flags.get("theme") ?? DEFAULT_THEME,
    filter: flags.get("filter"),
    stories: flags.has("stories")
      ? readStoryList(flags.get("stories") as string)
      : undefined,
    allowOtherTree,
    jobs: Number(flags.get("jobs") ?? 4),
  };
}

/** A browser; launched as `pointer`, it presents that pointer and its hover to every page. */
function launch(pointer?: Pointer) {
  const path = findChromium();
  if (path === null) {
    throw new Error(
      "no Chromium: set CHROMIUM to its path, or put chromium on PATH",
    );
  }
  // A profile per browser: two captures at once (a baseline and a change), or one run's two
  // browsers, must not share one.
  return launchChromium({
    path,
    pointer,
    profileDir: join(OUT, `.profile-${process.pid}-${pointer ?? "own"}`),
  });
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A tab: one target and its session, in a browser context of its own. */
async function openTab(cdp: Cdp) {
  // Tabs side by side on one origin would share its localStorage, and a theme store follows
  // another tab's write to it: a page would be captured in the theme the tab beside it set.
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
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: FREEZE });
  await send("Emulation.setDeviceMetricsOverride", {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Emulation.setTimezoneOverride", { timezoneId: "UTC" });
  await send("Emulation.setLocaleOverride", { locale: "en-US" });
  const evaluate = async <T>(expression: string): Promise<T> => {
    const { result } = await send<{ result: { value: T } }>(
      "Runtime.evaluate",
      {
        expression,
        awaitPromise: true,
        returnByValue: true,
      },
    );
    return result.value;
  };
  // Counted in the page: the Network domain, enabled on a story that streams a large log,
  // stalls the renderer for minutes.
  const networkIdle = (quietMs: number, timeoutMs: number) =>
    evaluate(`new Promise((resolve) => {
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
        if (now - since >= ${quietMs} || now - start >= ${timeoutMs}) resolve(true);
        else setTimeout(tick, 50);
      };
      tick();
    })`);
  return {
    send,
    evaluate,
    networkIdle,
    close: () => cdp.send("Target.disposeBrowserContext", { browserContextId }),
  };
}

type Tab = Awaited<ReturnType<typeof openTab>>;

// A finite animation (an overlay's enter) jumps to its end; an infinite one (a spinner, a pulse)
// is cancelled, which leaves the element as it is drawn at rest.
const SETTLE = `(() => {
  for (const animation of document.getAnimations()) {
    const timing = animation.effect?.getComputedTiming();
    if (timing && timing.iterations !== Infinity) animation.finish();
    else animation.cancel();
  }
  return true;
})()`;

// Storybook's own render phases; a story is ready once its render, and any play function, is over.
const READY = `(() => {
  const render = window.__STORYBOOK_PREVIEW__?.currentRender;
  const phase = render?.phase;
  return ["completed", "finished", "errored", "aborted"].includes(phase) ||
    document.body.classList.contains("sb-show-errordisplay");
})()`;

async function screenshot(tab: Tab): Promise<Buffer> {
  await tab.evaluate(SETTLE);
  // An opacity or transform animation runs on the compositor, which shows the pause only once
  // the main thread has committed a frame.
  await tab.evaluate(
    "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))",
  );
  // The page is a story's own size when it names a viewport (story-viewport.ts).
  const [width, viewport, height] = await tab.evaluate<
    [number, number, number]
  >(
    "[innerWidth, innerHeight, Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)]",
  );
  const clip = {
    x: 0,
    y: 0,
    width,
    height: Math.min(Math.max(height, viewport), MAX_HEIGHT),
    scale: 1,
  };
  // Now and then, captureBeyondViewport lays the page out at 1×1 for a frame before it captures
  // (UI-217): a component that cannot recover from its width collapsing shows it here first.
  const { data } = await tab.send<{ data: string }>("Page.captureScreenshot", {
    format: "png",
    clip,
    captureBeyondViewport: clip.height > viewport,
  });
  return Buffer.from(data, "base64");
}

type Variant = (typeof VARIANTS)[number];

async function captureStory(
  tab: Tab,
  base: string,
  story: Story,
  variant: Variant,
  options: Options,
) {
  const globals = [
    `theme:${options.theme}_${variant.mode}`,
    `pointer:${variant.pointer}`,
  ];
  const url = `${base}/iframe.html?id=${encodeURIComponent(story.id)}&viewMode=story&globals=${globals.join(";")}`;
  await loadAtStorySize(tab, { width: WIDTH, height: HEIGHT }, async () => {
    await tab.send("Page.navigate", { url });
    await waitFor(tab, READY, `${story.id}: not rendered after 30s`);
  });
  return settle(tab);
}

async function capturePage(
  tab: Tab,
  base: string,
  route: string,
  variant: Variant,
  options: Options,
) {
  // The site's pickers persist to the theme store's key; it is set, and the paint cache the
  // last capture left dropped, before any of the page's scripts run.
  const pref = JSON.stringify({
    ui: { theme: options.theme, mode: variant.mode },
  });
  const key = JSON.stringify(SITE_STORAGE_KEY);
  const { identifier } = await tab.send<{ identifier: string }>(
    "Page.addScriptToEvaluateOnNewDocument",
    {
      source: `try {
        localStorage.setItem(${key}, ${JSON.stringify(pref)});
        for (const suffix of ["-paint", "-kind", "-custom"]) localStorage.removeItem(${key} + suffix);
      } catch {}`,
    },
  );
  // The site has no pointer toggle: touch sizing follows the media queries, as on a phone. The
  // browser the tab is in was launched as the variant's pointer, which the media queries
  // cannot be emulated as; only the colour scheme is.
  await tab.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: variant.mode }],
  });
  try {
    await tab.send("Page.navigate", { url: `${base}${route}` });
    await waitFor(
      tab,
      `document.readyState === "complete"`,
      `${route}: not loaded after 30s`,
    );
    const wrong = await tab.evaluate<string | null>(
      pointerCheck(variant.pointer),
    );
    if (wrong !== null) throw new Error(`${route}: ${wrong}`);
    return await settle(tab);
  } finally {
    await tab.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  }
}

async function waitFor(tab: Tab, expression: string, timeout: string) {
  const start = Date.now();
  while (!(await tab.evaluate<boolean>(expression))) {
    if (Date.now() - start > 30_000) throw new Error(timeout);
    await delay(50);
  }
}

async function settle(tab: Tab) {
  await tab.evaluate("document.fonts.ready.then(() => true)");
  await tab.networkIdle(300, 10_000);
  // A story that settles over several frames (a measured layout, a lazy chunk, an async
  // highlighter) is caught once three screenshots in a row agree: under eight tabs' load a
  // worker can sit still for one interval and still have a diff to draw.
  let previous = await screenshot(tab);
  let agreeing = 0;
  for (let attempt = 0; attempt < 16; attempt++) {
    await delay(400);
    await tab.evaluate("document.fonts.ready.then(() => true)");
    await tab.networkIdle(300, 5_000);
    const next = await screenshot(tab);
    agreeing = next.equals(previous) ? agreeing + 1 : 0;
    if (agreeing === 2) return { png: next, stable: true };
    previous = next;
  }
  return { png: previous, stable: false };
}

/** The captures that never settled, which a comparison reports apart. */
const UNSTABLE = "unstable.txt";

function readUnstable(dir: string): Set<string> {
  try {
    return new Set(
      readFileSync(join(dir, UNSTABLE), "utf8").split("\n").filter(Boolean),
    );
  } catch {
    return new Set();
  }
}

const fileOf = (id: string, variant: Variant) =>
  `${id}@${variant.pointer}-${variant.mode}.png`;

/** A route as a file name: `/guidelines/patterns/forms/` is `guidelines.patterns.forms`. */
const pageIdOf = (route: string) =>
  route.replace(/^\/|\/$/g, "").replaceAll("/", ".") || "index";

/** Every prerendered route of a built docs site, but the Storybook copied into it. */
function routesOf(dir: string): string[] {
  const routes: string[] = [];
  const walk = (sub: string) => {
    for (const entry of readdirSync(join(dir, sub), { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (sub === "" && entry.name === "storybook") continue;
        walk(`${sub}${entry.name}/`);
      } else if (entry.name === "index.html") {
        routes.push(`/${sub}`);
      }
    }
  };
  walk("");
  return routes.sort();
}

interface Job {
  name: string;
  variant: Variant;
  run: (
    tab: Tab,
    variant: Variant,
  ) => Promise<{ png: Buffer; stable: boolean }>;
}

async function runCapture(options: Options) {
  let base = options.url ?? "http://localhost:6006";
  let server: Server | undefined;
  const served = options.siteDir ?? options.staticDir;
  if (served !== undefined) {
    // One port every time: a story that prints its own URL (useViewHref's) draws the same pixels.
    ({ url: base, server } = await serve(join(process.cwd(), served), {
      port: options.port,
    }));
  }
  base = base.replace(/\/$/, "");
  if (server === undefined && !options.allowOtherTree)
    assertServedFrom(base, ROOT);
  let dir: string;
  let targets: { id: string; run: Job["run"] }[];
  if (options.siteDir !== undefined) {
    dir = join(OUT, options.label, SITE);
    targets = routesOf(join(process.cwd(), options.siteDir))
      .filter(
        (route) =>
          options.filter === undefined || route.includes(options.filter),
      )
      .map((route) => ({
        id: pageIdOf(route),
        run: (tab, variant) => capturePage(tab, base, route, variant, options),
      }));
  } else {
    dir = join(OUT, options.label);
    const index = (await (await fetch(`${base}/index.json`)).json()) as {
      entries: Record<string, Story & { type: string }>;
    };
    targets = Object.values(index.entries)
      .filter((entry) => {
        if (entry.type !== "story") return false;
        const { filter, stories } = options;
        if (filter === undefined && stories === undefined) return true;
        return (
          stories?.has(entry.id) === true ||
          (filter !== undefined && entry.id.includes(filter))
        );
      })
      .map((story) => ({
        id: story.id,
        run: (tab, variant) => captureStory(tab, base, story, variant, options),
      }));
  }
  mkdirSync(dir, { recursive: true });
  const jobs: Job[] = targets.flatMap((target) =>
    VARIANTS.map((variant) => ({
      name: fileOf(target.id, variant),
      variant,
      run: target.run,
    })),
  );
  const what = options.siteDir === undefined ? "stories" : "pages";
  console.log(`${targets.length} ${what}, ${jobs.length} captures → ${dir}`);

  // The site follows the media queries, which only a browser's launch sets, so each pointer's
  // captures go to a browser of their own; Storybook's force it in the page, in one browser.
  const pointers: (Pointer | undefined)[] =
    options.siteDir === undefined ? [undefined] : ["fine", "coarse"];
  const browsers = await Promise.all(
    pointers.map(async (pointer) => ({
      pointer,
      ...(await launch(pointer)),
    })),
  );
  const browserFor = (job: Job) =>
    browsers.find(
      (browser) =>
        browser.pointer === undefined ||
        browser.pointer === job.variant.pointer,
    ) ?? browsers[0];
  let done = 0;
  let failures: string[] = [];
  // A story that hangs its renderer stalls the whole browser for a while, failing whatever
  // ran beside it; those get a second go, one at a time, once everything else is done.
  const retries: typeof jobs = [];
  // A filtered run keeps what the earlier, wider one found about the other stories.
  const unstable = readUnstable(dir);
  try {
    const worker = async (cdp: Cdp, queue: typeof jobs, retry: boolean) => {
      let tab = await openTab(cdp);
      for (let job = queue.shift(); job !== undefined; job = queue.shift()) {
        const { name } = job;
        try {
          const { png, stable } = await job.run(tab, job.variant);
          writeFileSync(join(dir, name), png);
          if (stable) unstable.delete(name);
          else {
            unstable.add(name);
            console.warn(`  unstable: ${name}`);
          }
        } catch (error) {
          failures.push(`${name}: ${(error as Error).message}`);
          if (!retry) retries.push(job);
          console.warn(`  failed: ${name}: ${(error as Error).message}`);
          await tab.close().catch(() => {});
          tab = await openTab(cdp);
        }
        if (!retry && ++done % 50 === 0) console.log(`  ${done} captured`);
      }
      await tab.close();
    };
    // The run's tabs shared out among its browsers, each at least one.
    const each = Math.max(1, Math.round(options.jobs / browsers.length));
    await Promise.all(
      browsers.flatMap(({ cdp }) => {
        const queue = jobs.filter((job) => browserFor(job).cdp === cdp);
        return Array.from({ length: each }, () => worker(cdp, queue, false));
      }),
    );
    const first = failures;
    failures = [];
    for (const { cdp } of browsers) {
      await worker(
        cdp,
        retries.filter((job) => browserFor(job).cdp === cdp),
        true,
      );
    }
    for (const failure of first) {
      if (!failures.some((f) => f.split(":")[0] === failure.split(":")[0])) {
        console.log(`  retried: ${failure.split(":")[0]}`);
      }
    }
  } finally {
    await Promise.all(browsers.map(({ close }) => close()));
    server?.close();
  }
  writeFileSync(join(dir, UNSTABLE), [...unstable].sort().join("\n"));
  console.log(`${done} captured, ${unstable.size} unstable`);
  if (failures.length > 0) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  }
}

function runCompare(a: string, b: string) {
  const out = join(OUT, `compare-${a}-${b}`);
  rmSync(out, { recursive: true, force: true });
  compareDirs(a, b, join(OUT, a), join(OUT, b), out);
  // The site's captures, when either side has them, get a report of their own.
  const siteA = join(OUT, a, SITE);
  const siteB = join(OUT, b, SITE);
  if (existsSync(siteA) || existsSync(siteB)) {
    mkdirSync(siteA, { recursive: true });
    mkdirSync(siteB, { recursive: true });
    compareDirs(`${a}/${SITE}`, `${b}/${SITE}`, siteA, siteB, join(out, SITE));
  }
}

function compareDirs(
  a: string,
  b: string,
  dirA: string,
  dirB: string,
  out: string,
) {
  mkdirSync(out, { recursive: true });
  const filesA = new Set(readdirSync(dirA).filter((f) => f.endsWith(".png")));
  const filesB = new Set(readdirSync(dirB).filter((f) => f.endsWith(".png")));
  const unstable = new Set([...readUnstable(dirA), ...readUnstable(dirB)]);
  const rows: string[] = [];
  const unstableRows: string[] = [];
  for (const file of [...new Set([...filesA, ...filesB])].sort()) {
    const into = unstable.has(file) ? unstableRows : rows;
    if (!filesA.has(file) || !filesB.has(file)) {
      into.push(`| ${file} | only in ${filesA.has(file) ? a : b} | |`);
      continue;
    }
    const bytesA = readFileSync(join(dirA, file));
    const bytesB = readFileSync(join(dirB, file));
    if (bytesA.equals(bytesB)) continue;
    const imgA = PNG.sync.read(bytesA);
    const imgB = PNG.sync.read(bytesB);
    if (imgA.width !== imgB.width || imgA.height !== imgB.height) {
      into.push(
        `| ${file} | size ${imgA.width}×${imgA.height} → ${imgB.width}×${imgB.height} | |`,
      );
      continue;
    }
    const diff = new PNG({ width: imgA.width, height: imgA.height });
    const pixels = pixelmatch(
      imgA.data,
      imgB.data,
      diff.data,
      imgA.width,
      imgA.height,
      { threshold: 0, includeAA: true },
    );
    if (pixels === 0) continue;
    writeFileSync(join(out, file), PNG.sync.write(diff));
    into.push(`| ${file} | ${pixels} px | [diff](${file}) |`);
  }
  const total = new Set([...filesA, ...filesB]).size;
  const table = (list: string[]) =>
    list.length > 0
      ? ["", "| Capture | Difference | |", "|---|---|---|", ...list]
      : [];
  const report = [
    `# ${a} → ${b}`,
    "",
    `${total} captures, ${rows.length} differ.`,
    ...table(rows),
    "",
    // Never settled in one capture or the other: a difference here may be the story's own
    // motion rather than the change.
    `${unstable.size} unstable, ${unstableRows.length} of them differ.`,
    ...table(unstableRows),
    "",
  ].join("\n");
  writeFileSync(join(out, "report.md"), report);
  console.log(report);
  if (rows.length > 0) process.exitCode = 1;
}

const parsed = parseArgs(process.argv.slice(2));
if ("compare" in parsed) runCompare(...parsed.compare);
else await runCapture(parsed);
