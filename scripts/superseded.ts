// Whether a newer commit of master has been published already, asked by publish.yml just before it
// moves what every reader follows: npm's `master` dist-tag and the Pages site. Two pushes close
// together finish their checks in either order, and the older one, coming last, must not take
// either back.
//
//   node scripts/superseded.ts npm            print `dist-tag=<tag>`, for $GITHUB_OUTPUT
//   node scripts/superseded.ts github-pages   print `superseded=<true|false>`, likewise
//
// It asks what has been published, not what master's latest commit is: a newer commit whose checks
// failed never publishes, and the older one is then the newest there is. GitHub keeps the record,
// a deployment for every job that names an environment. npm's own answer, and the site's, come
// from a CDN that can be minutes behind.

import { fileURLToPath } from "node:url";

/** GETs a path under the repository's API. */
export type Api = (path: string) => Promise<unknown>;

/** The newer commit of master already published to `environment`, if there is one. */
export async function supersededBy(
  sha: string,
  environment: string,
  api: Api,
): Promise<string | undefined> {
  // What master has and this commit does not. Past 250 commits GitHub lists the latest 250.
  const { commits } = (await api(`compare/${sha}...master`)) as {
    commits: { sha: string }[];
  };
  if (commits.length === 0) return undefined;
  const newer = new Set(commits.map((commit) => commit.sha));
  const deployments = (await api(
    `deployments?environment=${environment}&ref=master&per_page=100`,
  )) as { id: number; sha: string }[];
  for (const deployment of deployments) {
    if (!newer.has(deployment.sha)) continue;
    // Every state it has been in: the next deployment turns a "success" into "inactive".
    const statuses = (await api(
      `deployments/${deployment.id}/statuses?per_page=100`,
    )) as { state: string }[];
    if (statuses.some(({ state }) => state === "success")) {
      return deployment.sha;
    }
  }
  return undefined;
}

/**
 * The dist-tag a run publishes under. npm takes no version without one, and calls it `latest`
 * when none is given, so a snapshot that must not move `master` has a tag of its own. A release
 * asks nothing: whatever GitHub answers, it is published as `latest`.
 */
export async function distTag(
  ref: string,
  sha: string,
  api: Api,
): Promise<"latest" | "master" | "superseded"> {
  if (ref.startsWith("refs/tags/v")) return "latest";
  if (ref !== "refs/heads/master") {
    throw new Error(`nothing is published from ${ref}`);
  }
  return (await supersededBy(sha, "npm", api)) ? "superseded" : "master";
}

/** GitHub's API as a workflow run reaches it, asked again when it does not answer. */
export function githubApi(
  env: NodeJS.ProcessEnv,
  pauses = [5_000, 15_000, 45_000],
): Api {
  const base = `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/`;
  return async (path) => {
    for (let attempt = 0; ; attempt++) {
      let failure: string;
      try {
        const response = await fetch(base + path, {
          headers: {
            accept: "application/vnd.github+json",
            authorization: `Bearer ${env.GITHUB_TOKEN}`,
          },
        });
        if (response.ok) return await response.json();
        failure = `${response.status} ${await response.text()}`;
      } catch (error) {
        failure = String(error);
      }
      const pause = pauses[attempt];
      if (pause === undefined) throw new Error(`GET ${path}: ${failure}`);
      console.error(`GET ${path}: ${failure}\nAsking again in ${pause}ms`);
      await new Promise((resolve) => setTimeout(resolve, pause));
    }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { GITHUB_REF = "", GITHUB_SHA = "" } = process.env;
  const api = githubApi(process.env);
  const [environment] = process.argv.slice(2);
  if (environment === "npm") {
    console.log(`dist-tag=${await distTag(GITHUB_REF, GITHUB_SHA, api)}`);
  } else if (environment === "github-pages") {
    const by = await supersededBy(GITHUB_SHA, environment, api);
    if (by) console.error(`${by} is newer, and deployed`);
    console.log(`superseded=${by !== undefined}`);
  } else {
    console.error("usage: superseded.ts npm | github-pages");
    process.exit(2);
  }
}
