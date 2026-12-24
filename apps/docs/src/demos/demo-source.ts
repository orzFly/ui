import { sharedImports } from "./demo-imports.ts";
import type { DemoLookParam } from "./demo-page-state.ts";

/** A file a demo's Code view shows. */
export interface DemoFile {
  /**
   * Its key in `?source=`: the path under the demo's directory, a shared file's path from there
   * (`../demo-state.ts`), the fixture's import path, or a file of the skin from the app's root
   * (`drafting/skin/keys.css`, `vite.config.ts`).
   */
  name: string;
  group: "skin" | "demo" | "shared" | "fixtures";
  contents: string;
}

type Loaders = Record<string, () => Promise<string>>;

// Lazy, so a page only fetches a demo's source when its Code view opens.
const DEMO_FILES: Loaders = import.meta.glob<string>("./*/**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
});
// The files directly in src/demos/: what demos share, and the demo page's own.
const SHARED_FILES: Loaders = import.meta.glob<string>("./*.{ts,tsx}", {
  query: "?raw",
  import: "default",
});
// Only the text ones: a binary fixture reaches a demo as a URL, not as source.
const FIXTURE_FILES: Loaders = import.meta.glob<string>(
  "../../../fixtures/src/**/*.{ts,tsx,md,patch,cast,json,txt,html,svg}",
  { query: "?raw", import: "default" },
);
const FIXTURES_DIR = "../../../fixtures/src/";
const FIXTURES = "@orz/fixtures/";

// What the Drafting skin is: the looks it turns off, the box that wears it, the config that names
// both, and its stylesheets.
const SKIN_FILES: Loaders = import.meta.glob<string>(
  [
    "../../drafting/unstyled.ts",
    "../../drafting/drafting-look.tsx",
    "../../vite.config.ts",
    "../../drafting/skin/*.css",
  ],
  { query: "?raw", import: "default" },
);
const SKIN_ROOT = "../../";

const FIXTURE_IMPORT = /\bfrom\s+["']@orz\/fixtures\/([^"'?]+)/g;

/** A demo's own files, by name: its `<dir>.tsx` first, the rest in path order. */
export function demoFileNames(dir: string): string[] {
  const prefix = `./${dir}/`;
  return Object.keys(DEMO_FILES)
    .filter((path) => path.startsWith(prefix))
    .map((path) => path.slice(prefix.length))
    .sort(
      (a, b) =>
        Number(b === `${dir}.tsx`) - Number(a === `${dir}.tsx`) ||
        a.localeCompare(b),
    );
}

/** The skin's files, the looks it turns off first. */
export function skinFileNames(): string[] {
  const order = [
    "drafting/unstyled.ts",
    "drafting/drafting-look.tsx",
    "vite.config.ts",
  ];
  const names = Object.keys(SKIN_FILES)
    .map((path) => path.slice(SKIN_ROOT.length))
    .sort((a, b) => a.localeCompare(b));
  return [...order, ...names.filter((name) => !order.includes(name))];
}

/** The file the Code view opens on: the skin's first where it draws the demo, else the demo's own. */
export const firstFileName = (dir: string, look: DemoLookParam) =>
  (look === "drafting" ? skinFileNames() : demoFileNames(dir))[0] ?? "";

/** The fixtures `sources` import, each once, in path order. */
export function fixtureImports(sources: readonly string[]): string[] {
  const paths = new Set<string>();
  for (const source of sources) {
    for (const [, path] of source.matchAll(FIXTURE_IMPORT)) {
      if (path && `${FIXTURES_DIR}${path}` in FIXTURE_FILES) paths.add(path);
    }
  }
  return [...paths].sort();
}

function load(loaders: Loaders, path: string): Promise<string> {
  const loader = loaders[path];
  if (loader === undefined) throw new Error(`${path}: no such file`);
  return loader();
}

/**
 * The skin's files where it draws the demo, then the demo's own, then the files directly in
 * `src/demos/` they import, then the text fixtures all of these import. What a demo imports from
 * further out (`ClientOnly`, `hrefOf`) is the site's, and is left out.
 */
export async function loadDemoFiles(
  dir: string,
  look: DemoLookParam = null,
): Promise<DemoFile[]> {
  const skin = await Promise.all(
    (look === "drafting" ? skinFileNames() : []).map(async (name) => ({
      name,
      group: "skin" as const,
      contents: await load(SKIN_FILES, `${SKIN_ROOT}${name}`),
    })),
  );
  const own = await Promise.all(
    demoFileNames(dir).map(async (name) => ({
      name,
      group: "demo" as const,
      contents: await load(DEMO_FILES, `./${dir}/${name}`),
    })),
  );
  const everyShared: Record<string, string> = Object.fromEntries(
    await Promise.all(
      Object.entries(SHARED_FILES).map(async ([path, loader]) => [
        path.slice("./".length),
        await loader(),
      ]),
    ),
  );
  const shared = sharedImports(
    own.map((file) => file.contents),
    everyShared,
  ).map((name) => ({
    name: `../${name}`,
    group: "shared" as const,
    contents: everyShared[name] ?? "",
  }));
  const fixtures = await Promise.all(
    fixtureImports([...own, ...shared].map((file) => file.contents)).map(
      async (path) => ({
        name: `${FIXTURES}${path}`,
        group: "fixtures" as const,
        contents: await load(FIXTURE_FILES, `${FIXTURES_DIR}${path}`),
      }),
    ),
  );
  return [...skin, ...own, ...shared, ...fixtures];
}
