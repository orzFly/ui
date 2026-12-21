// What story-census.ts and style-probe.ts share: the slots a component module writes, and the
// story lists either reads or writes, one story id a line.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const COMPONENTS = fileURLToPath(
  new URL("../packages/ui/src/components", import.meta.url),
);

// As a JSX attribute, `data-slot="x"`, or as a key of a props object, `"data-slot": "x"`.
const SLOT_RE = /"?data-slot"?(?:=|:\s*)"([^"]+)"/g;

/**
 * Every `data-slot="…"` written as a literal in `packages/ui/src/components/<module>.tsx` and
 * the files of its `<module>/` directory, sorted: a look's parts as a page carries them. A
 * directory of pieces without a module of its own (`menu-sheet`) is read alone.
 */
export function moduleSlots(module: string): string[] {
  const files: string[] = [];
  const own = join(COMPONENTS, `${module}.tsx`);
  if (existsSync(own)) files.push(own);
  const dir = join(COMPONENTS, module);
  if (existsSync(dir) && statSync(dir).isDirectory()) {
    for (const file of readdirSync(dir, { recursive: true, encoding: "utf8" }))
      if (/\.tsx?$/.test(file)) files.push(join(dir, file));
  }
  if (files.length === 0)
    throw new Error(`no component module or directory named ${module}`);
  const slots = new Set<string>();
  for (const file of files)
    for (const [, slot] of readFileSync(file, "utf8").matchAll(SLOT_RE))
      slots.add(slot);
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
