import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MatchedText, matchText } from "../src/components/matched-text.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";

describe("matchText", () => {
  it("folds case and diacritics, and maps the range back", () => {
    expect(matchText("Frappé Latte", "FRAPPE")).toEqual({ start: 0, end: 6 });
    expect(matchText("Café", "fe")).toEqual({ start: 2, end: 4 });
    // A decomposed é: the mark stays inside the range.
    expect(matchText("Café!", "e")).toEqual({ start: 3, end: 5 });
    expect(matchText("Apple", "x")).toBeNull();
    expect(matchText("Apple", "")).toEqual({ start: 0, end: 0 });
    // Σ at a word's end lowers to ς, a lone one to σ.
    expect(matchText("ΟΔΟΣ", "ΟΔΟΣ")).toEqual({ start: 0, end: 4 });
    expect(matchText("ΟΔΟΣ", "ος")).toEqual({ start: 2, end: 4 });
  });

  it("is what MatchedText marks", () => {
    const { container } = render(<MatchedText text="Frappé" query="ppe" />);
    expect(container.querySelector("mark")?.textContent).toBe("ppé");
    expect(container.textContent).toBe("Frappé");
  });
});

describe("MatchedText", () => {
  it("marks a match in bold and underlined, in the words' own colour", () => {
    render(<MatchedText text="Pineapple" query="apple" />);
    const mark = document.querySelector("mark") as Element;
    expect(readPart(mark, "matched-text-mark")).toEqual({});
    expect(mark.textContent).toBe("apple");
    expect(partCascaded(mark, "font-weight")).toBe("600");
    expect(partCascaded(mark, "text-decoration-line")).toBe("underline");
    expect(partCascaded(mark, "color")).toBe("inherit");
    // Its line too, so a match on a coloured key reverses with the key's words.
    expect(partCascaded(mark, "text-decoration-color")).toBe(
      drawn(
        "matched-text-mark",
        "decoration-current/65",
        "text-decoration-color",
      ),
    );
    expect(partCascaded(mark, "background-color")).toBe(
      drawn("matched-text-mark", "bg-transparent", "background-color"),
    );
  });

  it("is one element with nothing marked when nothing matches", () => {
    const { container } = render(<MatchedText text="Pineapple" query="fig" />);
    expect(container.children).toHaveLength(1);
    expect(container.firstElementChild?.outerHTML).toBe(
      '<span class="orz-matched-text">Pineapple</span>',
    );
  });
});
