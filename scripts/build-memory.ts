// What a build takes from the machine's memory: its process tree's peak, every process alive at
// once summed; each process's own peak, named by its package and command; and, for a process that
// starts others, the most it and they held at once, which is what one step of a build (the docs
// site's prerender with its Vite builds, Storybook, the demo pictures with their Chromium) costs.
// Processes of one name, a browser's renderers, share a row. Linux only, as it reads /proc; the
// processes' own guards (memory-guard.ts) work everywhere.
//
//   node scripts/build-memory.ts [--budget <MB>] [command…]
//
// The command defaults to `pnpm build`; `pnpm --filter @orz/docs build:package` measures what
// build.test.ts builds. With --budget, it fails when the tree's peak passes that many MB.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync, readlinkSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const INTERVAL = 100;

const args = process.argv.slice(2);
let budget: number | undefined;
if (args[0] === "--budget") {
  budget = Number(args[1]);
  if (!Number.isFinite(budget))
    throw new Error("--budget takes a number of MB");
  args.splice(0, 2);
}
const [command = "pnpm", ...rest] = args.length > 0 ? args : ["pnpm", "build"];
if (process.platform !== "linux") throw new Error("reads /proc: Linux only");

const read = (file: string) => {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
};

/** Every process under `pid`, each before its own children, with its parent. */
function descendants(pid: number): [number, number][] {
  let tasks: string[];
  try {
    tasks = readdirSync(`/proc/${pid}/task`);
  } catch {
    return [];
  }
  return tasks.flatMap((task) =>
    (read(`/proc/${pid}/task/${task}/children`) ?? "")
      .split(" ")
      .filter(Boolean)
      .flatMap((child): [number, number][] => [
        [Number(child), pid],
        ...descendants(Number(child)),
      ]),
  );
}

/** A process's arguments; Chromium's children rewrite theirs into one, spaced. */
function argvOf(pid: number): string[] {
  const argv = (read(`/proc/${pid}/cmdline`) ?? "").split("\0").filter(Boolean);
  return argv.length === 1 ? (argv[0] ?? "").split(" ") : argv;
}

/** The name in the package.json nearest `dir`, if one is. */
function packageAt(dir: string): string | undefined {
  for (; dir !== dirname(dir); dir = dirname(dir)) {
    const manifest = read(join(dir, "package.json"));
    if (manifest) {
      return (JSON.parse(manifest) as { name?: string }).name ?? basename(dir);
    }
  }
  return undefined;
}

/**
 * The package a process works for: the one its script is in when that is one of the workspace's
 * own (a script of a dependency, or a binary, would name the dependency), else its working
 * directory's, else (a sandboxed browser process sits in /) its parent's.
 */
function packageOf(pid: number, argv: string[], parent: string): string {
  let cwd: string;
  try {
    cwd = readlinkSync(`/proc/${pid}/cwd`);
  } catch {
    return parent;
  }
  const script = argv.slice(1).find((arg) => /\.[cm]?[jt]s$/.test(arg));
  const own =
    script && !script.includes("/node_modules/")
      ? packageAt(dirname(resolve(cwd, script)))
      : packageAt(cwd);
  return own ?? parent;
}

/**
 * A command line short enough for a table: paths cut to their file, JSON left out, and a
 * browser's child process named by its type alone.
 */
function commandOf(argv: string[]): string {
  const type = argv.find((arg) => arg.startsWith("--type="));
  if (type) return `${basename(argv[0] ?? "")} ${type}`;
  const [first = "", ...args] = argv;
  return (basename(first) === "node" ? args : argv)
    .map((arg) =>
      arg.startsWith("{")
        ? "…"
        : arg.includes(" ")
          ? arg
          : arg.includes("/")
            ? basename(arg)
            : arg,
    )
    .join(" ")
    .slice(0, 72);
}

interface Seen {
  package: string;
  name: string;
  /** The most it held itself (VmHWM). */
  own: number;
  /** The most it and the processes under it held at once. */
  tree: number;
  /** Whether it ever had a process under it. */
  parent: boolean;
  first: number;
  last: number;
}
/**
 * By pid and command line: a shell that runs its last command in its own place (`sh -c "a && b"`
 * becomes `b`) starts a new row, so each step has its own.
 */
const seen = new Map<string, Seen>();
let peak = 0;
let peakAt = 0;

const started = performance.now();
const child = spawn(command, rest, { stdio: "inherit" });
const root = child.pid ?? 0;
const timer = setInterval(() => {
  const now = performance.now() - started;
  const tree = [[root, 0] as [number, number], ...descendants(root)];
  const held = new Map<number, number>();
  const keys = new Map<number, string>();
  for (const [pid, parent] of tree) {
    const status = read(`/proc/${pid}/status`);
    const argv = argvOf(pid);
    if (!status || argv.length === 0) continue;
    const kb = (field: string) =>
      Number(new RegExp(`${field}:\\s+(\\d+)`).exec(status)?.[1] ?? 0);
    const key = `${pid} ${argv.join(" ")}`;
    keys.set(pid, key);
    held.set(pid, kb("VmRSS"));
    const known = seen.get(key);
    if (known) {
      known.own = Math.max(known.own, kb("VmHWM"));
      known.last = now;
    } else {
      const above = seen.get(keys.get(parent) ?? "")?.package ?? "?";
      const pkg = packageOf(pid, argv, above);
      seen.set(key, {
        package: pkg,
        name: `${pkg}: ${commandOf(argv)}`,
        own: kb("VmHWM"),
        tree: 0,
        parent: false,
        first: now,
        last: now,
      });
    }
  }
  // Children come after their parents, so walking back adds each subtree up into its root.
  const sums = new Map(held);
  for (const [pid, parent] of tree.slice(1).reverse()) {
    sums.set(parent, (sums.get(parent) ?? 0) + (sums.get(pid) ?? 0));
    const above = seen.get(keys.get(parent) ?? "");
    if (above) above.parent = true;
  }
  for (const [pid, sum] of sums) {
    const known = seen.get(keys.get(pid) ?? "");
    if (known) known.tree = Math.max(known.tree, sum);
  }
  const sum = sums.get(root) ?? 0;
  if (sum > peak) {
    peak = sum;
    peakAt = now;
  }
}, INTERVAL);

const code = await new Promise<number>((done) =>
  child.on("exit", (exit, signal) => done(exit ?? (signal ? 128 : 1))),
);
clearInterval(timer);
const mb = (kb: number) => Math.round(kb / 1024);
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
console.log(
  `\n${[command, ...rest].join(" ")}: ${seconds(performance.now() - started)}, exit ${code}; ` +
    `the process tree held at most ${mb(peak)} MB, ${seconds(peakAt)} in`,
);
interface Row {
  own: number;
  tree?: number;
  ran: number;
  count: number;
}
const rows = new Map<string, Row>();
for (const { name, own, tree, parent, first, last } of seen.values()) {
  const row = rows.get(name) ?? { own: 0, ran: 0, count: 0 };
  row.own = Math.max(row.own, own);
  if (parent) row.tree = Math.max(row.tree ?? 0, tree);
  row.ran = Math.max(row.ran, last - first);
  row.count += 1;
  rows.set(name, row);
}
const most = ({ own, tree }: Row) => Math.max(own, tree ?? 0);
console.log(
  `${"own MB".padStart(8)}  ${"with children".padStart(13)}  ${"ran".padStart(7)}  process`,
);
for (const [name, row] of [...rows]
  .filter(([, row]) => most(row) >= 50 * 1024)
  .sort(([, a], [, b]) => most(b) - most(a))) {
  const tree = row.tree === undefined ? "" : String(mb(row.tree));
  const times = row.count > 1 ? ` (${row.count} processes; the largest)` : "";
  console.log(
    `${String(mb(row.own)).padStart(8)}  ${tree.padStart(13)}  ${seconds(row.ran).padStart(7)}  ${name}${times}`,
  );
}
if (budget !== undefined && mb(peak) > budget) {
  console.log(`over the budget of ${budget} MB`);
  process.exit(1);
}
process.exit(code);
