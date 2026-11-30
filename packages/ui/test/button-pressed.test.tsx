import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import { ToolbarButton } from "../src/components/toolbar.tsx";

const classesOf = (el: Element) => el.className.split(/\s+/);

describe("a ghost button that stays on", () => {
  it("draws the held key from aria-pressed itself", () => {
    render(
      <Button variant="ghost" aria-pressed>
        Wrap lines
      </Button>,
    );
    expect(
      classesOf(screen.getByRole("button", { name: "Wrap lines" })),
    ).toContain("aria-pressed:pressed-cue");
  });

  it("draws it for a toolbar's command too, a ghost button by default", () => {
    render(
      <ToolbarButton aria-label="Wrap lines" aria-pressed>
        <svg aria-hidden />
      </ToolbarButton>,
    );
    expect(
      classesOf(screen.getByRole("button", { name: "Wrap lines" })),
    ).toContain("aria-pressed:pressed-cue");
  });

  it("leaves the other variants' own looks alone", () => {
    render(
      <Button variant="outline" aria-pressed>
        Bold
      </Button>,
    );
    expect(
      classesOf(screen.getByRole("button", { name: "Bold" })),
    ).not.toContain("aria-pressed:pressed-cue");
  });
});
