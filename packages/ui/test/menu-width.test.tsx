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
import { drawn, partCascaded, partDeclaration, px } from "./part-css.ts";

// happy-dom applies no stylesheet, so these read the menu's look (part-css.ts), its base's sizes
// and the caller's classes over them: a menu people pick from takes FilterMenu's width as its
// least, beside a trigger narrower than it.
/** What the look's base reads the picks with. */
const PICKING = ":has(:is([role=menuitemradio],[role=menuitemcheckbox]))";
const FILTER_WIDTH =
  "w-[max(var(--radix-popover-trigger-width),--spacing(72))]";

const classesOf = (el: Element | null) => el?.className.split(/\s+/) ?? [];

/** A menu's width and least width, and the variables they go through, as the cascade gives them. */
function widths(menu: Element) {
  return {
    width: partCascaded(menu, "width"),
    minWidth: partCascaded(menu, "min-width"),
    variable: partCascaded(menu, "--dropdown-menu-width"),
    least: partCascaded(menu, "--dropdown-menu-min-width"),
  };
}

/** A trigger's width in px, as Radix hands it to the menu. */
const TRIGGER = { "--radix-dropdown-menu-trigger-width": "40px" } as Record<
  string,
  string
>;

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
    expect(widths(menu)).toEqual({
      width: "var(--dropdown-menu-width)",
      minWidth: "var(--dropdown-menu-min-width)",
      variable: "max-content",
      least: expect.stringMatching(
        /^max\(var\(--radix-dropdown-menu-trigger-width, 0px\),\s*18rem\)$/,
      ),
    });
    // 72 steps, FilterMenu's width, beside a trigger narrower than it.
    expect(px(widths(menu).least ?? "", (name) => TRIGGER[name])).toBe(288);
    // The base's selector finds the items in the surface itself.
    expect(menu.matches(PICKING)).toBe(true);
  });

  it("gives way to a width the caller sets, whatever the menu holds", async () => {
    const menu = await open(
      <DropdownMenuCheckboxItem checked>Wrap lines</DropdownMenuCheckboxItem>,
      "w-auto min-w-44",
    );
    for (const property of ["width", "min-width"]) {
      expect(partDeclaration(menu, property)?.layer, property).toBe(
        "utilities",
      );
    }
    expect(partCascaded(menu, "width")).toBe("auto");
    expect(classesOf(menu)).toEqual(
      expect.arrayContaining(["w-auto", "min-w-44"]),
    );
  });

  it("leaves a menu of actions to the same classes, which hold no pick to widen it", async () => {
    const menu = await open(<DropdownMenuItem>Rename</DropdownMenuItem>);
    expect(widths(menu)).toEqual({
      width: "var(--dropdown-menu-width)",
      minWidth: "var(--dropdown-menu-min-width)",
      variable: "var(--radix-dropdown-menu-trigger-width, auto)",
      least: "8rem",
    });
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
    const surface = document.querySelector(
      "[data-slot=popover-content]",
    ) as HTMLElement;
    expect(classesOf(surface)).toContain(FILTER_WIDTH);
    // FilterMenu's width, a caller's class, wins over the popover's own.
    expect(partCascaded(surface, "width", { utilities: false })).toBe(
      drawn("popover-content", "w-72", "width"),
    );
    expect(partDeclaration(surface, "width")?.layer).toBe("utilities");
    expect(partCascaded(surface, "width")).toBe(
      drawn("popover-content", FILTER_WIDTH, "width"),
    );
  });
});
