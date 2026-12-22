import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { CONTRACTS } from "../../../scripts/contracts.ts";

export const ROOT = join(import.meta.dirname, "../../..");

/** A look's stylesheet and the package it is of. */
export interface LookFile {
  /** The package's name, `@orz/ui`. */
  package: string;
  /** The file's name, `button.base.css`: no two packages have a look of one name. */
  file: string;
}

/** Each look's two files, in all.css's order: a look's base, then the look, package after package. */
export const LOOK_FILES: readonly LookFile[] = CONTRACTS.flatMap((contract) =>
  contract.LOOKS.flatMap((look) =>
    [`${look}.base.css`, `${look}.css`].map((file) => ({
      package: contract.package,
      file,
    })),
  ),
);

const compiled = new Map<LookFile, string>();

/** The compiled CSS of each look file of `packages`, compiled once and together, as `pnpm build` compiles them. */
export function compiledLooks(
  packages: readonly string[],
): ReadonlyMap<LookFile, string> {
  const wanted = LOOK_FILES.filter((each) => packages.includes(each.package));
  const missing = wanted.filter((each) => !compiled.has(each));
  if (missing.length > 0) {
    const dirs = new Map(CONTRACTS.map((each) => [each.package, each.dir]));
    const paths = missing.map((each) =>
      join(ROOT, dirs.get(each.package) ?? "", "src/css", each.file),
    );
    // build-css.ts finds its files with `new URL(…, import.meta.url)`, which Vite rewrites for
    // the browser-like environment these tests run in, and fileURLToPath then throws: so Node
    // runs its compileCss, as `pnpm build` does. It is passed no arguments: given its own path
    // first, it would build dist/.
    const css = JSON.parse(
      execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "--eval",
          `const { compileCss } = await import(${JSON.stringify(join(import.meta.dirname, "../scripts/build-css.ts"))});
          const css = [];
          for (const file of ${JSON.stringify(paths)})
            css.push((await compileCss(file)).css);
          process.stdout.write(JSON.stringify(css));`,
        ],
        { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
      ),
    ) as string[];
    missing.forEach((each, i) => {
      compiled.set(each, css[i] as string);
    });
  }
  return new Map(wanted.map((each) => [each, compiled.get(each) as string]));
}
