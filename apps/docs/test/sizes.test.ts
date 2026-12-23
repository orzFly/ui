import { describe, expect, it } from "vitest";
import { partClasses, styleTokens } from "../scripts/data.ts";
import {
  button,
  classes,
  coarse,
  css,
  entrance,
  font,
  gap,
  hit,
  icon,
  leastWidth,
  minWidth,
  ms,
  px,
  slide,
  touch,
  touchSpacing,
  zoom,
} from "../src/sizes.ts";

describe("sizes", () => {
  it("reads a height from h-*, size-*, or the line and its padding", () => {
    expect(px("h-8 touch:h-field-touch")).toBe(32);
    expect(px("size-4")).toBe(16);
    expect(px("py-1.5 text-sm")).toBe(32);
    expect(px("border py-1 text-xs")).toBe(26);
    expect(px("h-[18px]")).toBe(18);
  });

  it("refuses a height it cannot read in pixels, rather than the line's in its place", () => {
    expect(() =>
      px("min-h-[var(--orz-modal-page-min-height,100dvh)]"),
    ).toThrow();
    expect(() => px("h-[75%] py-1 text-sm")).toThrow();
    expect(() => font("text-sm h-(--menu-height)")).toThrow();
    // A width it cannot read stays out of a height.
    expect(px("w-[var(--orz-dropdown-menu-width)] py-1.5 text-sm")).toBe(32);
    // Nor does one under a variant that does not apply.
    expect(px("md:touch:min-h-[var(--x)] h-8")).toBe(32);
  });

  it("applies touch: and data-[size=…]: only where they match", () => {
    const trigger =
      "data-[size=default]:h-7 touch:data-[size=default]:h-field-touch data-[size=sm]:h-6";
    expect(px(trigger)).toBe(28);
    expect(px(trigger, { size: "sm" })).toBe(24);
    expect(touch(trigger)).toBe(32);
    expect(touch(trigger, { size: "sm" })).toBe("unchanged");
    expect(px("hover:h-12 h-8")).toBe(32);
  });

  it("reads the touch tokens, those theme.css works out from others included", () => {
    expect(touchSpacing).toBe(36);
    expect(px("min-h-row touch:min-h-touch", coarse)).toBe(36);
    // max(control, 2rem): the 28px control is shorter.
    expect(px("h-control touch:h-field-touch", coarse)).toBe(32);
    expect(px("touch:h-hit-xs", coarse)).toBe((36 - 22) / 2);
    expect(px("touch:h-hit-field", coarse)).toBe((36 - 32) / 2);
    expect(px(button("icon-xs"), coarse)).toBe(32);
    expect(px(button("xs"), coarse)).toBe(32);
    expect(leastWidth(button("xs"), coarse)).toBe(36);
    expect(() => leastWidth(button("xs"))).toThrow();
  });

  it("grows a hit area to the touch spacing on a coarse pointer only", () => {
    expect(hit("size-4 touch:hit-area")).toBe(touchSpacing);
    expect(hit("size-4")).toBe(16);
    expect(hit("h-12 touch:hit-area")).toBe(48);
    expect(hit("text-ui touch:hit-area-inline")).toBe(touchSpacing);
  });

  it("reads the size a part gives an icon that sets none, the last one given", () => {
    expect(
      icon(
        "[&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
      ),
    ).toBe(14);
    expect(icon(button())).toBe(16);
    expect(() => icon("size-4 [&_svg]:size-3")).toThrow();
  });

  it("reads font size, gap, duration and a breakpoint", () => {
    expect(font("text-base md:text-sm")).toBe(14);
    expect(
      font("text-base md:text-sm touch:text-base", { pointer: "coarse" }),
    ).toBe(16);
    expect(
      gap("grid gap-3 touch:gap-[calc(var(--orz-spacing-touch)-1rem)]", coarse),
    ).toBe(20);
    expect(
      gap(
        "grid gap-3 touch:gap-y-[calc(var(--orz-spacing-touch)-1rem)]",
        coarse,
      ),
    ).toBe(20);
    expect(
      gap("grid gap-3 touch:gap-y-[calc(var(--orz-spacing-touch)-1rem)]"),
    ).toBe(12);
    expect(ms("animate-in duration-200")).toBe(200);
    expect(ms("data-open:animate-in fade-in-0")).toBe(
      css.animateDefault * 1000,
    );
    expect(() => ms("flex")).toThrow();
    expect(minWidth("(min-width: 768px)")).toBe(768);
  });

  it("reads how a part comes in, a token's scale and distance included", () => {
    expect(zoom("data-open:fade-in-0 data-open:zoom-in-95")).toBe(0.95);
    expect(zoom("data-open:fade-in-0")).toBe(1);
    expect(
      slide(
        "data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2",
      ),
    ).toBe(8);
    expect(slide("data-open:fade-in-0")).toBe(0);
    expect(() => slide("slide-in-from-top-2 slide-in-from-bottom-3")).toThrow();
    expect(() => slide("slide-in-from-top")).toThrow();
    const tokens = styleTokens();
    expect(tokens.zoom.overlay).toBeTypeOf("number");
    expect(tokens.translate.overlay).toBeTypeOf("number");
    expect(tokens.translate.sheet).toBeTypeOf("number");
    expect(zoom(classes.dialogContent)).toBe(tokens.zoom.overlay);
    expect(slide(classes.popoverContent)).toBe(tokens.translate.overlay);
    expect(slide(classes.sheetContent)).toBe(tokens.translate.sheet);
  });

  it("words how parts come in, as the Motion page's table does", () => {
    expect(
      entrance(
        "data-open:fade-in-0 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2",
        "out of its trigger",
      ),
    ).toBe("Fades in, zooms from 95% and slides 8px out of its trigger");
    expect(
      entrance(
        "data-open:fade-in-0 data-[side=left]:data-open:slide-in-from-left-3",
        "in from its edge",
      ),
    ).toBe("Fades in and slides 12px in from its edge");
    expect(entrance("data-open:fade-in-0 data-open:zoom-in-95")).toBe(
      "Fades in and zooms from 95%",
    );
    expect(entrance("data-open:fade-in-0 data-closed:zoom-out-95")).toBe(
      "Fades in where it stands",
    );
    expect(() => entrance("data-open:fade-in-0 slide-in-from-top-2")).toThrow();
    expect(() => entrance("data-open:zoom-in-95")).toThrow();
    expect(() => entrance(["fade-in zoom-in-95", "fade-in"])).toThrow();
  });

  it("finds every part's classes in @orz/ui's source", () => {
    for (const [part, text] of Object.entries(classes)) {
      expect(text, part).toMatch(/\S+ \S+/);
    }
  });

  it("reads an overlay as it floats, not as a phone's sheet", () => {
    const tokens = styleTokens();
    for (const part of [
      "dropdownMenuContent",
      "popoverContent",
      "selectContent",
      "hoverCardContent",
      "tooltipContent",
    ] as const) {
      const text = classes[part];
      expect(ms(text), part).toBe(tokens.duration.overlay);
      expect(zoom(text), part).toBe(tokens.zoom.overlay);
      expect(text, part).toMatch(/(?:^|[\s:])fade-in-0(?:\s|$)/);
      // The sheet's look (`menu-sheet`, `slide-in-from-bottom-sheet`) is its other form's.
      expect(text, part).not.toMatch(/-sheet(?:\s|$)/);
    }
  });

  it("reads a sheet's every side, a row's least height and a trigger's each size", () => {
    for (const side of ["top", "right", "bottom", "left"])
      expect(classes.sheetContent).toMatch(
        new RegExp(`(?:^|[\\s:])slide-in-from-${side}-sheet(?:\\s|$)`),
      );
    for (const part of [
      "dropdownMenuItem",
      "selectItem",
      "filterOption",
    ] as const) {
      expect(px(classes[part], coarse), part).toBe(touchSpacing);
      expect(touch(classes[part]), part).toBe(touchSpacing);
    }
    // A FilterMenu row's line and room, read from its look's one-class rules, not only its
    // least height: touch-and-mobile.mdx sets its row beside a menu's and a select's.
    expect(classes.filterOption.split(" ")).toEqual(
      expect.arrayContaining([
        "text-ui",
        "py-1",
        "min-h-row",
        "touch:min-h-touch",
      ]),
    );
    expect(px(classes.filterOption)).toBe(px(classes.dropdownMenuItem));
    expect(px(classes.selectTriggerSm)).toBeLessThan(px(classes.selectTrigger));
    expect(px(classes.selectTriggerSm, coarse)).toBe(
      px(classes.selectTrigger, coarse),
    );
  });

  // `--orz-spacing-row-head` is the table look's own token (table.base.css), not theme.css's.
  it("reads a look's own token as theme.css's, and a base length that reads it without a fallback", () => {
    const head = styleTokens().spacing["row-head"];
    expect(head).toBeTypeOf("number");
    expect(px("h-row-head")).toBe(head);
    const classes = partClasses("table", ["orz-table-head"]).split(" ");
    expect(classes).toContain("h-row-head");
    expect(px(classes.join(" "))).toBe(head);
  });

  it("reads a tab's least height and its touch hit area", () => {
    const tokens = styleTokens();
    expect(px(classes.tabsTrigger)).toBe(tokens.spacing.control);
    expect(touch(classes.tabsTrigger)).toBe("unchanged");
    expect(hit(classes.tabsTrigger)).toBe(touchSpacing);
  });
});
