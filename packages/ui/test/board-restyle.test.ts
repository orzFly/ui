import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  classesIn,
  compiledCss,
  pseudoArguments,
  utilityRules,
} from "./compiled-selectors.ts";

// A drag toggles a state on an element with many descendants: data-dragging, data-settling and
// data-selecting on the board's root, data-settling and data-selecting on the copy, data-open on
// a column's cards. Chromium restyles only the descendants a rule over that state can reach,
// which it reads from the rule's subject: `[data-y] .part` reaches the elements with `.part`.
// Tailwind writes `group-data-y/board:` as `.part:is(:where(.group\/board)[data-y] *)` and
// `**:` as `:is(.x[data-y] *)`, whose subject inside `:is()` is `*`: every toggle then restyled
// everything in the board, 35-45ms a time on a board of thirty cards (UI-505). The classes are
// compiled as an app compiles them and their selectors read as text: happy-dom's matches() reads
// no descendant combinator inside `:is()`, so it could not tell the two apart.

const SOURCE = readFileSync(
  join(import.meta.dirname, "..", "src/components/board.tsx"),
  "utf8",
);

const TOGGLED = /\[data-(dragging|settling|selecting|open)\]/;

/** The classes of the one string in the source that holds `marker`. */
function classesWith(marker: string): string[] {
  const strings = [...SOURCE.matchAll(/"([^"\n]*)"/g)]
    .map((m) => m[1] ?? "")
    .filter((each) => each.includes(marker));
  expect(strings, marker).toHaveLength(1);
  return (strings[0] ?? "").split(/\s+/).filter(Boolean);
}

describe("Board restyle under a drag (UI-505)", () => {
  it("reads each state its drag toggles from an ancestor, on the parts it styles alone", async () => {
    const selectors = utilityRules(await compiledCss(classesIn(SOURCE)))
      .map((rule) => rule.selector)
      .filter((each) => TOGGLED.test(each));
    // The board's own states, the copy's and a column's cards'.
    for (const state of ["dragging", "settling", "selecting", "open"])
      expect(selectors.some((each) => each.includes(`[data-${state}]`))).toBe(
        true,
      );
    const reachEverything = selectors.filter((each) =>
      pseudoArguments(each).some(
        (inside) => TOGGLED.test(inside) && /(^|\s)\*$/.test(inside.trim()),
      ),
    );
    expect(reachEverything).toEqual([]);
  });

  // An inherited property a drag changes on the board or a card reaches every element in it,
  // whatever the selector: taking the cards' pointer events off and the board's text selection
  // restyled each card whole, as a drag began and as it ended. The board holds the pointer and
  // turns down `selectstart` instead. The grab cursor, set on the board alone, is cheap to inherit.
  it("changes nothing the board's cards inherit as a drag begins and ends", async () => {
    const classes = [
      ...classesWith("group/board flex"),
      ...classesWith("group/board-card relative"),
      ...classesWith("font-medium text-foreground"),
    ];
    const inherited = utilityRules(await compiledCss(classes))
      .filter(
        (rule) =>
          rule.selector.includes("[data-dragging]") &&
          rule.declarations.some((each) =>
            /^(pointer-events|(-webkit-)?user-select|visibility)\s*:/.test(
              each,
            ),
          ),
      )
      .map((rule) => rule.selector);
    expect(inherited).toEqual([]);
  });
});
