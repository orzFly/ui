import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isApplePlatform,
  isFirefox,
  isTouchWebKit,
} from "../src/lib/platform.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

const stub = (platform: string, userAgentData?: { platform: string }) =>
  vi.stubGlobal("navigator", { platform, userAgentData });

describe("isApplePlatform", () => {
  it.each(["MacIntel", "iPhone", "iPad"])("is true on %s", (platform) => {
    stub(platform);
    expect(isApplePlatform()).toBe(true);
  });

  it("reads userAgentData first", () => {
    stub("", { platform: "macOS" });
    expect(isApplePlatform()).toBe(true);
    stub("MacIntel", { platform: "Windows" });
    expect(isApplePlatform()).toBe(false);
  });

  it.each(["Win32", "Linux x86_64"])("is false on %s", (platform) => {
    stub(platform);
    expect(isApplePlatform()).toBe(false);
  });
});

describe("isTouchWebKit", () => {
  const supports = (answer: (value: string) => boolean) =>
    vi.stubGlobal("CSS", {
      supports: (property: string, value: string) =>
        property === "-webkit-touch-callout" && answer(value),
    });

  it("goes by a property only an iPhone's and an iPad's browsers know", () => {
    supports((value) => value === "none");
    expect(isTouchWebKit()).toBe(true);
    supports(() => false);
    expect(isTouchWebKit()).toBe(false);
  });

  it("does not take a DOM that knows every value for one", () => {
    supports(() => true);
    expect(isTouchWebKit()).toBe(false);
  });

  it("is false with no CSS to ask, as on a server", () => {
    vi.stubGlobal("CSS", undefined);
    expect(isTouchWebKit()).toBe(false);
  });
});

describe("isFirefox", () => {
  const supports = (answer: (value: string) => boolean) =>
    vi.stubGlobal("CSS", {
      supports: (property: string, value: string) =>
        property === "-moz-orient" && answer(value),
    });

  it("goes by a property only Firefox knows", () => {
    supports((value) => value === "inline");
    expect(isFirefox()).toBe(true);
    supports(() => false);
    expect(isFirefox()).toBe(false);
  });

  it("does not take a DOM that knows every value for one, nor a server", () => {
    supports(() => true);
    expect(isFirefox()).toBe(false);
    vi.stubGlobal("CSS", undefined);
    expect(isFirefox()).toBe(false);
  });
});
