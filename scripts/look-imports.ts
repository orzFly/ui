// Keeps the package.json `imports` of every package with a contract (scripts/contracts.ts) in step
// with it: for each look, `#look/<look>.css`, its default look, which the look's own condition
// (`orz-unstyled-<look>`) or `orz-unstyled` turns off, and `#base/<look>.css`, what stays with the
// look off. Under `node` both are an empty module, as an SSR server or a test runner that loads
// the package itself cannot load CSS. Conditions cannot be wildcards, so each look is written
// out; the hand-written entries (`#names`) stay as they are. The names end in `.css` because
// Vite's dev pre-bundling of an installed @orz/ui keeps an import by that name a stylesheet,
// under the app's conditions; one without the extension reaches the bundler, which reads the
// stylesheet as JavaScript and stops the dev server.
//
//   node scripts/look-imports.ts          rewrite what is stale
//   node scripts/look-imports.ts --check  fail if anything is stale
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CONTRACTS } from "./contracts.ts";

const GENERATED = /^#(look|base)\//;

const OFF = {
  "@orz/source": "./src/look/off.ts",
  default: "./dist/look/off.js",
};

export function lookImports(looks: readonly string[]) {
  const imports: Record<string, unknown> = {};
  for (const look of looks) {
    imports[`#look/${look}.css`] = {
      [`orz-unstyled-${look}`]: OFF,
      "orz-unstyled": OFF,
      node: OFF,
      "@orz/source": `./src/css/${look}.css`,
      default: `./dist/css/${look}.css`,
    };
    imports[`#base/${look}.css`] = {
      node: OFF,
      "@orz/source": `./src/css/${look}.base.css`,
      default: `./dist/css/${look}.base.css`,
    };
  }
  return imports;
}

/** A manifest with its generated `imports` those of `looks`, right after `exports` where it had none. */
function withLookImports(
  manifest: Record<string, unknown>,
  looks: readonly string[],
): Record<string, unknown> {
  const kept = Object.entries(
    (manifest.imports as Record<string, unknown> | undefined) ?? {},
  ).filter(([key]) => !GENERATED.test(key));
  const imports = { ...Object.fromEntries(kept), ...lookImports(looks) };
  if ("imports" in manifest) return { ...manifest, imports };
  return Object.fromEntries(
    Object.entries(manifest).flatMap(([key, value]) =>
      key === "exports"
        ? [
            [key, value],
            ["imports", imports],
          ]
        : [[key, value]],
    ),
  );
}

for (const { dir, LOOKS } of CONTRACTS) {
  const name = `${dir}/package.json`;
  const file = fileURLToPath(new URL(`../${name}`, import.meta.url));
  const text = readFileSync(file, "utf8");
  const next = `${JSON.stringify(withLookImports(JSON.parse(text), LOOKS), null, 2)}\n`;
  if (next === text) continue;
  if (process.argv.includes("--check")) {
    console.error(
      `${name}: its imports are stale against src/contract.ts; run pnpm fmt`,
    );
    process.exitCode = 1;
  } else {
    writeFileSync(file, next);
    console.log(`${name}: imports rewritten`);
  }
}
