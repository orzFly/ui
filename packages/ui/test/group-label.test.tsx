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

// The type of each, without where it sits (padding) or how a style redraws
// it (raymond:).
const type = (el: HTMLElement) =>
  el.className
    .split(/\s+/)
    .filter((each) => /^(text-|font-)/.test(each))
    .sort();

describe("the heading over a group of rows", () => {
  it("is set alike in a menu, a FilterMenu, a select and a list", async () => {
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
        <List purpose="menu">
          <ListLabel>List group</ListLabel>
          <ListItem>Row</ListItem>
        </List>
      </>,
    );
    await act(async () => {});
    const [menu, ...rest] = [
      "Menu group",
      "Filter group",
      "Select group",
      "List group",
    ].map((text) => type(screen.getByText(text)));
    expect(menu).toContain("font-medium");
    for (const each of rest) expect(each).toEqual(menu);
  });
});
