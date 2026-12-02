// The demo pictures the repository keeps in public/demos/, which /demos/ shows wherever a build
// finds no Chromium to take them afresh (scripts/wall.ts).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { describe, expect, it } from "vitest";
import {
  demoPages,
  PUBLIC_DEMOS,
  pictureProblems,
  readDesc,
  wallShots,
} from "../scripts/wall.ts";

const shots = wallShots(demoPages());

describe("the demo pictures", () => {
  it("are exactly the ones the demos' looks call for", () => {
    expect(readdirSync(PUBLIC_DEMOS).sort()).toEqual(
      shots.map(({ file }) => file).sort(),
    );
  });

  it.each(shots)(
    "$file stands on its own and wears its demo's look",
    (shot) => {
      const svg = readFileSync(join(PUBLIC_DEMOS, shot.file), "utf8");
      expect(pictureProblems(svg, shot.size)).toEqual([]);
      const parsed = new new Window().DOMParser().parseFromString(
        svg,
        "image/svg+xml",
      );
      expect(parsed.querySelector("parsererror")).toBeNull();
      expect(parsed.documentElement.getAttribute("width")).toBe(
        String(shot.size[0]),
      );
      expect(
        readDesc(svg)?.look,
        `${shot.file} wears another look than its page names: run pnpm --filter @orz/docs wall ${shot.demo}`,
      ).toEqual(shot.look);
    },
  );
});
