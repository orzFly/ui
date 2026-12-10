// The text sizes an app's sources set that no style redraws: Tailwind's own steps (`text-sm`,
// `text-lg`) and literal sizes (`text-[13px]`). A style redraws the two type scales, the UI's
// (`text-ui*`, `text-title`, `text-data`) and the prose's (`text-prose*`, `text-heading-*`,
// `text-display*`), so a demo or a story set in `text-sm` keeps its size in a style whose own
// text is smaller. The apps' `text-steps` tests hold their sources to it, as
// packages/ui/test/style-tokens.test.ts holds the packages'.
//
// `text-base` stays: a field's 16px under touch, below which iOS zooms into the field. A size
// in `em` stays too, being a share of the size around it.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const STEP =
  /(?<![\w-])((?:[^\s"'`{}(),]*:)?text-(?:xs|sm|lg|xl|[2-9]xl|\[[\d.]+(?:px|rem)\]))(?![\w-])/g;

/**
 * `source` with its comments blanked: block comments, JSX's among them, and a `//` comment that
 * starts a line or follows code, not the `//` in a URL.
 */
function uncommented(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
    .replace(/(^|[\s;,{}()])\/\/.*$/gm, "$1");
}

/** Each text size in a source's code that no style redraws, as written, variants and all. */
export function textStepsIn(source: string): string[] {
  return [...uncommented(source).matchAll(STEP)].map(([, token = ""]) => token);
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

/** Every such size under `dirs`' TypeScript sources, as `<file relative to root>: <token>`. */
export function textSteps(root: string, dirs: string[]): string[] {
  return dirs.flatMap((dir) =>
    walk(dir).flatMap((path) =>
      textStepsIn(readFileSync(path, "utf8")).map(
        (token) => `${relative(root, path)}: ${token}`,
      ),
    ),
  );
}

/** How many TypeScript sources lie under `dirs`, so a test can tell it read them. */
export function sourceCount(dirs: string[]): number {
  return dirs.reduce((sum, dir) => sum + walk(dir).length, 0);
}
