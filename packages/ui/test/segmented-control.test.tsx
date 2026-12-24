import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../src/components/button.tsx";
import { DropdownMenuCheckboxItem } from "../src/components/dropdown-menu.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
  SegmentedControlMenu,
} from "../src/components/segmented-control.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
} from "../src/components/toolbar.tsx";
import { readPart } from "../src/names/index.ts";
import { box, needs, token } from "./control-box.ts";
import { drawnBy } from "./drawn-by.ts";
import { drawn, partCascaded, partPx } from "./part-css.ts";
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
  it.each(["xs", "sm", "default"] as const)(
    "on a %s bar is as tall as the commands beside it, in their type",
    async (size) => {
      render(<Bar size={size} />);
      await settle();
      const command = box(screen.getByRole("button", { name: "New" }));
      const own = box(track());
      expect(own.height).toBe(command.height);
      for (const segment of document.querySelectorAll(
        "[data-slot=segmented-control-item]",
      )) {
        expect(box(segment).type).toBe(command.type);
        // More, and the track would grow past the commands' height.
        expect(needs(segment)).toBeLessThanOrEqual(
          (own.height ?? 0) - 2 * own.padding,
        );
      }
    },
  );

  it.each(["xs", "sm", "default"] as const)(
    "off a toolbar at %s is as tall as a button of that size beside it, a segment's words inside it",
    (size) => {
      render(
        <div>
          <SegmentedControl aria-label="State" defaultValue="open" size={size}>
            <SegmentedControlItem value="open">Open</SegmentedControlItem>
          </SegmentedControl>
          <Button size={size}>New</Button>
        </div>,
      );
      const own = box(track());
      const segment = screen.getByRole("button", { name: "Open" });
      expect(own.height).toBe(
        box(screen.getByRole("button", { name: "New" })).height,
      );
      // No track: each segment is a key of its own, edge and all.
      expect(own.padding).toBe(0);
      expect(box(segment).type).toBe("text-ui-sm");
      expect(needs(segment)).toBeLessThanOrEqual((own.height ?? 0) - 2);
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
      const height = partPx(track(), "height");
      expect(height).toBe(
        token(
          size === "default" ? "spacing-control" : `spacing-control-${size}`,
        ),
      );
      expect(partPx(track(), "min-height")).toBe(height);
    },
  );

  it("off a toolbar with no size is a control's height", () => {
    render(
      <SegmentedControl aria-label="State" defaultValue="open">
        <SegmentedControlItem value="open">Open</SegmentedControlItem>
      </SegmentedControl>,
    );
    expect(box(track()).height).toBe(token("spacing-control"));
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
    expect(box(track()).height).toBe(token("spacing-control-sm"));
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
      const commandSize = readPart(command, "button")?.size;
      expect(commandSize).toBeDefined();
      expect(readPart(dropdown, "button")?.size).toBe(commandSize);
      const held = document.querySelector(
        "[data-slot=segmented-control-items]",
      );
      if (!held) throw new Error("no segments held");
      expect(box(held).height).toBe(box(command).height);
    },
  );

  it.each([
    ["comment", undefined],
    ["approve", "success"],
  ] as const)(
    "collapsed with %s chosen, draws its chevron muted, or in the colour of the segment's intent",
    async (value, intent) => {
      render(
        <Toolbar aria-label="Review" size="sm">
          <SegmentedControl aria-label="Verdict" defaultValue={value}>
            <SegmentedControlItem value="approve" intent="success">
              Approve
            </SegmentedControlItem>
            <SegmentedControlItem value="comment">Comment</SegmentedControlItem>
            <SegmentedControlItem value="changes" intent="warning">
              Request changes
            </SegmentedControlItem>
          </SegmentedControl>
        </Toolbar>,
      );
      await settle();
      // Segments 49 + 49 + 105 are 203; the dropdown, 20 + 49 + 6 + 16, is 91.
      await layout.resize(150);
      expect(track().hasAttribute("data-collapsed")).toBe(true);
      const chevron = document.querySelector(
        "[data-slot=segmented-control-chevron]",
      );
      if (!chevron) throw new Error("no chevron");
      expect(readPart(chevron, "segmented-control-chevron")).toEqual({});
      expect(readPart(chevron.parentElement as Element, "button")?.intent).toBe(
        intent,
      );
      expect(partCascaded(chevron, "color")).toBe(
        intent
          ? drawnBy("[&_svg]:text-(--orz-button-ink)", "color", {
              inside: "svg",
            })
          : drawn(
              "segmented-control-chevron",
              "text-muted-foreground",
              "color",
              {
                tag: "span",
              },
            ),
      );
    },
  );
});

describe("SegmentedControlMenu", () => {
  function Mode({
    onAmoled = () => {},
    inBar = false,
    disabled = false,
    menuDisabled = false,
  }: {
    onAmoled?: (on: boolean) => void;
    inBar?: boolean;
    disabled?: boolean;
    menuDisabled?: boolean;
  }) {
    const [amoled, setAmoled] = useState(false);
    const control = (
      <SegmentedControl
        aria-label="Mode"
        defaultValue="system"
        disabled={disabled}
      >
        <SegmentedControlItem value="system">Auto</SegmentedControlItem>
        <SegmentedControlItem value="light">Light</SegmentedControlItem>
        <SegmentedControlItem value="dark">Dark</SegmentedControlItem>
        <SegmentedControlMenu aria-label="Mode options" disabled={menuDisabled}>
          <DropdownMenuCheckboxItem
            checked={amoled}
            onCheckedChange={(on) => {
              setAmoled(on);
              onAmoled(on);
            }}
          >
            Use AMOLED
          </DropdownMenuCheckboxItem>
        </SegmentedControlMenu>
      </SegmentedControl>
    );
    return inBar ? <Toolbar aria-label="View">{control}</Toolbar> : control;
  }

  const key = () => screen.getByRole("button", { name: "Mode options" });

  /** Opens a menu as Enter does, and returns its items' text, separators as "—". */
  async function open(trigger: HTMLElement) {
    fireEvent.keyDown(trigger, { key: "Enter" });
    await settle();
    return [
      ...document.querySelectorAll(
        "[role=menu] [role^=menuitem], [role=menu] [role=separator]",
      ),
    ].map((item) =>
      item.getAttribute("role") === "separator" ? "—" : item.textContent,
    );
  }

  it("ends the run with a key joined to the segments, which is no choice", () => {
    render(<Mode />);
    const track = document.querySelector("[data-slot=segmented-control]");
    expect(track?.lastElementChild).toBe(key());
    expect(key().getAttribute("aria-haspopup")).toBe("menu");
    expect(key().hasAttribute("aria-pressed")).toBe(false);
    // Joined edge over edge, the run's end rounded on it.
    expect(partPx(key(), "margin-left")).toBe(-1);
    for (const corner of ["top-right", "bottom-right"])
      expect(partCascaded(key(), `border-${corner}-radius`), corner).toBe(
        drawn(
          "segmented-control-menu",
          "last:rounded-e-control",
          `border-${corner}-radius`,
          { tag: "button" },
        ),
      );
  });

  it("stays as narrow as its chevron where the run stretches", () => {
    render(<Mode />);
    const track = document.querySelector<HTMLElement>(
      "[data-slot=segmented-control]",
    );
    if (!track) throw new Error("no track");
    // The segments, as auto tracks, share the room; a min-content one does not.
    expect(partCascaded(track, "grid-template-columns")).toBe(
      drawn(
        "segmented-control",
        "grid-cols-[repeat(var(--orz-segments,1),auto)_min-content]",
        "grid-template-columns",
        { tag: "fieldset" },
      ),
    );
    expect(track.style.getPropertyValue("--orz-segments")).toBe("3");
  });

  it("opens its menu, held while it is open, and its items act", async () => {
    const onAmoled = vi.fn();
    render(<Mode onAmoled={onAmoled} />);
    // The open menu hides the page from a screen reader, the key with it.
    const trigger = key();
    expect(await open(trigger)).toEqual(["Use AMOLED"]);
    expect(trigger.getAttribute("data-state")).toBe("open");
    expect(partCascaded(trigger, "background-color")).toBe(
      drawn(
        "segmented-control-menu",
        "data-[state=open]:bg-key-held",
        "background-color",
        { tag: "button", attributes: { "data-state": "open" } },
      ),
    );
    fireEvent.click(
      screen.getByRole("menuitemcheckbox", { name: "Use AMOLED" }),
    );
    await settle();
    expect(onAmoled).toHaveBeenCalledWith(true);
    expect(trigger.getAttribute("data-state")).toBe("closed");
    expect(document.activeElement).toBe(trigger);
  });

  it("in a Toolbar's dropdown, follows the choices after a separator", async () => {
    render(<Mode inBar />);
    await settle();
    // Segments 28 + 35 + 28 and the key's 16 are 107; the dropdown,
    // 20 + 28 + 6 + 16, is 70.
    await layout.resize(80);
    expect(
      document
        .querySelector("[data-slot=segmented-control]")
        ?.hasAttribute("data-collapsed"),
    ).toBe(true);
    expect(
      await open(screen.getByRole("button", { name: "Mode: Auto" })),
    ).toEqual(["Auto", "Light", "Dark", "—", "Use AMOLED"]);
  });

  /** Each item's text and whether it is disabled, in a menu `open` has opened. */
  const items = () =>
    [...document.querySelectorAll("[role=menu] [role^=menuitem]")].map(
      (item) => [item.textContent, item.hasAttribute("data-disabled")],
    );

  const more = () => {
    const trigger = document.querySelector<HTMLElement>(
      "[data-slot=toolbar-overflow-trigger]",
    );
    if (!trigger) throw new Error("no ⋯");
    return trigger;
  };

  /** A mouse's press, which reaches a button its fieldset disables. */
  const press = async (trigger: HTMLElement) => {
    fireEvent.pointerDown(trigger, {
      button: 0,
      ctrlKey: false,
      pointerType: "mouse",
    });
    await settle();
  };

  it("disabled with its run, opens nothing when pressed", async () => {
    render(<Mode disabled />);
    await press(key());
    expect(document.querySelector("[role=menu]")).toBeNull();
    expect(key().getAttribute("data-state")).toBe("closed");
  });

  it("disabled with its run, its items are disabled in the ⋯ menu", async () => {
    render(<Mode inBar disabled />);
    await settle();
    await layout.resize(40);
    await open(more());
    expect(items()).toEqual([
      ["Auto", true],
      ["Light", true],
      ["Dark", true],
      ["Use AMOLED", true],
    ]);
  });

  it("disabled with its run, its dropdown opens nothing when pressed", async () => {
    render(<Mode inBar disabled />);
    await settle();
    await layout.resize(80);
    await press(screen.getByRole("button", { name: "Mode: Auto" }));
    expect(document.querySelector("[role=menu]")).toBeNull();
  });

  it("disabled on its own, its items are disabled in a Toolbar's dropdown", async () => {
    render(<Mode inBar menuDisabled />);
    await settle();
    await layout.resize(80);
    await open(screen.getByRole("button", { name: "Mode: Auto" }));
    expect(items()).toEqual([
      ["Auto", false],
      ["Light", false],
      ["Dark", false],
      ["Use AMOLED", true],
    ]);
  });

  it("disabled on its own, its items are disabled in the ⋯ menu", async () => {
    render(<Mode inBar menuDisabled />);
    await settle();
    await layout.resize(40);
    await open(more());
    expect(items()).toEqual([
      ["Auto", false],
      ["Light", false],
      ["Dark", false],
      ["Use AMOLED", true],
    ]);
  });

  it("in the ⋯ menu, follows the choices after a separator", async () => {
    render(<Mode inBar />);
    await settle();
    await layout.resize(40);
    const more = document.querySelector<HTMLElement>(
      "[data-slot=toolbar-overflow-trigger]",
    );
    if (!more) throw new Error("no ⋯");
    const items = await open(more);
    expect(items.slice(items.indexOf("Auto"))).toEqual([
      "Auto",
      "Light",
      "Dark",
      "—",
      "Use AMOLED",
    ]);
  });
});
