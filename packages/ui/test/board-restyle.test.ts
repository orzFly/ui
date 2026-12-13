import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  classesIn,
  compiledCss,
  pseudoArguments,
  subjectOf,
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
  // turns down `selectstart` instead. The grab cursor is the board's alone; see below.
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

// Chromium and Firefox show the grab cursor of the board, which holds the pointer under a drag,
// wherever the pointer goes. Inherited from it, the cursor restyled every element of the board
// outside its cards, and each card, as a drag began and as it ended: 15ms a time on a board of
// thirty cards (UI-510). Each column takes `cursor: auto` under a drag, the value it inherits
// otherwise, so its own style stays as it was and the change goes no further.
describe("Board grab cursor under a drag (UI-510)", () => {
  /** The cursor each of `classes`' rules over `[data-dragging]` sets, and on what. */
  async function cursors(classes: string[]) {
    return utilityRules(await compiledCss(classes))
      .filter((rule) => rule.selector.includes("[data-dragging]"))
      .flatMap((rule) =>
        rule.declarations
          .filter((each) => /^cursor\s*:/.test(each))
          .map((each) => ({
            cursor: each.replace(/^cursor\s*:\s*/, ""),
            subject: subjectOf(rule.selector),
          })),
      );
  }

  it("is the board's, and stops at its columns", async () => {
    const board = await cursors(classesWith("group/board flex"));
    expect(board.map((each) => each.cursor)).toEqual(["grabbing"]);
    const columns = await cursors(classesWith("group/board-column flex"));
    expect(columns.map((each) => each.cursor)).toEqual(["auto"]);
    // Read from the board, on the column alone, as the states above.
    for (const { subject } of columns)
      expect(subject).not.toContain("[data-dragging]");
  });

  // WebKit shows what is under the pointer as it moves, and the place opens under it as the
  // cards slide away: the place, drawn only under a drag, draws the grab cursor itself.
  it("is the place's own, which no toggle restyles", () => {
    expect(classesWith("border-input/60 border-dashed")).toContain(
      "cursor-grabbing",
    );
  });
});
