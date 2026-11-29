import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
} from "../src/components/toolbar.tsx";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

// happy-dom draws nothing, so a height here is worked out from the classes
// that draw it and the tokens each style's stylesheet gives them: the track's
// own height, its padding, and what a segment needs inside it (its type's line
// and its own padding), which, past the room the track leaves, would make the
// track taller than its height.

const read = (file: string) =>
  readFileSync(join(import.meta.dirname, file), "utf8");
const SHEETS = {
  default: [read("../theme.css")],
  raymond: [read("../styles/raymond.css"), read("../theme.css")],
};
type Style = keyof typeof SHEETS;

/** A token in px, as the style sets it, or theme.css where it sets none. */
function token(style: Style, name: string): number {
  for (const sheet of SHEETS[style]) {
    const found = new RegExp(`--${name}:\\s*([\\d.]+)rem;`).exec(sheet);
    if (found) return Number(found[1]) * 16;
  }
  throw new Error(`no --${name}`);
}

/** The utilities that apply under the style, at rest, a style's own last. */
function utilities(el: Element, style: Style): string[] {
  const plain: string[] = [];
  const styled: string[] = [];
  for (const name of el.className.split(/\s+/)) {
    const [variant, utility] = name.split(":");
    if (utility === undefined) plain.push(name);
    else if (variant === style && !utility.includes(":")) styled.push(utility);
  }
  return [...plain, ...styled];
}

const SPACING: Record<string, number> = { "0": 0, "0.5": 2, "1": 4 };

function box(el: Element, style: Style) {
  let height: number | undefined;
  let padding = 0;
  let line: number | undefined;
  let type: string | undefined;
  for (const utility of utilities(el, style)) {
    const [, kind, value = ""] = /^(h|p|py|text)-(.+)$/.exec(utility) ?? [];
    if (kind === "h" && value.startsWith("control"))
      height = token(style, `spacing-${value}`);
    else if ((kind === "p" || kind === "py") && value in SPACING)
      padding = SPACING[value] ?? 0;
    else if (kind === "text" && value.startsWith("ui")) {
      type = utility;
      line = token(style, `text-${value}--line-height`);
    }
  }
  return { height, padding, line, type };
}

/** The height a segment's words and its own padding take. */
function needs(segment: Element, style: Style): number {
  const { line, padding } = box(segment, style);
  if (line === undefined) throw new Error("a segment with no type");
  return line + 2 * padding;
}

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

    it("off a toolbar stands a control's height, a segment's words inside it", () => {
      render(
        <SegmentedControl aria-label="State" defaultValue="open">
          <SegmentedControlItem value="open">Open</SegmentedControlItem>
        </SegmentedControl>,
      );
      const own = box(track(), style);
      const segment = screen.getByRole("button", { name: "Open" });
      // No track: each segment is a key of its own, edge and all.
      expect(own.padding).toBe(0);
      expect(box(segment, style).type).toBe("text-ui-sm");
      if (style === "default") {
        // As tall as a button or a field beside it, its edge inside that.
        expect(own.height).toBe(token(style, "spacing-control"));
        expect(needs(segment, style)).toBeLessThanOrEqual(
          (own.height ?? 0) - 2,
        );
      } else {
        // raymond's run takes its height from its segments' words.
        expect(needs(segment, style)).toBe(
          token(style, "text-ui-sm--line-height") + 8,
        );
      }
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
