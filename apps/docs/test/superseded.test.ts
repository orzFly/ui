import { execFile } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type Api,
  distTag,
  githubApi,
  npmRegistry,
  type Registry,
  supersededBy,
} from "../../../scripts/superseded.ts";

// publish.yml runs only on GitHub, on a push to the mirror. What it decides there is in
// scripts/superseded.ts, and the step that publishes is run here with a pnpm that only takes notes.

const run = promisify(execFile);
const file = (path: string) =>
  fileURLToPath(new URL(`../../../${path}`, import.meta.url));

interface Deployment {
  sha: string;
  environment: string;
  /** Newest first, as GitHub lists them. */
  states: string[];
  /** `master` when it does not say. */
  ref?: string;
  /** When it got to the last of its states; long ago when it does not say. */
  end?: number;
}

/** GitHub's answers for a master whose commits are `history`, oldest first. */
function github(history: string[], deployments: Deployment[]) {
  return vi.fn<Api>(async (path) => {
    const [, sha] = /^compare\/(\w+)\.\.\.master$/.exec(path) ?? [];
    if (sha) {
      return {
        commits: history
          .slice(history.indexOf(sha) + 1)
          .map((sha) => ({ sha })),
      };
    }
    const [, id] = /^deployments\/(\d+)\/statuses\?/.exec(path) ?? [];
    if (id) {
      const { states = [], end = 0 } = deployments[Number(id)] ?? {};
      // The next deployment's end is what makes one inactive: just now, here.
      return states.map((state) => ({
        state,
        created_at: new Date(
          state === "inactive" ? Date.now() : end,
        ).toISOString(),
      }));
    }
    const [, environment, ref] =
      /^deployments\?environment=([\w-]+)(?:&ref=(\w+))?&per_page=100$/.exec(
        path,
      ) ?? [];
    if (!environment) throw new Error(`unexpected: ${path}`);
    return deployments
      .map((deployment, id) => ({ id, ref: "master", ...deployment }))
      .filter((each) => each.environment === environment)
      .filter((each) => ref === undefined || each.ref === ref);
  });
}

const DONE = ["success", "in_progress", "queued"];
const MASTER = "refs/heads/master";

describe("supersededBy", () => {
  it("lets master's latest commit through on one question", async () => {
    const api = github(["a", "b"], []);
    expect(await supersededBy("b", "npm", api)).toBeUndefined();
    expect(api).toHaveBeenCalledTimes(1);
  });

  it.each(["npm", "github-pages"])(
    "finds the newer commit that got to %s first",
    async (environment) => {
      const api = github(["a", "b"], [{ sha: "b", environment, states: DONE }]);
      expect(await supersededBy("a", environment, api)).toBe("b");
      expect(await supersededBy("a", "elsewhere", api)).toBeUndefined();
    },
  );

  it("still finds it once a later deployment has turned its success into inactive", async () => {
    const api = github(
      ["a", "b", "c"],
      [
        { sha: "a", environment: "npm", states: DONE },
        { sha: "c", environment: "npm", states: ["inactive", ...DONE] },
      ],
    );
    expect(await supersededBy("b", "npm", api)).toBe("c");
  });

  it.each([
    ["has published nothing, its checks failing or not over", []],
    ["failed to publish", ["failure", "in_progress"]],
    ["is waiting for its turn", ["queued", "waiting"]],
  ])("does not give way to a newer commit that %s", async (_, states) => {
    const api = github(
      ["a", "b"],
      states.length > 0 ? [{ sha: "b", environment: "npm", states }] : [],
    );
    expect(await supersededBy("a", "npm", api)).toBeUndefined();
  });

  it("does not give way to an older commit", async () => {
    const api = github(
      ["a", "b", "c"],
      [{ sha: "a", environment: "npm", states: DONE }],
    );
    expect(await supersededBy("b", "npm", api)).toBeUndefined();
  });
});

describe("distTag", () => {
  const down = () => async (): Promise<never> => {
    throw new Error("down");
  };

  it("is master for the newest snapshot and superseded for one that comes late", async () => {
    const api = github(
      ["a", "b"],
      [{ sha: "b", environment: "npm", states: DONE }],
    );
    expect(await distTag(MASTER, "b", [], api, down())).toBe("master");
    expect(await distTag(MASTER, "a", [], api, down())).toBe("superseded");
  });

  it("is nothing at all for a snapshot GitHub does not answer about, or another ref", async () => {
    await expect(distTag(MASTER, "a", [], down(), down())).rejects.toThrow(
      "down",
    );
    for (const ref of ["refs/heads/topic", "refs/tags/nightly", ""]) {
      await expect(distTag(ref, "a", [], down(), down())).rejects.toThrow(
        `nothing is published from ${ref}`,
      );
    }
  });
});

describe("distTag of a release", () => {
  const MINUTE = 60_000;
  const NOW = Date.parse("2026-01-02T03:00:00Z");
  /** A release's deployment, whose job ended `ago` minutes before now. */
  const deployed = (version: string, states = DONE, ago = 600) => ({
    sha: version,
    ref: `v${version}`,
    environment: "npm",
    states,
    end: NOW - ago * MINUTE,
  });

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useFakeTimers({ now: NOW, toFake: ["Date", "setTimeout"] });
  });
  afterEach(() => vi.useRealTimers());

  /** The tag, and how many minutes the script waited before it had one. */
  async function tagOf(
    version: string,
    npm: string[] | Record<string, string[] | (() => string[])>,
    deployments: Deployment[] = [],
  ) {
    const packages = Array.isArray(npm) ? { "@orz/ui": npm } : npm;
    const registry: Registry = async (name) => {
      const versions = packages[name] ?? [];
      return typeof versions === "function" ? versions() : versions;
    };
    const tag = distTag(
      `refs/tags/v${version}`,
      "a",
      Object.keys(packages),
      github([], deployments),
      registry,
    ).catch((error: Error) => error.message);
    await vi.runAllTimersAsync();
    return [await tag, Math.round((Date.now() - NOW) / MINUTE)];
  }

  it.each([
    ["0.1.3", ["0.1.1", "0.1.2"], "latest"],
    ["0.2.0", ["0.1.10"], "latest"],
    ["1.0.0", ["0.9.9"], "latest"],
    // Run again, as after some of its packages failed.
    ["0.1.3", ["0.1.2", "0.1.3"], "latest"],
    // Numbers, not text.
    ["0.1.10", ["0.1.9"], "latest"],
    ["0.1.9", ["0.1.10"], "superseded"],
    // What is no release holds nothing back.
    [
      "0.1.2",
      ["0.1.3-master.20260102030405.gabcdef0", "0.0.0-stage"],
      "latest",
    ],
    ["0.2.0", ["0.2.1"], "superseded"],
    // An older line, its newest and not.
    ["0.1.9", ["0.1.8", "0.2.0"], "latest-0.1"],
    ["0.1.9", ["0.1.10", "0.2.0"], "superseded"],
    ["1.4.1", ["1.4.0", "2.0.0"], "latest-1"],
    ["1.4.1", ["1.5.0", "2.0.0"], "superseded"],
  ])("%s among %j is %s", async (version, npm, tag) => {
    expect(await tagOf(version, npm)).toEqual([tag, 0]);
  });

  it("gives way to a newer one that only some packages got", async () => {
    const npm = { "@orz/themes": ["0.2.1"], "@orz/ui": ["0.1.2"] };
    expect(await tagOf("0.2.0", npm)).toEqual(["superseded", 0]);
  });

  it.each([
    ["newer", "0.2.0", "0.2.1", "superseded"],
    // Written after this one, it would take `latest` back.
    ["older", "0.2.1", "0.2.0", "latest"],
  ])(
    "waits for npm to write a %s one just published, in every package",
    async (_, own, other, tag) => {
      const from = (minute: number) => () =>
        Date.now() < NOW + minute * MINUTE ? ["0.1.2"] : ["0.1.2", other];
      const npm = { "@orz/themes": from(0), "@orz/ui": from(4) };
      expect(await tagOf(own, npm, [deployed(other, DONE, 2)])).toEqual([
        tag,
        4,
      ]);
    },
  );

  it("fails when npm never shows it", async () => {
    expect(
      await tagOf("0.2.0", ["0.1.2"], [deployed("0.2.1", DONE, 2)]),
    ).toEqual([expect.stringContaining("run this job again later"), 28]);
  });

  it("goes by what npm shows of one that failed, once that is all there will be", async () => {
    const failed = [deployed("0.2.1", ["failure", "in_progress"], 10)];
    expect(await tagOf("0.2.0", ["0.1.2"], failed)).toEqual(["latest", 20]);
    vi.setSystemTime(NOW);
    const some = { "@orz/themes": ["0.2.1"], "@orz/ui": ["0.1.2"] };
    expect(await tagOf("0.2.0", some, failed)).toEqual(["superseded", 20]);
  });

  it("does not wait for one published long ago, or that never got to publish", async () => {
    const before = [
      // Packages added since do not have these.
      deployed("0.1.2", DONE, 31),
      deployed("0.1.0", ["inactive", ...DONE]),
      deployed("0.2.2", ["failure", "queued"], 1),
      deployed("0.2.0", ["failure", "in_progress"], 1),
      { ...deployed("a", DONE, 1), ref: "master" },
    ];
    expect(await tagOf("0.2.0", ["0.1.1"], before)).toEqual(["latest", 0]);
  });

  it("takes GitHub's word for a newer one npm does not have", async () => {
    expect(await tagOf("0.2.0", ["0.1.2"], [deployed("0.2.1")])).toEqual([
      "superseded",
      0,
    ]);
  });

  it("is nothing at all when either does not answer, or for a prerelease", async () => {
    const down = async (): Promise<never> => {
      throw new Error("down");
    };
    const tag = "refs/tags/v0.2.0";
    const names = ["@orz/ui"];
    const npm = async () => ["0.1.2"];
    await expect(distTag(tag, "a", names, down, npm)).rejects.toThrow("down");
    await expect(
      distTag(tag, "a", names, github([], []), down),
    ).rejects.toThrow("down");
    expect(await tagOf("0.2.0-rc.1", ["0.1.2"])).toEqual([
      "0.2.0-rc.1 is not a release",
      0,
    ]);
  });
});

describe("githubApi", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks again after a failure, and gives up with the last one", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("reset"))
      .mockResolvedValueOnce(new Response("busy", { status: 502 }))
      .mockResolvedValueOnce(Response.json({ commits: [] }))
      .mockImplementation(async () => new Response("no", { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    const env = {
      GITHUB_API_URL: "https://api.example",
      GITHUB_REPOSITORY: "user/repo",
    } as unknown as NodeJS.ProcessEnv;
    const api = githubApi(env, [0, 0]);
    expect(await api("compare/a...master")).toEqual({ commits: [] });
    expect(fetch.mock.calls[0]?.[0]).toBe(
      "https://api.example/repos/user/repo/compare/a...master",
    );
    await expect(api("deployments")).rejects.toThrow("403 no");
    expect(fetch).toHaveBeenCalledTimes(6);
  });
});

describe("npmRegistry", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads a package's versions past the CDN's copy", async () => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) =>
      Response.json({ versions: { "0.1.0": {}, "0.1.1": {} } }),
    );
    vi.stubGlobal("fetch", fetch);
    const npm = npmRegistry("https://npm.example", []);
    expect(await npm("@orz/ui")).toEqual(["0.1.0", "0.1.1"]);
    expect(fetch.mock.calls[0]?.[0]).toMatch(
      /^https:\/\/npm\.example\/@orz%2fui\?at=\d+$/,
    );
  });

  it.each([
    ["npm does not have", () => new Response("{}", { status: 404 })],
    ["npm has no version of", () => Response.json({ versions: {} })],
    ["npm answers nonsense about", () => Response.json({ error: "busy" })],
  ])("fails on a package %s", async (_, answer) => {
    vi.stubGlobal("fetch", async () => answer());
    const npm = npmRegistry("https://npm.example", []);
    await expect(npm("@orz/ui")).rejects.toThrow("@orz");
  });
});

describe("publish.yml", () => {
  const workflow = readFileSync(file(".github/workflows/publish.yml"), "utf8");

  it("reads the lines the script prints", async () => {
    const api = github(
      ["a", "b"],
      [
        { sha: "b", environment: "npm", states: DONE },
        { sha: "b", environment: "github-pages", states: DONE },
      ],
    );
    const asked: string[] = [];
    const server = createServer(async (request, response) => {
      const [, name] = /^\/npm\/(.*)\?at=\d+$/.exec(request.url ?? "") ?? [];
      if (name) {
        asked.push(name);
        response.end(JSON.stringify({ versions: { "1.2.3": {} } }));
        return;
      }
      const path = request.url?.replace("/repos/user/repo/", "") ?? "";
      response.end(JSON.stringify(await api(path)));
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const { port } = server.address() as AddressInfo;
    const ask = async (environment: string, sha: string, ref = MASTER) => {
      const { stdout } = await run(
        process.execPath,
        [file("scripts/superseded.ts"), environment],
        {
          env: {
            ...process.env,
            GITHUB_API_URL: `http://127.0.0.1:${port}`,
            GITHUB_REPOSITORY: "user/repo",
            NPM_REGISTRY: `http://127.0.0.1:${port}/npm`,
            GITHUB_REF: ref,
            GITHUB_SHA: sha,
          },
        },
      );
      return stdout;
    };
    try {
      expect(
        await Promise.all([
          ask("npm", "a"),
          ask("npm", "b"),
          ask("npm", "a", "refs/tags/v1.2.3"),
          ask("npm", "a", "refs/tags/v1.2.2"),
          ask("npm", "a", "refs/tags/v0.9.0"),
          ask("github-pages", "a"),
          ask("github-pages", "b"),
        ]),
      ).toEqual([
        "dist-tag=superseded\n",
        "dist-tag=master\n",
        "dist-tag=latest\n",
        "dist-tag=superseded\n",
        "dist-tag=latest-0.9\n",
        "superseded=true\n",
        "superseded=false\n",
      ]);
    } finally {
      server.close();
    }
    const packages = readdirSync(file("packages"));
    expect(new Set(asked).size).toBe(packages.length);
    expect(workflow).toContain("steps.dist-tag.outputs.dist-tag }}");
    expect(workflow).toContain("if: steps.newer.outputs.superseded == 'false'");
  });

  /** The Publish step's script, run with a pnpm that writes down what it was asked. */
  async function publish(refType: string, tag: string) {
    const lines = workflow.split("\n");
    const start =
      lines.findIndex(
        (line, i) =>
          line === "        run: |" &&
          lines.slice(0, i).findLast((l) => l.startsWith("      - ")) ===
            "      - name: Publish",
      ) + 1;
    const end = lines.findIndex(
      (line, i) => i > start && line !== "" && !line.startsWith(" ".repeat(10)),
    );
    const script = lines.slice(start, end).join("\n");
    const dir = mkdtempSync(join(tmpdir(), "publish-"));
    try {
      const calls = join(dir, "calls");
      writeFileSync(join(dir, "pnpm"), `#!/bin/sh\necho "$@" >> "${calls}"\n`);
      chmodSync(join(dir, "pnpm"), 0o755);
      const passed = await run("bash", ["-e", "-c", script], {
        env: {
          PATH: `${dir}:${process.env.PATH}`,
          RUNNER_TEMP: dir,
          GITHUB_REF_TYPE: refType,
          DIST_TAG: tag,
        },
      }).then(
        () => true,
        () => false,
      );
      return {
        passed,
        calls: existsSync(calls) ? readFileSync(calls, "utf8") : "",
      };
    } finally {
      rmSync(dir, { recursive: true });
    }
  }

  it.each([
    ["tag", "latest"],
    ["tag", "latest-0.1"],
    ["tag", "superseded"],
    ["branch", "master"],
    ["branch", "superseded"],
  ])("publishes a %s under %s", async (refType, tag) => {
    expect(await publish(refType, tag)).toEqual({
      passed: true,
      calls: `-r publish --no-git-checks --tag ${tag}\n`,
    });
  });

  it.each([
    ["branch", "latest"],
    ["branch", "latest-0.1"],
    ["branch", ""],
    ["tag", "master"],
    ["tag", "latest-"],
    ["tag", ""],
  ])("publishes nothing for a %s under '%s'", async (refType, tag) => {
    expect(await publish(refType, tag)).toEqual({ passed: false, calls: "" });
  });
});
