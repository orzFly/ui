// Keeps @orz/ui's package.json `imports` in step with its contract: for each part with CSS files
// of its own, `#look/<part>.css`, its default look, which a part's own condition
// (`orz-unstyled-<part>`) or `orz-unstyled` turns off, and `#base/<part>.css`, what stays with the
// look off. Under `node` both are an empty module, as an SSR server or a test runner that loads
// the package itself cannot load CSS. Conditions cannot be wildcards, so each part is written
// out; the hand-written entries (`#names`) stay as they are. The names end in `.css` because
// Vite's dev pre-bundling of an installed @orz/ui keeps an import by that name a stylesheet,
// under the app's conditions; one without the extension reaches the bundler, which reads the
// stylesheet as JavaScript and stops the dev server.
//
//   node scripts/look-imports.ts          rewrite what is stale
//   node scripts/look-imports.ts --check  fail if anything is stale
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FILED_PARTS } from "../packages/ui/src/contract.ts";

const PACKAGE = fileURLToPath(
  new URL("../packages/ui/package.json", import.meta.url),
);
const GENERATED = /^#(look|base)\//;

const OFF = {
  "@orz/source": "./src/look/off.ts",
  default: "./dist/look/off.js",
};

export function lookImports(parts: readonly string[]) {
  const imports: Record<string, unknown> = {};
  for (const part of parts) {
    imports[`#look/${part}.css`] = {
      [`orz-unstyled-${part}`]: OFF,
      "orz-unstyled": OFF,
      node: OFF,
      "@orz/source": `./src/css/${part}.css`,
      default: `./dist/css/${part}.css`,
    };
    imports[`#base/${part}.css`] = {
      node: OFF,
      "@orz/source": `./src/css/${part}.base.css`,
      default: `./dist/css/${part}.base.css`,
    };
  }
  return imports;
}

const text = readFileSync(PACKAGE, "utf8");
const manifest = JSON.parse(text);
const kept = Object.fromEntries(
  Object.entries(manifest.imports ?? {}).filter(
    ([key]) => !GENERATED.test(key),
  ),
);
manifest.imports = { ...kept, ...lookImports(FILED_PARTS) };
const next = `${JSON.stringify(manifest, null, 2)}\n`;
if (next !== text) {
  if (process.argv.includes("--check")) {
    console.error(
      "packages/ui/package.json: its imports are stale against src/contract.ts; run pnpm fmt",
    );
    process.exitCode = 1;
  } else {
    writeFileSync(PACKAGE, next);
    console.log("packages/ui/package.json: imports rewritten");
  }
}
