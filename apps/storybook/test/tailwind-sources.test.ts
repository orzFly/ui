import { sep } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { tailwindSources } from "../../../scripts/tailwind-sources.ts";

const APP = fileURLToPath(new URL("..", import.meta.url));
const STYLESHEET = fileURLToPath(
  new URL("../.storybook/preview.css", import.meta.url),
);

test("Tailwind reads the stories' sources and nothing in node_modules", async () => {
  const { root, files } = await tailwindSources(APP, STYLESHEET);
  // Its own search skips only what git ignores: in a copy of the tree that is not a checkout it
  // reads all of node_modules.
  expect(root).toBe("none");
  expect(
    files.filter((file) => file.split(sep).includes("node_modules")),
  ).toEqual([]);
  // The toolbar island and the docs renderer draw with classes of their own.
  for (const dir of [".storybook", "src"]) {
    expect(
      files.some((file) => file.startsWith(`${APP}${dir}${sep}`)),
      dir,
    ).toBe(true);
  }
});
