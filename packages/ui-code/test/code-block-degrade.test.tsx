import type { FileDiffMetadata, ParsedPatch } from "@pierre/diffs";
import { render, screen, waitFor } from "@testing-library/react";
import type { CSSProperties } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CodeBlock, CodeDiffBlock, PatchFiles } from "../src/code-block.tsx";
import { readPart, sel } from "../src/names.ts";

const STACK = "InternalError: too much recursion\n  at regexConstructor@bundle";

// The suite drives one mock through four postures and both notification
// timings, so the factory reads them at render time rather than capturing them.
const mock = vi.hoisted(() => ({
  mode: "ready" as "ready" | "pending" | "paints-error" | "throws",
  notification: "sync" as "sync" | "microtask",
}));

// The real module defines the diffs-container element, whose own shadow root
// would collide with the one the mock below attaches.
vi.mock("@pierre/diffs", () => ({ registerCustomTheme: () => {} }));

/**
 * Stands in for pierre closely enough for both lifecycle signals: each
 * surface owns a shadow root, then onPostRender runs with either no line,
 * rendered lines, or pierre's error wrapper inside it. A warmed diff cache
 * can render and notify synchronously from the child's ref callback.
 */
vi.mock("@pierre/diffs/react", () => {
  type Options = {
    onPostRender?: (
      node: HTMLElement,
      instance: unknown,
      phase: string,
    ) => void;
  };
  const renderShadow = (
    node: HTMLDivElement | null,
    options: Options,
    contents: string[],
  ) => {
    if (node === null) return;
    const inner = document.createElement("diffs-container");
    node.appendChild(inner);
    const shadow = inner.attachShadow({ mode: "open" });
    if (mock.mode === "paints-error") {
      const wrapper = document.createElement("div");
      wrapper.dataset.errorWrapper = "";
      const stack = document.createElement("pre");
      stack.dataset.errorStack = "";
      stack.textContent = STACK;
      wrapper.appendChild(stack);
      shadow.appendChild(wrapper);
    } else if (mock.mode === "ready") {
      for (const [index, content] of contents.entries()) {
        const line = document.createElement("div");
        line.dataset.line = String(index + 1);
        line.textContent = content;
        shadow.appendChild(line);
      }
    }
    if (mock.notification === "microtask") {
      queueMicrotask(() => options.onPostRender?.(inner, {}, "mount"));
    } else {
      options.onPostRender?.(inner, {}, "mount");
    }
  };
  return {
    CodeView: ({
      items,
      options,
      containerRef,
    }: {
      // A patch's diff items carry no file.
      items: Array<{ file?: { contents: string } }>;
      options: Options;
      containerRef?: (node: HTMLDivElement | null) => void;
    }) => {
      if (mock.mode === "throws") throw new Error("chunk boom");
      const text = items.map((item) => item.file?.contents ?? "").join("\n");
      const attach = (node: HTMLDivElement | null) => {
        containerRef?.(node);
        renderShadow(node, options, [text]);
      };
      return (
        <div ref={attach} data-testid="code-view">
          {text}
        </div>
      );
    },
    MultiFileDiff: ({
      oldFile,
      newFile,
      options,
      style,
    }: {
      oldFile: { contents: string };
      newFile: { contents: string };
      options: Options;
      style?: CSSProperties;
    }) => (
      <div
        ref={(node) =>
          renderShadow(node, options, [oldFile.contents, newFile.contents])
        }
        data-testid="fence-diff"
        style={style}
      >
        {newFile.contents}
      </div>
    ),
  };
});

/** Text as the reader can reach it, shadow roots included. */
function deepText(root: Element | DocumentFragment): string {
  const parts = [root.textContent ?? ""];
  for (const el of root.querySelectorAll("*")) {
    if (el.shadowRoot !== null) parts.push(deepText(el.shadowRoot));
  }
  return parts.join("\n");
}

/** The lines of the diff that stands in for pierre's. */
const standInLines = (root: Element) =>
  [...root.querySelectorAll(sel("orz-code-block-diff-line"))].map((line) =>
    line.textContent?.trim(),
  );

afterEach(() => {
  mock.mode = "ready";
  mock.notification = "sync";
  vi.restoreAllMocks();
});

const TS_SNIPPET = "/** 取消，返回上一层… */\nexport function cancel(): void;";

describe("CodeBlock highlighting failures", () => {
  it("renders the code through CodeView when highlighting works", async () => {
    render(<CodeBlock filename="snippet.ts" contents={TS_SNIPPET} />);
    const view = await screen.findByTestId("code-view");
    expect(view.textContent).toContain("cancel");
  });
  it("keeps readable plain text while pierre has rendered no lines", async () => {
    mock.mode = "pending";
    const { container } = render(
      <CodeBlock filename="snippet.ts" contents={TS_SNIPPET} />,
    );
    const view = await screen.findByTestId("code-view");
    expect(container.querySelector("pre code")?.textContent).toBe(TS_SNIPPET);
    expect(view.parentElement?.style.visibility).toBe("hidden");
  });

  it("stands in for a long file with its start, in the view's box", async () => {
    mock.mode = "pending";
    const lines = Array.from({ length: 2000 }, (_, i) => `line ${i + 1}`);
    const { container } = render(
      <CodeBlock
        filename="long.txt"
        contents={lines.join("\n")}
        lineNumbers
        className="max-h-96 overflow-auto"
      />,
    );
    await screen.findByTestId("code-view");
    const text = container.querySelector("pre code");
    expect(text?.textContent).toBe(lines.slice(0, 500).join("\n"));
    expect(text?.closest(".max-h-96")).not.toBeNull();
  });

  it("removes the fallback and reveals CodeView after its first line", async () => {
    const { container } = render(
      <CodeBlock filename="snippet.ts" contents={TS_SNIPPET} />,
    );
    const view = await screen.findByTestId("code-view");
    await waitFor(() => {
      expect(container.querySelector("pre code")).toBeNull();
    });
    expect(view.parentElement?.style.visibility).toBe("");
  });

  it("does not leave an empty fence waiting for a line", () => {
    const { container } = render(
      <CodeBlock filename="snippet.txt" contents="" />,
    );
    // One empty line, drawn for good: pierre has none to say it has drawn.
    const line = container.querySelector<HTMLElement>("pre code > span");
    expect(line?.style.minHeight).toBe("1lh");
    expect(container.querySelector("[style*='hidden']")).toBeNull();
  });

  it("keeps a fence diff readable until pierre renders its first line", async () => {
    mock.mode = "pending";
    const { container, rerender } = render(
      <CodeDiffBlock filename="snippet.ts" before="old" after="new" />,
    );
    expect(standInLines(container)).toEqual(["old", "new"]);
    expect((await screen.findByTestId("fence-diff")).style.visibility).toBe(
      "hidden",
    );

    mock.mode = "ready";
    rerender(
      <CodeDiffBlock filename="snippet.ts" before="old" after="newer" />,
    );
    await waitFor(() => {
      expect(standInLines(container)).toEqual([]);
    });
    expect(screen.getByTestId("fence-diff").style.visibility).toBe("");
  });

  it("reveals a synchronously rendered fence diff after a hot-cache remount", async () => {
    const before = "const oldValue = 1;";
    const after = "const newValue = 2;";
    mock.notification = "microtask";
    const view = render(
      <CodeDiffBlock
        key="cold"
        filename="snippet.ts"
        before={before}
        after={after}
      />,
    );
    await waitFor(() => {
      expect(standInLines(view.container)).toEqual([]);
    });

    mock.notification = "sync";
    view.rerender(
      <CodeDiffBlock
        key="warm"
        filename="snippet.ts"
        before={before}
        after={after}
      />,
    );
    const diff = await screen.findByTestId("fence-diff");
    const host = diff.querySelector("diffs-container");
    expect(
      [...(host?.shadowRoot?.querySelectorAll("[data-line]") ?? [])].map(
        (line) => line.textContent?.trim(),
      ),
    ).toEqual([before, after]);
    await waitFor(() => {
      expect(standInLines(view.container)).toEqual([]);
    });
    expect(diff.style.visibility).toBe("");
  });

  it("degrades a synchronously failed fence diff after a hot-cache remount", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mock.notification = "microtask";
    const view = render(
      <CodeDiffBlock
        key="cold"
        filename="snippet.ts"
        before="const oldValue = 1;"
        after="const newValue = 2;"
      />,
    );
    await waitFor(() => {
      expect(standInLines(view.container)).toEqual([]);
    });

    mock.mode = "paints-error";
    mock.notification = "sync";
    view.rerender(
      <CodeDiffBlock
        key="warm"
        filename="snippet.ts"
        before="const oldValue = 1;"
        after="const newValue = 2;"
      />,
    );
    await waitFor(() => {
      expect(screen.queryByTestId("fence-diff")).toBeNull();
    });
    // Both versions, as they stood: it is no shorter than it was, and nothing moves.
    expect(standInLines(view.container)).toEqual([
      "const oldValue = 1;",
      "const newValue = 2;",
    ]);
    expect(deepText(document.body)).not.toContain("too much recursion");
    expect(deepText(document.body)).not.toContain("regexConstructor");
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain("snippet.ts");
  });

  it("swaps in plain text when pierre paints an error into the shadow root", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mock.mode = "paints-error";
    const { container } = render(
      <CodeBlock filename="snippet.ts" contents={TS_SNIPPET} />,
    );
    await waitFor(() => {
      expect(screen.queryByTestId("code-view")).toBeNull();
    });
    expect(container.querySelector("pre code")?.textContent).toBe(TS_SNIPPET);
    expect(deepText(document.body)).not.toContain("too much recursion");
    expect(deepText(document.body)).not.toContain("regexConstructor");
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain("snippet.ts");
  });

  it("falls back to plain text when CodeView throws outright", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mock.mode = "throws";
    const { container } = render(
      <CodeBlock filename="snippet.ts" contents={TS_SNIPPET} />,
    );
    await waitFor(() => {
      expect(container.querySelector("pre code")?.textContent).toBe(TS_SNIPPET);
    });
    expect(screen.queryByTestId("code-view")).toBeNull();
    expect(deepText(document.body)).not.toContain("chunk boom");
    expect(warn).toHaveBeenCalled();
  });

  it("stands in with the text laid out as pierre lays it out", async () => {
    mock.mode = "pending";
    const { container } = render(
      <CodeBlock filename="snippet.ts" contents={TS_SNIPPET} copy={false} />,
    );
    await screen.findByTestId("code-view");
    const pre = container.querySelector("pre");
    expect(pre?.textContent).toBe(TS_SNIPPET);
    // As code-block-look.test.tsx reads it.
    expect(readPart(pre as Element, "code-block-plain-text")).not.toBeNull();
    expect(pre?.hasAttribute("data-numbered")).toBe(false);
    expect(
      readPart(pre?.parentElement as Element, "code-block-plain"),
    ).not.toBeNull();
  });

  it("stands in for a file with pierre's line numbers beside its text", async () => {
    mock.mode = "pending";
    const { container } = render(
      <CodeBlock
        filename="main.ts"
        contents={"a\nb\n"}
        lineNumbers
        copy={false}
      />,
    );
    await screen.findByTestId("code-view");
    const [numbers, text] = container.querySelectorAll("pre");
    // The final newline ends the last line, as it does in pierre's.
    expect(numbers?.textContent).toBe("1\n2");
    expect(numbers?.getAttribute("aria-hidden")).toBe("true");
    expect(text?.textContent).toBe("a\nb");
    expect(text?.hasAttribute("data-numbered")).toBe(true);
  });

  it.each(["paints-error", "throws"] as const)(
    "keeps the plain text in pierre's geometry when it degrades (%s)",
    async (mode) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(console, "warn").mockImplementation(() => {});
      mock.mode = mode;
      const { container } = render(
        <CodeBlock filename="snippet.ts" contents={TS_SNIPPET} copy={false} />,
      );
      await waitFor(() => {
        expect(screen.queryByTestId("code-view")).toBeNull();
        expect(container.querySelector("pre")?.textContent).toBe(TS_SNIPPET);
      });
      const lines = container.querySelector("pre")?.parentElement;
      expect(readPart(lines as Element, "code-block-plain")).not.toBeNull();
    },
  );
});

describe("PatchFiles highlighting failures", () => {
  const TEXT = "--- a.ts\n+++ a.ts\n@@ -1 +1 @@\n-old\n+new\n";
  // The mock draws no line of it, so the file's shape is never read.
  const PATCHES = [
    { files: [{ name: "a.ts" } as FileDiffMetadata] },
  ] as ParsedPatch[];

  // Uncapped, the plain text grows to the whole patch and lays every line out.
  it.each(["paints-error", "throws"] as const)(
    "keeps the patch's plain text in the view's box (%s)",
    async (mode) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(console, "warn").mockImplementation(() => {});
      mock.mode = mode;
      const { container } = render(
        <PatchFiles
          patches={PATCHES}
          messages={[null]}
          text={TEXT}
          className="max-h-96 overflow-auto"
          renderHeader={() => null}
        />,
      );
      await waitFor(() => {
        expect(screen.queryByTestId("code-view")).toBeNull();
        expect(container.querySelector("pre code")?.textContent).toBe(TEXT);
      });
      expect(
        container.querySelector("pre code")?.closest(".max-h-96"),
      ).not.toBeNull();
    },
  );
});
