import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import { List, ListItem, ListLabel } from "../src/components/list.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { drawn, partCascaded, partOf } from "./part-css.ts";

const TYPE = ["font-size", "line-height", "font-weight", "color"] as const;

/**
 * The type of each, without where it sits (padding): from its look where it is a part's or
 * inside one, the caller's classes on it included, and from its classes where it is in none.
 */
const type = (el: HTMLElement) =>
  Object.fromEntries(
    TYPE.map((property) => [
      property,
      partOf(el) === null
        ? drawn("dropdown-menu-label", el.className, property)
        : partCascaded(el, property),
    ]),
  );

describe("the heading over a group of rows", () => {
  it("is set alike in a menu, a FilterMenu and a select, and heavier in a list, which stands on no float", async () => {
    render(
      <>
        <DropdownMenu open>
          <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Menu group</DropdownMenuLabel>
            <DropdownMenuItem>Item</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <FilterMenu
          open
          query=""
          onQueryChange={() => {}}
          sections={[
            { id: "s", label: "Filter group", rows: [{ id: "a", label: "A" }] },
          ]}
          renderRow={(row) => row.label}
          onSelect={() => {}}
          listLabel="Rows"
        >
          <button type="button">Filter</button>
        </FilterMenu>
        <Select open value="a">
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectLabel>Select group</SelectLabel>
              <SelectItem value="a">A</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <List variant="menu">
          <ListLabel>List group</ListLabel>
          <ListItem>Row</ListItem>
        </List>
      </>,
    );
    await act(async () => {});
    const [menu, ...rest] = ["Menu group", "Filter group", "Select group"].map(
      (text) => type(screen.getByText(text)),
    );
    expect(menu["font-weight"]).toBe(
      drawn("dropdown-menu-label", "font-normal", "font-weight"),
    );
    for (const each of rest) expect(each).toEqual(menu);
    expect(type(screen.getByText("List group"))).toEqual({
      ...menu,
      "font-weight": drawn("list-label", "font-medium", "font-weight"),
    });
  });
});
