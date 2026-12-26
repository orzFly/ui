import { describe, expect, it } from "vitest";

import type { AnsiStyle } from "../../src/parse/types.ts";
import { createStyleCache, styleToCss } from "../../src/view/run-style.ts";

const FG = "var(--orz-log-ink)";
const BG = "var(--orz-log-ground)";

describe("styleToCss", () => {
  it("leaves the empty style to inherit the block's defaults", () => {
    expect(styleToCss({}, false)).toEqual({});
  });

  it("maps palette 0–15 to the theme's ANSI variables", () => {
    expect(styleToCss({ fg: { kind: "palette", index: 1 } }, false)).toEqual({
      "--orz-ansi-run-fg": "var(--orz-ansi-red)",
    });
    expect(styleToCss({ bg: { kind: "palette", index: 8 } }, false)).toEqual({
      "--orz-ansi-run-bg": "var(--orz-ansi-bright-black)",
    });
    expect(
      styleToCss({ fg: { kind: "palette", index: 15 } }, false)[
        "--orz-ansi-run-fg"
      ],
    ).toBe("var(--orz-ansi-bright-white)");
  });

  it("maps palette 16–255 to xterm's cube and greys", () => {
    expect(
      styleToCss({ fg: { kind: "palette", index: 16 } }, false)[
        "--orz-ansi-run-fg"
      ],
    ).toBe("rgb(0 0 0)");
    expect(
      styleToCss({ fg: { kind: "palette", index: 196 } }, false)[
        "--orz-ansi-run-fg"
      ],
    ).toBe("rgb(255 0 0)");
    expect(
      styleToCss({ fg: { kind: "palette", index: 67 } }, false)[
        "--orz-ansi-run-fg"
      ],
    ).toBe("rgb(95 135 175)");
    expect(
      styleToCss({ fg: { kind: "palette", index: 232 } }, false)[
        "--orz-ansi-run-fg"
      ],
    ).toBe("rgb(8 8 8)");
    expect(
      styleToCss({ fg: { kind: "palette", index: 255 } }, false)[
        "--orz-ansi-run-fg"
      ],
    ).toBe("rgb(238 238 238)");
  });

  it("uses RGB as is", () => {
    expect(
      styleToCss({ bg: { kind: "rgb", r: 1, g: 2, b: 3 } }, false),
    ).toEqual({
      "--orz-ansi-run-bg": "rgb(1 2 3)",
    });
  });

  it("maps bold and italic", () => {
    expect(styleToCss({ bold: true, italic: true }, false)).toEqual({
      fontWeight: 700,
      fontStyle: "italic",
    });
  });

  describe("boldIsBright", () => {
    const bold = (fg: AnsiStyle["fg"]) =>
      styleToCss({ bold: true, fg }, true)["--orz-ansi-run-fg"];

    it("brightens palette 0–7", () => {
      expect(bold({ kind: "palette", index: 1 })).toBe(
        "var(--orz-ansi-bright-red)",
      );
      expect(bold({ kind: "palette", index: 0 })).toBe(
        "var(--orz-ansi-bright-black)",
      );
      expect(bold({ kind: "palette", index: 7 })).toBe(
        "var(--orz-ansi-bright-white)",
      );
    });

    it("leaves bright, 256-colour and RGB foregrounds alone", () => {
      expect(bold({ kind: "palette", index: 9 })).toBe(
        "var(--orz-ansi-bright-red)",
      );
      expect(bold({ kind: "palette", index: 16 })).toBe("rgb(0 0 0)");
      expect(bold({ kind: "rgb", r: 10, g: 20, b: 30 })).toBe("rgb(10 20 30)");
    });

    it("needs bold, and is off unless asked for", () => {
      expect(
        styleToCss({ fg: { kind: "palette", index: 1 } }, true)[
          "--orz-ansi-run-fg"
        ],
      ).toBe("var(--orz-ansi-red)");
      expect(
        styleToCss({ bold: true, fg: { kind: "palette", index: 1 } }, false)[
          "--orz-ansi-run-fg"
        ],
      ).toBe("var(--orz-ansi-red)");
    });

    it("leaves the background alone", () => {
      expect(
        styleToCss({ bold: true, bg: { kind: "palette", index: 1 } }, true)[
          "--orz-ansi-run-bg"
        ],
      ).toBe("var(--orz-ansi-red)");
    });

    it("brightens the foreground before inverse swaps it", () => {
      expect(
        styleToCss(
          { bold: true, inverse: true, fg: { kind: "palette", index: 2 } },
          true,
        ),
      ).toMatchObject({
        "--orz-ansi-run-fg": BG,
        "--orz-ansi-run-bg": "var(--orz-ansi-bright-green)",
      });
    });
  });

  describe("inverse", () => {
    const red = { kind: "palette", index: 1 } as const;
    const blue = { kind: "palette", index: 4 } as const;

    it("swaps both colours", () => {
      expect(styleToCss({ inverse: true, fg: red, bg: blue }, false)).toEqual({
        "--orz-ansi-run-fg": "var(--orz-ansi-blue)",
        "--orz-ansi-run-bg": "var(--orz-ansi-red)",
      });
    });

    it("fills in the default background for an unset background", () => {
      expect(styleToCss({ inverse: true, fg: red }, false)).toEqual({
        "--orz-ansi-run-fg": BG,
        "--orz-ansi-run-bg": "var(--orz-ansi-red)",
      });
    });

    it("fills in the default foreground for an unset foreground", () => {
      expect(styleToCss({ inverse: true, bg: blue }, false)).toEqual({
        "--orz-ansi-run-fg": "var(--orz-ansi-blue)",
        "--orz-ansi-run-bg": FG,
      });
    });

    it("swaps the two defaults when both are unset", () => {
      expect(styleToCss({ inverse: true }, false)).toEqual({
        "--orz-ansi-run-fg": BG,
        "--orz-ansi-run-bg": FG,
      });
    });
  });

  describe("a black or a white on a ground of the run's own", () => {
    const slot = (index: number) => ({ kind: "palette", index }) as const;
    const bw = (style: AnsiStyle) =>
      styleToCss(style, false)["--orz-ansi-run-bw"];

    it("is marked, for the look to pick the one that reads", () => {
      for (const index of [0, 7, 8, 15])
        expect(bw({ fg: slot(index), bg: slot(1) })).toBe("100%");
      expect(bw({ fg: slot(15), bg: { kind: "rgb", r: 1, g: 2, b: 3 } })).toBe(
        "100%",
      );
    });

    it("is told apart after inverse swaps the two", () => {
      expect(bw({ inverse: true, fg: slot(1), bg: slot(15) })).toBe("100%");
      expect(bw({ inverse: true, fg: slot(15), bg: slot(1) })).toBeUndefined();
    });

    it("leaves a colour, text alone, dim text and text in its ground's colour", () => {
      expect(bw({ fg: slot(3), bg: slot(4) })).toBeUndefined();
      expect(bw({ fg: slot(15) })).toBeUndefined();
      expect(bw({ dim: true, fg: slot(15), bg: slot(1) })).toBeUndefined();
      expect(bw({ hidden: true, fg: slot(15), bg: slot(1) })).toBeUndefined();
      expect(bw({ fg: slot(0), bg: slot(0) })).toBeUndefined();
    });
  });

  describe("dim", () => {
    it("mixes the default foreground toward the background", () => {
      expect(styleToCss({ dim: true }, false)).toEqual({
        "--orz-ansi-run-fg": `color-mix(in oklab, ${FG} 60%, ${BG})`,
      });
    });

    it("mixes a set foreground and leaves the background undimmed", () => {
      expect(
        styleToCss(
          {
            dim: true,
            fg: { kind: "palette", index: 1 },
            bg: { kind: "palette", index: 4 },
          },
          false,
        ),
      ).toEqual({
        "--orz-ansi-run-fg": `color-mix(in oklab, var(--orz-ansi-red) 60%, ${BG})`,
        "--orz-ansi-run-bg": "var(--orz-ansi-blue)",
      });
    });

    it("mixes the foreground inverse produced", () => {
      expect(
        styleToCss(
          { dim: true, inverse: true, bg: { kind: "palette", index: 4 } },
          false,
        )["--orz-ansi-run-fg"],
      ).toBe(`color-mix(in oklab, var(--orz-ansi-blue) 60%, ${BG})`);
    });
  });

  describe("hidden", () => {
    it("makes the text transparent", () => {
      expect(
        styleToCss({ hidden: true, fg: { kind: "palette", index: 1 } }, false),
      ).toEqual({
        "--orz-ansi-run-fg": "transparent",
      });
    });

    it("wins over dim and keeps inverse's background", () => {
      expect(
        styleToCss({ hidden: true, dim: true, inverse: true }, false),
      ).toEqual({
        "--orz-ansi-run-fg": "transparent",
        "--orz-ansi-run-bg": FG,
      });
    });
  });

  describe("decorations", () => {
    it.each([
      ["single", "solid"],
      ["double", "double"],
      ["curly", "wavy"],
      ["dotted", "dotted"],
      ["dashed", "dashed"],
    ] as const)("maps a %s underline to %s", (underline, cssStyle) => {
      expect(styleToCss({ underline }, false)).toEqual({
        textDecorationLine: "underline",
        textDecorationStyle: cssStyle,
      });
    });

    it("colours the underline", () => {
      expect(
        styleToCss(
          {
            underline: "single",
            underlineColor: { kind: "rgb", r: 1, g: 2, b: 3 },
          },
          false,
        ),
      ).toMatchObject({ textDecorationColor: "rgb(1 2 3)" });
    });

    it("ignores an underline colour without an underline", () => {
      expect(
        styleToCss({ underlineColor: { kind: "palette", index: 1 } }, false),
      ).toEqual({});
    });

    it("maps strike and overline", () => {
      expect(styleToCss({ strike: true }, false)).toEqual({
        textDecorationLine: "line-through",
      });
      expect(styleToCss({ overline: true }, false)).toEqual({
        textDecorationLine: "overline",
      });
    });

    it("combines every line into one value", () => {
      expect(
        styleToCss({ underline: "curly", strike: true, overline: true }, false),
      ).toMatchObject({
        textDecorationLine: "underline line-through overline",
      });
    });
  });

  describe("links", () => {
    it("get a dotted underline", () => {
      expect(styleToCss({ href: "https://example.com/" }, false)).toEqual({
        textDecorationLine: "underline",
        textDecorationStyle: "dotted",
      });
    });

    it("keep the run's own underline", () => {
      expect(
        styleToCss(
          { href: "https://example.com/", underline: "double" },
          false,
        ),
      ).toEqual({
        textDecorationLine: "underline",
        textDecorationStyle: "double",
      });
    });

    it("combine the dotted underline with strike", () => {
      expect(
        styleToCss({ href: "https://example.com/", strike: true }, false),
      ).toEqual({
        textDecorationLine: "underline line-through",
        textDecorationStyle: "dotted",
      });
    });
  });

  it("ignores blink", () => {
    expect(styleToCss({ blink: true }, false)).toEqual({});
  });
});

describe("createStyleCache", () => {
  it("returns the same object per style id and boldIsBright", () => {
    const styles: AnsiStyle[] = [
      {},
      { bold: true, fg: { kind: "palette", index: 1 } },
    ];
    const css = createStyleCache(styles);
    expect(css(1, false)).toBe(css(1, false));
    expect(css(1, true)).toBe(css(1, true));
    expect(css(1, false)["--orz-ansi-run-fg"]).toBe("var(--orz-ansi-red)");
    expect(css(1, true)["--orz-ansi-run-fg"]).toBe(
      "var(--orz-ansi-bright-red)",
    );
    expect(css(0, false)).toEqual({});
  });

  it("sees styles interned after it was made", () => {
    const styles: AnsiStyle[] = [{}];
    const css = createStyleCache(styles);
    styles.push({ italic: true });
    expect(css(1, false)).toEqual({ fontStyle: "italic" });
  });

  it("does not pin an id requested before its style is interned", () => {
    const styles: AnsiStyle[] = [{}];
    const css = createStyleCache(styles);
    expect(css(1, false)).toEqual({});
    styles.push({ bold: true });
    expect(css(1, false)).toEqual({ fontWeight: 700 });
  });

  it("keeps cached entries for each boldIsBright apart", () => {
    const styles: AnsiStyle[] = [
      {},
      { bold: true, fg: { kind: "palette", index: 3 } },
    ];
    const css = createStyleCache(styles);
    expect(css(1, true)).not.toBe(css(1, false));
    expect(css(0, true)).not.toBe(css(1, false));
  });
});
