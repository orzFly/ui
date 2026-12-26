import * as pierre from "@pierre/diffs";
import { type FileDiffMetadata, parseDiffFromFile } from "@pierre/diffs";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { boundedDiff, wholeFileDiff } from "../src/bounded-diff.tsx";
import { PIERRE_DIFF_CSS } from "../src/diff-css.ts";
import { MAX_EDITS } from "../src/edit-path.ts";

const file = (contents: string) => ({ name: "a.ts", contents });
const lines = (mark: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${mark}${i}\n`).join("");

type Handed = {
  oldFile?: { contents: string };
  fileDiff?: FileDiffMetadata;
  options?: {
    theme?: unknown;
    lineDiffType?: string;
    parseDiffOptions?: { preferredDiffLib?: string; context?: number };
  };
};
const handed: { compared?: Handed; whole?: Handed } = {};
const Diff = boundedDiff(pierre, {
  MultiFileDiff: ((props: Handed) => {
    handed.compared = props;
    return <div data-testid="compared" />;
  }) as never,
  FileDiff: ((props: Handed) => {
    handed.whole = props;
    return <div data-testid="whole" />;
  }) as never,
});

afterEach(() => {
  handed.compared = undefined;
  handed.whole = undefined;
});

const NOTE = /^Too many changes to compare line by line/;

describe("a diff of two files", () => {
  it("has pierre compare them with its own library, keeping the caller's options", () => {
    const options = {
      theme: "x",
      parseDiffOptions: { context: 2 },
      unsafeCSS: "[data-line] { color: red; }",
    } as never;
    render(
      <Diff
        oldFile={file("a\nb\n")}
        newFile={file("a\nc\n")}
        options={options}
      />,
    );
    expect(screen.getByTestId("compared")).not.toBeNull();
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(handed.compared?.options).toEqual({
      theme: "x",
      parseDiffOptions: { preferredDiffLib: "@pierre/patches", context: 2 },
      // The caller's after ours, so it wins.
      unsafeCSS: `${PIERRE_DIFF_CSS}[data-line] { color: red; }`,
    });
  });

  it("compares as far as the limit, and past it shows the old text, then the new", () => {
    const half = MAX_EDITS / 2;
    const at = render(
      <Diff
        oldFile={file(lines("a", half))}
        newFile={file(lines("b", half))}
      />,
    );
    expect(at.queryByTestId("compared")).not.toBeNull();
    at.unmount();

    render(
      <Diff
        oldFile={file(`top\n${lines("a", half)}end\n`)}
        newFile={file(`top\n${lines("b", half + 1)}end\n`)}
      />,
    );
    expect(screen.queryByTestId("compared")).toBeNull();
    expect(screen.getByText(NOTE)).not.toBeNull();
    const { fileDiff, options } = handed.whole ?? {};
    expect(options?.lineDiffType).toBe("none");
    expect(fileDiff?.hunks).toHaveLength(1);
    expect(fileDiff?.hunks[0].hunkContent).toMatchObject([
      { type: "context", lines: 1 },
      { type: "change", deletions: half, additions: half + 1 },
      { type: "context", lines: 1 },
    ]);
  });

  it("has nothing to look for in a file all new", () => {
    render(<Diff oldFile={null} newFile={file(lines("b", MAX_EDITS + 1))} />);
    expect(screen.getByTestId("compared")).not.toBeNull();
  });

  it("leaves out of the count what the options leave out of the diff", () => {
    const many = lines("a", MAX_EDITS);
    const options = { parseDiffOptions: { ignoreWhitespace: true } };
    render(
      <Diff
        oldFile={file(many)}
        newFile={file(many.replaceAll("a", "  a"))}
        options={options as never}
      />,
    );
    expect(screen.getByTestId("compared")).not.toBeNull();
  });
});

describe("the diff that looks for nothing", () => {
  // Where nothing between the two ends is shared, comparing finds the same.
  it.each([
    ["all of it", "a\nb\n", "c\nd\ne\n"],
    [
      "the middle",
      `${lines("k", 9)}a\nb\n${lines("t", 9)}`,
      `${lines("k", 9)}c\n${lines("t", 9)}`,
    ],
    ["the last line, with no newline after it", "a\nb", "a\nc"],
    ["a newline at the end", "a\nb", "a\nb\n"],
    ["lines only added", "a\nb\n", "a\nx\ny\nb\n"],
    ["an empty file filled", "", "a\nb\n"],
    ["a file emptied", "a\nb\n", ""],
    ["a CRLF file", "a\r\nb\r\n", "a\r\nc\r\n"],
  ])("is pierre's own for a change of %s", (_, before, after) => {
    expect(wholeFileDiff(pierre, file(before), file(after))).toEqual(
      parseDiffFromFile(file(before), file(after)),
    );
  });
});
