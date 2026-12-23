// @vitest-environment node
import { join } from "node:path";
import { expect, it } from "vitest";
import { slotReadsIn } from "../../../packages/ui/test/no-utilities.ts";

// The site's build writes no `data-slot`, so what looks for one works in `dev` and finds nothing
// once deployed: a part is found by its class, `sel("orz-empty-state")` of @orz/ui/names.

it("the site's source and scripts find no element by its data-slot", () => {
  expect(
    slotReadsIn(join(import.meta.dirname, ".."), ["src", "scripts"]),
  ).toEqual([]);
});
