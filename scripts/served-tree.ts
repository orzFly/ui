// Which working tree a localhost port is served from. Several trees of this repository are
// worked on side by side on one machine, each wanting its Storybook on 6006: a capture that only
// asks the port reads whichever tree got it first, and compares another branch with itself. The
// scripts that capture (visual-check.ts, style-probe.ts, story-census.ts) ask here first.
import {
  existsSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
} from "node:fs";
import { dirname, join } from "node:path";

// Addresses as /proc/net/tcp and tcp6 write them: hex, each 32-bit word in the machine's own
// byte order, little-endian on every machine this runs on.
const EVERY_V6 = "0".repeat(32);
const IPV4 = [
  "0100007F",
  "00000000",
  "0000000000000000FFFF00000100007F",
  EVERY_V6,
];
const IPV6 = ["00000000000000000000000001000000", EVERY_V6];
/** The addresses a listener may be bound to and still answer each name of this machine. */
const BOUND: Record<string, readonly string[] | undefined> = {
  localhost: [...IPV4, ...IPV6],
  "127.0.0.1": IPV4,
  "[::1]": IPV6,
};
const LISTEN = "0A";

function stop(message: string): never {
  console.error(message);
  process.exit(2);
}

/** The inode of each socket listening on `port` at one of `addresses`. */
function listeners(port: number, addresses: readonly string[]): string[] {
  const hex = port.toString(16).toUpperCase().padStart(4, "0");
  const wanted = new Set(addresses.map((address) => `${address}:${hex}`));
  const inodes: string[] = [];
  for (const file of ["/proc/net/tcp", "/proc/net/tcp6"]) {
    // No tcp6 where IPv6 is off.
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, "utf8").split("\n").slice(1)) {
      const columns = line.trim().split(/\s+/);
      if (columns[3] === LISTEN && wanted.has(columns[1]))
        inodes.push(columns[9]);
    }
  }
  return inodes;
}

const attempt = <T>(read: () => T): T | null => {
  try {
    return read();
  } catch {
    return null;
  }
};

/** The process that holds each of `inodes` open, by inode; one this user may not read is absent. */
function holders(inodes: readonly string[]): Map<string, string> {
  const links = new Map(inodes.map((inode) => [`socket:[${inode}]`, inode]));
  const found = new Map<string, string>();
  for (const pid of readdirSync("/proc")) {
    if (!/^\d+$/.test(pid)) continue;
    // Another user's process does not show its files, and a busy server's close while they are read.
    for (const fd of attempt(() => readdirSync(`/proc/${pid}/fd`)) ?? []) {
      const link = attempt(() => readlinkSync(`/proc/${pid}/fd/${fd}`));
      const inode = link === null ? undefined : links.get(link);
      if (inode !== undefined && !found.has(inode)) found.set(inode, pid);
    }
  }
  return found;
}

/** The working tree `dir` is in, up to the nearest `.git`, a file in a worktree; `dir` in none. */
function treeOf(dir: string): string {
  // A removed directory's link reads `<path> (deleted)`, and from a removed worktree's the way
  // up leads to the checkout it was under, which would then pass for the tree that serves.
  if (!existsSync(dir)) return dir;
  for (let at = dir; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (at === dirname(at)) return dir;
  }
}

/**
 * Stops unless the process listening on a localhost `url` runs from this working tree. The tree
 * it runs from has to be `root` itself: another worktree lies under the main checkout's
 * `.claude/worktrees/`, so being somewhere below `root` says nothing.
 */
export function assertServedFrom(url: string, root: string): void {
  const { hostname, port, protocol } = new URL(url);
  const addresses = BOUND[hostname];
  if (addresses === undefined) return;
  if (!existsSync("/proc/net/tcp")) {
    console.warn(
      `no /proc here, so ${url} is not checked to be served from this working tree`,
    );
    return;
  }
  const inodes = listeners(
    Number(port || (protocol === "https:" ? 443 : 80)),
    addresses,
  );
  if (inodes.length === 0) stop(`nothing listens on ${url}`);
  const pids = holders(inodes);
  for (const inode of inodes) {
    const pid = pids.get(inode);
    if (pid === undefined)
      stop(
        `${url} is served by another user's process, not from this working tree`,
      );
    const tree = treeOf(readlinkSync(`/proc/${pid}/cwd`));
    if (tree !== realpathSync(root))
      stop(
        `${url} is served by pid ${pid} from ${tree}, not from this working tree`,
      );
  }
}
