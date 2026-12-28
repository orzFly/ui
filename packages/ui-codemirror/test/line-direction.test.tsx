import { EditorView } from "@codemirror/view";
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readsDirections } from "../../ui/test/directions.ts";
import { MarkdownEditor } from "../src/components/markdown-editor.tsx";
import { cmSetValue, cmView } from "./cm.ts";

// Each line of a document reads by its first word (UI-724).

readsDirections();
afterEach(() => {
  document.documentElement.removeAttribute("dir");
});

const ARABIC = "مرحبا.";

const edit = (initialValue: string) => {
  const { container } = render(<MarkdownEditor initialValue={initialValue} />);
  const view = cmView(container);
  return {
    container,
    view,
    dirs: () =>
      [...container.querySelectorAll(".cm-line")].map((line) =>
        line.getAttribute("dir"),
      ),
    perLine: () => view.state.facet(EditorView.perLineTextDirection),
  };
};

describe("a line of a Markdown document", () => {
  it("reads from the right where its first word does", () => {
    const { dirs, perLine } = edit(
      `# Notes\n\n${ARABIC}\n- ${ARABIC}\n> ${ARABIC}\n1. two ${ARABIC}`,
    );
    expect(dirs()).toEqual([null, null, "rtl", "rtl", "rtl", null]);
    expect(perLine()).toBe(true);
  });

  it("is not decided by code or an address before it, and code reads from the left", () => {
    const { dirs } = edit(
      `\`pnpm\` ${ARABIC}\nhttps://example.com ${ARABIC}\n\n\`\`\`\n${ARABIC}\n\`\`\``,
    );
    expect(dirs()).toEqual(["rtl", "rtl", null, null, null, null]);
  });

  it("follows what is typed into it", () => {
    const { container, dirs, perLine } = edit("Hello");
    expect(dirs()).toEqual([null]);
    expect(perLine()).toBe(false);
    cmSetValue(container, ARABIC);
    expect(dirs()).toEqual(["rtl"]);
    expect(perLine()).toBe(true);
    cmSetValue(container, "Hello again");
    expect(dirs()).toEqual([null]);
  });

  // CodeMirror reads the computed style of the caret's line for it.
  it("is asked for nothing in an English or a Chinese document", () => {
    const { container, dirs, perLine } = edit("Hello\n\n你好，世界。");
    cmSetValue(container, "Hello\n\n你好，世界。\n\n- Another");
    expect(perLine()).toBe(false);
    expect(dirs().every((dir) => dir === null)).toBe(true);
  });
});
