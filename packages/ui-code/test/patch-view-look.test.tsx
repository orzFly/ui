import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@orz/ui/components/dropdown-menu";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  compiledFile,
  type PartQuery,
  partCascaded,
} from "../../ui/test/part-css.ts";
import { partClass } from "../src/names.ts";
import { PatchCounts } from "../src/patch-counts.tsx";
import { outlinePatch } from "../src/patch-outline.ts";
import { PatchStandIn } from "../src/patch-stand-in.tsx";

const all = (slot: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-slot="${slot}"]`),
];
const one = (slot: string) => {
  const [found] = all(slot);
  if (found === undefined) throw new Error(`no ${slot}`);
  return found;
};
const looks = (el: Element, properties: string[], query?: PartQuery) =>
  Object.fromEntries(properties.map((p) => [p, partCascaded(el, p, query)]));

describe("the box a patch is drawn in", () => {
  it.each([
    ["flow", "70vh", "auto"],
    ["pane", "calc(75vh - 3.5rem)", "auto"],
    ["clipped", "100vh", "hidden"],
  ] as const)("is capped as %s", (fit, height, overflow) => {
    const { container } = render(
      <>
        <div className={partClass("patch-view", { fit })} />
        <div
          className={`${partClass("patch-view", { fit })} ${partClass("patch-view-source")}`}
        />
      </>,
    );
    const [diffs, source] = container.children;
    expect(looks(diffs as Element, ["max-height", "overflow"])).toEqual({
      "max-height": height,
      overflow,
    });
    // The text as written still scrolls sideways where it is cut, as a file does.
    expect(
      partCascaded(source as Element, "overflow-x") ??
        partCascaded(source as Element, "overflow"),
    ).toBe("auto");
  });
});

const PATCH = `--- a.ts
+++ a.ts
@@ -5,3 +5,3 @@
 one
-two
+deux
 three
\\ No newline at end of file
@@ -20,1 +20,1 @@
-old
\\ No newline at end of file
+new
\\ No newline at end of file
`;

describe("what stands in for a patch until pierre draws it", () => {
  const draw = () =>
    render(
      <PatchStandIn
        className={partClass("patch-view", { fit: "flow" })}
        items={[
          { id: "message", header: "subject", message: "body" },
          {
            id: "file",
            header: "a.ts",
            rows: outlinePatch(PATCH)?.[0]?.files[0]?.rows,
            digits: 2,
          },
        ]}
      />,
    );

  it("is as tall as pierre's drawing", () => {
    draw();
    expect(
      looks(one("patch-view-stand-in-list"), [
        "gap",
        "font-size",
        "line-height",
        "tab-size",
      ]),
    ).toEqual({
      gap: ".5rem",
      "font-size": "var(--diffs-font-size, 13px)",
      "line-height": "var(--diffs-line-height, 20px)",
      "tab-size": "var(--diffs-tab-size, 2)",
    });
    expect(partCascaded(one("code-block-diff-rows"), "padding-bottom")).toBe(
      ".5rem",
    );
    const gaps = all("code-block-diff-gap");
    expect(gaps).toHaveLength(2);
    // 8px over one that has lines above it, none over the first.
    expect(gaps.map((gap) => partCascaded(gap, "margin-top"))).toEqual([
      "0",
      ".5rem",
    ]);
    expect(looks(gaps[0] as Element, ["height", "margin-bottom"])).toEqual({
      height: "2rem",
      "margin-bottom": ".5rem",
    });
  });

  it("keeps each number's column one width, a change's bar out of the room before it", () => {
    draw();
    const [context, deletion, addition] = all("code-block-diff-number");
    const column = ["padding-left", "border-left-width", "padding-right"];
    expect(looks(context as Element, column)).toEqual({
      "padding-left": "2ch",
      "border-left-width": undefined,
      "padding-right": "1ch",
    });
    for (const changed of [deletion, addition])
      expect(looks(changed as Element, column)).toEqual({
        "padding-left": "calc(2ch - 4px)",
        "border-left-width": "4px",
        "padding-right": "1ch",
      });
  });

  it("tints a changed line and its number, and what is said under it", () => {
    draw();
    const [context, deletion, addition] = all("code-block-diff-line");
    const ground = (el: Element | undefined) =>
      partCascaded(el as Element, "background-color");
    expect(ground(context)).toBeUndefined();
    expect(ground(deletion)).toBe(
      "color-mix(in lab, var(--orz-background) 88%, oklch(from var(--orz-diff-deletion) var(--orz-diff-line-l) c h))",
    );
    expect(ground(addition)).toBe(
      "color-mix(in lab, var(--orz-background) 88%, oklch(from var(--orz-diff-addition) var(--orz-diff-line-l) c h))",
    );
    const [ofContext, ofDeletion] = all("code-block-diff-end");
    expect(ground(ofContext)).toBeUndefined();
    expect(ground(ofDeletion)).toBe(ground(deletion));
    const [, number] = all("code-block-diff-number");
    expect(
      looks(number as Element, [
        "background-color",
        "color",
        "border-left-color",
        "border-right-color",
      ]),
    ).toEqual({
      "background-color":
        "color-mix(in lab, var(--orz-background) 91%, oklch(from var(--orz-diff-deletion) var(--orz-diff-line-l) c h))",
      color:
        "color-mix(in oklab, var(--orz-foreground) 75%, var(--orz-diff-deletion))",
      // Its bar is a picture, in dashes (code-block-look.test.tsx).
      "border-left-color": "#0000",
      "border-right-color": "var(--orz-background)",
    });
  });

  // As pierre draws it: the ground goes on under a changed line, and its bar ends with the line.
  it("draws no bar beside what is said under a changed line", () => {
    draw();
    const numbers = all("code-block-diff-number");
    const gutters = all("code-block-diff-end").map(
      (end) => end.previousElementSibling as Element,
    );
    const [ofContext, ofDeletion, ofAddition] = gutters;
    const box = ["padding-left", "border-right-width", "box-sizing"];
    for (const gutter of gutters) {
      expect(partCascaded(gutter, "border-left-width")).toBeUndefined();
      expect(partCascaded(gutter, "background-image")).toBeUndefined();
      expect(looks(gutter, box)).toEqual(looks(numbers[0] as Element, box));
      expect(gutter.getAttribute("aria-hidden")).toBe("true");
    }
    const ground = (el: Element | undefined) =>
      partCascaded(el as Element, "background-color");
    expect(ground(ofContext)).toBeUndefined();
    expect(ground(ofDeletion)).toBe(ground(numbers[1]));
    expect(ground(ofAddition)).toBe(ground(numbers[2]));
  });

  it("takes back what a document gives a commit's message, a pre", () => {
    draw();
    expect(
      looks(one("patch-view-stand-in-message"), [
        "margin-bottom",
        "padding-top",
        "padding-bottom",
        "background-color",
        "font",
        "white-space",
      ]),
    ).toEqual({
      "margin-bottom": "0",
      "padding-top": "0",
      "padding-bottom": ".5rem",
      "background-color": "#0000",
      font: "inherit",
      "white-space": "pre-wrap",
    });
  });
});

describe("a patch's counts", () => {
  it("are in the ink of the theme's diff colours", () => {
    render(<PatchCounts plus={2} minus={1} />);
    expect(one("patch-view-counts").textContent).toBe("+2 −1");
    expect(partCascaded(one("patch-view-added"), "color")).toBe(
      "var(--orz-diff-addition-ink)",
    );
    expect(partCascaded(one("patch-view-deleted"), "color")).toBe(
      "var(--orz-diff-deletion-ink)",
    );
  });

  it("leave out a count of none", () => {
    render(<PatchCounts plus={2} minus={0} />);
    expect(one("patch-view-counts").textContent).toBe("+2");
  });

  it("stand at the end of a row of the files menu, which is as wide as a path needs", () => {
    render(
      <DropdownMenu open>
        <DropdownMenuContent className={partClass("patch-view-menu")}>
          <DropdownMenuItem className={partClass("patch-view-menu-item")}>
            a.ts <PatchCounts plus={2} minus={1} />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    expect(
      looks(one("dropdown-menu-content"), ["width", "max-height", "max-width"]),
    ).toEqual({
      width: "24rem",
      "max-height": "55vh",
      "max-width": "calc(100vw - 2rem)",
    });
    const row = one("dropdown-menu-item");
    expect(partCascaded(row, "justify-content")).toBe("space-between");
  });
});

/** What the compiled base file says of a part, which stays with the look turned off. */
function base(file: string, selector: string): string {
  const css = compiledFile(file);
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`${file}: no ${selector}`);
  return css.slice(at, css.indexOf("}", at));
}

describe("with the look off", () => {
  it("a row above a diff keeps to the one line pierre reserves, opaque over what scrolls under it", () => {
    const row = base("patch-view.base.css", ".orz-patch-view-header");
    expect(row).toContain("display: flex");
    expect(row).toContain("height: var(--orz-patch-header-height, 36px)");
    expect(row).toContain("background-color: var(--orz-background)");
    expect(
      base(
        "patch-view.base.css",
        ".orz-patch-view-subject, .orz-patch-view-byline, .orz-patch-view-file-name",
      ),
    ).toContain("white-space: nowrap");
    // A phone's row gives a commit's subject half of it before who wrote it.
    expect(base("patch-view.base.css", ".orz-patch-view-subject")).toContain(
      "min-width: 50%",
    );
  });

  it("what stands in wraps in the face pierre draws in, so it is as tall", () => {
    const face = "font-family: var(--orz-font-mono, monospace)";
    expect(
      base("patch-view.base.css", ".orz-patch-view-stand-in-list"),
    ).toContain(face);
    expect(base("code-block.base.css", ".orz-code-block-plain")).toContain(
      face,
    );
    expect(base("code-block.base.css", "diffs-container")).toContain(
      `--diffs-${face}`,
    );
  });
});
