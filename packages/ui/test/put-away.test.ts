import { describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { rulesOf } from "./cascade.ts";
import { compiledLooks } from "./compile-looks.ts";

// What a component puts away, by its room, its state, the pointer or the paper, it holds out of the
// flow and out of sight (`position: absolute; visibility: hidden`, `putAway` in part-css.ts), as
// the overflow machinery holds what is in a ⋯ menu. A `display: none` of orz's loses to any
// `display` a skin writes on the part or on the part it is attached to: a skin that gives every
// Button `display: inline-flex` brought back the keys a player's bar had folded (UI-573).

/** What still goes by `display`, each with why no skin brings it back. */
const UNDISPLAYED: Record<string, string> = {
  ".orz-asciinema-player .ap-player .ap-overlay-start":
    "the player's own DOM, no part of a contract",
  ".orz-asciinema-player-font": "a probe for a font, which no skin draws",
  ".orz-avatar--size-sm .orz-avatar-badge > svg":
    "an app's icon, too large for a small avatar's badge: a size, not a state",
  ".orz-board-card[data-dragging]":
    "a visibility would restyle all a card holds as a drag begins (board-restyle.test.ts)",
  ".orz-viewer-status:empty": "it holds nothing",
  ".orz-filter-menu-sheet-menu[hidden]":
    "it has no box of its own for a skin to draw (`display: contents`)",
  ":where(.orz-markdown) summary::-webkit-details-marker":
    "the browser's marker, which the disclosure draws its own for",
  ".orz-markdown-frontmatter th:empty": "a cell that holds nothing",
};

const sheets = compiledLooks(CONTRACTS.map((each) => each.package));

describe("A part put away", () => {
  it("is never undisplayed, which a skin's own display would undo", () => {
    const found = new Set<string>();
    for (const [{ file }, css] of sheets)
      for (const rule of rulesOf(css)) {
        if (rule.declarations.display !== "none") continue;
        // The browser's own, which no skin can display: the clear button in a search field, and the
        // scroll bar of a list that has none.
        if (/::-webkit-(?:search-cancel-button|scrollbar)$/.test(rule.selector))
          continue;
        found.add(rule.selector);
        expect(Object.keys(UNDISPLAYED), `${file}: ${rule.selector}`).toContain(
          rule.selector,
        );
      }
    expect([...found].sort()).toEqual(Object.keys(UNDISPLAYED).sort());
  });
});
