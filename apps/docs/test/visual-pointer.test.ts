// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type Pointer,
  pointerArgs,
  pointerCheck,
} from "../../../scripts/visual-pointer.ts";

// visual-check.ts captures the built site under each pointer in a browser launched as that
// pointer, and checks each page before it captures it.

describe("a capture's pointer", () => {
  it("is set at launch, the pointer and its hover together", () => {
    expect(pointerArgs("coarse")).toEqual([
      "--blink-settings=primaryHoverType=1,availableHoverTypes=1,primaryPointerType=2,availablePointerTypes=2",
    ]);
    expect(pointerArgs("fine")).toEqual([
      "--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
    ]);
    // Storybook's captures force it with a data-pointer ancestor, in the browser as it comes.
    expect(pointerArgs(undefined)).toEqual([]);
  });
});

describe("the check before a capture", () => {
  afterEach(() => vi.restoreAllMocks());

  /** The page as a browser launched as `browser` draws it. */
  function drawnFor(browser: Pointer) {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches:
            query === "(pointer: coarse)"
              ? browser === "coarse"
              : query === "(hover: hover)" && browser === "fine",
        }) as MediaQueryList,
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        const touch =
          browser === "coarse" &&
          this.className.split(" ").includes("touch:min-h-touch");
        return DOMRect.fromRect({ width: 0, height: touch ? 36 : 0 });
      },
    );
  }

  // In the global scope, as the page runs what it is handed.
  // biome-ignore lint/security/noGlobalEval: the expression is what the browser is handed
  const evaluate = globalThis.eval;
  const run = (pointer: Pointer) => evaluate(pointerCheck(pointer));

  it.each(["fine", "coarse"] as const)(
    "passes a page drawn for a %s pointer, and leaves nothing behind",
    (pointer) => {
      drawnFor(pointer);
      expect(run(pointer)).toBeNull();
      expect(document.body.children).toHaveLength(0);
    },
  );

  it("names what is wrong when the browser draws for the other pointer", () => {
    drawnFor("fine");
    expect(run("coarse")).toBe(
      "not drawn for a coarse pointer: (pointer: coarse) is false, (hover: hover) is true, a touch:min-h-touch box is 0px tall",
    );
  });
});
