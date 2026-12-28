import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { keptLooks, type LooksByPackage } from "./looks-cache.ts";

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

/** One for every process and run, in the checkout's own node_modules, which nothing commits. */
const CACHE = join(ROOT, "node_modules/.cache/orz-looks");

/** Each package's looks this file has asked for, by their files' names. */
const compiled = new Map<string, Record<string, string>>();

/** The files of `names`' looks, compiled together in another process, by package. */
function compileApart(names: readonly string[]): LooksByPackage {
  const files = LOOK_FILES.filter((each) => names.includes(each.package)).map(
    (each) => {
      const { dir = "" } =
        CONTRACTS.find((contract) => contract.package === each.package) ?? {};
      return { ...each, path: join(ROOT, dir, "src/css", each.file) };
    },
  );
  // build-css.ts finds its files with `new URL(…, import.meta.url)`, which Vite rewrites for
  // the browser-like environment these tests run in, and fileURLToPath then throws: so Node
  // runs its compileCss, as `pnpm build` does. It is passed no arguments: given its own path
  // first, it would build dist/.
  return JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `const { compileCss } = await import(${JSON.stringify(join(import.meta.dirname, "../scripts/build-css.ts"))});
        const looks = {};
        for (const { package: name, file, path } of ${JSON.stringify(files)})
          (looks[name] ??= {})[file] = (await compileCss(path)).css;
        process.stdout.write(JSON.stringify(looks));`,
      ],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    ),
  );
}

/**
 * The compiled CSS of each look file of `packages`, as `pnpm build` compiles them: from the disk
 * where two processes have made the same of these sources (looks-cache.ts), or else compiled
 * here, once and together.
 */
export function compiledLooks(
  packages: readonly string[],
): ReadonlyMap<LookFile, string> {
  const wanted = LOOK_FILES.filter((each) => packages.includes(each.package));
  const missing = [...new Set(wanted.map((each) => each.package))].filter(
    (name) => !compiled.has(name),
  );
  if (missing.length > 0)
    for (const [name, looks] of Object.entries(
      keptLooks(missing, compileApart, ROOT, CACHE),
    ))
      compiled.set(name, looks);
  return new Map(
    wanted.map((each) => {
      const css = compiled.get(each.package)?.[each.file];
      if (css === undefined) throw new Error(`${each.file} was not compiled`);
      return [each, css];
    }),
  );
}
