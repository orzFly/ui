import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  compiledFile,
  type PartQuery,
  partCascaded,
} from "../../ui/test/part-css.ts";
import { boundedDiff } from "../src/bounded-diff.tsx";
import { CodeBlock, PlainCodeFallback } from "../src/code-block.tsx";
import { MAX_EDITS } from "../src/edit-path.ts";
import { partClass, readPart } from "../src/names.ts";

vi.mock("@pierre/diffs", () => ({ registerCustomTheme: () => {} }));
vi.mock("@pierre/diffs/react", () => ({ CodeView: () => null }));

const part = (root: Element, slot: string): HTMLElement => {
  const found = root.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
  if (found === null) throw new Error(`no ${slot}`);
  return found;
};

/** What `el`'s look says of each property, by name. */
const looks = (el: Element, properties: string[], query?: PartQuery) =>
  Object.fromEntries(properties.map((p) => [p, partCascaded(el, p, query)]));

/** Its overflow across and down, which the build writes as one property. */
const overflow = (el: Element) => {
  const [x, y = x] = (partCascaded(el, "overflow") ?? "").split(" ");
  return [x, y];
};

describe("the box a code view is drawn in", () => {
  it.each([
    ["flow", "70vh", "auto", "auto"],
    ["pane", "var(--orz-attachment-pane-height, none)", "auto", "auto"],
    ["clipped", "100vh", "auto", "hidden"],
  ] as const)("is capped as %s", (fit, height, x, y) => {
    const { container } = render(
      <div className={partClass("code-block-box", { fit })} />,
    );
    const box = container.firstElementChild as Element;
    expect(readPart(box, "code-block-box")).toEqual({ fit });
    expect(partCascaded(box, "max-height")).toBe(height);
    expect(overflow(box)).toEqual([x, y]);
  });
});

describe("what stands in for the code until pierre draws it", () => {
  it("is as tall as pierre's drawing, on the page's ground and in its monospace", () => {
    const { container } = render(<PlainCodeFallback contents="a" />);
    expect(
      looks(part(container, "code-block-plain"), [
        "margin-top",
        "margin-bottom",
        "padding-top",
        "font-size",
        "line-height",
        "tab-size",
        "background-color",
        "color",
      ]),
    ).toEqual({
      "margin-top": ".5rem",
      "margin-bottom": ".5rem",
      "padding-top": ".5rem",
      "font-size": "var(--diffs-font-size, 13px)",
      "line-height": "var(--diffs-line-height, 20px)",
      "tab-size": "var(--diffs-tab-size, 2)",
      "background-color": "var(--orz-background)",
      color: "var(--orz-foreground)",
    });
    expect(
      partCascaded(part(container, "code-block-plain"), "font-family"),
    ).toMatch(/^var\(--orz-font-mono\b/);
  });

  it("wraps a snippet and scrolls a file sideways", () => {
    const text = (lineNumbers: boolean) =>
      looks(
        part(
          render(<PlainCodeFallback contents="a" lineNumbers={lineNumbers} />)
            .container,
          "code-block-plain-text",
        ),
        ["white-space", "overflow", "padding-left", "padding-bottom"],
      );
    expect(text(false)).toEqual({
      "white-space": "pre-wrap",
      overflow: "visible",
      "padding-left": "0",
      "padding-bottom": ".5rem",
    });
    expect(text(true)).toEqual({
      "white-space": undefined,
      overflow: "auto hidden",
      "padding-left": "1ch",
      "padding-bottom": "0",
    });
  });

  it("draws the line numbers in pierre's gutter, in the quiet ink", () => {
    const { container } = render(
      <PlainCodeFallback contents="a" lineNumbers />,
    );
    expect(
      looks(part(container, "code-block-plain-numbers"), [
        "box-sizing",
        "padding-left",
        "padding-right",
        "border-right",
        "color",
      ]),
    ).toEqual({
      "box-sizing": "content-box",
      "padding-left": "2ch",
      "padding-right": "1ch",
      "border-right": "2px solid #0000",
      color: "var(--orz-muted-foreground)",
    });
  });

  it("takes back what a document gives a pre and a code", () => {
    const { container } = render(
      <PlainCodeFallback contents="a" lineNumbers />,
    );
    for (const slot of [
      "code-block-plain-numbers",
      "code-block-plain-text",
      "code-block-plain-code",
    ]) {
      expect(
        looks(part(container, slot), [
          "margin-bottom",
          "padding-top",
          "border-top-left-radius",
          "background-color",
          "font",
        ]),
        slot,
      ).toEqual({
        "margin-bottom": "0",
        "padding-top": "0",
        "border-top-left-radius": "0",
        "background-color": "#0000",
        font: "inherit",
      });
    }
  });
});

describe("a code block", () => {
  it("has a quiet Copy beside the code, inked under the pointer, its hit area inside on touch", () => {
    const { container } = render(<CodeBlock filename="a.ts" contents="a" />);
    const copy = part(container, "code-block").querySelector(
      ":scope > button",
    ) as Element;
    expect(readPart(copy, "code-block-copy")).not.toBeNull();
    expect(partCascaded(copy, "color")).toBe("var(--orz-muted-foreground)");
    expect(partCascaded(copy, "color", { hover: true })).toBe(
      "var(--orz-foreground)",
    );
    expect(partCascaded(copy, "margin-top")).toBe(".25rem");
    expect(partCascaded(copy, "margin-top", { touch: true })).toContain(
      "--orz-spacing-hit-field",
    );
  });
});

describe("the note over two versions too far apart", () => {
  it("keeps no paragraph's room under it", () => {
    const Diff = boundedDiff(
      { processFile: () => ({}) } as never,
      { FileDiff: () => null, MultiFileDiff: () => null } as never,
    );
    const lines = (word: string) => `${word}\n`.repeat(MAX_EDITS);
    const { container } = render(
      <Diff
        oldFile={{ name: "a", contents: lines("a") }}
        newFile={{ name: "a", contents: lines("b") }}
      />,
    );
    const note = part(container, "code-block-note");
    expect(partCascaded(note, "margin-bottom")).toBe("0");
    expect(partCascaded(note, "font-size")).toMatch(/^var\(--orz-text-ui-sm\b/);
  });
});

describe("pierre's own element", () => {
  it("follows the page's scheme with the look off, and takes its colours from the look", () => {
    // Its rules name pierre's element alone, which no part of ours holds in an app's own surface.
    const base = compiledFile("code-block.base.css");
    expect(base).toMatch(/diffs-container\s*\{\s*color-scheme:\s*light/);
    expect(base).toMatch(/color-scheme:\s*dark/);
    expect(base).not.toContain("--diffs-light-bg");
    const look = compiledFile("code-block.css").replace(/\s+/g, "");
    for (const [name, value] of [
      ["--diffs-light-bg", "--orz-background"],
      ["--diffs-dark-bg", "--orz-background"],
      ["--diffs-light", "--orz-foreground"],
      ["--diffs-dark", "--orz-foreground"],
    ])
      expect(look).toContain(`${name}:var(${value});`);
  });
});
