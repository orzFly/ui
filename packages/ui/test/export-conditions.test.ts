// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Every JS entry a package exports lists `@orz/source` first, pointing at `src/`, then `types` and
// `default` pointing at `dist/`. A workspace app sets the condition and runs on the source with no
// build; a consumer never sets it and gets `dist/`. An entry without it sends the app to `dist/`,
// which a fresh clone has not built and which, after a build, holds whatever that build left.

const ROOT = join(import.meta.dirname, "../../..");
const PACKAGES = join(ROOT, "packages");

/** The JS entries that have no `@orz/source`, each with why. The workspace imports their source by relative path. */
const EXCEPTIONS: readonly { specifier: string; reason: string }[] = [
  {
    specifier: "@orz/ui/vite",
    reason:
      "an app's config imports it before any of the app's conditions apply: Vite bundles vite.config.ts resolving packages under `node` alone, and Storybook imports main.ts in Node",
  },
];

const CONDITIONS = ["@orz/source", "types", "default"];
const MODULE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

interface Entry {
  specifier: string;
  dir: string;
  target: string | Record<string, string>;
}

const entries: Entry[] = readdirSync(PACKAGES).flatMap((name) => {
  const dir = join(PACKAGES, name);
  const file = join(dir, "package.json");
  if (!existsSync(file)) return [];
  const manifest = JSON.parse(readFileSync(file, "utf8")) as {
    name: string;
    exports?: Record<string, Entry["target"]>;
  };
  return Object.entries(manifest.exports ?? {}).map(([key, target]) => ({
    specifier: `${manifest.name}${key.slice(1)}`,
    dir,
    target,
  }));
});

/** Whether `path`, relative to `dir` and with at most one `*`, names a file that exists. */
function matches(dir: string, path: string): boolean {
  const star = path.indexOf("*");
  if (star === -1) return existsSync(join(dir, path));
  const head = path.slice(0, star);
  const tail = path.slice(star + 1);
  const folder = join(dir, head.slice(0, head.lastIndexOf("/") + 1));
  const prefix = head.slice(head.lastIndexOf("/") + 1);
  return (
    existsSync(folder) &&
    readdirSync(folder).some(
      (file) => file.startsWith(prefix) && file.endsWith(tail),
    )
  );
}

/** What an entry gets wrong; nothing for one that keeps to the rule. */
function problems({ specifier, dir, target }: Entry): string[] {
  // A bare string ships a file as written: a stylesheet, the contract's JSON, compiled CSS.
  if (typeof target === "string") {
    return MODULE.test(target)
      ? [`${specifier}: a module given as a bare string, with no conditions`]
      : [];
  }
  const excepted = EXCEPTIONS.some((each) => each.specifier === specifier);
  const want = excepted ? CONDITIONS.slice(1) : CONDITIONS;
  const keys = Object.keys(target);
  if (keys.join() !== want.join()) {
    return [
      excepted && keys.includes("@orz/source")
        ? `${specifier}: has @orz/source, so it leaves EXCEPTIONS`
        : `${specifier}: conditions ${keys.join(", ")}; want ${want.join(", ")}`,
    ];
  }
  const { "@orz/source": source, types, default: main = "" } = target;
  const module = /^\.\/dist\/(.+)\.js$/.exec(main)?.[1];
  if (module === undefined) {
    return [`${specifier}: default ${main} is not a .js file in ./dist/`];
  }
  const found: string[] = [];
  if (types !== `./dist/${module}.d.ts`) {
    found.push(`${specifier}: types ${types}; want ./dist/${module}.d.ts`);
  }
  if (source === undefined) return found;
  if (source !== `./src/${module}.ts` && source !== `./src/${module}.tsx`) {
    found.push(
      `${specifier}: @orz/source ${source}; want ./src/${module}.ts or .tsx`,
    );
  } else if (!matches(dir, source)) {
    found.push(`${specifier}: @orz/source ${source} names no file`);
  }
  return found;
}

/** The workspace's scripts and sources, outside what installs and builds write. */
function sources(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === "dist" ||
      entry.name === "storybook-static" ||
      (entry.name.startsWith(".") && entry.name !== ".storybook")
    ) {
      continue;
    }
    const path = join(dir, entry.name);
    if (entry.isDirectory()) sources(path, out);
    else if (MODULE.test(entry.name)) out.push(path);
  }
  return out;
}

describe("package exports", () => {
  it("reads every package's entries", () => {
    expect(entries.length).toBeGreaterThan(30);
  });

  it("lists @orz/source first in each JS entry, then types and default", () => {
    expect(entries.flatMap(problems)).toEqual([]);
  });

  it("names an entry for each exception", () => {
    const specifiers = new Set(entries.map((entry) => entry.specifier));
    expect(
      EXCEPTIONS.filter((each) => !specifiers.has(each.specifier)),
    ).toEqual([]);
  });

  // By name, an exception resolves to dist/ under any conditions.
  it("imports an exception by relative path, never by name", () => {
    const files = sources(ROOT);
    expect(files.length).toBeGreaterThan(500);
    const byName = EXCEPTIONS.flatMap(({ specifier }) => {
      const pattern = new RegExp(
        String.raw`\b(?:from|import)\s*\(?\s*["']${specifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`,
      );
      return files
        .filter((file) => pattern.test(readFileSync(file, "utf8")))
        .map((file) => `${file.slice(ROOT.length + 1)}: ${specifier}`);
    });
    expect(byName).toEqual([]);
  });
});
