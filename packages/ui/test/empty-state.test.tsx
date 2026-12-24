import { render } from "@testing-library/react";
import { InboxIcon } from "lucide-react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "../src/components/empty-state.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";

describe("EmptyState", () => {
  // lucide's icons are forwardRef objects, not functions, so a check on
  // `typeof icon` would take them for elements.
  it("draws a forwardRef icon component at the state's size", () => {
    const { container } = render(
      <EmptyState icon={InboxIcon} title="Nothing in Archive" />,
    );
    const icon = container.querySelector("svg");
    if (!icon) throw new Error("no icon");
    for (const property of ["width", "height"])
      expect(partCascaded(icon, property)).toBe(
        drawn("empty-state-icon", "size-8", property),
      );
  });

  it("draws each tone and orientation by the state's classes, writing no attribute", () => {
    const { container } = render(
      <EmptyState
        icon={InboxIcon}
        title="Couldn't load"
        tone="destructive"
        orientation="horizontal"
      />,
    );
    const state = container.querySelector("[data-slot=empty-state]");
    if (!state) throw new Error("no state");
    expect(readPart(state, "empty-state")).toEqual({
      tone: "destructive",
      orientation: "horizontal",
    });
    expect(state.hasAttribute("data-tone")).toBe(false);
    expect(state.hasAttribute("data-orientation")).toBe(false);
    expect(partCascaded(state, "display")).toBe("flex");
    const icon = container.querySelector("svg");
    const title = container.querySelector("[data-slot=empty-state-title]");
    if (!icon || !title) throw new Error("no icon or title");
    expect(partCascaded(icon, "width")).toBe(
      drawn("empty-state-icon", "size-5", "width"),
    );
    for (const el of [icon, title])
      expect(partCascaded(el, "color")).toBe(
        drawn("empty-state-icon", "text-destructive-ink", "color"),
      );
  });

  it("draws an element as given", () => {
    const { container } = render(
      <EmptyState icon={<svg className="h-12 w-16" />} title="No notes yet" />,
    );
    expect(container.querySelector("svg")?.getAttribute("class")).toBe(
      "h-12 w-16",
    );
  });
});
