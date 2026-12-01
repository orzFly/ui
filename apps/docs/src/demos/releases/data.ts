import { CI_RUN, type CiJob } from "@orz/fixtures/ci-run.ts";
import seriesText from "@orz/fixtures/patch/series.patch?raw";
import {
  canonicalValue,
  defineQuerySchema,
  parseQuery,
  queryFilters,
  queryTerms,
  type ValueProviders,
} from "@orz/query";

/** The console's clock: every relative time is read against it, so a capture never drifts. */
export const NOW = Date.parse("2026-11-30T15:00:00Z");
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

export type Service = "api" | "web" | "worker" | "billing" | "auth";
export type Env = "production" | "staging" | "preview";
export type Status =
  | "live"
  | "rolling"
  | "failed"
  | "queued"
  | "rolled-back"
  | "superseded";
export type Tag =
  | "hotfix"
  | "migration"
  | "flag"
  | "canary"
  | "security"
  | "deps";

export const SERVICES: readonly Service[] = [
  "api",
  "web",
  "worker",
  "billing",
  "auth",
];

/** The service whose status page does not answer: the Services view shows it failing to load. */
export const UNREACHABLE: Service = "billing";

/** A service is a category, so its chip takes a tag colour of its own. */
export const SERVICE_COLOR: Record<Service, string> = {
  api: "blue",
  web: "purple",
  worker: "teal",
  billing: "orange",
  auth: "pink",
};

export const TAG_COLOR: Record<Tag, string> = {
  hotfix: "red",
  migration: "purple",
  flag: "teal",
  canary: "yellow",
  security: "orange",
  deps: "gray",
};

export const ENVS: readonly Env[] = ["production", "staging", "preview"];

/** The order a release is promoted in, until Settings changes it. */
export const PROMOTION_ORDER: readonly Env[] = [
  "preview",
  "staging",
  "production",
];

/** The environment after `env` in `order`, or null at its end, where Promote has nowhere to go. */
export function nextEnv(env: Env, order: readonly Env[]): Env | null {
  const at = order.indexOf(env);
  return at === -1 ? null : (order[at + 1] ?? null);
}

/** Each environment's colour as the team set it; a release's plan edits it. */
export const ENV_COLORS: Record<Env, string> = {
  production: "oklch(0.577 0.215 27.3)",
  staging: "oklch(0.769 0.165 70.1)",
  preview: "oklch(0.623 0.188 259.8)",
};

export const HOSTS: Record<Env, string> = {
  production: "deploy.app.example",
  staging: "deploy.staging.app.example",
  preview: "deploy.preview.app.example",
};

export interface Person {
  login: string;
  name: string;
  role: string;
}

export const ME = "alice";

export const PEOPLE: readonly Person[] = [
  { login: "alice", name: "Alice", role: "Release captain" },
  { login: "bot-one", name: "bot-one", role: "Merge queue bot" },
  { login: "claude-agent", name: "claude-agent", role: "Agent" },
  { login: "newcomer", name: "Newcomer", role: "Joined this week" },
];

export const personOf = (login: string) =>
  PEOPLE.find((person) => person.login === login);

export const STATUS_LABEL: Record<Status, string> = {
  live: "Live",
  rolling: "Rolling",
  failed: "Failed",
  queued: "Queued",
  "rolled-back": "Rolled back",
  superseded: "Superseded",
};

export interface Release {
  id: string;
  version: string;
  service: Service;
  env: Env;
  title: string;
  status: Status;
  /** Percent of traffic on it. */
  rollout: number;
  author: string;
  at: string;
  commit: string;
  tags: readonly Tag[];
}

type Row = [
  service: Service,
  version: string,
  env: Env,
  title: string,
  status: Status,
  rollout: number,
  author: string,
  minutes: number,
  commit: string,
  tags?: Tag[],
];

// Newest first, as the list shows them.
const ROWS: Row[] = [
  [
    "web",
    "v5.12.0",
    "production",
    "New billing page behind a flag",
    "rolling",
    40,
    "claude-agent",
    6,
    "a41c09e",
    ["flag", "canary"],
  ],
  [
    "api",
    "v2.48.1",
    "production",
    "Retry a failed fetch once before giving up",
    "failed",
    5,
    "alice",
    14,
    "7e6f5d4",
    ["canary"],
  ],
  [
    "worker",
    "v1.9.3",
    "staging",
    "Drain the export queue before shutdown",
    "live",
    100,
    "bot-one",
    31,
    "c90b2e1",
  ],
  [
    "billing",
    "v3.4.0",
    "staging",
    "Invoice totals in the customer's currency",
    "queued",
    0,
    "alice",
    38,
    "5f8e7d2",
    ["migration"],
  ],
  [
    "auth",
    "v0.22.4",
    "production",
    "Rotate session keys every 12 hours",
    "live",
    100,
    "newcomer",
    52,
    "e2d4f60",
    ["security"],
  ],
  [
    "api",
    "v2.48.0",
    "production",
    "Cursor pagination for /releases",
    "live",
    100,
    "claude-agent",
    95,
    "3b18e51",
  ],
  [
    "web",
    "v5.11.2",
    "production",
    "Fix the deploy button losing focus",
    "superseded",
    0,
    "alice",
    140,
    "9f2c4a7",
    ["hotfix"],
  ],
  [
    "worker",
    "v1.9.2",
    "production",
    "Bump the queue client to 4.2",
    "live",
    100,
    "bot-one",
    180,
    "d1e5c0a",
    ["deps"],
  ],
  [
    "api",
    "v2.47.9",
    "staging",
    "Rate limits per token, not per host",
    "rolled-back",
    0,
    "newcomer",
    220,
    "6d7e8f9",
  ],
  [
    "billing",
    "v3.3.8",
    "production",
    "Round half to even on refunds",
    "live",
    100,
    "alice",
    300,
    "4c1d2e8",
    ["hotfix"],
  ],
  [
    "web",
    "v5.11.1",
    "preview",
    "Dark mode for the status page",
    "live",
    100,
    "claude-agent",
    340,
    "8a7b6c5",
  ],
  [
    "auth",
    "v0.22.3",
    "staging",
    "Passkeys for the admin console",
    "live",
    100,
    "alice",
    420,
    "1f2e3d4",
    ["flag"],
  ],
  [
    "worker",
    "v1.9.1",
    "staging",
    "Retry webhooks with backoff",
    "superseded",
    0,
    "bot-one",
    510,
    "0a9b8c7",
  ],
  [
    "api",
    "v2.47.8",
    "production",
    "Drop the v1 search endpoint",
    "live",
    100,
    "alice",
    640,
    "77e6f5d",
    ["migration"],
  ],
  [
    "billing",
    "v3.3.7",
    "staging",
    "Tax lines on credit notes",
    "superseded",
    0,
    "newcomer",
    720,
    "5a4b3c2",
  ],
  [
    "web",
    "v5.11.0",
    "production",
    "Keyboard shortcuts for the release list",
    "superseded",
    0,
    "claude-agent",
    900,
    "2c3d4e5",
  ],
  [
    "auth",
    "v0.22.2",
    "production",
    "Audit log for role changes",
    "live",
    100,
    "bot-one",
    1100,
    "6f7a8b9",
    ["security"],
  ],
  [
    "worker",
    "v1.9.0",
    "production",
    "Move thumbnails to the new bucket",
    "rolled-back",
    0,
    "alice",
    1300,
    "9e8d7c6",
    ["migration"],
  ],
  [
    "api",
    "v2.47.7",
    "preview",
    "Trace ids in every error body",
    "live",
    100,
    "newcomer",
    1500,
    "3c2b1a0",
  ],
  [
    "billing",
    "v3.3.6",
    "production",
    "Bump the PDF renderer",
    "superseded",
    0,
    "bot-one",
    1700,
    "b5a4f3e",
    ["deps"],
  ],
  [
    "web",
    "v5.10.9",
    "staging",
    "Tighten the content security policy",
    "live",
    100,
    "alice",
    2000,
    "f0e1d2c",
    ["security"],
  ],
  [
    "auth",
    "v0.22.1",
    "preview",
    "Device list on the account page",
    "superseded",
    0,
    "claude-agent",
    2300,
    "c4b3a29",
  ],
  // The second page, which Load more brings in.
  [
    "api",
    "v2.47.6",
    "production",
    "Health check waits for the cache",
    "superseded",
    0,
    "alice",
    2600,
    "18f7e6d",
  ],
  [
    "worker",
    "v1.8.9",
    "production",
    "Batch the nightly reindex",
    "superseded",
    0,
    "bot-one",
    2900,
    "a1b2c3d",
  ],
  [
    "web",
    "v5.10.8",
    "production",
    "Smaller release list rows",
    "superseded",
    0,
    "newcomer",
    3200,
    "e4f5a6b",
  ],
  [
    "billing",
    "v3.3.5",
    "staging",
    "Seats prorated by the day",
    "rolled-back",
    0,
    "alice",
    3500,
    "7c8d9e0",
    ["migration"],
  ],
  [
    "auth",
    "v0.22.0",
    "production",
    "SSO for the staging console",
    "superseded",
    0,
    "claude-agent",
    3800,
    "2b3c4d5",
    ["flag"],
  ],
  [
    "api",
    "v2.47.5",
    "staging",
    "Request ids in the access log",
    "superseded",
    0,
    "bot-one",
    4100,
    "9a8b7c6",
  ],
  [
    "worker",
    "v1.8.8",
    "preview",
    "Exports name their files by date",
    "superseded",
    0,
    "alice",
    4400,
    "6e5d4c3",
  ],
  [
    "web",
    "v5.10.7",
    "production",
    "Fix the timeline under right-to-left",
    "superseded",
    0,
    "newcomer",
    4700,
    "3f2e1d0",
    ["hotfix"],
  ],
];

export const RELEASES: readonly Release[] = ROWS.map(
  ([
    service,
    version,
    env,
    title,
    status,
    rollout,
    author,
    minutes,
    commit,
    tags = [],
  ]) => ({
    id: `${service}@${version}`,
    version,
    service,
    env,
    title,
    status,
    rollout,
    author,
    at: ago(minutes),
    commit,
    tags,
  }),
);

/** How many rows a page holds; the first one is on screen at once. */
export const PAGE = 22;

/** The release the console opens on: the failed canary, whose run and diff the tabs show. */
export const FIRST_OPEN = "api@v2.48.1";

/** The release of the same service shipped just before this one, if the list has one. */
export function previousOf(
  release: Release,
  releases: readonly Release[] = RELEASES,
): Release | undefined {
  const at = Date.parse(release.at);
  let previous: Release | undefined;
  for (const each of releases) {
    if (each.service !== release.service || each.id === release.id) continue;
    const when = Date.parse(each.at);
    if (when < at && (!previous || when > Date.parse(previous.at))) {
      previous = each;
    }
  }
  return previous;
}

/**
 * The jobs a release's run left: a failed release's run includes the failing test job; any other
 * got as far as its build, all of it passing.
 */
export function logOf(release: Release): readonly CiJob[] {
  return release.status === "failed"
    ? CI_RUN.jobs
    : CI_RUN.jobs.filter((job) => job.status === "passed");
}

/** The first patch of the series, as mailed for this release: its commit and its title. */
export function patchOf(release: Release): string {
  const first = seriesText.split(/^(?=From [0-9a-f]{7,40} )/m)[0] ?? "";
  return first
    .replace(/^From [0-9a-f]{7,40} /m, `From ${release.commit} `)
    .replace(/^Subject: .*$/m, `Subject: [PATCH] ${release.title}`);
}

/** An incident the team opened, and when it was closed if it has been. */
export interface Incident {
  id: number;
  title: string;
  service: Service;
  opened: string;
  closed?: string;
}

export const INCIDENTS: readonly Incident[] = [
  {
    id: 41,
    title: "Checkout pages slow in eu-west",
    service: "web",
    opened: ago(4380),
    closed: ago(4200),
  },
];

export const openIncidents = (incidents: readonly Incident[] = INCIDENTS) =>
  incidents.filter((incident) => incident.closed === undefined);

export const SCHEMA = defineQuerySchema({
  qualifiers: {
    service: {
      value: { kind: "enum", values: [...SERVICES] },
      hint: SERVICES.join(", "),
    },
    env: {
      value: {
        kind: "enum",
        values: [...ENVS],
        aliases: { prod: "production" },
      },
      hint: "production, staging or preview",
    },
    is: {
      value: { kind: "enum", values: Object.keys(STATUS_LABEL) },
      hint: "live, rolling, failed…",
    },
    by: {
      value: { kind: "named", source: "person", special: ["@me"] },
      hint: "a login, or @me",
    },
    tag: { value: { kind: "named", source: "tag" }, hint: "a tag" },
  },
  braces: true,
  maxFilters: 8,
});

export const PROVIDERS: ValueProviders = {
  person: {
    options: PEOPLE.map(({ login, role }) => ({ value: login, hint: role })),
  },
  tag: { options: Object.keys(TAG_COLOR).map((value) => ({ value })) },
};

/** Where the console keeps the searches the reader ran. */
export const SEARCH_HISTORY_KEY = "orz-docs-releases-search-history";

/** The sidebar's places: every environment, and the team's saved searches. */
export const PLACES = {
  all: (_: Release) => true,
  production: (r: Release) => r.env === "production",
  staging: (r: Release) => r.env === "staging",
  preview: (r: Release) => r.env === "preview",
  mine: (r: Release) => r.author === ME,
  failing: (r: Release) => r.status === "failed" || r.status === "rolled-back",
  rolling: (r: Release) => r.status === "rolling" || r.status === "queued",
  hotfixes: (r: Release) => r.tags.includes("hotfix"),
} satisfies Record<string, (r: Release) => boolean>;

export type View = keyof typeof PLACES;

export const isView = (value: string): value is View => value in PLACES;

/** What the list's bar and the sidebar's toggles narrow the list by, beside the view and search. */
export interface Filters {
  services: readonly Service[];
  status: "any" | Status | "active";
  author: "anyone" | string;
}

export const DEFAULT_FILTERS: Filters = {
  services: [],
  status: "any",
  author: "anyone",
};

/** Whether `release` answers the search: its qualifiers, and its words in the title, version or commit. */
export function matchesQuery(release: Release, query: string): boolean {
  const parts = parseQuery(SCHEMA, query);
  for (const term of queryTerms(parts)) {
    const needle = term.toLowerCase();
    if (
      !release.title.toLowerCase().includes(needle) &&
      !release.version.includes(needle) &&
      !release.commit.startsWith(needle)
    ) {
      return false;
    }
  }
  for (const { key, negated, values } of queryFilters(parts)) {
    if (values.length === 0) continue;
    const field: Record<string, readonly string[]> = {
      service: [release.service],
      env: [release.env],
      is: [release.status],
      by: [release.author, ...(release.author === ME ? ["@me"] : [])],
      tag: release.tags,
    };
    const spec = SCHEMA.qualifiers[key].value;
    const hit = values.some((value) =>
      field[key]?.includes(canonicalValue(spec, value) ?? value),
    );
    if (hit === negated) return false;
  }
  return true;
}

export function matches(
  release: Release,
  view: View,
  query: string,
  filters: Filters,
): boolean {
  if (!PLACES[view](release)) return false;
  if (
    filters.services.length > 0 &&
    !filters.services.includes(release.service)
  ) {
    return false;
  }
  if (filters.status === "active") {
    if (!["rolling", "queued", "live"].includes(release.status)) return false;
  } else if (filters.status !== "any" && release.status !== filters.status) {
    return false;
  }
  if (filters.author !== "anyone" && release.author !== filters.author) {
    return false;
  }
  return matchesQuery(release, query);
}

/** The deploy config a release ships with, and the one of the release before it. */
export function configOf(release: Release, releases?: readonly Release[]) {
  const previous = previousOf(release, releases);
  const base = {
    service: release.service,
    image: `registry.example/${release.service}:${release.version.slice(1)}`,
    region: "eu-west",
    replicas: 6,
    strategy: { kind: "canary", steps: [5, 25, 50, 100], bakeMinutes: 10 },
    healthCheck: {
      path: "/healthz",
      interval: "10s",
      failuresBeforeRestart: 3,
    },
    gate: "error_rate < 0.5% && p95_ms < 300",
    env: { LOG_LEVEL: "info", PUBLIC_URL: "https://app.example" },
    approvers: ["alice", "claude-agent"],
  };
  const before = previous && {
    ...base,
    image: `registry.example/${release.service}:${previous.version.slice(1)}`,
    replicas: 4,
    strategy: { kind: "rolling", maxSurge: 1 },
    env: { LOG_LEVEL: "warn", PUBLIC_URL: "https://app.example" },
  };
  return {
    value: base,
    text: `${JSON.stringify(base, null, 2)}\n`,
    before: before && `${JSON.stringify(before, null, 2)}\n`,
    previous,
  };
}

/** What a release left behind, and how large each is; `icon.png`'s bytes are real. */
export const ARTIFACTS: readonly { path: string; size: number }[] = [
  { path: "dist/server.js", size: 1_482_311 },
  { path: "dist/server.js.map", size: 612_904 },
  { path: "dist/assets/icon.png", size: 1_689 },
  { path: "dist/assets/app.css", size: 48_220 },
  { path: "reports/junit.xml", size: 22_918 },
  { path: "reports/coverage/lcov.info", size: 181_330 },
  { path: "sbom.spdx.json", size: 96_512 },
  { path: "checksums.txt", size: 612 },
];

/** A queued release is noted as one rolling out, and one superseded as the live one it was. */
type Stage = "failed" | "rolling" | "live" | "rolled-back";

const stageOf = (status: Status): Stage =>
  status === "queued" ? "rolling" : status === "superseded" ? "live" : status;

const NOTES_BY_STAGE: Record<Stage, (release: Release) => string> = {
  failed: (
    release,
  ) => `The canary failed its gate on \`test/flaky.test.ts\`: the retry's pause outlasts the stub, so the test reads a stale answer. Traffic stayed on the release before it.

- [x] Staging soak, 30 minutes
- [x] Error budget above 80%
- [ ] Canary gate: \`error_rate < 0.5%\`

> Retry once the test waits for the pause, or roll ${release.version} back.`,
  rolling: (
    release,
  ) => `Rolling out to ${release.env} step by step; each step bakes for ten minutes before the next.

- [x] Staging soak, 30 minutes
- [x] Error budget above 80%
- [ ] Every step's gate held`,
  live: (
    release,
  ) => `Took all of ${release.env}'s traffic once every step's gate held.

- [x] Staging soak, 30 minutes
- [x] Error budget above 80%
- [x] Every step's gate held`,
  "rolled-back": (
    release,
  ) => `Rolled back: its traffic went to the release before it, and ${release.version} stays here to be deployed again.

- [x] Staging soak, 30 minutes
- [ ] Every step's gate held

> The gate broke at the first step; the error rate is in the run's log.`,
};

const notesFor = (release: Release) =>
  NOTES_BY_STAGE[stageOf(release.status)](release);

/** The release's notes, as its author wrote them for where it stands. */
export function notesOf(release: Release): string {
  return `## ${release.service} ${release.version}

${release.title}.

${notesFor(release)}

### Rollout

\`\`\`mermaid
flowchart TD
  build[Build ${release.commit}] --> staging[Staging]
  staging --> canary{{Canary 5%}}
  canary -->|gate holds| half[50%]
  canary -->|gate breaks| back[Roll back]
  half --> full[100%]
\`\`\`

| Step | Traffic | Bake |
| --- | ---: | ---: |
| Canary | 5% | 10 min |
| Half | 50% | 10 min |
| Full | 100% | — |
`;
}
