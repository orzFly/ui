import { render, screen, within } from "@testing-library/react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Badge } from "../src/components/badge.tsx";
import { Button } from "../src/components/button.tsx";
import { CheckboxMark } from "../src/components/checkbox/mark.tsx";
import { Checkbox } from "../src/components/checkbox.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import {
  NavList,
  NavListItem,
  NavListLink,
} from "../src/components/nav-list.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { Tree, TreeItem, TreeLabel } from "../src/components/tree.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { drawnIconSize } from "./icon-size.ts";

// A row sizes the icons it holds that set no size of their own. Its rule must
// not reach into a part placed in the row that sizes its own icons: at the
// weight of Button's own rule it wins by coming later in the stylesheet, and
// an icon-xs button's icon draws at the row's 16px.

beforeEach(() => {
  // A popover, not a phone's sheet.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE || query === MD_UP,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Draws `content` in one row of the kind, and returns the row. */
type Row = (content: React.ReactNode) => HTMLElement;

function inMenu(item: (content: React.ReactNode) => React.ReactNode): Row {
  return (content) => {
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
        <DropdownMenuContent>{item(content)}</DropdownMenuContent>
      </DropdownMenu>,
    );
    const found = screen
      .getByRole("menu")
      .querySelector(
        "[role=menuitem], [role=menuitemcheckbox], [role=menuitemradio]",
      );
    if (!(found instanceof HTMLElement)) throw new Error("no item");
    return found;
  };
}

const inFilterMenu: Row = (content) => {
  render(
    <FilterMenu<{ id: string }>
      open
      onOpenChange={() => {}}
      query=""
      onQueryChange={() => {}}
      sections={[{ id: "all", rows: [{ id: "a" }] }]}
      renderRow={() => content}
      onSelect={() => {}}
      inputLabel="Filter"
      listLabel="Rows"
    >
      <button type="button">Pick</button>
    </FilterMenu>,
  );
  return screen.getByRole("option");
};

const inTree: Row = (content) => {
  render(
    <Tree aria-label="Files" items={[{ id: "a" }]}>
      {() => (
        <TreeItem href="#a">
          {content}
          <TreeLabel>a</TreeLabel>
        </TreeItem>
      )}
    </Tree>,
  );
  return screen.getByRole("treeitem");
};

const ROWS: [string, Row][] = [
  [
    "a NavList's link",
    (content) => {
      render(
        <NavList>
          <NavListItem>
            <NavListLink href="#a">{content}</NavListLink>
          </NavListItem>
        </NavList>,
      );
      return screen.getByRole("link");
    },
  ],
  [
    "a rail NavList's link",
    (content) => {
      render(
        <NavList variant="rail">
          <NavListItem>
            <NavListLink href="#a">{content}</NavListLink>
          </NavListItem>
        </NavList>,
      );
      return screen.getByRole("link");
    },
  ],
  [
    "a DropdownMenu's item",
    inMenu((content) => <DropdownMenuItem>{content}</DropdownMenuItem>),
  ],
  [
    "a DropdownMenu's checkbox item",
    inMenu((content) => (
      <DropdownMenuCheckboxItem checked>{content}</DropdownMenuCheckboxItem>
    )),
  ],
  [
    "a DropdownMenu's radio item",
    inMenu((content) => (
      <DropdownMenuRadioGroup value="a">
        <DropdownMenuRadioItem value="a">{content}</DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
    )),
  ],
  [
    "a DropdownMenu's submenu",
    inMenu((content) => (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>{content}</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem>Inside</DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    )),
  ],
  [
    "a Select's item",
    (content) => {
      render(
        <Select open value="b">
          <SelectTrigger aria-label="Pick">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="a">{content}</SelectItem>
            <SelectItem value="b">B</SelectItem>
          </SelectContent>
        </Select>,
      );
      return screen.getAllByRole("option")[0];
    },
  ],
  ["a Tree's item", inTree],
  ["a FilterMenu's row", inFilterMenu],
];

/** The size `part`'s icon draws at outside any row. */
function alone(part: React.ReactElement) {
  const view = render(part);
  const size = drawnIconSize(view.container);
  view.unmount();
  return size;
}

const badge = (
  <Badge>
    <svg />
    Badge
  </Badge>
);
const iconButton = (
  <Button variant="ghost" size="icon-xs" aria-label="Act">
    <svg />
  </Button>
);

describe.each(ROWS)("%s", (_, row) => {
  it("sizes an icon that sets no size of its own", () => {
    const drawn = row(<svg data-testid="plain" />);
    expect(drawnIconSize(within(drawn).getByTestId("plain"))).toBe("size-4");
  });

  it.each([
    ["an icon-xs Button", iconButton],
    ["a Badge", badge],
  ])("leaves %s to size its own icon", (_, part) => {
    const size = alone(part);
    const drawn = row(<span data-testid="part">{part}</span>);
    expect(drawnIconSize(within(drawn).getByTestId("part"))).toBe(size);
  });
});

// A box's check in a row that sizes the icons it holds keeps the box's size (checkbox/mark.tsx).
describe.each([
  ["a FilterMenu's row", inFilterMenu],
  ["a Tree's item", inTree],
])("a checkbox in %s", (_, row) => {
  it.each([
    ["Checkbox", <Checkbox key="box" checked aria-label="Pick" />],
    ["CheckboxMark", <CheckboxMark key="mark" state="checked" />],
  ])("draws %s's check at the box's size", (_, box) => {
    const size = alone(box);
    const drawn = row(<span data-testid="box">{box}</span>);
    expect(drawnIconSize(within(drawn).getByTestId("box"))).toBe(size);
  });
});
