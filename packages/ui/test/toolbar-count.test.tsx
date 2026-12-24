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
import { type PartName, partClass, readPart } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const settle = () => act(async () => {});
const Icon = () => <svg aria-hidden />;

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

// One look for both parts, the shared count (css/shared/toolbar.css): the
// trailing counts' type, muted until its key is pressed or held on or its row
// highlighted or disabled, at the end of a menu's row.
const TYPE = [
  ["font-size", "text-ui-sm"],
  ["font-weight", "font-normal"],
  ["font-variant-numeric", "tabular-nums"],
] as const;

/** `count`, a part of `part`, drawn as the shared count where it stands. */
function expectCount(count: Element | null, part: PartName) {
  if (!count) throw new Error(`no ${part}`);
  expect(readPart(count, part)).not.toBeNull();
  for (const [property, from] of TYPE)
    expect(partCascaded(count, property), property).toBe(
      drawn(part, from, property),
    );
  // A pressed command is sunk, and its count takes its words' colour there; a chosen segment is a
  // block, on which a muted one still reads.
  const pressed =
    part === "toolbar-count" &&
    count.closest("[aria-pressed=true], [data-state=on]");
  expect(partCascaded(count, "color")).toBe(
    pressed ? "inherit" : drawn(part, "text-muted-foreground", "color"),
  );
}

/**
 * A bare count of `part` inside an element with `attributes`, a row's or a
 * key's state: what the count draws there, read from a tree of its own.
 */
function within(
  part: PartName,
  tag: string,
  attributes: Record<string, string>,
  className = "",
) {
  const holder = document.createElement(tag);
  holder.className = className;
  for (const [name, value] of Object.entries(attributes))
    holder.setAttribute(name, value);
  const count = holder.appendChild(document.createElement("span"));
  count.className = partClass(part);
  document.body.append(holder);
  try {
    return {
      color: partCascaded(count, "color"),
      "margin-left": partCascaded(count, "margin-left"),
    };
  } finally {
    holder.remove();
  }
}

describe.each(["segmented-control-count", "toolbar-count"] as const)(
  "%s, a count after a label",
  (part) => {
    it("takes the words' colour on a key pressed or held on, in a highlighted row and a disabled one", () => {
      for (const [tag, attributes] of [
        ["button", { "aria-pressed": "true" }],
        ["button", { "data-state": "on" }],
        ["div", { "data-highlighted": "" }],
        ["button", { disabled: "" }],
      ] as const)
        expect(
          within(part, tag, attributes).color,
          JSON.stringify(attributes),
        ).toBe("inherit");
      expect(within(part, "button", { "aria-pressed": "false" }).color).toBe(
        drawn(part, "text-muted-foreground", "color"),
      );
    });

    it("stands at the end of a menu's row, and only there", () => {
      for (const row of [
        "dropdown-menu-item",
        "dropdown-menu-checkbox-item",
        "dropdown-menu-radio-item",
      ] as const)
        expect(
          within(part, "div", {}, partClass(row))["margin-left"],
          row,
        ).toBe("auto");
      expect(within(part, "div", {})["margin-left"]).toBeUndefined();
      expect(
        within(part, "div", {}, partClass("dropdown-menu-sub-trigger"))[
          "margin-left"
        ],
      ).toBeUndefined();
    });
  },
);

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

  it("is read with the segment's words, muted beside them, chosen or not", () => {
    render(<State />);
    const open = screen.getByRole("button", { name: "Open 12" });
    expect(open.getAttribute("aria-pressed")).toBe("true");
    expectCount(
      open.querySelector("[data-slot=segmented-control-count]"),
      "segmented-control-count",
    );
    const closed = screen.getByRole("button", { name: "Closed 340" });
    expect(closed.getAttribute("aria-pressed")).toBe("false");
    expectCount(
      closed.querySelector("[data-slot=segmented-control-count]"),
      "segmented-control-count",
    );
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
    // At the end of its row, as a shortcut is.
    const counts = document.querySelectorAll(
      "[role=menu] [data-slot=segmented-control-count]",
    );
    expect(counts).toHaveLength(2);
    for (const count of counts)
      expect(partCascaded(count, "margin-left")).toBe("auto");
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
    expectCount(
      muted.querySelector("[data-slot=toolbar-count]"),
      "toolbar-count",
    );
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
    const count = item.querySelector("[data-slot=toolbar-count]");
    expect(count).not.toBeNull();
    expect(partCascaded(count as Element, "margin-left")).toBe("auto");
  });
});
