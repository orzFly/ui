// What story-census.ts and style-probe.ts share: the slots a component module writes, and the
// story lists either reads or writes, one story id a line.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGES = fileURLToPath(new URL("../packages", import.meta.url));

// As a JSX attribute, `data-slot="x"`, as a key of a props object, `"data-slot": "x"`, or on an
// element made by hand, `setAttribute("data-slot", "x")`.
const SLOT_RE =
  /(?:"?data-slot"?(?:=|:\s*)|setAttribute\(\s*"data-slot",\s*)"([^"]+)"/g;
// One of several, `data-slot={video ? "video-player" : "audio-player"}`: each literal in it.
const PICKED_RE = /data-slot=\{([^{}]*)\}/g;

/** A module's path without its extension: a component of @orz/ui's, or `<package dir>/<path in src>`. */
function modulePath(module: string): string {
  const [dir, ...path] = module.split("/");
  const src = join(PACKAGES, dir, "src");
  return path.length > 0 && existsSync(src)
    ? join(src, ...path)
    : join(PACKAGES, "ui/src/components", module);
}

/**
 * Every `data-slot` written as a literal in a module and the files of the directory beside it
 * that has its name, sorted: a look's parts as a page carries them. A module is one of
 * `packages/ui/src/components/` by its name (`dialog`), or any package's by the package's
 * directory and its path in `src/`, without the extension (`ui-code/code-block`,
 * `ui-content/attachment/list`). A directory of pieces without a module of its own
 * (`menu-sheet`) is read alone.
 */
export function moduleSlots(module: string): string[] {
  const files: string[] = [];
  const own = modulePath(module);
  for (const file of [`${own}.tsx`, `${own}.ts`])
    if (existsSync(file)) files.push(file);
  if (existsSync(own) && statSync(own).isDirectory()) {
    for (const file of readdirSync(own, { recursive: true, encoding: "utf8" }))
      if (/\.tsx?$/.test(file)) files.push(join(own, file));
  }
  if (files.length === 0)
    throw new Error(`no component module or directory named ${module}`);
  const slots = new Set<string>();
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const [, slot] of source.matchAll(SLOT_RE)) slots.add(slot);
    for (const [, picked] of source.matchAll(PICKED_RE))
      for (const [, slot] of picked.matchAll(/"([^"]+)"/g)) slots.add(slot);
  }
  return [...slots].sort();
}

/** The story ids a list holds, one a line; blank lines and `#` comments are skipped. */
export function readStoryList(file: string): Set<string> {
  return new Set(
    readFileSync(file, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#")),
  );
}
