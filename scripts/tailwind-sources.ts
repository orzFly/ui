// The files Tailwind reads for an app's stylesheet, found as @tailwindcss/vite finds them: the
// stylesheet's @source lines, and its own search from the app's root unless `source(none)` turns
// that off. The tests hold both apps to `source(none)`, so what they read never depends on git.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

interface Source {
  base: string;
  pattern: string;
  negated: boolean;
}

interface Compiled {
  /** Where Tailwind's own search starts: `null` at the Vite root, "none" when it is off. */
  root: "none" | null | { base: string; pattern: string };
  sources: Source[];
}

interface Tailwind {
  compile(
    css: string,
    options: { base: string; onDependency: (path: string) => void },
  ): Promise<Compiled>;
}

interface Oxide {
  Scanner: new (options: {
    sources: Source[];
  }) => { scan(): string[]; files: string[] };
}

/**
 * Where Tailwind's own search starts for the stylesheet, and the files its @source lines reach.
 * The files are left unread while its own search is on: in a tree that is not a checkout, that
 * search alone takes gigabytes.
 */
export async function tailwindSources(app: string, stylesheet: string) {
  // From the @tailwindcss/vite the app builds with: these two are its dependencies, not the app's.
  const require = createRequire(
    createRequire(join(app, "package.json")).resolve("@tailwindcss/vite"),
  );
  const { compile } = require("@tailwindcss/node") as Tailwind;
  const { Scanner } = require("@tailwindcss/oxide") as Oxide;
  const { root, sources } = await compile(readFileSync(stylesheet, "utf8"), {
    base: dirname(stylesheet),
    onDependency: () => {},
  });
  if (root !== "none") return { root, files: [] };
  const scanner = new Scanner({ sources });
  scanner.scan();
  return { root, files: scanner.files };
}
