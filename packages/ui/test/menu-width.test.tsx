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
/** The one width both pickers open at, beside a trigger narrower than it: 72 steps. */
const PICKER_WIDTH = 288;

const classesOf = (el: Element | null) => el?.className.split(/\s+/) ?? [];

/** A menu's width and least width, and the variables they go through, as the cascade gives them. */
function widths(menu: Element) {
  return {
    width: partCascaded(menu, "width"),
    minWidth: partCascaded(menu, "min-width"),
    variable: partCascaded(menu, "--orz-dropdown-menu-width"),
    least: partCascaded(menu, "--orz-dropdown-menu-min-width"),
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
      width: "var(--orz-dropdown-menu-width)",
      minWidth: "var(--orz-dropdown-menu-min-width)",
      variable: "max-content",
      least: expect.stringMatching(
        /^max\(var\(--radix-dropdown-menu-trigger-width, 0px\),\s*18rem\)$/,
      ),
    });
    // FilterMenu's width, beside a trigger narrower than it.
    expect(px(widths(menu).least ?? "", (name) => TRIGGER[name])).toBe(
      PICKER_WIDTH,
    );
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
      width: "var(--orz-dropdown-menu-width)",
      minWidth: "var(--orz-dropdown-menu-min-width)",
      variable: "var(--radix-dropdown-menu-trigger-width, auto)",
      least: "8rem",
    });
    expect(menu.matches(PICKING)).toBe(false);
  });
});

/** A FilterMenu of one row, open; `className` is its surface's. */
async function filterMenu(className?: string) {
  render(
    <FilterMenu
      open
      query=""
      onQueryChange={() => {}}
      sections={[{ id: "all", rows: [{ id: "kyoto" }] }]}
      renderRow={(row) => row.id}
      inputLabel="Filter cities"
      className={className}
    >
      <button type="button">City</button>
    </FilterMenu>,
  );
  await act(async () => {});
  return document.querySelector("[data-slot=popover-content]") as HTMLElement;
}

/** A trigger's width in px, as Radix hands it to the popover. */
const POPOVER_TRIGGER = { "--radix-popover-trigger-width": "40px" } as Record<
  string,
  string
>;

describe("a FilterMenu's width", () => {
  it("is 72 steps, or its trigger's when wider, and not its rows'", async () => {
    const surface = await filterMenu();
    // FilterMenu's width, attached to the popover it is drawn on, wins over the popover's own.
    const won = partDeclaration(surface, "width");
    expect(won?.layer).toBe("orz.context");
    // It weighs nothing, so another family's attached width (a ThemeMenu's) replaces it whatever
    // order an app's imports load the two looks in.
    expect(won?.weight).toEqual([0, 0, 0]);
    expect(won?.value).toMatch(
      /^max\(var\(--radix-popover-trigger-width, 0px\),\s*18rem\)$/,
    );
    expect(won?.value).not.toBe(drawn("popover-content", "w-72", "width"));
    // The width a menu people pick from opens at, as its least: one width for both.
    expect(px(won?.value ?? "", (name) => POPOVER_TRIGGER[name])).toBe(
      PICKER_WIDTH,
    );
    // Its trigger's, where that is wider.
    expect(
      px(won?.value ?? "", () => "400px"),
      "a trigger 400px wide",
    ).toBe(400);
  });

  it("gives way to a width the caller sets", async () => {
    const surface = await filterMenu("w-56");
    const won = partDeclaration(surface, "width");
    expect(won?.layer).toBe("utilities");
    expect(won?.value).toBe(drawn("popover-content", "w-56", "width"));
    expect(classesOf(surface)).toContain("w-56");
  });
});
