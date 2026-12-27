// `pnpm plays` is what keeps the stories' scripts working, so it has to see one that does not: here
// it opens a page that stands in for Storybook's, with a script of each kind (UI-603).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromium } from "../../../scripts/chromium.ts";
import { serve } from "../../../scripts/static-server.ts";
import { runPlays } from "../../../scripts/story-plays.ts";

const chromium = findChromium();
const DIR = join(
  fileURLToPath(new URL("../../..", import.meta.url)),
  `.tmp/story-plays-test-${process.pid}`,
);

const story = (id: string, tags = ["play-fn"]) => [
  id,
  { id, type: "story", tags },
];
const INDEX = {
  entries: Object.fromEntries([
    story("passes"),
    story("throws"),
    story("throws-once"),
    story("wants-a-phone"),
    story("never-ends"),
    story("has-no-script", ["edge"]),
    ["docs", { id: "docs", type: "docs", tags: ["play-fn"] }],
  ]),
};

// Storybook's preview as far as the script reads it. A script that throws ends as one that passes.
const PAGE = `<!doctype html><script type="module">
  const id = new URLSearchParams(location.search).get("id");
  const heard = {};
  window.__STORYBOOK_ADDONS_CHANNEL__ = { on: (name, to) => { (heard[name] ??= []).push(to); } };
  const story = id === "wants-a-phone" ? { storyGlobals: { viewport: { value: "mobile1" } } } : {};
  window.__STORYBOOK_PREVIEW__ = { currentRender: { id, story, phase: "playing" } };
  await new Promise((done) => setTimeout(done, 50));
  const throws = id === "throws" ||
    (id === "throws-once" && !(await fetch("/seen-" + id)).ok) ||
    (id === "wants-a-phone" && innerWidth !== 320);
  if (throws) heard.playFunctionThrewException?.forEach((to) => to({ message: "nothing by that name" }));
  if (id !== "never-ends") window.__STORYBOOK_PREVIEW__.currentRender.phase = "finished";
</script>`;

it.runIf(process.env.CI)("has a Chromium to open them in on CI", () => {
  expect(chromium).not.toBeNull();
});

describe.skipIf(chromium === null)("the stories' scripts", () => {
  let url: string;
  let server: Server;
  const run = (stories?: string[]) =>
    runPlays({
      url,
      chromium: chromium as string,
      profileDir: join(DIR, "profile"),
      patience: 6000,
      stories,
    });
  beforeAll(async () => {
    mkdirSync(join(DIR, "site"), { recursive: true });
    writeFileSync(join(DIR, "site/index.json"), JSON.stringify(INDEX));
    writeFileSync(join(DIR, "site/iframe.html"), PAGE);
    ({ url, server } = await serve(join(DIR, "site"), { port: 0 }));
    // Only the first time the story is opened is the file not there.
    server.prependListener("request", (request) => {
      if (request.url === "/seen-throws-once")
        setTimeout(
          () => writeFileSync(join(DIR, "site/seen-throws-once"), ""),
          200,
        );
    });
  });
  afterAll(() => {
    server.close();
    rmSync(DIR, { recursive: true, force: true });
  });

  it("are each opened, and one that throws or never ends is told apart", async () => {
    const { opened, failed, passedAlone } = await run();
    expect(opened).toBe(5);
    expect(failed.toSorted((a, b) => a.story.localeCompare(b.story))).toEqual([
      { story: "never-ends", threw: ["not over after 6s"] },
      { story: "throws", threw: ["nothing by that name"] },
    ]);
    // A machine too busy for it the first time.
    expect(passedAlone.map((each) => each.story)).toEqual(["throws-once"]);
    // The one that never ends is waited out twice.
  }, 60_000);

  it("are looked for by name only where they are", async () => {
    expect(await run(["passes"])).toEqual({
      opened: 1,
      failed: [],
      passedAlone: [],
    });
    await expect(run(["has-no-script"])).rejects.toThrow(
      "no such story with a script: has-no-script",
    );
  });
});
