import { describe, expect, it } from "vitest";
import {
  type CompiledRule,
  compiledParts,
  pseudoArguments,
  subjectOf,
  utilityRules,
} from "./compiled-selectors.ts";

// A drag toggles a state on an element with many descendants: data-dragging, data-settling and
// data-selecting on the board's root, data-settling and data-selecting on the copy, data-open on
// a column's cards. Chromium restyles only the descendants a rule over that state can reach,
// which it reads from the rule's subject: `[data-y] .part` reaches the elements with `.part`.
// Tailwind wrote `group-data-y/board:` as `.part:is(:where(.group\/board)[data-y] *)` and `**:`
// as `:is(.x[data-y] *)`, whose subject inside `:is()` is `*`: every toggle then restyled
// everything in the board, 35-45ms a time on a board of thirty cards (UI-505). The board's look is
// read as the build compiles it and its selectors read as text: happy-dom's matches() reads no
// descendant combinator inside `:is()`, so it could not tell the two apart.

// Compiled as the file loads: `compiledParts` compiles every look in src/css/.
const COMPILED = compiledParts();

/** The board's look and base, each rule's selector one of a list. */
const RULES: CompiledRule[] = ["board.base.css", "board.css"].flatMap((file) =>
  utilityRules(COMPILED.get(file) ?? "", { layers: true }),
);

const TOGGLED = /\[data-(dragging|settling|selecting|open)\]/;

/** The board part a selector's subject is, by its class. */
const partOfSubject = (selector: string) =>
  /\.(orz-board[\w-]*)/.exec(subjectOf(selector))?.[1];

describe("Board restyle under a drag (UI-505)", () => {
  it("reads each state its drag toggles from an ancestor, on the parts it styles alone", () => {
    expect(RULES.length).toBeGreaterThan(0);
    const selectors = RULES.map((rule) => rule.selector).filter((each) =>
      TOGGLED.test(each),
    );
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
    // Each names a part of the board as its subject, never `*` or a type.
    expect(selectors.filter((each) => !partOfSubject(each))).toEqual([]);
  });

  // An inherited property a drag changes on the board or a card reaches every element in it,
  // whatever the selector: taking the cards' pointer events off and the board's text selection
  // restyled each card whole, as a drag began and as it ended. The board holds the pointer and
  // turns down `selectstart` instead. The grab cursor is the board's alone; see below. The button
  // that folds a lane, which holds no card, may take no pointer and hide.
  it("changes nothing the board's cards inherit as a drag begins and ends", () => {
    const holders = new Set([
      "orz-board",
      "orz-board-column",
      "orz-board-cards",
      "orz-board-card",
      "orz-board-card-link",
    ]);
    const inherited = RULES.filter(
      (rule) =>
        rule.selector.includes("[data-dragging]") &&
        holders.has(partOfSubject(rule.selector) ?? "") &&
        rule.declarations.some((each) =>
          /^(pointer-events|(-webkit-)?user-select|visibility)\s*:/.test(each),
        ),
    ).map((rule) => rule.selector);
    expect(inherited).toEqual([]);
    // What a drag does change of the fold key's, which the filter above leaves out.
    expect(
      RULES.filter(
        (rule) =>
          rule.selector.includes("[data-dragging]") &&
          partOfSubject(rule.selector) === "orz-board-column-fold",
      ).flatMap((rule) =>
        rule.declarations.map((each) => each.replace(/\s*:\s*/, ": ")),
      ),
    ).toEqual(["pointer-events: none", "visibility: hidden"]);
  });
});

// Chromium and Firefox show the grab cursor of the board, which holds the pointer under a drag,
// wherever the pointer goes. Inherited from it, the cursor restyled every element of the board
// outside its cards, and each card, as a drag began and as it ended: 15ms a time on a board of
// thirty cards (UI-510). Each column takes `cursor: auto` under a drag, the value it inherits
// otherwise, so its own style stays as it was and the change goes no further. WebKit shows the
// cursor of what is under the pointer: over a card, the one its link's hit area draws.
describe("Board grab cursor under a drag (UI-510)", () => {
  it("is the board's, and stops at its columns", () => {
    const cursors = RULES.filter((rule) =>
      rule.selector.includes("[data-dragging]"),
    ).flatMap((rule) =>
      rule.declarations
        .filter((each) => /^cursor\s*:/.test(each))
        .map((each) => ({
          cursor: each.replace(/^cursor\s*:\s*/, ""),
          subject: subjectOf(rule.selector),
        })),
    );
    expect(cursors).toEqual([
      { cursor: "grabbing", subject: ".orz-board[data-dragging]" },
      // Read from the board, on the column alone, as the states above.
      { cursor: "auto", subject: ".orz-board-column" },
      { cursor: "grabbing", subject: ".orz-board-card-link:after" },
    ]);
  });

  // WebKit shows what is under the pointer as it moves, and the place opens under it as the
  // cards slide away: the place, drawn only under a drag, draws the grab cursor itself.
  it("is the place's own, which no toggle restyles", () => {
    expect(
      RULES.filter(
        (rule) =>
          rule.selector === ".orz-board-placeholder" &&
          rule.declarations.some((each) =>
            /^cursor\s*:\s*grabbing$/.test(each),
          ),
      ),
    ).toHaveLength(1);
  });
});
