import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { SaveBar } from "../src/components/save-bar.tsx";
import { drawn, partCascaded } from "./part-css.ts";

const inForm = (bar: ReactNode, onSubmit = vi.fn()) =>
  render(
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {bar}
    </form>,
  );

describe("SaveBar", () => {
  it("submits the form it is in, and discards without submitting", () => {
    const onSubmit = vi.fn();
    const onDiscard = vi.fn();
    inForm(
      <SaveBar dirty onDiscard={onDiscard} saveLabel="Save plan" />,
      onSubmit,
    );
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onDiscard).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("holds both buttons back while there is nothing to save, or a save is on its way", () => {
    const { rerender } = inForm(<SaveBar dirty={false} onDiscard={vi.fn()} />);
    const buttons = () => screen.getAllByRole("button") as HTMLButtonElement[];
    expect(buttons().map((b) => b.disabled)).toEqual([true, true]);
    rerender(
      <form>
        <SaveBar dirty pending onDiscard={vi.fn()} />
      </form>,
    );
    expect(buttons().map((b) => b.disabled)).toEqual([true, true]);
    rerender(
      <form>
        <SaveBar dirty onDiscard={vi.fn()} />
      </form>,
    );
    expect(buttons().map((b) => b.disabled)).toEqual([false, false]);
  });

  // A live region announces what changes in it once it is there; one mounted
  // with its words is often not read at all.
  it("keeps its status mounted while clean, and says what is unsaved", () => {
    const { rerender } = inForm(<SaveBar dirty={false} onDiscard={vi.fn()} />);
    expect(screen.getByRole("status").textContent).toBe("");
    rerender(
      <form>
        <SaveBar dirty onDiscard={vi.fn()} dirtyLabel="2 unsaved changes" />
      </form>,
    );
    expect(screen.getByRole("status").textContent).toBe("2 unsaved changes");
  });

  // Each form is read on a bar drawn afresh: happy-dom keeps what a selector matched.
  it("sticks to the foot of its scroller with a fine pointer only", () => {
    const bar = (container: HTMLElement) => {
      const found = container.querySelector("[data-slot=save-bar]");
      if (!found) throw new Error("no save-bar");
      return found;
    };
    const sticky = inForm(<SaveBar dirty onDiscard={vi.fn()} />);
    const held = bar(sticky.container);
    expect(partCascaded(held, "position")).toBe("sticky");
    expect(partCascaded(held, "bottom")).toBe("0");
    expect(partCascaded(held, "position", { touch: true })).toBe("static");
    expect(partCascaded(held, "border-top-width")).toBe(
      drawn("save-bar", "border-t", "border-top-width"),
    );
    sticky.unmount();
    const { container } = inForm(
      <SaveBar dirty onDiscard={vi.fn()} sticky={false} />,
    );
    const row = bar(container);
    expect(partCascaded(row, "position")).toBeUndefined();
    expect(partCascaded(row, "position", { touch: true })).toBeUndefined();
    expect(partCascaded(row, "border-top-width")).toBeUndefined();
  });
});
