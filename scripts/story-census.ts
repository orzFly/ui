// Opens every Storybook story once and records the parts it draws, by their `data-slot`, so a
// change to some components is checked against the stories that render them, not all of them.
//
//   node scripts/story-census.ts <label> [--url <storybook>] [--allow-other-tree] [--jobs <n>]
//   node scripts/story-census.ts --select <label> (--module <m> | --slot <s>)… [--out <file>]
//
// A census opens each story under a fine pointer, light, waits for it to render as
// style-probe.ts does, and writes .tmp/story-census/<label>.json: each story id with the slots on
// its page, sorted. It builds nothing: --url names a running Storybook (default
// http://localhost:6006), which has to run from this working tree (served-tree.ts) unless
// --allow-other-tree is given. What a story keeps closed (a menu, a dialog) is not on the page, and
// is not counted. --select prints, or writes to --out, the ids of the stories whose page holds
// any of the slots given, sorted, one a line: --slot names one, --module every one a module
// writes, @orz/ui's by name or `<package dir>/<path in src>` (story-lists.ts).
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Cdp, findChromium, launchChromium } from "./chromium.ts";
import { assertServedFrom } from "./served-tree.ts";
import { moduleSlots } from "./story-lists.ts";
import { loadAtStorySize } from "./story-viewport.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, ".tmp/story-census");

type Census = Record<string, string[]>;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function openTab(cdp: Cdp) {
  // A context per tab, as visual-check.ts keeps: tabs on one origin share a theme store.
  const { browserContextId } = await cdp.send<{ browserContextId: string }>(
    "Target.createBrowserContext",
  );
  const { targetId } = await cdp.send<{ targetId: string }>(
    "Target.createTarget",
    { url: "about:blank", browserContextId },
  );
  const { sessionId } = await cdp.send<{ sessionId: string }>(
    "Target.attachToTarget",
    { targetId, flatten: true },
  );
  const send = <T = Record<string, unknown>>(
    method: string,
    params?: Record<string, unknown>,
  ) => cdp.send<T>(method, params, sessionId);
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 800,
    deviceScaleFactor: 1,
    mobile: false,
  });
  const evaluate = async <T>(expression: string): Promise<T> => {
    const { result, exceptionDetails } = await send<{
      result: { value: T };
      exceptionDetails?: { text: string };
    }>("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.text);
    return result.value;
  };
  return {
    send,
    evaluate,
    close: () => cdp.send("Target.disposeBrowserContext", { browserContextId }),
  };
}
type Tab = Awaited<ReturnType<typeof openTab>>;

// Storybook's own render phases; a story is ready once its render, and any play function, is over.
const READY = `(() => {
  const phase = window.__STORYBOOK_PREVIEW__?.currentRender?.phase;
  return ["completed", "finished", "errored", "aborted"].includes(phase) ||
    document.body?.classList.contains("sb-show-errordisplay") === true;
})()`;

const SLOTS = `[...new Set([...document.querySelectorAll("[data-slot]")].map((el) => el.getAttribute("data-slot")))].sort()`;

async function slotsOf(tab: Tab, base: string, story: string) {
  await loadAtStorySize(tab, { width: 1280, height: 800 }, async () => {
    await tab.send("Page.navigate", {
      url: `${base}/iframe.html?id=${encodeURIComponent(story)}&viewMode=story&globals=theme:default_light;pointer:fine`,
    });
    const start = Date.now();
    while (!(await tab.evaluate<boolean>(READY))) {
      if (Date.now() - start > 30_000)
        throw new Error(`${story}: not rendered after 30s`);
      await delay(50);
    }
  });
  await tab.evaluate("document.fonts.ready.then(() => true)");
  // A story that measures itself and draws again a frame or two later.
  await delay(300);
  return tab.evaluate<string[]>(SLOTS);
}

async function runCensus(label: string, url: string, jobs: number) {
  const index = (await (await fetch(`${url}/index.json`)).json()) as {
    entries: Record<string, { id: string; type: string }>;
  };
  const stories = Object.values(index.entries)
    .filter((entry) => entry.type === "story")
    .map((entry) => entry.id)
    .sort();
  const path = findChromium();
  if (path === null) {
    throw new Error(
      "no Chromium: set CHROMIUM to its path, or put chromium on PATH",
    );
  }
  const started = Date.now();
  console.log(`${stories.length} stories`);
  const profileDir = join(OUT, `.profile-${process.pid}`);
  const browser = await launchChromium({ path, pointer: "fine", profileDir });
  const census: Census = {};
  const failures: string[] = [];
  const queue = [...stories];
  try {
    const worker = async () => {
      let tab = await openTab(browser.cdp);
      for (let story = queue.shift(); story; story = queue.shift()) {
        for (let attempt = 0; ; attempt++) {
          try {
            census[story] = await slotsOf(tab, url, story);
            break;
          } catch (error) {
            await tab.close().catch(() => {});
            tab = await openTab(browser.cdp);
            if (attempt < 1) continue;
            failures.push(`${story}: ${(error as Error).message}`);
            break;
          }
        }
        const done = Object.keys(census).length + failures.length;
        if (done % 100 === 0) console.log(`  ${done} opened`);
      }
      await tab.close();
    };
    await Promise.all(Array.from({ length: jobs }, worker));
  } finally {
    await browser.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
  const sorted = Object.fromEntries(
    Object.keys(census)
      .sort()
      .map((story) => [story, census[story]]),
  );
  const file = join(OUT, `${label}.json`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(file, `${JSON.stringify(sorted, null, 1)}\n`);
  console.log(
    `${Object.keys(census).length} stories in ${((Date.now() - started) / 1000).toFixed(0)}s → ${file}`,
  );
  if (failures.length > 0) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  }
}

function runSelect(label: string, slots: Set<string>, out?: string) {
  const census = JSON.parse(
    readFileSync(join(OUT, `${label}.json`), "utf8"),
  ) as Census;
  const ids = Object.entries(census)
    .filter(([, found]) => found.some((slot) => slots.has(slot)))
    .map(([story]) => story)
    .sort();
  const text = ids.length > 0 ? `${ids.join("\n")}\n` : "";
  if (out === undefined) process.stdout.write(text);
  else {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, text);
    console.log(`${ids.length} stories → ${out}`);
  }
}

const USAGE =
  "usage: story-census.ts <label> [--url u] [--allow-other-tree] [--jobs n] | --select <label> (--module m | --slot s)… [--out file]";

function main(argv: string[]) {
  const flags = new Map<string, string>();
  const slots = new Set<string>();
  const rest: string[] = [];
  let select: string | undefined;
  let allowOtherTree = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--allow-other-tree") {
      allowOtherTree = true;
      continue;
    }
    const value = argv[i + 1];
    if (arg.startsWith("--") && value === undefined) throw new Error(USAGE);
    if (arg === "--select") select = argv[++i];
    else if (arg === "--module")
      for (const slot of moduleSlots(argv[++i])) slots.add(slot);
    else if (arg === "--slot") slots.add(argv[++i]);
    else if (arg.startsWith("--")) flags.set(arg.slice(2), argv[++i]);
    else rest.push(arg);
  }
  if (select !== undefined) {
    if (slots.size === 0 || rest.length > 0) throw new Error(USAGE);
    runSelect(select, slots, flags.get("out"));
    return;
  }
  if (rest.length !== 1 || slots.size > 0) throw new Error(USAGE);
  const url = (flags.get("url") ?? "http://localhost:6006").replace(/\/$/, "");
  if (!allowOtherTree) assertServedFrom(url, ROOT);
  return runCensus(rest[0], url, Number(flags.get("jobs") ?? 3));
}

await main(process.argv.slice(2));
