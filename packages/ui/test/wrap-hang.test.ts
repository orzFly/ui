import { describe, expect, it } from "vitest";
import { hangLength, leadingIndent } from "../src/lib/wrap-hang.ts";

const TAB = "var(--diffs-tab-size, 2) * 1ch";

describe("leadingIndent", () => {
  it("is null for a line that starts with its text", () => {
    expect(leadingIndent("export {}", TAB)).toBeNull();
    expect(leadingIndent("", TAB)).toBeNull();
  });

  it("counts spaces as columns and tabs at the caller's tab stop", () => {
    expect(leadingIndent("    x", TAB)).toBe("calc(4ch)");
    expect(leadingIndent("\t\tx", TAB)).toBe(
      "calc(2 * var(--diffs-tab-size, 2) * 1ch)",
    );
    expect(leadingIndent("\t  x", TAB)).toBe(
      "calc(1 * var(--diffs-tab-size, 2) * 1ch + 2ch)",
    );
    expect(leadingIndent("\tx", "4ch")).toBe("calc(1 * 4ch)");
  });

  it("runs a tab after spaces on to the next tab stop", () => {
    expect(leadingIndent("  \tx", TAB)).toBe(
      "calc(round(up, 2ch + 0.5ch, var(--diffs-tab-size, 2) * 1ch))",
    );
  });
});

describe("hangLength", () => {
  it("hangs 2ch past the indentation, up to the caller's cap", () => {
    expect(hangLength("calc(4ch)", "50%")).toBe(
      "min(calc(calc(4ch) + 2ch), 50%)",
    );
    expect(hangLength("var(--orz-wrap-indent, 0ch)", "120px")).toBe(
      "min(calc(var(--orz-wrap-indent, 0ch) + 2ch), 120px)",
    );
  });
});
