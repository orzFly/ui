import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, type ButtonVariant } from "../src/components/button.tsx";
import { ToolbarButton } from "../src/components/toolbar.tsx";
import { type ButtonQuery, buttonCascaded } from "./button-css.ts";
import { drawnBy } from "./drawn-by.ts";

// At rest, and under the pointer and held down, where what stays on holds too: Tailwind writes
// aria-* after those.
const STATES: ButtonQuery[] = [{}, { hover: true }, { active: true }];

/** What each look draws while held down, open on its menu, or kept on. */
const SUNK: Record<ButtonVariant, [property: string, classes: string][]> = {
  default: [
    ["background-color", "bg-(--orz-button-held)"],
    ["--tw-shadow", "shadow-pressed-solid"],
  ],
  destructive: [
    ["background-color", "bg-(--orz-button-held)"],
    ["--tw-shadow", "shadow-pressed-solid"],
  ],
  secondary: [
    ["background-color", "bg-raised-held"],
    ["--tw-shadow", "shadow-raised-held"],
  ],
  outline: [
    ["background-color", "bg-(--orz-button-shade)"],
    ["--tw-shadow", "shadow-pressed"],
  ],
  ghost: [
    ["background-color", "bg-(--orz-button-shade)"],
    ["color", "text-foreground"],
    ["--tw-shadow", "shadow-pressed"],
  ],
  link: [],
};
const FACED = (Object.keys(SUNK) as ButtonVariant[]).filter(
  (variant) => SUNK[variant].length > 0,
);

const sinks = (
  el: Element,
  variant: ButtonVariant,
  states: ButtonQuery[] = STATES,
) => {
  for (const state of states)
    for (const [property, classes] of SUNK[variant])
      expect(
        buttonCascaded(el, property, state),
        `${variant} ${property} ${JSON.stringify(state)}`,
      ).toBe(drawnBy(classes, property));
};

describe("a button that is held", () => {
  it.each(FACED)("sinks: %s, held, open on its menu or kept on", (variant) => {
    render(<Button variant={variant}>Wrap lines</Button>);
    const button = screen.getByRole("button", { name: "Wrap lines" });
    sinks(button, variant, [{ active: true }]);
    for (const attribute of ["aria-expanded", "aria-pressed"]) {
      button.setAttribute(attribute, "true");
      sinks(button, variant);
      button.removeAttribute(attribute);
    }
  });

  // What it opens is placed on it while it is held, and would land a pixel off.
  it("drops a pixel, words and all, but stays put where it opens something, or is a link", () => {
    render(
      <>
        <Button>Save</Button>
        <Button aria-haspopup="menu">More</Button>
        <Button variant="link">Docs</Button>
      </>,
    );
    const held = { active: true } as const;
    const drop = (name: string, state: ButtonQuery) =>
      buttonCascaded(
        screen.getByRole("button", { name }),
        "--tw-translate-y",
        state,
      );
    expect(drop("Save", held)).toBe("var(--orz-translate-press)");
    expect(drop("Save", {})).toBeUndefined();
    expect(drop("More", held)).toBeUndefined();
    expect(drop("Docs", held)).toBeUndefined();
  });

  it("stays sunk as a toolbar's command too, a ghost button by default", () => {
    render(
      <ToolbarButton aria-label="Wrap lines" aria-pressed>
        <svg aria-hidden />
      </ToolbarButton>,
    );
    sinks(screen.getByRole("button", { name: "Wrap lines" }), "ghost");
  });
});
