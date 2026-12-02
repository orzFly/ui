import { sep } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { tailwindSources } from "../../../scripts/tailwind-sources.ts";

const APP = fileURLToPath(new URL("..", import.meta.url));
const STYLESHEET = fileURLToPath(new URL("../src/styles.css", import.meta.url));

test("Tailwind reads the site's sources and nothing in node_modules", async () => {
  const { root, files } = await tailwindSources(APP, STYLESHEET);
  // Its own search skips only what git ignores: in a copy of the tree that is not a checkout it
  // read all of node_modules, and the build passed 13 GB.
  expect(root).toBe("none");
  expect(
    files.filter((file) => file.split(sep).includes("node_modules")),
  ).toEqual([]);
  expect(files.some((file) => file.startsWith(`${APP}src${sep}`))).toBe(true);
});
