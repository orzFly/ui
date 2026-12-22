import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CodeBlock } from "../src/code-block.tsx";
import { partClass, sel } from "../src/names.ts";
import { NEAR_MARGIN } from "../src/near.ts";

vi.mock("@pierre/diffs", () => ({ registerCustomTheme: () => {} }));
// Draws nothing by itself: `drawn` says a view has its first lines, as pierre's
// onPostRender does.
const views = vi.hoisted(() => new Map<Element, () => void>());
vi.mock("@pierre/diffs/react", () => ({
  CodeView: ({
    items,
    options,
    containerRef,
  }: {
    items: { file: { contents: string } }[];
    options: { onPostRender: (node: HTMLElement) => void };
    containerRef: (node: HTMLElement | null) => void;
  }) => (
    <div
      data-testid="code-view"
      ref={(node) => {
        containerRef(node);
        if (node === null) return;
        const host = document.createElement("diffs-container");
        const line = document.createElement("div");
        line.dataset.line = "1";
        host.attachShadow({ mode: "open" }).append(line);
        node.append(host);
        views.set(node, () => options.onPostRender(host));
      }}
    >
      {items[0].file.contents}
    </div>
  ),
}));

/** Has pierre say it has drawn the view, and waits out its second pass. */
async function drawn(root: HTMLElement) {
  const view = await within(root).findByTestId("code-view");
  views.get(view)?.();
  await act(() => new Promise((done) => setTimeout(done, 60)));
}

const lines = (count: number) =>
  Array.from({ length: count }, (_, i) => `line ${i + 1}`).join("\n");

/** The text a block shows before pierre has drawn it. */
const plain = (root: ParentNode) =>
  root.querySelector("pre code")?.textContent ?? null;

// The package keeps one observer for the page, so this one outlives a test.
const watched = new Map<Element, (near: boolean) => void>();
const made: IntersectionObserverInit[] = [];
class FakeObserver {
  #report: IntersectionObserverCallback;
  constructor(
    report: IntersectionObserverCallback,
    options: IntersectionObserverInit,
  ) {
    this.#report = report;
    made.push(options);
  }
  observe(target: Element) {
    watched.set(target, (isIntersecting) =>
      this.#report(
        [{ target, isIntersecting } as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      ),
    );
  }
  unobserve(target: Element) {
    watched.delete(target);
  }
}

/** Reports the block in `root` near or not. */
function report(root: ParentNode, near: boolean) {
  for (const [element, say] of [...watched]) {
    if (root.contains(element)) act(() => say(near));
  }
}

/** Sets the block in `root` `top` px below the window's top. */
function place(root: ParentNode, top: number) {
  const block = root.querySelector(sel("orz-code-block-view")) as Element;
  vi.spyOn(block, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, top, 600, 100),
  );
}

describe("a code block away from the window", () => {
  beforeEach(() => {
    vi.stubGlobal("IntersectionObserver", FakeObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows its text, and mounts pierre's view only once it is near", async () => {
    const { container, unmount } = render(
      <CodeBlock filename="a.ts" contents={lines(3)} />,
    );
    expect(plain(container)).toBe(lines(3));
    report(container, false);
    // Long enough for the chunk, which is fetched all the same, to be there.
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(screen.queryByTestId("code-view")).toBeNull();

    report(container, true);
    expect(await screen.findByTestId("code-view")).not.toBeNull();
    // Mounted for good: nothing is left to watch.
    expect([...watched.keys()].some((node) => container.contains(node))).toBe(
      false,
    );
    unmount();
  });

  it("is drawn as it mounts when it is eager", async () => {
    const { container } = render(
      <CodeBlock filename="a.ts" contents="a" eager />,
    );
    await drawn(container);
    expect(plain(container)).toBeNull();
    expect([...watched.keys()].some((node) => container.contains(node))).toBe(
      false,
    );
  });

  it("asks for the window and for any pane that scrolls the block", () => {
    render(<CodeBlock filename="a.ts" contents="a" />);
    expect(made).toEqual([
      { rootMargin: `${NEAR_MARGIN}px`, scrollMargin: `${NEAR_MARGIN}px` },
    ]);
  });

  it("lays the view out over its stand-in, in a box of its own, until pierre has drawn", async () => {
    const { container } = render(<CodeBlock filename="a.ts" contents="a" />);
    report(container, true);
    const stage = (await screen.findByTestId("code-view")).parentElement;
    expect(stage?.style.position).toBe("absolute");
    expect(stage?.style.contain).toBe("strict");
    expect(plain(container)).toBe("a");
  });

  it("gives way to the view once pierre has drawn it", async () => {
    const { container } = render(<CodeBlock filename="a.ts" contents="a" />);
    report(container, true);
    await drawn(container);
    expect(plain(container)).toBeNull();
    const view = within(container).getByTestId("code-view");
    expect(view.parentElement?.style.position).toBe("");
  });

  it("keeps the text while it is selected", async () => {
    const { container } = render(<CodeBlock filename="a.ts" contents="abc" />);
    report(container, true);
    const code = container.querySelector("pre code") as Element;
    document.getSelection()?.selectAllChildren(code);
    await drawn(container);
    expect(plain(container)).toBe("abc");
    act(() => {
      document.getSelection()?.removeAllRanges();
      fireEvent(document, new Event("selectionchange"));
    });
    expect(plain(container)).toBeNull();
  });

  // The find bar takes the focus from the page and jumps to a match.
  it("keeps the text find in page stands on until the page has its focus back", async () => {
    const focus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    const { container } = render(<CodeBlock filename="a.ts" contents="a" />);
    report(container, false);
    // A find that jumps as it is typed may bring the block near before it lands on it.
    report(container, true);
    place(container, 200);
    await drawn(container);
    expect(plain(container)).toBe("a");
    focus.mockReturnValue(true);
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(plain(container)).toBeNull());
  });

  it("does not wait for the focus on a block scrolled to, or there as the page opened", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    const scrolled = render(<CodeBlock filename="a.ts" contents="a" />);
    report(scrolled.container, false);
    report(scrolled.container, true);
    place(scrolled.container, 1500);
    await drawn(scrolled.container);
    expect(plain(scrolled.container)).toBeNull();
    const opened = render(<CodeBlock filename="b.ts" contents="b" />);
    report(opened.container, true);
    place(opened.container, 200);
    await drawn(opened.container);
    expect(plain(opened.container)).toBeNull();
  });

  it("is as long as the code, whose first lines alone fill a box that caps its height", () => {
    const long = lines(600);
    // With line numbers the text is one node, which a test DOM builds far faster.
    const draw = (className?: string) =>
      plain(
        render(
          <CodeBlock
            filename="a.ts"
            contents={long}
            lineNumbers
            className={className}
          />,
        ).container,
      );
    expect(draw()).toBe(long);
    expect(draw("my-4 rounded-md")).toBe(long);
    expect(draw("max-h-96 overflow-auto")).toBe(lines(500));
    expect(draw("md:h-full")).toBe(lines(500));
    // The boxes this package hands its own views, whose class says nothing of a height. Missed,
    // a file of 45,000 lines stands in whole and holds the tab.
    for (const fit of ["flow", "pane", "clipped"] as const) {
      expect(draw(partClass("code-block-box", { fit })), fit).toBe(lines(500));
      expect(draw(partClass("patch-view", { fit })), fit).toBe(lines(500));
    }
  });

  it("is written whole by a server, and hydrates as it was written", async () => {
    const long = lines(600);
    const page = (
      <CodeBlock
        filename="a.ts"
        contents={long}
        lineNumbers
        className="max-h-96"
      />
    );
    const root = document.createElement("div");
    root.innerHTML = renderToString(page);
    expect(plain(root)).toBe(long);
    const wrong = vi.spyOn(console, "error").mockImplementation(() => {});
    const recovered = vi.fn();
    document.body.append(root);
    const app = await act(async () =>
      hydrateRoot(root, page, { onRecoverableError: recovered }),
    );
    expect(plain(root)).toBe(long);
    expect(recovered).not.toHaveBeenCalled();
    expect(wrong).not.toHaveBeenCalled();
    act(() => app.unmount());
    root.remove();
  });
});

it("draws a block at once where there is no IntersectionObserver", async () => {
  expect(typeof IntersectionObserver).toBe("undefined");
  render(<CodeBlock filename="a.ts" contents="a" />);
  await waitFor(() => expect(screen.queryByTestId("code-view")).not.toBeNull());
});
