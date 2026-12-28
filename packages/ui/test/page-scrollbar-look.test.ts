import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { rulesOf } from "./cascade.ts";
import { compiledLooks } from "./compile-looks.ts";

const TAILWIND = readFileSync(
  join(import.meta.dirname, "../tailwind.css"),
  "utf8",
);
// Compiled as the file loads: it takes longer than a test is given on a busy machine.
const LOOKS = new Map(
  [...compiledLooks(["@orz/ui"])].map(([{ file }, css]) => [file, css]),
);

// The bar a container has from useOverlayScrollbars is drawn by another library's stylesheet, whose
// theme is tailwind.css's. The two stand side by side on a page.
describe("the bar and the one useOverlayScrollbars draws", () => {
  const theme = new Map<string, string>();
  const contrast = new Map<string, string>();
  postcss.parse(TAILWIND).walkRules(".os-scrollbar.os-theme-orz", (rule) => {
    const to = rule.parent?.type === "atrule" ? contrast : theme;
    rule.walkDecls((each) => {
      to.set(each.prop, plain(each.value));
    });
  });
  /** A value as either file may spell it. */
  function plain(value: string) {
    return value
      .replace(/\s+/g, "")
      .replace(/(^|\D)0\./g, "$1.")
      .toLowerCase();
  }
  const declared = (
    file: string,
    selector: string,
    prop: string,
    condition = "",
  ) =>
    plain(
      rulesOf(LOOKS.get(file) ?? "").findLast(
        ({ selector: each, conditions, declarations }) =>
          each === selector &&
          prop in declarations &&
          conditions.some((one) => one.includes("forced-colors")) ===
            (condition === "forced-colors") &&
          !conditions.some((one) => one.startsWith("@supports not")),
      )?.declarations[prop] ?? "",
    );
  const THUMB = ".orz-page-scrollbar-thumb";
  const STATES = [
    [THUMB, "--os-handle-bg"],
    [`${THUMB}:hover`, "--os-handle-bg-hover"],
    [`.orz-page-scrollbar[data-held] ${THUMB}`, "--os-handle-bg-active"],
  ] as const;

  it.each(STATES)("%s is filled as %s", (selector, name) => {
    const mix = declared("page-scrollbar.css", selector, "background-color");
    expect(mix).toContain("color-mix(");
    expect(mix).toBe(theme.get(name));
    expect(
      declared(
        "page-scrollbar.css",
        selector,
        "background-color",
        "forced-colors",
      ),
    ).toBe(contrast.get(name));
  });

  it("are of one size and shape", () => {
    const base = (prop: string, selector = ".orz-page-scrollbar") =>
      declared("page-scrollbar.base.css", selector, prop);
    const px = (value: string | undefined) => Number.parseFloat(value ?? "");
    expect(px(base("width"))).toBe(
      px(theme.get("--os-size")) -
        2 * px(theme.get("--os-padding-perpendicular")),
    );
    expect(base("padding")).toBe("2pxvar(--orz-page-scrollbar-gap)2px1px");
    expect(theme.get("--os-padding-axis")).toBe("2px");
    expect(base("min-height", THUMB)).toBe(theme.get("--os-handle-min-size"));
    expect(declared("page-scrollbar.css", THUMB, "border-radius")).toBe(
      theme.get("--os-handle-border-radius"),
    );
  });

  it("goes to the side WebKit has a window's bar on, right to left", () => {
    expect(
      rulesOf(LOOKS.get("page-scrollbar.base.css") ?? "").find(
        ({ selector, declarations }) =>
          selector.startsWith('.orz-page-scrollbar:is([dir="rtl"]') &&
          "left" in declarations,
      ),
    ).toMatchObject({
      conditions: expect.arrayContaining([
        expect.stringContaining("-webkit-hyphens"),
      ]),
      declarations: { left: "0", right: "auto" },
    });
  });
});
