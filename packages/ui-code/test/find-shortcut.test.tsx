import { fireEvent, render, screen } from "@testing-library/react";
import { type Ref, useImperativeHandle } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { CodeBlock } from "../src/code-block.tsx";

const panel = vi.hoisted(() => ({
  open: false,
  opened: 0,
  own: [] as unknown[],
}));

vi.mock("@pierre/diffs", () => ({ registerCustomTheme: () => {} }));
vi.mock("@pierre/diffs/react", () => ({
  CodeView: ({
    ref,
    className,
    containerRef,
    options,
  }: {
    ref: Ref<unknown>;
    className?: string;
    containerRef: (node: HTMLElement | null) => void;
    options: { searchOptions?: { disableShortcuts?: boolean } };
  }) => {
    panel.own.push(options.searchOptions?.disableShortcuts);
    useImperativeHandle(ref, () => ({
      isSearchOpen: () => panel.open,
      openSearch: () => {
        panel.open = true;
        panel.opened++;
      },
      getInstance: () => undefined,
    }));
    return <div ref={containerRef} className={className} data-testid="view" />;
  },
}));

afterEach(() => {
  Object.assign(panel, { open: false, opened: 0, own: [] });
  vi.restoreAllMocks();
});

/** A block whose view holds `content` px of lines in a box `box` px tall. */
async function view(content: number, box: number, overflowY: string) {
  render(
    <CodeBlock
      filename="a.ts"
      contents="a"
      lineNumbers
      className="max-h-96 overflow-auto"
    />,
  );
  const root = await screen.findByTestId("view");
  root.style.overflowY = overflowY;
  Object.defineProperty(root, "scrollHeight", { value: content });
  Object.defineProperty(root, "clientHeight", { value: box });
  return root;
}

/** Presses Ctrl+F, or another chord, in `root`: whether it is left to the browser. */
const press = (root: Element, chord: KeyboardEventInit = {}) =>
  fireEvent.keyDown(root, { key: "f", code: "KeyF", ctrlKey: true, ...chord });

it("leaves Ctrl+F to the browser in a block drawn whole", async () => {
  const root = await view(200, 200, "auto");
  expect(press(root)).toBe(true);
  expect(panel.opened).toBe(0);
  // pierre would have taken it before anything here.
  expect(new Set(panel.own)).toEqual(new Set([true]));
});

it("leaves it to the browser in a box that is cut and does not scroll", async () => {
  expect(press(await view(2000, 400, "hidden"))).toBe(true);
  expect(panel.opened).toBe(0);
});

it("opens the view's panel in a box that scrolls, and lets a second press through", async () => {
  const root = await view(2000, 400, "auto");
  expect(press(root)).toBe(false);
  expect(panel.opened).toBe(1);
  // The panel's field has the focus now, and would take the chord itself.
  const field = document.createElement("input");
  field.addEventListener("keydown", (event) => event.preventDefault());
  root.append(field);
  expect(press(field)).toBe(true);
  expect(panel.opened).toBe(1);
});

it("takes no other chord", async () => {
  const root = await view(2000, 400, "auto");
  for (const chord of [
    { ctrlKey: false },
    { shiftKey: true },
    { altKey: true },
    { key: "g", code: "KeyG" },
  ]) {
    expect(press(root, chord), JSON.stringify(chord)).toBe(true);
  }
  expect(panel.opened).toBe(0);
});

it("takes ⌘F rather than Ctrl+F on an Apple keyboard", async () => {
  vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  const root = await view(2000, 400, "auto");
  expect(press(root)).toBe(true);
  expect(press(root, { ctrlKey: false, metaKey: true })).toBe(false);
});
