import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { type IncomingHttpHeaders, request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serve } from "../../../scripts/static-server.ts";

// The two servers a built site is opened from on a developer's machine: static-server.ts, for the
// scripts that drive a browser, and deploy/serve-site.py, which the deployed site's service runs.
// Without `Range` a video in either goes back to its start when a reader drags along it.

const VIDEO = "0123456789".repeat(10);
const DEPLOYED = new Date("2026-01-02T03:04:05Z");

const dir = mkdtempSync(join(tmpdir(), "orz-file-servers-"));
/** Files of a site, by path, in a directory of its own. */
function release(name: string, files: Record<string, string>): string {
  const root = join(dir, name);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
    utimesSync(join(root, path), DEPLOYED, DEPLOYED);
  }
  return root;
}
const site = release("site", {
  "index.html": "<p>home</p>",
  "start/index.html": "<p>start</p>",
  "assets/clip.webm": VIDEO,
  "assets/empty.txt": "",
});
writeFileSync(join(dir, "outside.txt"), "outside");
afterAll(() => rmSync(dir, { recursive: true, force: true }));

interface Answer {
  status: number | undefined;
  headers: IncomingHttpHeaders;
  body: string;
}

/** What every path is asked for with: nothing more, and a range. */
const PLAIN_AND_RANGED: Record<string, string>[] = [{}, { range: "bytes=0-2" }];

/** Asks for `path` as it is written: `fetch` would work a `..` out before it sends one. */
async function ask(
  url: string,
  path: string,
  headers: Record<string, string> = {},
  method = "GET",
): Promise<Answer> {
  const { hostname, port } = new URL(url);
  const req = request({ hostname, port, path, headers, method }).end();
  const [res] = await once(req, "response");
  let body = "";
  for await (const chunk of res) body += chunk;
  return { status: res.statusCode, headers: res.headers, body };
}

interface Running {
  url: string;
  stop: () => Promise<unknown>;
}

async function scriptServer(root: string): Promise<Running> {
  const { url, server } = await serve(root, { port: 0 });
  return { url, stop: () => new Promise((done) => server.close(done)) };
}

async function siteServer(root: string): Promise<Running> {
  const script = fileURLToPath(
    new URL("../../../deploy/serve-site.py", import.meta.url),
  );
  const child = spawn("python3", ["-I", script, "0", root], {
    stdio: ["ignore", "pipe", "ignore"],
  });
  const [line] = await Promise.race([
    once(createInterface(child.stdout), "line"),
    once(child, "exit").then(([code]) => {
      throw new Error(`serve-site.py stopped with ${code}`);
    }),
  ]);
  return {
    url: line,
    stop: () => {
      const gone = once(child, "exit");
      child.kill();
      return gone;
    },
  };
}

describe.each([
  ["static-server.ts", scriptServer],
  ["serve-site.py", siteServer],
])("%s", (_, start) => {
  let server: Running;
  const get = (path: string, headers?: Record<string, string>) =>
    ask(server.url, path, headers);
  beforeAll(async () => {
    server = await start(site);
  });
  afterAll(() => server?.stop());

  it("sends the whole file when no range is asked for, and says it takes one", async () => {
    const { status, headers, body } = await get("/assets/clip.webm");
    expect(status).toBe(200);
    expect(body).toBe(VIDEO);
    expect(headers).toMatchObject({
      "accept-ranges": "bytes",
      "content-length": "100",
      "content-type": "video/webm",
    });
    expect(headers).not.toHaveProperty("content-range");
  });

  it.each([
    ["bytes=0-9", 0, 9],
    ["bytes=95-", 95, 99],
    ["bytes=0-", 0, 99],
    ["bytes=-5", 95, 99],
    ["bytes=-500", 0, 99],
    ["bytes=90-500", 90, 99],
    ["bytes=99-99", 99, 99],
    ["Bytes=3-4", 3, 4],
  ])("sends the part `%s` asks for", async (range, first, last) => {
    const { status, headers, body } = await get("/assets/clip.webm", { range });
    expect(status).toBe(206);
    expect(body).toBe(VIDEO.slice(first, last + 1));
    expect(headers).toMatchObject({
      "content-length": String(last - first + 1),
      "content-range": `bytes ${first}-${last}/100`,
      "content-type": "video/webm",
    });
  });

  it.each([
    ["/assets/clip.webm", "bytes=100-", 100],
    ["/assets/clip.webm", "bytes=500-600", 100],
    ["/assets/clip.webm", "bytes=-0", 100],
    ["/assets/empty.txt", "bytes=0-", 0],
  ])("says of %s that it has no `%s`", async (path, range, size) => {
    const { status, headers, body } = await get(path, { range });
    expect(status).toBe(416);
    expect(headers["content-range"]).toBe(`bytes */${size}`);
    expect(body).toBe("");
  });

  it.each(["bytes=0-1,5-6", "bytes=9-3", "bytes=-", "bytes=a-b", "lines=0-1"])(
    "sends the whole file for `%s`",
    async (range) => {
      const { status, body } = await get("/assets/clip.webm", { range });
      expect(status).toBe(200);
      expect(body).toBe(VIDEO);
    },
  );

  it("sends the whole file when the part was to go on from another version of it", async () => {
    const { status, body } = await get("/assets/clip.webm", {
      range: "bytes=50-",
      "if-range": "Wed, 01 Jan 2025 00:00:00 GMT",
    });
    expect(status).toBe(200);
    expect(body).toBe(VIDEO);
  });

  it("answers for a directory and a missing file, asked for a range or not", async () => {
    for (const headers of PLAIN_AND_RANGED) {
      const bare = await get("/start", headers);
      expect(bare.status).toBe(301);
      expect(bare.headers.location).toBe("/start/");
      expect((await get("/nope", headers)).status).toBe(404);
      expect((await get("/assets/clip.webm/x", headers)).status).toBe(404);
    }
    expect((await get("/start/")).body).toBe("<p>start</p>");
    const part = await get("/start/?from=nav", { range: "bytes=0-2" });
    expect(part.status).toBe(206);
    expect(part.body).toBe("<p>");
    expect(part.headers["content-type"]).toBe("text/html");
  });

  it("sends nothing from outside its directory", async () => {
    for (const path of [
      "/../outside.txt",
      "/%2e%2e/outside.txt",
      "/..%2foutside.txt",
      "/assets/..%2f..%2foutside.txt",
      "/assets/../../outside.txt",
      `/${encodeURIComponent(join(dir, "outside.txt"))}`,
    ]) {
      for (const headers of PLAIN_AND_RANGED) {
        const { status, body } = await get(path, headers);
        expect(status, path).toBe(404);
        expect(body, path).not.toContain("out");
      }
    }
  });

  it("listens on 127.0.0.1 alone", async () => {
    const elsewhere = server.url.replace("127.0.0.1", "127.0.0.2");
    await expect(ask(elsewhere, "/")).rejects.toThrow();
  });

  it("serves the next release once the link it was given points there", async () => {
    release("one", { "index.html": "one" });
    release("two", { "index.html": "two!" });
    const current = join(dir, "current");
    symlinkSync(join(dir, "one"), current);
    const linked = await start(current);
    try {
      const range = "bytes=0-";
      expect((await ask(linked.url, "/", { range })).body).toBe("one");
      symlinkSync(join(dir, "two"), `${current}.tmp`);
      renameSync(`${current}.tmp`, current);
      expect((await ask(linked.url, "/", { range })).body).toBe("two!");
      expect((await ask(linked.url, "/")).body).toBe("two!");
    } finally {
      await linked.stop();
      rmSync(current);
    }
  });
});

describe("serve-site.py", () => {
  let server: Running;
  beforeAll(async () => {
    server = await siteServer(site);
  });
  afterAll(() => server?.stop());
  const clip = (headers: Record<string, string>, method?: string) =>
    ask(server.url, "/assets/clip.webm", headers, method);

  it("dates a file, and sends none that has not changed since", async () => {
    const date = DEPLOYED.toUTCString();
    expect((await clip({})).headers["last-modified"]).toBe(date);
    for (const range of [undefined, "bytes=0-9"]) {
      const { status, body } = await clip({
        "if-modified-since": date,
        ...(range && { range }),
      });
      expect(status).toBe(304);
      expect(body).toBe("");
    }
  });

  it("goes on with a file that has not changed", async () => {
    const { status, headers, body } = await clip({
      range: "bytes=98-",
      "if-range": DEPLOYED.toUTCString(),
    });
    expect(status).toBe(206);
    expect(headers["last-modified"]).toBe(DEPLOYED.toUTCString());
    expect(body).toBe("89");
  });

  it("takes a range on a GET alone", async () => {
    const { status, headers } = await clip({ range: "bytes=0-9" }, "HEAD");
    expect(status).toBe(200);
    expect(headers["content-length"]).toBe("100");
  });
});
