import type { ParsedPatch } from "@pierre/diffs";
import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PatchFiles, parsePatch } from "../src/code-block.tsx";

// pierre hands its root to `containerRef`, and passes null on unmount.
vi.mock("@pierre/diffs/react", () => ({
  CodeView: ({
    containerRef,
  }: {
    containerRef?: (node: HTMLDivElement | null) => void;
  }) => <div ref={containerRef} data-testid="codeview" />,
  MultiFileDiff: () => null,
}));

/** The `(pointer: coarse)` change listeners still attached. */
const live = new Set<unknown>();

beforeEach(() => {
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => {
    const own = query === "(pointer: coarse)";
    return {
      media: query,
      matches: false,
      onchange: null,
      addEventListener: (_: string, listener: unknown) => {
        if (own) live.add(listener);
      },
      removeEventListener: (_: string, listener: unknown) => {
        if (own) live.delete(listener);
      },
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  live.clear();
});

let patches: ParsedPatch[];

beforeAll(async () => {
  const parsed = await parsePatch(
    "--- a.ts\n+++ a.ts\n@@ -1 +1 @@\n-old\n+new\n",
  );
  if (parsed === null) throw new Error("not a patch");
  patches = parsed;
});

const files = (key: string) => (
  <PatchFiles
    key={key}
    patches={patches}
    messages={[null]}
    text=""
    className="max-h-96 overflow-auto"
    renderHeader={() => null}
  />
);

// Each listener holds its view's root, and with it the whole diff DOM: one
// left behind on every mount is never freed.
it("lets go of its pointer listener when it unmounts", async () => {
  const { unmount } = render(files("a"));
  await screen.findByTestId("codeview");
  expect(live.size).toBe(1);
  unmount();
  expect(live.size).toBe(0);
});

it("holds one pointer listener across remounts, in strict mode too", async () => {
  const { rerender, unmount } = render(<StrictMode>{files("a")}</StrictMode>);
  await screen.findByTestId("codeview");
  expect(live.size).toBe(1);
  rerender(<StrictMode>{files("b")}</StrictMode>);
  await screen.findByTestId("codeview");
  expect(live.size).toBe(1);
  unmount();
  expect(live.size).toBe(0);
});
