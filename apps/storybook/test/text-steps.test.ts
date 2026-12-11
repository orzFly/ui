import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { sourceCount, textSteps } from "../../../scripts/text-steps.ts";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
// The stories, the toolbar island and docs renderer, and the fixtures, whose theme sample the
// theme stories show.
const DIRS = ["../src", "../.storybook", "../../fixtures/src"].map((dir) =>
  fileURLToPath(new URL(dir, import.meta.url)),
);

// A story's own words, a note under it or a readout beside it, take the UI scale, which every
// style redraws, never a size of Tailwind's own.
test("the stories set text in the type scales only", () => {
  expect(sourceCount(DIRS)).toBeGreaterThan(100);
  expect(textSteps(ROOT, DIRS)).toEqual([]);
});
