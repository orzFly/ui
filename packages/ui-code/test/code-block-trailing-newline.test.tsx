import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CodeBlock, PlainCodeFallback } from "../src/code-block.tsx";

// What pierre was handed; it never reports a render, so the block stays on
// its plain stand-in unless it starts out ready.
const handed = vi.hoisted(() => [] as string[]);

vi.mock("@pierre/diffs", () => ({ registerCustomTheme: () => {} }));
vi.mock("@pierre/diffs/react", () => ({
  CodeView: ({ items }: { items: { file: { contents: string } }[] }) => {
    handed.push(...items.map((item) => item.file.contents));
    return <div data-testid="code-view" />;
  },
}));
vi.mock("@orz/ui/components/copy-button", () => ({
  CopyButton: ({ text }: { text: string }) => (
    <button type="button" data-text={text}>
      Copy
    </button>
  ),
}));

afterEach(() => {
  handed.length = 0;
});

/** The block's plain stand-in, there until pierre has drawn. */
const standIn = (container: HTMLElement) =>
  container.querySelector<HTMLElement>("[style*='visibility']");

describe("a newline at the end", () => {
  it("ends the last line rather than starting an empty one", async () => {
    const { container } = render(
      <CodeBlock filename="a.txt" contents={"a\nb\n"} lineNumbers />,
    );
    await screen.findByTestId("code-view");
    expect(handed.at(-1)).toBe("a\nb");
    // The stand-in's numbers, drawn until pierre has: two lines, not three.
    const numbers = container.querySelector("pre[aria-hidden]");
    expect(numbers?.textContent).toBe("1\n2");
    expect(
      screen.getByRole("button", { name: "Copy" }).getAttribute("data-text"),
    ).toBe("a\nb\n");
  });

  it("ends a CRLF file's last line too", async () => {
    render(<CodeBlock filename="a.txt" contents={"a\r\nb\r\n"} />);
    await screen.findByTestId("code-view");
    expect(handed.at(-1)).toBe("a\r\nb");
  });

  it("leaves an empty block, or one of a lone newline, ready at once", async () => {
    for (const contents of ["", "\n"]) {
      const { container, unmount } = render(
        <CodeBlock filename="a.txt" contents={contents} />,
      );
      await screen.findByTestId("code-view");
      expect(standIn(container), JSON.stringify(contents)).toBeNull();
      unmount();
    }
  });

  it("is drawn as a line by a block that has a second newline", async () => {
    render(<CodeBlock filename="a.txt" contents={"a\n\n"} />);
    await screen.findByTestId("code-view");
    expect(handed.at(-1)).toBe("a\n");
  });
});

describe("the plain stand-in's line numbers", () => {
  it("are in the muted foreground, as pierre's are", () => {
    const { container } = render(
      <PlainCodeFallback contents={"a\nb"} lineNumbers />,
    );
    const numbers = container.querySelector("pre[aria-hidden]");
    expect(numbers?.className).toContain("text-muted-foreground");
  });
});
