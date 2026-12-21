import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { buttonVariants } from "../src/components/button.tsx";
import { DropdownMenuItem } from "../src/components/dropdown-menu.tsx";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "../src/components/split-button.tsx";
import { partClass, readPart } from "../src/names/index.ts";
import {
  buttonCascaded,
  buttonDeclaration,
  buttonPx,
  px,
} from "./button-css.ts";
import { drawnBy } from "./drawn-by.ts";
import { drawn, partCascaded } from "./part-css.ts";
import { compareWeights } from "./specificity.ts";

// The touch spacing, P.
const P = px("var(--spacing-touch)");
const TOUCH = { touch: true } as const;

function Merge({
  disabled,
  menuDisabled,
  size,
  variant,
  onMerge = () => {},
  onSquash = () => {},
}: {
  disabled?: boolean;
  menuDisabled?: boolean;
  size?: "xs" | "sm" | "default" | "lg";
  variant?: "outline" | "ghost";
  onMerge?: () => void;
  onSquash?: () => void;
}) {
  return (
    <SplitButton disabled={disabled} size={size} variant={variant}>
      <SplitButtonAction onClick={onMerge}>Merge</SplitButtonAction>
      <SplitButtonMenu triggerLabel="Merge options" disabled={menuDisabled}>
        <DropdownMenuItem onSelect={onSquash}>
          Squash and merge
        </DropdownMenuItem>
      </SplitButtonMenu>
    </SplitButton>
  );
}

describe("SplitButton", () => {
  it("is two buttons side by side, never one in the other", () => {
    render(<Merge />);
    const group = screen.getByRole("group");
    expect(group.dataset.slot).toBe("button-group");
    expect(readPart(group, "button-group")?.variant).toBe("outline");
    const buttons = screen.getAllByRole("button");
    expect(
      buttons.map((b) => b.getAttribute("aria-label") ?? b.textContent),
    ).toEqual(["Merge", "Merge options"]);
    for (const button of buttons) {
      expect(button.parentElement).toBe(group);
      expect(button.querySelector("button")).toBeNull();
    }
  });

  it("does the usual thing on its command, and opens the others from its arrow", async () => {
    const onMerge = vi.fn();
    const onSquash = vi.fn();
    render(<Merge onMerge={onMerge} onSquash={onSquash} />);
    fireEvent.click(screen.getByRole("button", { name: "Merge" }));
    expect(onMerge).toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("button", { name: "Merge options" }), {
      key: "Enter",
    });
    await act(async () => {});
    fireEvent.click(screen.getByRole("menuitem", { name: "Squash and merge" }));
    expect(onSquash).toHaveBeenCalled();
  });

  // A small button's corners are capped, and joined at the control radius in a group, which the
  // side where the halves meet must still square at every size.
  it.each(["xs", "default"] as const)(
    "is an outline button outside a toolbar, its halves joined, at %s",
    (size) => {
      render(<Merge size={size} />);
      const action = screen.getByRole("button", { name: "Merge" });
      const arrow = screen.getByRole("button", { name: "Merge options" });
      expect(readPart(action, "button")?.variant).toBe("outline");
      const square = drawnBy("rounded-none", "border-top-left-radius");
      const round = drawnBy("rounded-control", "border-top-left-radius");
      for (const corner of ["top-right", "bottom-right"])
        expect(buttonCascaded(action, `border-${corner}-radius`), corner).toBe(
          square,
        );
      for (const corner of ["top-left", "bottom-left"]) {
        expect(buttonCascaded(arrow, `border-${corner}-radius`), corner).toBe(
          square,
        );
        expect(buttonCascaded(action, `border-${corner}-radius`), corner).toBe(
          round,
        );
      }
      // The one focused stands over the other, its ring drawn whole.
      for (const half of [action, arrow]) {
        expect(buttonCascaded(half, "z-index")).toBeUndefined();
        expect(buttonCascaded(half, "z-index", { focusVisible: true })).toBe(
          drawnBy("focus-visible:z-10", "z-index", { focusVisible: true }),
        );
      }
    },
  );

  it("squares the side where its halves meet over a group's joined corners by weight, not by which look loads later", () => {
    render(<Merge size="xs" />);
    for (const [name, corner] of [
      ["Merge", "top-right"],
      ["Merge options", "top-left"],
    ] as const) {
      const half = screen.getByRole("button", { name });
      const property = `border-${corner}-radius`;
      // The same button in a bare group, as any button there is drawn.
      const group = document.createElement("div");
      group.className = partClass("button-group");
      const joined = group.appendChild(document.createElement("button"));
      joined.className = buttonVariants({
        variant: "outline",
        size: readPart(half, "button")?.size,
      });
      document.body.append(group);
      const round = buttonDeclaration(joined, property);
      group.remove();
      const square = buttonDeclaration(half, property);
      if (!round || !square) throw new Error(`nothing sets ${property}`);
      expect([round.layer, square.layer], name).toEqual([
        "orz.context",
        "orz.context",
      ]);
      expect(compareWeights(square.weight, round.weight), name).toBeGreaterThan(
        0,
      );
    }
  });

  it("parts a flat pair's halves by a line in their own colour, and lays an outline's edges as one", () => {
    const line = { pseudo: "::before" } as const;
    const { unmount } = render(<Merge variant="ghost" />);
    const flat = screen.getByRole("button", { name: "Merge options" });
    expect(
      readPart(flat.parentElement as Element, "button-group")?.variant,
    ).toBe("ghost");
    for (const [property, classes] of [
      ["width", "before:w-px"],
      ["background-color", "before:bg-current"],
      ["opacity", "before:opacity-20"],
      ["position", "before:absolute"],
      ["inset-block", "before:inset-y-1.5"],
      ["inset-inline-start", "before:start-0"],
    ] as const)
      expect(partCascaded(flat, property, line), property).toBe(
        drawn("button", classes, property, { tag: "button", ...line }),
      );
    expect(buttonPx(flat, "margin-left")).toBe(0);
    unmount();
    // A fresh tree: happy-dom keeps a match it read under the group's old class.
    render(<Merge />);
    const outlined = screen.getByRole("button", { name: "Merge options" });
    expect(partCascaded(outlined, "width", line)).toBeUndefined();
    expect(buttonPx(outlined, "margin-left")).toBe(-1);
  });

  it("renders its command through asChild as a link", () => {
    render(
      <SplitButton>
        <SplitButtonAction asChild>
          <a href="/pulls/1/merge">Merge</a>
        </SplitButtonAction>
        <SplitButtonMenu triggerLabel="Merge options">
          <DropdownMenuItem>Squash and merge</DropdownMenuItem>
        </SplitButtonMenu>
      </SplitButton>,
    );
    const link = screen.getByRole("link", { name: "Merge" });
    expect(link.getAttribute("href")).toBe("/pulls/1/merge");
    expect(link.hasAttribute("type")).toBe(false);
  });

  it("disables both halves, or the arrow alone", () => {
    const { rerender } = render(<Merge disabled />);
    expect(
      screen
        .getAllByRole("button")
        .map((b) => (b as HTMLButtonElement).disabled),
    ).toEqual([true, true]);
    rerender(<Merge menuDisabled />);
    expect(
      screen
        .getAllByRole("button")
        .map((b) => (b as HTMLButtonElement).disabled),
    ).toEqual([false, true]);
  });

  it("draws each half the touch spacing wide on touch, with no room between them", () => {
    render(<Merge />);
    const arrow = screen.getByRole("button", { name: "Merge options" });
    const action = screen.getByRole("button", { name: "Merge" });
    // Its hit area: on touch a ::after of at least P each way, its layout contained.
    for (const side of ["min-width", "min-height"])
      expect(buttonPx(arrow, side, { ...TOUCH, after: true }), side).toBe(P);
    expect(buttonCascaded(arrow, "contain", TOUCH)).toBe("layout");
    expect(buttonPx(arrow, "min-width", TOUCH)).toBe(P);
    expect(buttonPx(action, "min-width", TOUCH)).toBe(P);
    // An icon size reserves room beside it, which a button group parts nothing with; an
    // outline arrow steps back over the action's edge, so the two edges draw as one.
    for (const [side, length] of [
      ["margin-right", 0],
      ["margin-left", -1],
    ] as const)
      for (const touch of [false, true])
        expect(
          buttonPx(arrow, side, { touch }),
          `${side}${touch ? " on touch" : ""}`,
        ).toBe(length);
  });
});
