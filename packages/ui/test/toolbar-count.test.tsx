import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  SegmentedControl,
  SegmentedControlCount,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarCount,
  ToolbarLabel,
} from "../src/components/toolbar.tsx";
import { readPart } from "../src/names/index.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const settle = () => act(async () => {});
const Icon = () => <svg aria-hidden />;
const classesOf = (el: Element) => el.className.split(/\s+/);

/** Opens a menu as Enter does, and returns its rows' text. */
async function open(trigger: HTMLElement) {
  fireEvent.keyDown(trigger, { key: "Enter" });
  await settle();
  return [...document.querySelectorAll("[role=menu] [role^=menuitem]")].map(
    (item) => item.textContent,
  );
}

const more = () => {
  const trigger = document.querySelector<HTMLElement>(
    "[data-slot=toolbar-overflow-trigger]",
  );
  if (!trigger) throw new Error("no ⋯");
  return trigger;
};

// One look for both parts: the trailing counts' type, muted until its key is
// pressed or its row highlighted, at the end of a menu's row.
const LOOK = [
  "text-ui-sm",
  "tabular-nums",
  "text-muted-foreground",
  "in-aria-pressed:text-[inherit]",
  "in-data-highlighted:text-[inherit]",
  "in-data-[slot=dropdown-menu-radio-item]:ml-auto",
  "in-data-[slot=dropdown-menu-item]:ml-auto",
];

describe("SegmentedControlCount", () => {
  function State() {
    return (
      <SegmentedControl aria-label="State" defaultValue="open">
        <SegmentedControlItem value="open">
          Open<SegmentedControlCount>12</SegmentedControlCount>
        </SegmentedControlItem>
        <SegmentedControlItem value="closed">
          Closed<SegmentedControlCount>340</SegmentedControlCount>
        </SegmentedControlItem>
      </SegmentedControl>
    );
  }

  it("is read with the segment's words, muted until its segment is pressed", () => {
    render(<State />);
    const open = screen.getByRole("button", { name: "Open 12" });
    expect(open.getAttribute("aria-pressed")).toBe("true");
    const count = open.querySelector("[data-slot=segmented-control-count]");
    expect(count && classesOf(count)).toEqual(expect.arrayContaining(LOOK));
    expect(screen.getByRole("button", { name: "Closed 340" })).toBeTruthy();
  });

  it("follows its segment into the dropdown the run collapses to, the button and the menu", async () => {
    render(
      <Toolbar aria-label="Issues">
        <State />
      </Toolbar>,
    );
    await settle();
    // Segments 20 + 28 + 7 + 6 = 61 and 20 + 42 + 21 + 6 = 89; the dropdown 20 + 35 + 16 + 12.
    await layout.resize(100);
    const button = screen.getByRole("button", { name: "State: Open 12" });
    expect(
      button.querySelector("[data-slot=segmented-control-count]"),
    ).not.toBeNull();
    expect(await open(button)).toEqual(["Open 12", "Closed 340"]);
  });

  it("follows its segment into the ⋯", async () => {
    render(
      <Toolbar aria-label="Issues">
        <SegmentedControl
          aria-label="State"
          defaultValue="open"
          collapse="overflow"
        >
          <SegmentedControlItem value="open">
            Open<SegmentedControlCount>12</SegmentedControlCount>
          </SegmentedControlItem>
          <SegmentedControlItem value="closed">
            Closed<SegmentedControlCount>340</SegmentedControlCount>
          </SegmentedControlItem>
        </SegmentedControl>
      </Toolbar>,
    );
    await settle();
    await layout.resize(60);
    expect(await open(more())).toEqual(["Open 12", "Closed 340"]);
  });
});

describe("ToolbarCount", () => {
  function Bar({ icon = true }: { icon?: boolean }) {
    return (
      <Toolbar aria-label="Inbox">
        <ToolbarButton>
          {icon && <Icon />}
          <ToolbarLabel>Muted</ToolbarLabel>
          <ToolbarCount>3</ToolbarCount>
        </ToolbarButton>
        <ToolbarButton aria-pressed>
          <Icon />
          <ToolbarLabel>Reply</ToolbarLabel>
        </ToolbarButton>
      </Toolbar>
    );
  }

  it("is read with the command's words, muted until the command is pressed", async () => {
    render(<Bar />);
    await settle();
    const muted = screen.getByRole("button", { name: "Muted 3" });
    const count = muted.querySelector("[data-slot=toolbar-count]");
    expect(count && classesOf(count)).toEqual(expect.arrayContaining(LOOK));
  });

  it("stays beside the icon while the words hide, the name and the tooltip saying both", async () => {
    render(<Bar />);
    await settle();
    // Full: 20 + 16 + 35 + 7 + 12 = 90 and 77; with the words hidden, 49 and 28.
    await layout.resize(100);
    const muted = screen.getByRole("button", { name: "Muted 3" });
    expect(muted.getAttribute("aria-label")).toBe("Muted 3");
    expect(
      muted
        .querySelector("[data-slot=toolbar-label]")
        ?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(muted.querySelector("[data-slot=toolbar-count]")).not.toBeNull();
    // A text size around the icon and the number, not an icon button's square.
    expect(readPart(muted, "button")?.size).toBe("default");
    expect(
      readPart(screen.getByRole("button", { name: "Reply" }), "button")?.size,
    ).toBe("icon");
    act(() => muted.focus());
    await settle();
    expect(
      document.querySelector("[data-slot=tooltip-content]")?.firstChild
        ?.textContent,
    ).toBe("Muted 3");
  });

  it("keeps its words beside it when there is no icon, a number alone saying nothing", async () => {
    render(<Bar icon={false} />);
    await settle();
    await layout.resize(100);
    const label = document.querySelector("[data-slot=toolbar-label]");
    expect(label?.hasAttribute("aria-hidden")).toBe(false);
  });

  it("stands at the end of the command's row in the ⋯", async () => {
    render(<Bar />);
    await settle();
    await layout.resize(40);
    const rows = await open(more());
    expect(rows).toContain("Muted 3");
    const item = screen.getByRole("menuitem", { name: "Muted 3" });
    expect(item.querySelector("[data-slot=toolbar-count]")).not.toBeNull();
  });
});
