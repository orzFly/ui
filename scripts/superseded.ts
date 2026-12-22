// Whether something newer has been published already, asked by publish.yml just before it moves
// what every reader follows: npm's `latest` and `master` dist-tags and the Pages site. Two pushes
// close together finish their checks in either order, and the older one, coming last, must not
// take any of them back.
//
//   node scripts/superseded.ts npm            print `dist-tag=<tag>`, for $GITHUB_OUTPUT
//   node scripts/superseded.ts github-pages   print `superseded=<true|false>`, likewise
//
// It asks what has been published, not what master's latest commit or tag is: a newer one whose
// checks failed never publishes, and the older one is then the newest there is. GitHub keeps the
// record, a deployment for every job that names an environment. npm's own answer is minutes
// behind: it takes an upload, and writes the version and its dist-tag later, one package before
// another in no order. A release asks both, as `latest` must not be wrong even for a while, and
// one can have been published by hand.

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** GETs a path under the repository's API. */
export type Api = (path: string) => Promise<unknown>;

/** Every version of a package npm has. */
export type Registry = (name: string) => Promise<string[]>;

/** Every state a deployment has been in: the next one turns a "success" into "inactive". */
async function statesOf(id: number, api: Api) {
  return (await api(`deployments/${id}/statuses?per_page=100`)) as {
    state: string;
    created_at: string;
  }[];
}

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
    const states = await statesOf(deployment.id, api);
    if (states.some(({ state }) => state === "success")) {
      return deployment.sha;
    }
  }
  return undefined;
}

/** A release's numbers; undefined for a prerelease, a snapshot's version among them. */
function release(version: string): number[] | undefined {
  return /^\d+\.\d+\.\d+$/.test(version)
    ? version.split(".").map(Number)
    : undefined;
}

/** Whether release `a` is newer than release `b`. */
function isNewer(a: number[], b: number[]): boolean {
  const i = a.findIndex((n, i) => n !== b[i]);
  return i >= 0 && (a[i] as number) > (b[i] as number);
}

/** The releases a caret range keeps together: `1`, and `0.1` before 1.0. */
function lineOf([major, minor]: number[]): string {
  return major === 0 ? `0.${minor}` : `${major}`;
}

/**
 * How long npm may still be writing what a job that has ended gave it. The longest of 43 jobs took
 * ten minutes.
 */
const WRITTEN_WITHIN = 30 * 60_000;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Every release but `own`, read once npm has written the ones just published. One it had yet to
 * write could be missed here, and could take `latest` after this one has.
 */
export async function otherReleases(
  own: string,
  packages: string[],
  api: Api,
  registry: Registry,
): Promise<string[]> {
  const deployments = (await api(
    "deployments?environment=npm&per_page=100",
  )) as { id: number; ref: string }[];
  const published = new Set<string>();
  const awaited: { version: string; done: boolean; until: number }[] = [];
  for (const { id, ref } of deployments) {
    const version = ref.replace(/^v/, "");
    if (!release(version) || version === own) continue;
    // "inactive" is the next deployment's doing, and dates from it.
    const states = (await statesOf(id, api)).filter(
      ({ state }) => state !== "inactive",
    );
    const done = states.some(({ state }) => state === "success");
    if (done) published.add(version);
    // One that failed may have published some of its packages.
    const started = states.some(({ state }) => state === "in_progress");
    const end = Math.max(...states.map((s) => Date.parse(s.created_at)));
    const until = end + WRITTEN_WITHIN;
    if (started && Date.now() < until) awaited.push({ version, done, until });
  }
  for (;;) {
    const listed = await Promise.all(packages.map(registry));
    const missing = awaited.filter(({ version }) =>
      listed.some((versions) => !versions.includes(version)),
    );
    const late = missing.filter(({ until }) => Date.now() >= until);
    const lost = late.find(({ done }) => done);
    if (lost) {
      throw new Error(
        `npm still does not show all of ${lost.version}: run this job again later`,
      );
    }
    if (late.length === missing.length) {
      const all = new Set([...published, ...listed.flat()]);
      return [...all].filter((other) => release(other) && other !== own);
    }
    for (const { version, until } of missing) {
      const by = new Date(until).toISOString();
      console.error(`Waiting for npm to show all of ${version}, until ${by}`);
    }
    await pause(20_000);
  }
}

/**
 * The dist-tag a run publishes under. npm takes no version without one, and calls it `latest`
 * when none is given, so what must not move `latest` or `master` has a tag of its own:
 * `latest-<line>` for the newest release of an older line, `superseded` for the rest.
 */
export async function distTag(
  ref: string,
  sha: string,
  packages: string[],
  api: Api,
  registry: Registry,
): Promise<string> {
  if (ref === "refs/heads/master") {
    return (await supersededBy(sha, "npm", api)) ? "superseded" : "master";
  }
  const version = /^refs\/tags\/v(.*)$/.exec(ref)?.[1];
  if (version === undefined) {
    throw new Error(`nothing is published from ${ref}`);
  }
  const own = release(version);
  if (!own) throw new Error(`${version} is not a release`);
  const newer = (await otherReleases(version, packages, api, registry))
    .map((other) => release(other) as number[])
    .filter((other) => isNewer(other, own));
  if (newer.length === 0) return "latest";
  const versions = newer.map((other) => other.join("."));
  console.error(`Newer than ${version}, and published: ${versions.join(", ")}`);
  const line = lineOf(own);
  return newer.some((other) => lineOf(other) === line)
    ? "superseded"
    : `latest-${line}`;
}

/** GETs JSON, asked again when there is no answer. */
async function get(
  url: string,
  headers: Record<string, string>,
  pauses: number[],
): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    let failure: string;
    try {
      const response = await fetch(url, { headers });
      if (response.ok) return await response.json();
      failure = `${response.status} ${await response.text()}`;
    } catch (error) {
      failure = String(error);
    }
    const wait = pauses[attempt];
    if (wait === undefined) throw new Error(`GET ${url}: ${failure}`);
    console.error(`GET ${url}: ${failure}\nAsking again in ${wait}ms`);
    await pause(wait);
  }
}

const PAUSES = [5_000, 15_000, 45_000];

/** GitHub's API as a workflow run reaches it. */
export function githubApi(env: NodeJS.ProcessEnv, pauses = PAUSES): Api {
  const base = `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/`;
  return (path) =>
    get(
      base + path,
      {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${env.GITHUB_TOKEN}`,
      },
      pauses,
    );
}

/** npm's registry. A package it does not have is a failure too: every one is there by hand first. */
export function npmRegistry(
  base = "https://registry.npmjs.org",
  pauses = PAUSES,
): Registry {
  return async (name) => {
    // The CDN keeps an answer for five minutes whatever the request's headers say, but keeps it
    // under the whole URL, so a query of its own goes past it.
    const url = `${base}/${name.replace("/", "%2f")}?at=${Date.now()}`;
    const accept = "application/vnd.npm.install-v1+json";
    const { versions } = (await get(url, { accept }, pauses)) as {
      versions?: Record<string, unknown>;
    };
    const known = Object.keys(versions ?? {});
    if (known.length === 0) throw new Error(`npm lists no version of ${name}`);
    return known;
  };
}

/** The packages publish.yml publishes. */
function packageNames(): string[] {
  const root = new URL("../packages/", import.meta.url);
  return readdirSync(root).map(
    (dir) =>
      JSON.parse(readFileSync(new URL(`${dir}/package.json`, root), "utf8"))
        .name,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { GITHUB_REF = "", GITHUB_SHA = "", NPM_REGISTRY } = process.env;
  const api = githubApi(process.env);
  const [environment] = process.argv.slice(2);
  if (environment === "npm") {
    const registry = npmRegistry(NPM_REGISTRY);
    console.log(
      `dist-tag=${await distTag(GITHUB_REF, GITHUB_SHA, packageNames(), api, registry)}`,
    );
  } else if (environment === "github-pages") {
    const by = await supersededBy(GITHUB_SHA, environment, api);
    if (by) console.error(`${by} is newer, and deployed`);
    console.log(`superseded=${by !== undefined}`);
  } else {
    console.error("usage: superseded.ts npm | github-pages");
    process.exit(2);
  }
}
