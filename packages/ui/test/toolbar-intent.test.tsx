import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "../src/components/dropdown-menu.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "../src/components/split-button.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
} from "../src/components/toolbar.tsx";
import { readPart } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const Icon = () => <svg aria-hidden />;
const settle = () => act(async () => {});

const INTENTS = ["success", "warning", "danger"] as const;
const COLOUR = {
  success: "success",
  warning: "warning",
  danger: "destructive",
} as const;

/** Opens the ⋯ menu as Enter does. */
async function openMore() {
  const more = document.querySelector<HTMLElement>(
    "[data-slot=toolbar-overflow-trigger]",
  );
  if (!more) throw new Error("no ⋯");
  fireEvent.keyDown(more, { key: "Enter" });
  await act(async () => {});
}

const ROWS = [
  "dropdown-menu-item",
  "dropdown-menu-checkbox-item",
  "dropdown-menu-radio-item",
] as const;

/** The intent a menu row carries, whichever kind of row it is. */
function intentOf(item: HTMLElement) {
  for (const row of ROWS) {
    const state = readPart(item, row);
    if (state) return state.intent;
  }
  throw new Error("no menu row");
}

/**
 * The item's intent, and whether its look draws that intent in its colour: the colour it sets,
 * and an icon of its own in it.
 */
function drawn(item: HTMLElement) {
  const intent = intentOf(item);
  const icon = item.appendChild(
    document.createElementNS("http://www.w3.org/2000/svg", "svg"),
  );
  try {
    return {
      intent,
      coloured:
        intent !== undefined &&
        partCascaded(item, "--orz-item-intent") ===
          `var(--orz-${COLOUR[intent]})` &&
        // A picked radio item's is a step nearer the page's ink on dark, and the ink itself on light.
        /^var\(--orz-item-ink(-chosen)?\)$/.test(
          partCascaded(item, "color") ?? "",
        ) &&
        partCascaded(icon, "color") === "inherit",
    };
  } finally {
    icon.remove();
  }
}

function Verdict({ disabled = false }: { disabled?: boolean }) {
  return (
    <Toolbar aria-label="Review">
      <SegmentedControl
        aria-label="Verdict"
        defaultValue="reject"
        disabled={disabled}
      >
        <SegmentedControlItem value="approve" intent="success">
          Approve
        </SegmentedControlItem>
        <SegmentedControlItem value="reject" intent="danger">
          Reject
        </SegmentedControlItem>
      </SegmentedControl>
    </Toolbar>
  );
}

describe("DropdownMenuItem's intent", () => {
  it.each(INTENTS)(
    "draws an item, a check item and a radio item in %s",
    (intent) => {
      render(
        <DropdownMenu open>
          <DropdownMenuContent>
            <DropdownMenuItem intent={intent}>Act</DropdownMenuItem>
            <DropdownMenuCheckboxItem intent={intent} checked>
              Check
            </DropdownMenuCheckboxItem>
            <DropdownMenuRadioGroup value="pick">
              <DropdownMenuRadioItem intent={intent} value="pick">
                Pick
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>,
      );
      for (const item of [
        screen.getByRole("menuitem", { name: "Act" }),
        screen.getByRole("menuitemcheckbox", { name: "Check" }),
        screen.getByRole("menuitemradio", { name: "Pick" }),
      ]) {
        expect(drawn(item)).toEqual({ intent, coloured: true });
      }
    },
  );

  it("draws a destructive item in the danger intent, and a plain one in none", () => {
    render(
      <DropdownMenu open>
        <DropdownMenuContent>
          <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
          <DropdownMenuItem>Open</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    expect(drawn(screen.getByRole("menuitem", { name: "Delete" }))).toEqual({
      intent: "danger",
      coloured: true,
    });
    expect(intentOf(screen.getByRole("menuitem", { name: "Open" }))).toBe(
      undefined,
    );
  });
});

describe("A part moved into the ⋯ menu keeps its intent", () => {
  it.each(INTENTS)(
    "a ToolbarButton in %s, plain or pressed",
    async (intent) => {
      render(
        <Toolbar aria-label="Pull request">
          <ToolbarButton intent={intent}>
            <Icon />
            <ToolbarLabel>Act</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton intent={intent} aria-pressed>
            <Icon />
            <ToolbarLabel>Hold</ToolbarLabel>
          </ToolbarButton>
        </Toolbar>,
      );
      await settle();
      await layout.resize(20);
      await openMore();
      expect(drawn(screen.getByRole("menuitem", { name: "Act" }))).toEqual({
        intent,
        coloured: true,
      });
      expect(
        drawn(screen.getByRole("menuitemcheckbox", { name: "Hold" })),
      ).toEqual({ intent, coloured: true });
    },
  );

  it("a destructive ToolbarButton, in the danger intent", async () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton variant="destructive">
          <Icon />
          <ToolbarLabel>Delete</ToolbarLabel>
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(20);
    await openMore();
    expect(drawn(screen.getByRole("menuitem", { name: "Delete" }))).toEqual({
      intent: "danger",
      coloured: true,
    });
  });

  it("a SplitButtonAction's intent, and a destructive SplitButton's danger", async () => {
    render(
      <Toolbar aria-label="Pull request">
        <SplitButton>
          <SplitButtonAction intent="success">
            <Icon />
            <ToolbarLabel>Merge</ToolbarLabel>
          </SplitButtonAction>
          <SplitButtonMenu triggerLabel="Merge options">
            <DropdownMenuItem>Squash and merge</DropdownMenuItem>
          </SplitButtonMenu>
        </SplitButton>
        <SplitButton variant="destructive">
          <SplitButtonAction>
            <Icon />
            <ToolbarLabel>Close</ToolbarLabel>
          </SplitButtonAction>
          <SplitButtonMenu triggerLabel="Close options">
            <DropdownMenuItem>Close as duplicate</DropdownMenuItem>
          </SplitButtonMenu>
        </SplitButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(20);
    await openMore();
    expect(drawn(screen.getByRole("menuitem", { name: "Merge" }))).toEqual({
      intent: "success",
      coloured: true,
    });
    expect(drawn(screen.getByRole("menuitem", { name: "Close" }))).toEqual({
      intent: "danger",
      coloured: true,
    });
  });

  it("a segment's, on the dropdown's button and as a radio item", async () => {
    render(<Verdict />);
    await settle();
    // Segments: 49 + 42 = 91; the dropdown: 20 + 42 + 6 + 16 = 84.
    await layout.resize(88);
    expect(
      readPart(
        screen.getByRole("button", { name: "Verdict: Reject" }),
        "button",
      )?.intent,
    ).toBe("danger");
    await layout.resize(20);
    await openMore();
    expect(
      screen
        .getAllByRole("menuitemradio")
        .map((item) => [item.textContent, drawn(item)]),
    ).toEqual([
      ["Approve", { intent: "success", coloured: true }],
      ["Reject", { intent: "danger", coloured: true }],
    ]);
  });
});

describe("A disabled part moved into the ⋯ menu stays disabled", () => {
  it("a SegmentedControl disabled whole", async () => {
    render(<Verdict disabled />);
    await settle();
    await layout.resize(20);
    await openMore();
    expect(
      screen
        .getAllByRole("menuitemradio")
        .map((item) => item.hasAttribute("data-disabled")),
    ).toEqual([true, true]);
  });

  it("a SplitButton's variants listed after its command", async () => {
    render(
      <Toolbar aria-label="Pull request">
        <SplitButton overflow="group" disabled>
          <SplitButtonAction>
            <Icon />
            <ToolbarLabel>Merge</ToolbarLabel>
          </SplitButtonAction>
          <SplitButtonMenu triggerLabel="Merge options">
            <DropdownMenuItem>Squash and merge</DropdownMenuItem>
          </SplitButtonMenu>
        </SplitButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(20);
    await openMore();
    expect(
      screen
        .getAllByRole("menuitem")
        .map((item) => [item.textContent, item.hasAttribute("data-disabled")]),
    ).toEqual([
      ["Merge", true],
      ["Merge options", true],
    ]);
  });
});
