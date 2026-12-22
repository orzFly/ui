import { execFile } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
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
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type Api,
  distTag,
  githubApi,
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
    if (id) return deployments[Number(id)]?.states.map((state) => ({ state }));
    const [, environment] =
      /^deployments\?environment=([\w-]+)&ref=master&/.exec(path) ?? [];
    if (!environment) throw new Error(`unexpected: ${path}`);
    return deployments
      .map((deployment, id) => ({ id, ...deployment }))
      .filter((deployment) => deployment.environment === environment);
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
  it("is master for the newest snapshot and superseded for one that comes late", async () => {
    const api = github(
      ["a", "b"],
      [{ sha: "b", environment: "npm", states: DONE }],
    );
    expect(await distTag(MASTER, "b", api)).toBe("master");
    expect(await distTag(MASTER, "a", api)).toBe("superseded");
  });

  it("is latest for a release, whatever GitHub would say", async () => {
    const api = vi.fn<Api>().mockRejectedValue(new Error("down"));
    expect(await distTag("refs/tags/v1.2.3", "a", api)).toBe("latest");
    expect(api).not.toHaveBeenCalled();
  });

  it("is nothing at all for a snapshot GitHub does not answer about, or another branch", async () => {
    const api = vi.fn<Api>().mockRejectedValue(new Error("down"));
    await expect(distTag(MASTER, "a", api)).rejects.toThrow("down");
    await expect(distTag("refs/heads/topic", "a", api)).rejects.toThrow(
      "refs/heads/topic",
    );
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
    const server = createServer(async (request, response) => {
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
          ask("github-pages", "a"),
          ask("github-pages", "b"),
        ]),
      ).toEqual([
        "dist-tag=superseded\n",
        "dist-tag=master\n",
        "dist-tag=latest\n",
        "superseded=true\n",
        "superseded=false\n",
      ]);
    } finally {
      server.close();
    }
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
    ["branch", ""],
    ["tag", "master"],
    ["tag", ""],
  ])("publishes nothing for a %s under '%s'", async (refType, tag) => {
    expect(await publish(refType, tag)).toEqual({ passed: false, calls: "" });
  });
});
