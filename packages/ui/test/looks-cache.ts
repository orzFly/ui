// The compiled looks on disk, for the test files that read them. Each of some two hundred compiled
// them for itself, as each runs apart from the others, and that was a third of what a full run took
// (UI-712).
//
// What is kept is only ever taken for what a compile now would give. It is filed under a hash of
// everything a compile reads (`looksKey`), by content and never by time, and it is taken once two
// processes have made the same of that: lightningcss may lose a rule, by a seed each process draws
// (scripts/optimize-css.ts), and what one process lost would otherwise be lost to every test. Until
// then, and wherever something is missing or broken, a test file compiles for itself as before.
import { createHash, randomUUID } from "node:crypto";
import {
  type Dirent,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";

/** How many processes have to agree. */
const AGREED = 2;
/** How many states of the sources are kept, some 2 MB each: a branch or two and the last edits. */
const KEPT = 4;

/** What pnpm has installed, with every version: the root's lockfile may be ahead of it. */
const INSTALLED = "node_modules/.pnpm/lock.yaml";

/** The files below `dir`, a path from `root`, each by its path from there. */
function below(root: string, dir: string): string[] {
  return readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry: Dirent) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)));
}

/**
 * Every file of the workspace that a compile of any look may read, by its path from `root`: whole
 * directories, so that a file added to one counts. looks-cache.test.ts follows the imports of the
 * scripts and the stylesheets, and fails on one that is not here.
 */
export function lookInputs(root: string): string[] {
  const packages = readdirSync(join(root, "packages")).map(
    (name) => `packages/${name}`,
  );
  const has = (path: string) =>
    statSync(join(root, path), { throwIfNoEntry: false }) !== undefined;
  return [
    INSTALLED,
    "scripts/contracts.ts",
    "packages/ui/test/compile-looks.ts",
    "packages/ui/test/looks-cache.ts",
    ...readdirSync(join(root, "packages/ui"))
      .filter((name) => name.endsWith(".css"))
      .map((name) => `packages/ui/${name}`),
    ...["vendor", "fonts", "scripts", "src/names", "src/vite"].flatMap((dir) =>
      below(root, `packages/ui/${dir}`),
    ),
    ...packages.flatMap((dir) => [
      ...(has(`${dir}/src/css`) ? below(root, `${dir}/src/css`) : []),
      ...["package.json", "src/contract.ts"]
        .map((name) => `${dir}/${name}`)
        .filter(has),
    ]),
  ].sort();
}

/** A hash of what `lookInputs` lists and of Node, or null where one of them cannot be read. */
export function looksKey(root: string): string | null {
  try {
    const hash = createHash("sha256");
    hash.update(`${process.version} ${process.platform} ${process.arch}`);
    for (const path of lookInputs(root)) {
      const content = readFileSync(join(root, path));
      hash.update(`\0${path}\0${content.length}\0`).update(content);
    }
    return hash.digest("hex").slice(0, 32);
  } catch {
    return null;
  }
}

const hashOf = (text: string) =>
  createHash("sha256").update(text).digest("hex").slice(0, 32);

/**
 * What processes have compiled from one state of the sources, in `<dir>/<key>`: a file for each
 * outcome, named after its content, and an empty one beside it for each process that came to it.
 */
export class LooksCache {
  private readonly dir: string;
  private readonly at: string;

  constructor(dir: string, key: string) {
    this.dir = dir;
    this.at = join(dir, key);
  }

  /** How many processes came to each outcome for `name`, by its hash. */
  private votes(name: string): Map<string, number> {
    const votes = new Map<string, number>();
    let files: string[] = [];
    try {
      files = readdirSync(this.at);
    } catch {}
    for (const file of files) {
      const [of, hash, , vote] = file.split(".");
      if (of === name && hash !== undefined && vote === "vote")
        votes.set(hash, (votes.get(hash) ?? 0) + 1);
    }
    return votes;
  }

  /** What enough processes agree `name` compiles to, or undefined. */
  read(name: string): string | undefined {
    const [[hash, votes] = ["", 0], [, others] = ["", 0]] = [
      ...this.votes(name),
    ].sort(([, a], [, b]) => b - a);
    if (votes < AGREED || votes === others) return undefined;
    try {
      const text = readFileSync(join(this.at, `${name}.${hash}.json`), "utf8");
      // Half written, or cut short by a full disk.
      if (hashOf(text) !== hash) return undefined;
      const now = new Date();
      utimesSync(this.at, now, now);
      return text;
    } catch {
      return undefined;
    }
  }

  /**
   * Adds what this process compiled `name` to. Gives how many outcomes there are by now: more than
   * one says that the same sources do not always compile to the same.
   */
  add(name: string, text: string): number {
    const hash = hashOf(text);
    try {
      mkdirSync(this.at, { recursive: true });
      const made = join(this.at, `.${randomUUID()}`);
      writeFileSync(made, text);
      renameSync(made, join(this.at, `${name}.${hash}.json`));
      // After what it speaks for, so a vote never stands for a file that is not there.
      writeFileSync(join(this.at, `${name}.${hash}.${randomUUID()}.vote`), "");
      this.clear();
    } catch {
      // A disk that is full or not to be written to: the tests have what they compiled.
    }
    return this.votes(name).size;
  }

  /** Leaves the states of the sources used last. */
  private clear() {
    const used = readdirSync(this.dir)
      .map((key) => join(this.dir, key))
      .map((path) => ({
        path,
        at: statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0,
      }))
      .sort((a, b) => b.at - a.at);
    for (const { path } of used.slice(KEPT))
      if (path !== this.at) rmSync(path, { recursive: true, force: true });
  }
}

/** Each look's compiled CSS by its file's name, by package. */
export type LooksByPackage = Record<string, Record<string, string>>;

/**
 * The looks of `names`: from `dir` where the processes before this one agree on what the sources in
 * `root` compile to, and the rest by one call of `compile`, which is then added there.
 */
export function keptLooks(
  names: readonly string[],
  compile: (names: readonly string[]) => LooksByPackage,
  root: string,
  dir: string,
): LooksByPackage {
  const looks: LooksByPackage = {};
  const key = looksKey(root);
  const cache = key === null ? null : new LooksCache(dir, key);
  // `@orz/ui` is no file's name.
  const filed = (name: string) => name.replace(/^.*\//, "");
  const missing = names.filter((name) => {
    const kept = cache?.read(filed(name));
    if (kept !== undefined) looks[name] = JSON.parse(kept);
    return kept === undefined;
  });
  if (missing.length === 0) return looks;
  Object.assign(looks, compile(missing));
  // Sources edited while they compiled are in neither state.
  if (cache === null || looksKey(root) !== key) return looks;
  for (const name of missing) {
    const outcomes = cache.add(filed(name), JSON.stringify(looks[name]));
    if (outcomes > 1)
      console.warn(
        `${name}: its looks compiled to ${outcomes} different outcomes from the same sources, in ${join(dir, key ?? "")}. Has lightningcss lost a rule again (scripts/optimize-css.ts)?`,
      );
  }
  return looks;
}
