import { Frame } from "@orz/ui/components/frame";
import { WRAP_MARKER } from "@orz/ui/lib/wrap-hang";
import { cls as dialogClass } from "@orz/ui/names";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { rulesOf } from "../../ui/test/cascade.ts";
import { compiledParts } from "../../ui/test/compiled-selectors.ts";
import {
  compiledFile,
  type PartQuery,
  partCascaded,
} from "../../ui/test/part-css.ts";
import {
  CodeBlock,
  CodeDiffBlock,
  PlainCodeFallback,
} from "../src/code-block.tsx";
import { PIERRE_DIFF_CSS } from "../src/diff-css.ts";
import { DiffRows } from "../src/diff-rows.tsx";
import { TooManyChanges } from "../src/diff-stand-in.tsx";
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
  it("is as tall as pierre's drawing, on the block's ground and in the page's monospace", () => {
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
        "border-inline-end",
        "color",
      ]),
    ).toEqual({
      "box-sizing": "content-box",
      "padding-left": "2ch",
      "padding-right": "1ch",
      "border-inline-end": "2px solid #0000",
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
  /** Whether `el` is a block of its own, on the card's ground with a groove for its edge. */
  const framed = (el: Element) => {
    if (/^0(px)?$/.test(partCascaded(el, "border-width") ?? "")) {
      expect(partCascaded(el, "background-image")).toBe("none");
      return false;
    }
    expect(partCascaded(el, "border")).toBe(
      "var(--orz-spacing-lip) solid transparent",
    );
    expect(partCascaded(el, "border-radius")).toContain("--orz-radius-frame");
    expect(partCascaded(el, "box-shadow")).toContain("--orz-color-lip");
    expect(partCascaded(el, "--orz-background")).toBe("var(--orz-card)");
    expect(partCascaded(el, "overflow")).toBe("clip");
    return true;
  };
  const view = (root: Element) => part(root, "code-block-view");

  it("stands on a block of its own where nothing frames it, one edge round it and its Copy", () => {
    const { container } = render(<CodeBlock filename="a.ts" contents="a" />);
    expect(framed(part(container, "code-block"))).toBe(true);
    expect(framed(view(container))).toBe(false);
    const { container: bare } = render(
      <CodeBlock filename="a.ts" contents="a" copy={false} />,
    );
    expect(framed(view(bare))).toBe(true);
    // One with nothing to highlight stands on the same block.
    const { container: empty } = render(
      <CodeBlock filename="a.ts" contents="" copy={false} />,
    );
    expect(framed(view(empty))).toBe(true);
    const { container: diff } = render(
      <CodeDiffBlock filename="a.ts" before="a" after="b" />,
    );
    expect(framed(view(diff))).toBe(true);
  });

  it("takes the frame it is in for its edge", () => {
    const { container } = render(
      <Frame>
        <CodeBlock filename="a.ts" contents="a" />
      </Frame>,
    );
    expect(framed(part(container, "code-block"))).toBe(false);
    expect(framed(view(container))).toBe(false);
    // Clipped to the block's corners all the same, which a changed line would be painted over.
    expect(partCascaded(part(container, "code-block"), "border-radius")).toBe(
      "var(--orz-radius-frame)",
    );
  });

  it("filling a pane, is read on the page's own ground, and in the viewer on a card's", () => {
    const pane = (
      <CodeBlock
        filename="a.ts"
        contents="a"
        copy={false}
        className={partClass("code-block-box", { fit: "pane" })}
      />
    );
    const { container: page } = render(pane);
    expect(framed(view(page))).toBe(false);
    expect(partCascaded(view(page), "background-color")).toBe("#0000");
    expect(partCascaded(view(page), "--orz-background")).toBe("inherit");
    const { container: viewer } = render(
      <div className={dialogClass("orz-dialog-content")}>{pane}</div>,
    );
    expect(framed(view(viewer))).toBe(false);
    expect(partCascaded(view(viewer), "background-color")).toBe(
      "var(--orz-card)",
    );
    expect(partCascaded(view(viewer), "--orz-background")).toBe(
      "var(--orz-card)",
    );
  });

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

describe("the mark of a wrapped line", () => {
  it("is the one an editor draws, from the stylesheet and on no line itself", () => {
    const { container } = render(<PlainCodeFallback contents="a" />);
    const marker = part(container, "code-block-wrap-marker");
    const plain = (url: string | undefined) => decodeURIComponent(url ?? "");
    expect(plain(partCascaded(marker, "mask-image"))).toBe(
      plain(WRAP_MARKER.maskImage),
    );
    expect(marker.style.maskImage).toBe("");
    // Nor its colour: a style on the element would beat the one it takes in a contrast theme.
    expect(partCascaded(marker, "background-color")).toBe(
      WRAP_MARKER.backgroundColor,
    );
    expect(marker.style.backgroundColor).toBe("");
  });
});

// The two grounds are one to a reader who does not tell red from green, and a screen reader is given
// neither. In pierre's drawing and in what stands in for it, or the dashes would come late.
describe("a changed line, with no colour to tell it by", () => {
  const drawn = (selector: string) =>
    rulesOf(PIERRE_DIFF_CSS).find(
      (rule) =>
        rule.conditions.length === 0 &&
        rule.selector ===
          `:where([data-diff][data-indicators=bars]) ${selector}`,
    )?.declarations;
  const standIn = () => {
    const { container } = render(
      <DiffRows
        rows={[
          { kind: "deletion", number: 1, text: "a" },
          { kind: "addition", number: 1, text: "b" },
        ]}
        digits={1}
        overflow="wrap"
        hang={false}
        numbers
      />,
    );
    const all = (slot: string) => [
      ...container.querySelectorAll(`[data-slot="${slot}"]`),
    ];
    return {
      numbers: all("code-block-diff-number"),
      lines: all("code-block-diff-line"),
    };
  };

  it("has a bar in two dashes a line where it was deleted, whole where it was added", () => {
    const bar = (kind: string) =>
      drawn(`[data-column-number][data-line-type=change-${kind}]::before`);
    expect(bar("deletion")).toEqual({
      background:
        "linear-gradient(var(--diffs-deletion-base) 60%, transparent 0) 0 0 / 100% 0.5lh",
    });
    expect(bar("addition")).toBeUndefined();
    const [deletion, addition] = standIn().numbers as [Element, Element];
    expect(partCascaded(deletion, "background-image")).toBe(
      "linear-gradient(var(--orz-diff-deletion-ink) 60%, transparent 0)",
    );
    expect(partCascaded(deletion, "background-size")).toBe("4px .5lh");
    expect(partCascaded(deletion, "background-origin")).toBe("border-box");
    expect(partCascaded(addition, "border-left-color")).toBe(
      "var(--orz-diff-addition-ink)",
    );
    expect(partCascaded(addition, "background-image")).toBeUndefined();
  });

  it.each([
    ["deletion", "Deleted: ", 0],
    ["addition", "Added: ", 1],
  ] as const)("is told to a screen reader: %s", (kind, said, at) => {
    const content = `"" / "${said}"`;
    // Its text is all it has: a box of its own, with nothing in it, Chromium leaves out of what it says.
    const heads = rulesOf(PIERRE_DIFF_CSS).filter(({ selector }) =>
      /\[data-line\].*::before$/.test(selector),
    );
    expect(heads).toHaveLength(2);
    expect(drawn(`[data-line][data-line-type=change-${kind}]::before`)).toEqual(
      { content },
    );
    const line = standIn().lines[at] as Element;
    const pseudo = "::before";
    expect(partCascaded(line, "content", { pseudo })).toBe(content);
    for (const boxed of ["position", "display", "float"])
      expect(partCascaded(line, boxed, { pseudo })).toBeUndefined();
  });
});

// Every fill goes there, and with it all that tells an added line from a deleted one.
describe("a changed line in a contrast theme", () => {
  const FORCED = "forced-colors: active";

  it("has a bar that is whole where it was added and dotted where it was deleted", () => {
    const forced = rulesOf(PIERRE_DIFF_CSS).filter(({ conditions }) =>
      conditions.some((each) => each.includes(FORCED)),
    );
    const bar = (type: string) =>
      forced.find(
        ({ selector }) =>
          selector === `[data-column-number][data-line-type=${type}]::before`,
      )?.declarations;
    expect(bar("change-addition")).toEqual({ background: "CanvasText" });
    expect(bar("change-deletion")).toEqual({
      background: "none",
      "border-left": "4px dotted CanvasText",
    });
  });

  it("is told apart in what stands in for it as well", () => {
    const dotted = rulesOf(compiledParts().get("code-block.css") ?? "").filter(
      ({ conditions, declarations }) =>
        conditions.some((each) => each.includes(FORCED)) &&
        declarations["border-inline-start-style"] === "dotted",
    );
    expect(dotted.map(({ selector }) => selector)).toEqual([
      ".orz-code-block-diff-number--kind-deletion",
    ]);
  });
});

describe("the note over two versions too far apart", () => {
  it("keeps no paragraph's room under it", () => {
    const { container } = render(<TooManyChanges />);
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
