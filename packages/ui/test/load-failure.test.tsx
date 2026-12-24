import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  LoadFailure,
  RefreshFailure,
} from "../src/components/load-failure.tsx";
import { readPart } from "../src/names/index.ts";
import { buttonCascaded, buttonPx, px } from "./button-css.ts";
import { drawn, partCascaded } from "./part-css.ts";

describe("LoadFailure", () => {
  it("retries exactly once per click", () => {
    const onRetry = vi.fn();
    render(
      <LoadFailure
        message="Failed."
        detail="boom"
        onRetry={onRetry}
        retrying={false}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("disables the button while retrying", () => {
    const onRetry = vi.fn();
    render(
      <LoadFailure
        message="Failed."
        detail="boom"
        onRetry={onRetry}
        retrying={true}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("puts the raw error on the message line's title, not the button's", () => {
    render(
      <LoadFailure
        message="Failed."
        detail="500 Internal"
        onRetry={() => {}}
        retrying={false}
      />,
    );
    const line = screen.getByText("Failed.");
    expect(line.getAttribute("title")).toBe("500 Internal");
    expect(
      screen.getByRole("button", { name: "Retry" }).getAttribute("title"),
    ).toBeNull();
  });

  it("centres the button on touch, where its hit area leaves it no baseline", () => {
    render(
      <LoadFailure
        message="Failed."
        detail="boom"
        onRetry={() => {}}
        retrying={false}
      />,
    );
    const status = screen.getByRole("status");
    // The UI's own size, whatever the words round it are.
    expect(partCascaded(status, "font-size")).toBe(
      drawn("load-failure", "text-ui", "font-size"),
    );
    expect(partCascaded(status, "align-items")).toBe("baseline");
    expect(partCascaded(status, "align-items", { touch: true })).toBe("center");
    // Its hit area: on touch a ::after of at least the touch spacing each way, and its layout
    // contained, which leaves it no baseline.
    const retry = screen.getByRole("button", { name: "Retry" });
    for (const side of ["min-width", "min-height"])
      expect(buttonPx(retry, side, { touch: true, after: true }), side).toBe(
        px("var(--orz-spacing-touch)"),
      );
    expect(buttonCascaded(retry, "contain", { touch: true })).toBe("layout");
  });
});

describe("LoadFailure with an orientation", () => {
  it("draws an EmptyState in the destructive tone, the detail shown beneath the message", () => {
    render(
      <LoadFailure
        orientation="vertical"
        message="Couldn't load your notes."
        detail="503 Service Unavailable"
        onRetry={() => {}}
        retrying={false}
      />,
    );
    const state = screen.getByRole("status");
    expect(state.dataset.slot).toBe("empty-state");
    expect(readPart(state, "empty-state")).toEqual({
      tone: "destructive",
      orientation: "vertical",
    });
    expect(screen.getByText("Couldn't load your notes.").dataset.slot).toBe(
      "empty-state-title",
    );
    expect(screen.getByText("503 Service Unavailable").dataset.slot).toBe(
      "empty-state-description",
    );
  });

  // A module's address in the raw error ran out of a phone's pane, Retry with it (UI-356).
  it("breaks a raw error that is one long word anywhere", () => {
    render(
      <LoadFailure
        orientation="vertical"
        message="Couldn't load the player."
        detail="Failed to fetch https://app.example/assets/dist-0123456789abcdef.js"
        onRetry={() => {}}
        retrying={false}
      />,
    );
    expect(partCascaded(screen.getByRole("status"), "overflow-wrap")).toBe(
      "anywhere",
    );
  });

  it("wires Retry as the line does: disabled while retrying, reachable through retryRef", () => {
    const onRetry = vi.fn();
    const retryRef = createRef<HTMLButtonElement>();
    const { rerender } = render(
      <LoadFailure
        orientation="horizontal"
        message="Failed."
        detail={undefined}
        onRetry={onRetry}
        retrying={true}
        retryRef={retryRef}
      />,
    );
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retryRef.current).toBe(retry);
    fireEvent.click(retry);
    expect(onRetry).not.toHaveBeenCalled();
    rerender(
      <LoadFailure
        orientation="horizontal"
        message="Failed."
        detail={undefined}
        onRetry={onRetry}
        retrying={false}
        retryRef={retryRef}
      />,
    );
    fireEvent.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("RefreshFailure", () => {
  it("names what failed and says that saved data remains visible, in a sentence that ends in a full stop", () => {
    render(
      <RefreshFailure
        what="the inbox"
        detail="503 Unavailable"
        onRetry={() => {}}
        retrying={false}
      />,
    );

    expect(
      screen.getByText("Couldn't refresh the inbox — showing saved data."),
    ).toBeTruthy();
  });

  it("leaves the raw error out of the sentence, even when there is none", () => {
    const { rerender } = render(
      <RefreshFailure
        what="the inbox"
        detail="503 Unavailable"
        onRetry={() => {}}
        retrying={false}
      />,
    );
    const line = () =>
      screen.getByRole("status").querySelector("span")?.textContent;
    expect(line()).not.toContain("503");
    rerender(
      <RefreshFailure
        what="the inbox"
        detail={undefined}
        onRetry={() => {}}
        retrying={false}
      />,
    );
    expect(line()).toBe("Couldn't refresh the inbox — showing saved data.");
  });

  it("retries exactly once per click", () => {
    const onRetry = vi.fn();
    render(
      <RefreshFailure
        what="the inbox"
        detail="boom"
        onRetry={onRetry}
        retrying={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("disables the button while retrying", () => {
    const onRetry = vi.fn();
    render(
      <RefreshFailure
        what="the inbox"
        detail="boom"
        onRetry={onRetry}
        retrying={true}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("puts the raw error on the message line's title, not the button's", () => {
    render(
      <RefreshFailure
        what="the inbox"
        detail="503 Unavailable"
        onRetry={() => {}}
        retrying={false}
      />,
    );
    const line = screen.getByText(
      "Couldn't refresh the inbox — showing saved data.",
    );

    expect(line.getAttribute("title")).toBe("503 Unavailable");
    expect(
      screen.getByRole("button", { name: "Retry" }).getAttribute("title"),
    ).toBeNull();
  });
});
