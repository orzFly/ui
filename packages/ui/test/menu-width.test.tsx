import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";

// happy-dom applies no stylesheet, so these hold the classes that size a menu: a menu people
// pick from takes FilterMenu's width as its least, beside a trigger narrower than it.
const PICKS = "has-[[role=menuitemradio],[role=menuitemcheckbox]]";
const CHOICE_WIDTH = [
  "w-(--dropdown-menu-width)",
  "min-w-(--dropdown-menu-min-width)",
  "[--dropdown-menu-width:var(--radix-dropdown-menu-trigger-width)]",
  `${PICKS}:[--dropdown-menu-width:max-content]`,
  `${PICKS}:[--dropdown-menu-min-width:max(var(--radix-dropdown-menu-trigger-width),--spacing(72))]`,
];
/** What Tailwind writes for the variant. */
const PICKING = ":has(:is([role=menuitemradio],[role=menuitemcheckbox]))";
const FILTER_WIDTH =
  "w-[max(var(--radix-popover-trigger-width),--spacing(72))]";

const classesOf = (el: Element | null) => el?.className.split(/\s+/) ?? [];

async function open(content: ReactNode, className?: string) {
  render(
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger>Sort</DropdownMenuTrigger>
      <DropdownMenuContent className={className}>{content}</DropdownMenuContent>
    </DropdownMenu>,
  );
  await act(async () => {});
  return screen.getByRole("menu");
}

describe("a menu's width", () => {
  it("is as wide as its trigger, and as wide as a FilterMenu once it holds radio or check items", async () => {
    const menu = await open(
      <DropdownMenuRadioGroup value="newest">
        <DropdownMenuRadioItem value="newest">Newest</DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>,
    );
    expect(classesOf(menu)).toEqual(expect.arrayContaining(CHOICE_WIDTH));
    // The variant's selector finds the items in the surface itself.
    expect(menu.matches(PICKING)).toBe(true);
  });

  it("gives way to a width the caller sets, whatever the menu holds", async () => {
    const menu = await open(
      <DropdownMenuCheckboxItem checked>Wrap lines</DropdownMenuCheckboxItem>,
      "w-auto min-w-44",
    );
    const classes = classesOf(menu);
    expect(classes).toEqual(expect.arrayContaining(["w-auto", "min-w-44"]));
    expect(classes).not.toContain("w-(--dropdown-menu-width)");
    expect(classes).not.toContain("min-w-(--dropdown-menu-min-width)");
  });

  it("leaves a menu of actions to the same classes, which hold no pick to widen it", async () => {
    const menu = await open(<DropdownMenuItem>Rename</DropdownMenuItem>);
    expect(classesOf(menu)).toEqual(expect.arrayContaining(CHOICE_WIDTH));
    expect(menu.matches(PICKING)).toBe(false);
  });
});

describe("a FilterMenu's width", () => {
  it("is 72 steps, or its trigger's when wider, and not its rows'", async () => {
    render(
      <FilterMenu
        open
        query=""
        onQueryChange={() => {}}
        sections={[{ id: "all", rows: [{ id: "kyoto" }] }]}
        renderRow={(row) => row.id}
        inputLabel="Filter cities"
      >
        <button type="button">City</button>
      </FilterMenu>,
    );
    await act(async () => {});
    const surface = document.querySelector("[data-slot=popover-content]");
    const classes = classesOf(surface);
    expect(classes).toContain(FILTER_WIDTH);
    expect(classes).not.toContain("w-72");
  });
});
