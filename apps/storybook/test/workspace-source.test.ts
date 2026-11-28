import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { expect, test } from "vitest";

type Manifest = {
  dependencies?: Record<string, string>;
  exports?: Record<string, string | Record<string, string>>;
};

const read = (url: URL): Manifest =>
  JSON.parse(readFileSync(url, "utf8")) as Manifest;

const app = read(new URL("../package.json", import.meta.url));

// Each entry a workspace package serves its source under, wildcards aside, and that source file.
const entries = Object.keys(app.dependencies ?? {})
  .filter((name) => name.startsWith("@orz/"))
  .flatMap((name) => {
    const root = new URL(`../node_modules/${name}/`, import.meta.url);
    return Object.entries(
      read(new URL("package.json", root)).exports ?? {},
    ).flatMap(([key, target]) =>
      typeof target === "object" &&
      target["@orz/source"] !== undefined &&
      !key.includes("*")
        ? [
            [
              `${name}${key.slice(1)}`,
              pathToFileURL(
                realpathSync(
                  fileURLToPath(new URL(target["@orz/source"], root)),
                ),
              ).href,
            ],
          ]
        : [],
    );
  });

// Resolved to `dist/`, a test fails on a fresh clone, which has none, and after a build runs on
// whatever that build left rather than on the source. The `node` environment resolves through
// Vite's `ssr` one, which reads conditions of its own.
test.each(entries)("resolves %s to its source", (specifier, source) => {
  expect(import.meta.resolve(specifier)).toBe(source);
});
