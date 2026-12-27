// Opens every story that has a script of its own (a play function) in a real browser and fails on
// one that throws. Nothing else runs them: a story whose script gave up stands in a state it was not
// drawn for, a menu shut that it is there to show, and looks like any other (UI-603).
//
//   node scripts/story-plays.ts [--url <storybook>] [--jobs <n>] [<story id>…]
//
// It opens the Storybook `pnpm build` left in apps/storybook/storybook-static, or the one at
// --url, which has to run from this working tree (served-tree.ts) unless --allow-other-tree is
// given. Each story is drawn at the size it names, under a fine pointer. One that fails is opened
// once more by itself, after the others: the testing library waits a second for what it looks for,
// which a busy machine may take longer over, and what fails twice is broken.
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { type Cdp, findChromium, launchChromium } from "./chromium.ts";
import { assertServedFrom } from "./served-tree.ts";
import { serve } from "./static-server.ts";
import { delay, openTab, READY, type Tab } from "./story-tab.ts";
import { loadAtStorySize } from "./story-viewport.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const BUILT = join(ROOT, "apps/storybook/storybook-static");
const SIZE = { width: 1280, height: 900 };

// A script that throws ends in the phase one that passes does, so what it threw is heard on
// Storybook's channel, from before the story renders.
const LISTEN = `(() => {
  window.__threw = [];
  const listen = () => {
    const channel = window.__STORYBOOK_ADDONS_CHANNEL__;
    if (channel === undefined) return setTimeout(listen, 5);
    const say = (error) => window.__threw.push(String(error?.message ?? error?.description ?? error));
    for (const name of ["playFunctionThrewException", "storyThrewException", "storyErrored"])
      channel.on(name, say);
    channel.on("unhandledErrorsWhilePlaying", (errors) => errors.forEach(say));
  };
  listen();
})()`;

/** Whether it is `story` the page draws, not the one before it, and its script has ended. */
const over = (story: string) =>
  `window.__STORYBOOK_PREVIEW__?.currentRender?.id === ${JSON.stringify(story)} && ${READY}`;

export interface Failure {
  story: string;
  threw: string[];
}

export interface Plays {
  /** How many stories were opened. */
  opened: number;
  /** Those whose script threw both times. */
  failed: Failure[];
  /** Those whose script threw, and did not when the story was opened by itself. */
  passedAlone: Failure[];
}

/** The stories at `url` that have a script, which Storybook's own index tags. */
async function scripted(url: string): Promise<string[]> {
  const index = (await (await fetch(`${url}/index.json`)).json()) as {
    entries: Record<string, { id: string; type: string; tags?: string[] }>;
  };
  return Object.values(index.entries)
    .filter(({ type, tags }) => type === "story" && tags?.includes("play-fn"))
    .map(({ id }) => id)
    .sort();
}

/** A tab in a context of its own: tabs on one origin share a theme store. */
async function openPlayTab(cdp: Cdp): Promise<Tab> {
  const tab = await openTab(cdp, SIZE);
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: LISTEN });
  return tab;
}

/** What `story` threw, opened in `tab`. */
async function play(
  tab: Tab,
  url: string,
  story: string,
  patience: number,
): Promise<string[]> {
  try {
    // What the story before it stored, a theme picked, but not the files the browser holds: opening
    // each in a context of its own fetches all of Storybook again.
    await tab.send("Storage.clearDataForOrigin", {
      origin: new URL(url).origin,
      storageTypes: "local_storage,indexeddb",
    });
    await loadAtStorySize(tab, SIZE, async () => {
      await tab.send("Page.navigate", {
        url: `${url}/iframe.html?id=${encodeURIComponent(story)}&viewMode=story`,
      });
      const start = Date.now();
      while (!(await tab.evaluate<boolean>(over(story)))) {
        if (Date.now() - start > patience)
          throw new Error(`not over after ${patience / 1000}s`);
        await delay(50);
      }
    });
    return await tab.evaluate<string[]>("window.__threw");
  } catch (error) {
    return [(error as Error).message];
  }
}

/** Opens each of `stories`, all with a script by default, `jobs` at a time. */
export async function runPlays({
  url,
  chromium,
  profileDir,
  stories,
  jobs = 4,
  patience = 60_000,
}: {
  url: string;
  chromium: string;
  profileDir: string;
  stories?: readonly string[];
  jobs?: number;
  /** How long a story may take to draw and play, in ms. */
  patience?: number;
}): Promise<Plays> {
  const all = await scripted(url);
  // Else a Storybook that tags them otherwise would pass with nothing opened.
  if (all.length === 0) throw new Error(`no story at ${url} has a script`);
  const unknown = stories?.filter((story) => !all.includes(story)) ?? [];
  if (unknown.length > 0)
    throw new Error(`no such story with a script: ${unknown.join(", ")}`);
  const opened = stories ?? all;
  const queue = [...opened];
  const first: Failure[] = [];
  const result: Plays = { opened: opened.length, failed: [], passedAlone: [] };
  const { cdp, close } = await launchChromium({
    path: chromium,
    pointer: "fine",
    profileDir,
  });
  try {
    await Promise.all(
      Array.from({ length: jobs }, async () => {
        let tab = await openPlayTab(cdp);
        for (let story = queue.shift(); story; story = queue.shift()) {
          const threw = await play(tab, url, story, patience);
          if (threw.length === 0) continue;
          first.push({ story, threw });
          // It may have hung the page.
          await tab.close().catch(() => {});
          tab = await openPlayTab(cdp);
        }
        await tab.close();
      }),
    );
    for (const { story, threw } of first) {
      const tab = await openPlayTab(cdp);
      const again = await play(tab, url, story, patience);
      await tab.close().catch(() => {});
      if (again.length > 0) result.failed.push({ story, threw: again });
      else result.passedAlone.push({ story, threw });
    }
  } finally {
    await close();
    rmSync(profileDir, { recursive: true, force: true });
  }
  return result;
}

/** The first lines of an error, which goes on for a page with the markup it looked through. */
const brief = (threw: readonly string[]) =>
  threw
    .map((error) => {
      const lines = error.split("\n").filter((line) => line.trim() !== "");
      return lines.slice(0, 4).join("\n    ").slice(0, 600);
    })
    .join("\n    ");

const USAGE =
  "usage: story-plays.ts [--url u] [--allow-other-tree] [--jobs n] [story id…]";

async function main(argv: string[]) {
  let url: string | undefined;
  let jobs = 4;
  let allowOtherTree = false;
  const stories: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--allow-other-tree") allowOtherTree = true;
    else if (arg === "--url" && argv[i + 1]) url = argv[++i].replace(/\/$/, "");
    else if (arg === "--jobs" && Number(argv[i + 1]) > 0)
      jobs = Number(argv[++i]);
    else if (arg.startsWith("--")) throw new Error(USAGE);
    else stories.push(arg);
  }
  const chromium = findChromium();
  if (chromium === null)
    throw new Error(
      "no Chromium: set CHROMIUM to its path, or put chromium on PATH",
    );
  // Where a session bus is named and does not answer, Chromium waits 25 seconds for it.
  process.env.DBUS_SESSION_BUS_ADDRESS = "disabled:";
  let stop = () => {};
  if (url === undefined) {
    if (!existsSync(join(BUILT, "index.json")))
      throw new Error(
        `no Storybook in ${BUILT}: build it, or give the --url of one that runs`,
      );
    const served = await serve(BUILT, { port: 0 });
    url = served.url;
    stop = () => served.server.close();
  } else if (!allowOtherTree) assertServedFrom(url, ROOT);
  const start = Date.now();
  try {
    const { opened, failed, passedAlone } = await runPlays({
      url,
      chromium,
      profileDir: join(ROOT, `.tmp/story-plays-${process.pid}`),
      ...(stories.length > 0 && { stories }),
      jobs,
    });
    for (const { story, threw } of passedAlone)
      console.log(`${story}: passed by itself, after\n    ${brief(threw)}`);
    for (const { story, threw } of failed)
      console.error(`${story}: its script fails\n    ${brief(threw)}`);
    const seconds = ((Date.now() - start) / 1000).toFixed(0);
    console.log(
      `${opened} stories with a script in ${seconds}s, ${failed.length} failed`,
    );
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    stop();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  main(process.argv.slice(2)).catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 2;
  });
