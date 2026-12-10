// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readJsonColours } from "../scripts/gen-json-colours.ts";
import { JSON_COLOURS, JSON_SCOPES } from "../src/lib/json-colour-table.ts";

describe("the JSON colour table", () => {
  it("holds what pierre draws today", async () => {
    expect(
      await readJsonColours(),
      "stale: run `node scripts/gen-json-colours.ts` in packages/ui-codemirror",
    ).toEqual({ colours: JSON_COLOURS, scopes: JSON_SCOPES });
  }, 60_000);
});
