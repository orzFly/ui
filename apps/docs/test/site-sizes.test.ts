// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SIZES_STORAGE_KEY,
  type Sizes,
  setSizes,
  sizesPaintScript,
  useSizes,
} from "../src/site-sizes.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const pointer = () => document.documentElement.getAttribute("data-pointer");

let unmount = () => {};
afterEach(() => {
  unmount();
  vi.restoreAllMocks();
  setSizes("auto");
  localStorage.clear();
});

/** What `useSizes` says in a rendered component, as it says it. */
function renderHook(): { current: Sizes } {
  const result = { current: "auto" as Sizes };
  function Probe() {
    result.current = useSizes();
    return null;
  }
  const container = document.createElement("div");
  const root = createRoot(container);
  act(() => root.render(createElement(Probe)));
  unmount = () => act(() => root.unmount());
  return result;
}

describe("the site's sizes", () => {
  it("puts a pick on <html> and keeps it", () => {
    setSizes("touch");
    expect(pointer()).toBe("coarse");
    expect(localStorage.getItem(SIZES_STORAGE_KEY)).toBe("touch");
    setSizes("pointer");
    expect(pointer()).toBe("fine");
    expect(localStorage.getItem(SIZES_STORAGE_KEY)).toBe("pointer");
  });

  it("keeps nothing for Auto, and leaves the device to decide", () => {
    setSizes("touch");
    setSizes("auto");
    expect(pointer()).toBeNull();
    expect(localStorage.getItem(SIZES_STORAGE_KEY)).toBeNull();
  });

  it("tells a component what was picked", () => {
    const result = renderHook();
    expect(result.current).toBe("auto");
    act(() => setSizes("touch"));
    expect(result.current).toBe("touch");
  });

  it("lasts for this page only when storage refuses it", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("refused");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("refused");
    });
    const result = renderHook();
    act(() => setSizes("touch"));
    expect(pointer()).toBe("coarse");
    expect(result.current).toBe("touch");
  });
});

describe("the sizes paint script", () => {
  const run = () => new Function(sizesPaintScript())();

  it("puts what was kept on <html> before anything renders", () => {
    localStorage.setItem(SIZES_STORAGE_KEY, "touch");
    run();
    expect(pointer()).toBe("coarse");
    document.documentElement.removeAttribute("data-pointer");
    localStorage.setItem(SIZES_STORAGE_KEY, "pointer");
    run();
    expect(pointer()).toBe("fine");
  });

  it("writes nothing for Auto, or for a value it does not know", () => {
    run();
    expect(pointer()).toBeNull();
    localStorage.setItem(SIZES_STORAGE_KEY, "toString");
    run();
    expect(pointer()).toBeNull();
  });
});
