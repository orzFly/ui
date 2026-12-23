import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { mergeRefs } from "../src/lib/utils.ts";

describe("mergeRefs", () => {
  it("hands its element to every ref given, and clears each on cleanup", () => {
    const object = createRef<HTMLElement>();
    const plain = vi.fn();
    const cleanup = vi.fn();
    const cleaning = vi.fn(() => cleanup);
    const el = document.createElement("div");
    const clear = mergeRefs<HTMLElement>(
      object,
      undefined,
      plain,
      cleaning,
    )(el);
    expect(object.current).toBe(el);
    expect(plain).toHaveBeenLastCalledWith(el);
    expect(cleaning).toHaveBeenLastCalledWith(el);
    if (typeof clear !== "function") throw new Error("no cleanup");
    clear();
    expect(object.current).toBeNull();
    // A ref that hands back no cleanup is told by null, as React tells it.
    expect(plain).toHaveBeenLastCalledWith(null);
    // One that does is not called again.
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(cleaning).toHaveBeenCalledTimes(1);
  });
});
