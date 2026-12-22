import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { InfoPopover } from "../src/components/info-popover.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

describe("InfoPopover", () => {
  it("names its button More information unless told otherwise", () => {
    render(<InfoPopover>Tidies each file on save.</InfoPopover>);
    expect(
      screen.getByRole("button", { name: "More information" }),
    ).toBeTruthy();
  });

  // A tooltip never opens on touch; the explanation has to come up on a press
  // (and on Enter or Space, which reach the same click) rather than on hover.
  it("opens its explanation on a click, not on hover", () => {
    render(
      <InfoPopover label="About format on save">
        Tidies each file on save.
      </InfoPopover>,
    );
    const trigger = screen.getByRole("button", {
      name: "About format on save",
    });
    fireEvent.pointerEnter(trigger);
    expect(screen.queryByText("Tidies each file on save.")).toBeNull();
    fireEvent.click(trigger);
    expect(screen.getByText("Tidies each file on save.")).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });
});

// Both its parts are attached to another family's (info-popover.css): the trigger to a ghost
// Button, the explanation to a PopoverContent. Each wins over its host's look as a caller's
// class would, in every state the host draws the property in.
describe("InfoPopover's look", () => {
  it("draws its trigger muted, and the foreground under the pointer, over the ghost button's", () => {
    render(<InfoPopover label="About sizes">Why</InfoPopover>);
    const trigger = screen.getByRole("button", { name: "About sizes" });
    expect(readPart(trigger, "button")).toEqual(
      expect.objectContaining({ variant: "ghost", size: "icon-xs" }),
    );
    expect(partDeclaration(trigger, "color")?.layer).toBe("orz.context");
    expect(partCascaded(trigger, "color")).toBe(
      drawn("button", "text-muted-foreground", "color"),
    );
    expect(partCascaded(trigger, "color", { hover: true })).toBe(
      drawn("button", "text-foreground", "color"),
    );
  });

  it("draws its trigger in the foreground while its explanation is open", () => {
    render(
      <InfoPopover label="About sizes" open>
        Why
      </InfoPopover>,
    );
    const trigger = screen.getByRole("button", { name: "About sizes" });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(partCascaded(trigger, "color")).toBe(
      drawn("button", "text-foreground", "color"),
    );
  });

  it("pads its explanation and sets it at the UI size, over the popover's own padding", () => {
    render(<InfoPopover open>Why</InfoPopover>);
    const content = document.querySelector(
      "[data-slot=info-popover-content]",
    ) as HTMLElement;
    // A popover's surface, whose own padding (orz.default) it outweighs.
    expect(readPart(content, "popover-content")).not.toBeNull();
    for (const [property, classes] of [
      ["padding-top", "p-3"],
      ["padding-left", "p-3"],
      ["font-size", "text-ui"],
    ] as const) {
      expect(partDeclaration(content, property)?.layer, property).toBe(
        "orz.context",
      );
      expect(partCascaded(content, property), property).toBe(
        drawn("popover-content", classes, property),
      );
    }
  });

  it("gives its explanation's padding to a caller's class", () => {
    render(
      <InfoPopover open className="p-2">
        Why
      </InfoPopover>,
    );
    const content = document.querySelector(
      "[data-slot=info-popover-content]",
    ) as HTMLElement;
    expect(partCascaded(content, "padding-top")).toBe(
      drawn("popover-content", "p-2", "padding-top"),
    );
  });
});
