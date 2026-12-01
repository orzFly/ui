import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HtmlBody } from "../src/mail-body.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("HtmlBody", () => {
  it("settles at one height for a message sized to its window", () => {
    let resized = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    render(<HtmlBody srcdoc="<!doctype html><body></body>" remote={false} />);
    const frame = screen.getByTitle<HTMLIFrameElement>("Message");
    const root = frame.contentDocument?.documentElement;
    if (!root) throw new Error("the frame has no document");
    // happy-dom lays nothing out. This document follows its window, as
    // `body{min-height:100vh}` does, and runs one body margin past it; the
    // frame's min-h-24 holds a window of no height at 96px.
    Object.defineProperty(root, "scrollHeight", {
      get: () => (Number.parseFloat(frame.style.height) || 96) + 16,
    });
    fireEvent.load(frame);
    expect(frame.style.height).toBe("112px");
    for (let i = 0; i < 5; i++) {
      act(() => resized());
      expect(frame.style.height).toBe("112px");
    }
  });
});
