// @vitest-environment node
// What stands in for a diff until pierre has drawn it is as tall as the drawn one, row for row, so
// nothing under it moves and a reader halfway down keeps their place (UI-601). Measured in a real
// Chromium, as happy-dom lays nothing out.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromium } from "../../../scripts/chromium.ts";
import { type Opened, openPage } from "./diff-height/open.ts";
import type { Case, Row, Seen } from "./diff-height/page.tsx";

const chromium = findChromium();

/** Less than a browser moves an edge by when it rounds it to a pixel. */
const NEAR = 0.6;

/** The rows pierre drew where nothing with their text stood before. */
function moved({ first, last }: Seen): Row[] {
  const stood = new Map<string, Row[]>();
  for (const row of first) {
    const alike = stood.get(row[2]);
    if (alike) alike.push(row);
    else stood.set(row[2], [row]);
  }
  return last.filter(
    ([top, left, text]) =>
      !stood
        .get(text)
        ?.some(
          (row) =>
            Math.abs(row[0] - top) < NEAR && Math.abs(row[1] - left) < NEAR,
        ),
  );
}

it.runIf(process.env.CI)("has a Chromium to measure in on CI", () => {
  expect(chromium).not.toBeNull();
});

describe.skipIf(chromium === null)("a diff, as its colours arrive", () => {
  let page: Opened;
  // Vite builds the page, with pierre and shiki in it.
  beforeAll(async () => {
    page = await openPage(chromium as string);
  }, 120_000);
  afterAll(() => page?.close());

  it.each([
    ["a phone's width", 360, false],
    ["a desktop's", 900, false],
    ["a phone's, in dark", 360, true],
  ])(
    "holds its height and every row its place, at %s",
    async (_, width, dark) => {
      const seen = await page.see(width, dark);
      for (const name of Object.keys(seen) as Case[]) {
        const { stoodIn, heights, last } = seen[name];
        expect(heights, name).toEqual([heights[0]]);
        // Else this would measure pierre's rows against themselves.
        expect(stoodIn, name).toBe(true);
        expect(last.length, name).toBeGreaterThan(0);
        expect(moved(seen[name]), name).toEqual([]);
      }
    },
    120_000,
  );
});
