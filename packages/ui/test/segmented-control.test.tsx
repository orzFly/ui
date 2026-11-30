import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
} from "../src/components/toolbar.tsx";
import { box, needs, token } from "./control-box.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const settle = () => act(async () => {});

function Bar({ size }: { size: "xs" | "sm" | "default" }) {
  return (
    <Toolbar aria-label="Issues" size={size}>
      <SegmentedControl aria-label="State" defaultValue="open">
        <SegmentedControlItem value="open">Open</SegmentedControlItem>
        <SegmentedControlItem value="closed">Closed</SegmentedControlItem>
        <SegmentedControlItem value="all">All</SegmentedControlItem>
      </SegmentedControl>
      <ToolbarButton>
        <ToolbarLabel>New</ToolbarLabel>
      </ToolbarButton>
    </Toolbar>
  );
}

const track = () => {
  const found = document.querySelector("[data-slot=segmented-control]");
  if (!found) throw new Error("no track");
  return found;
};

describe("SegmentedControl's size", () => {
  describe.each(["default", "raymond"] as const)("under %s", (style) => {
    it.each(["xs", "sm", "default"] as const)(
      "on a %s bar is as tall as the commands beside it, in their type",
      async (size) => {
        render(<Bar size={size} />);
        await settle();
        const command = box(screen.getByRole("button", { name: "New" }), style);
        const own = box(track(), style);
        expect(own.height).toBe(command.height);
        for (const segment of document.querySelectorAll(
          "[data-slot=segmented-control-item]",
        )) {
          expect(box(segment, style).type).toBe(command.type);
          // More, and the track would grow past the commands' height.
          expect(needs(segment, style)).toBeLessThanOrEqual(
            (own.height ?? 0) - 2 * own.padding,
          );
        }
        // With no track drawn, a segment is the commands' height itself.
        if (style === "raymond") expect(own.padding).toBe(0);
      },
    );

    it.each(["xs", "sm", "default"] as const)(
      "off a toolbar at %s is as tall as a button of that size beside it, a segment's words inside it",
      (size) => {
        render(
          <div>
            <SegmentedControl
              aria-label="State"
              defaultValue="open"
              size={size}
            >
              <SegmentedControlItem value="open">Open</SegmentedControlItem>
            </SegmentedControl>
            <Button size={size}>New</Button>
          </div>,
        );
        const own = box(track(), style);
        const segment = screen.getByRole("button", { name: "Open" });
        expect(own.height).toBe(
          box(screen.getByRole("button", { name: "New" }), style).height,
        );
        // No track: each segment is a key of its own, edge and all.
        expect(own.padding).toBe(0);
        expect(box(segment, style).type).toBe("text-ui-sm");
        expect(needs(segment, style)).toBeLessThanOrEqual(
          (own.height ?? 0) - (style === "default" ? 2 : 0),
        );
      },
    );

    // A menu's header over a list that runs out of room is such a column.
    it.each(["xs", "sm", "default"] as const)(
      "at %s keeps its height where a column runs short of room",
      (size) => {
        render(
          <SegmentedControl aria-label="State" defaultValue="open" size={size}>
            <SegmentedControlItem value="open">Open</SegmentedControlItem>
          </SegmentedControl>,
        );
        const height = track()
          .className.split(/\s+/)
          .find((name) => /^h-control/.test(name));
        expect(height).toBeDefined();
        expect(track().className.split(/\s+/)).toContain(`min-${height}`);
      },
    );

    it("off a toolbar with no size is a control's height", () => {
      render(
        <SegmentedControl aria-label="State" defaultValue="open">
          <SegmentedControlItem value="open">Open</SegmentedControlItem>
        </SegmentedControl>,
      );
      expect(box(track(), style).height).toBe(token(style, "spacing-control"));
    });

    it("in a toolbar takes the size it is given over the bar's", async () => {
      render(
        <Toolbar aria-label="Issues" size="xs">
          <SegmentedControl aria-label="State" defaultValue="open" size="sm">
            <SegmentedControlItem value="open">Open</SegmentedControlItem>
          </SegmentedControl>
        </Toolbar>,
      );
      await settle();
      expect(box(track(), style).height).toBe(
        token(style, "spacing-control-sm"),
      );
    });
  });

  it.each(["xs", "sm", "default"] as const)(
    "on a %s bar collapses to a dropdown of the bar's size, its segments held at the track's height",
    async (size) => {
      render(<Bar size={size} />);
      await settle();
      // Segments 28 + 42 + 21 and New 38 are 129; the dropdown,
      // 20 + 28 + 6 + 16, and New are 108.
      await layout.resize(115);
      expect(track().hasAttribute("data-collapsed")).toBe(true);
      const dropdown = screen.getByRole("button", { name: "State: Open" });
      const command = screen.getByRole("button", { name: "New" });
      expect(dropdown.dataset.size).toBe(command.dataset.size);
      const held = document.querySelector(
        "[data-slot=segmented-control-items]",
      );
      if (!held) throw new Error("no segments held");
      expect(box(held, "default").height).toBe(box(command, "default").height);
    },
  );
});
