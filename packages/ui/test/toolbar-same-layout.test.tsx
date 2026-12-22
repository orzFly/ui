import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buttonVariants } from "../src/components/button.tsx";
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "../src/components/dropdown-menu.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "../src/components/split-button.tsx";
import { textType } from "../src/components/toolbar/look.ts";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
  ToolbarMenu,
  ToolbarSeparator,
  ToolbarSpacer,
} from "../src/components/toolbar.tsx";
import { box, token } from "./control-box.ts";
import { FakeResizeObserver } from "./fake-resize-observer.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const Icon = () => <svg aria-hidden />;
const settle = () => act(async () => {});

/**
 * A list's filters at two priorities, one of them a FilterMenu whose trigger
 * is a ToolbarButton with a ToolbarLabel. In the stub's sizes, at `sm`:
 *
 * | | Status | Labels | Assignee | Sort | Grouped |
 * |---|---|---|---|---|---|
 * | in full | 134 | 127 | 90 | 206 | 175 |
 * | words hidden | 92 | 85 | 24 | 176 | 127 |
 *
 * With the separator (9) and New issue (96): all in full 837, Sort's and
 * Grouped's words hidden 759, every word hidden 609.
 */
function IssueList() {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const menu = (label: string, value: string, priority: number) => (
    <ToolbarMenu
      icon={<Icon />}
      label={label}
      value={value}
      priority={priority}
    >
      <DropdownMenuRadioGroup value={value}>
        <DropdownMenuRadioItem value={value}>{value}</DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    </ToolbarMenu>
  );
  return (
    <Toolbar aria-label="Issues" size="sm">
      {menu("Status", "Open", 3)}
      {menu("Labels", "Any", 3)}
      <FilterMenu
        selection="multiple"
        selectedIds={picked}
        query={query}
        onQueryChange={setQuery}
        sections={[{ id: "people", rows: [{ id: "alice" }, { id: "bot" }] }]}
        renderRow={(row) => row.id}
        onSelect={(row, event) =>
          setPicked((ids) =>
            event.selected
              ? [...ids, row.id]
              : ids.filter((id) => id !== row.id),
          )
        }
        listLabel="Assignee"
        toolbarActive={picked.length > 0}
        priority={3}
      >
        <ToolbarButton>
          <Icon />
          <ToolbarLabel>Assignee</ToolbarLabel>
        </ToolbarButton>
      </FilterMenu>
      <ToolbarSeparator />
      {menu("Sort", "Recently updated", 2)}
      {menu("Grouped", "By status", 2)}
      <ToolbarSpacer />
      <ToolbarButton variant="default" priority="pin">
        <Icon />
        <ToolbarLabel>New issue</ToolbarLabel>
      </ToolbarButton>
    </Toolbar>
  );
}

/** Each part's place, by its words: hidden (`·`), in the ⋯ (`⋯`) or in full. */
function shape() {
  const row = document.querySelector("[data-slot=toolbar-row]");
  return [...(row?.querySelectorAll("[data-slot=toolbar-label]") ?? [])]
    .map((label) => {
      const words = label.textContent ?? "";
      if (label.closest("[data-overflowed]")) return `${words}⋯`;
      return label.getAttribute("aria-hidden") === "true" ? `${words}·` : words;
    })
    .join(" ");
}

const FULL = "Status Labels Assignee Sort Grouped New issue";
const LOW_HIDDEN = "Status Labels Assignee Sort· Grouped· New issue";
const ALL_HIDDEN = "Status· Labels· Assignee· Sort· Grouped· New issue";

describe("Toolbar gives a width the same layout however it was reached", () => {
  it("measures a part in the view it is drawn in, even before it has drawn the latest layout", async () => {
    render(<IssueList />);
    await settle();
    expect(shape()).toBe(FULL);
    // Two notices of one resize land before React draws what the first
    // decided: a ResizeObserver and a solve already queued (a part writing
    // itself in, the fonts loading) both read the bar in that gap.
    await act(async () => {
      layout.setWidth(800);
      for (const observer of FakeResizeObserver.instances) observer.fire();
      for (const observer of FakeResizeObserver.instances) observer.fire();
    });
    await settle();
    expect(shape()).toBe(LOW_HIDDEN);
  });

  it("moves nothing when a filter whose words are hidden opens", async () => {
    render(<IssueList />);
    await settle();
    await layout.resize(800);
    await layout.resize(700);
    expect(shape()).toBe(ALL_HIDDEN);
    fireEvent.click(screen.getByRole("button", { name: "Assignee" }));
    await settle();
    expect(screen.getByRole("listbox", { name: "Assignee" })).toBeTruthy();
    expect(shape()).toBe(ALL_HIDDEN);
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    await settle();
    await settle();
    expect(shape()).toBe(ALL_HIDDEN);
  });

  it("counts a ToolbarButton's hidden words at the size they show at", async () => {
    render(<IssueList />);
    await settle();
    await layout.resize(700);
    expect(shape()).toBe(ALL_HIDDEN);
    // 759 is all it takes for the filters' words to show.
    await layout.resize(759);
    expect(shape()).toBe(LOW_HIDDEN);
  });

  it("counts a SplitButton's hidden words at the size they show at", async () => {
    render(
      <Toolbar aria-label="Pull request" size="sm">
        <SplitButton>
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
    // The command 72 with its words and 24 without, the arrow 24.
    await layout.resize(60);
    expect(shape()).toBe("Merge·");
    await layout.resize(96);
    expect(shape()).toBe("Merge");
  });

  it("keeps a hidden label in the type its button's text size sets", () => {
    // The token a value reads, and its fallback in px, which a page without theme.css draws.
    const read = (value: unknown) => {
      const [, name, rem] =
        /^var\(--([\w-]+), ([\d.]+)rem\)$/.exec(String(value)) ?? [];
      return { name, px: Number(rem) * 16 };
    };
    for (const size of ["xs", "sm", "default", "lg"] as const) {
      const button = document.createElement("button");
      button.className = buttonVariants({ size });
      const type = box(button).type ?? "no type";
      const kept = textType(size);
      expect(read(kept.fontSize), size).toEqual({
        name: type,
        px: token(type),
      });
      expect(read(kept.lineHeight), size).toEqual({
        name: `${type}--line-height`,
        px: token(`${type}--line-height`),
      });
    }
  });

  // Six hundred relayouts: about a second alone, and past the default five in a busy full run.
  it("lays every width out alike, narrowing a pixel at a time and widening back", async () => {
    render(<IssueList />);
    await settle();
    const widest = 860;
    const narrowest = 560;
    const narrowing = new Map<number, string>();
    for (let width = widest; width >= narrowest; width--) {
      await layout.resize(width);
      narrowing.set(width, shape());
    }
    const differ: string[] = [];
    for (let width = narrowest; width <= widest; width++) {
      await layout.resize(width);
      const widening = shape();
      if (widening !== narrowing.get(width))
        differ.push(`${width}: ${narrowing.get(width)} | ${widening}`);
    }
    expect(differ).toEqual([]);
    // The sweep crosses every step of the words and the first into the ⋯.
    expect(new Set(narrowing.values())).toEqual(
      new Set([
        FULL,
        LOW_HIDDEN,
        ALL_HIDDEN,
        "Status· Labels· Assignee· Sort· Grouped⋯ New issue",
      ]),
    );
  }, 15_000);
});
