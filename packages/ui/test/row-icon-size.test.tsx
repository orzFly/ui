import { render, screen, within } from "@testing-library/react";
import { StarIcon } from "lucide-react";
import type * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "../src/components/avatar.tsx";
import { Badge } from "../src/components/badge.tsx";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbSeparator,
  BreadcrumbText,
} from "../src/components/breadcrumb.tsx";
import { Button } from "../src/components/button.tsx";
import { ModuleMarker } from "../src/components/card.tsx";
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
import { LinkCardLabel } from "../src/components/link-card.tsx";
import { LinkChip, LinkChipAction } from "../src/components/link-chip.tsx";
import {
  NavList,
  NavListItem,
  NavListLink,
} from "../src/components/nav-list.tsx";
import { NumberInput } from "../src/components/number-input.tsx";
import { SearchInput } from "../src/components/search-input.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import {
  Select,
  SelectButton,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import { Toggle } from "../src/components/toggle.tsx";
import { Toolbar, ToolbarSearch } from "../src/components/toolbar.tsx";
import { Tree, TreeItem, TreeLabel } from "../src/components/tree.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { partClass, sel } from "../src/names/index.ts";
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
      return screen.getAllByRole("link")[0] as HTMLElement;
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
      return screen.getAllByRole("link")[0] as HTMLElement;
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

// What sizes its own icons, wherever an app sets it: an icon's own size weighs more than the rule
// of whatever holds it (icon-size-rules.test.ts), so no container and no stylesheet order
// changes it.
const PARTS: Record<string, React.ReactElement> = {
  Badge: badge,
  AvatarBadge: (
    <Avatar>
      <AvatarFallback>A</AvatarFallback>
      <AvatarBadge>
        <StarIcon />
      </AvatarBadge>
    </Avatar>
  ),
  AvatarGroupCount: (
    <AvatarGroup>
      <AvatarGroupCount>
        <StarIcon />
      </AvatarGroupCount>
    </AvatarGroup>
  ),
  Checkbox: <Checkbox checked aria-label="Pick" />,
  CheckboxMark: <CheckboxMark state="indeterminate" />,
  SearchInput: <SearchInput aria-label="Find" />,
  NumberInput: <NumberInput aria-label="Count" value={1} />,
  "an xs ToolbarSearch": (
    <Toolbar aria-label="Small" size="xs">
      <ToolbarSearch label="Find" collapse="never" />
    </Toolbar>
  ),
  ToolbarSearch: (
    <Toolbar aria-label="Bar">
      <ToolbarSearch label="Find" collapse="never" />
    </Toolbar>
  ),
  LinkChip: (
    <LinkChip href="#a" icon={StarIcon}>
      chip
    </LinkChip>
  ),
  "a wrapped LinkChip": (
    <LinkChip href="#a" icon={StarIcon} wrap>
      chip
    </LinkChip>
  ),
  "a LinkChip's action": (
    <LinkChip
      href="#a"
      action={
        <LinkChipAction aria-label="More">
          <StarIcon />
        </LinkChipAction>
      }
    >
      chip
    </LinkChip>
  ),
  ModuleMarker: <ModuleMarker icon={<StarIcon />} />,
  LinkCardLabel: (
    <LinkCardLabel>
      Next <StarIcon />
    </LinkCardLabel>
  ),
  "a Reorder's handle": (
    <span className={partClass("reorder-handle")}>
      <StarIcon />
    </span>
  ),
  BreadcrumbSeparator: (
    <Breadcrumb size="sm">
      <BreadcrumbItem>
        <BreadcrumbText>a</BreadcrumbText>
        <BreadcrumbSeparator />
      </BreadcrumbItem>
    </Breadcrumb>
  ),
};

const parts = (
  <span data-testid="parts">
    {Object.entries(PARTS).map(([name, part]) => (
      <span key={name} data-part={name}>
        {part}
      </span>
    ))}
  </span>
);

/** What each part's icons draw at, with a mouse and under a finger; a Button in one sizes its own. */
function partSizes(root: Element) {
  return Object.fromEntries(
    [...root.querySelectorAll("[data-part]")].map((part) => [
      part.getAttribute("data-part"),
      [...part.querySelectorAll("svg")]
        .filter((icon) => !icon.closest(sel("orz-button")))
        .map((icon) =>
          [false, true].map((touch) => drawnIconSize(icon, { touch })).join(),
        ),
    ]),
  );
}

const CONTAINERS: [string, Row][] = [
  ...ROWS,
  [
    "a Select's trigger",
    (content) => {
      render(
        <Select>
          <SelectTrigger aria-label="Pick">
            <span>{content}</span>
          </SelectTrigger>
        </Select>,
      );
      return screen.getByRole("combobox", { name: "Pick" });
    },
  ],
  [
    "a SelectButton",
    (content) => {
      render(
        <SelectButton data-testid="button">
          <span>{content}</span>
        </SelectButton>,
      );
      return screen.getByTestId("button");
    },
  ],
  [
    "a TabNav's link",
    (content) => {
      render(
        <TabNav aria-label="Pages">
          <TabNavLink href="#a" data-testid="tab">
            {content}
          </TabNavLink>
        </TabNav>,
      );
      return screen.getByTestId("tab");
    },
  ],
  [
    "a Toggle",
    (content) => {
      render(<Toggle data-testid="toggle">{content}</Toggle>);
      return screen.getByTestId("toggle");
    },
  ],
  [
    "a SegmentedControl's segment",
    (content) => {
      render(
        <SegmentedControl aria-label="Mode">
          <SegmentedControlItem value="a" data-testid="segment">
            {content}
          </SegmentedControlItem>
        </SegmentedControl>,
      );
      return screen.getByTestId("segment");
    },
  ],
  [
    "a ModuleMarker",
    (content) => {
      render(<ModuleMarker icon={content} data-testid="marker" />);
      return screen.getByTestId("marker");
    },
  ],
  [
    "a LinkCardLabel",
    (content) => {
      render(<LinkCardLabel data-testid="label">{content}</LinkCardLabel>);
      return screen.getByTestId("label");
    },
  ],
];

describe.each(CONTAINERS)("a part in %s", (_, container) => {
  it("draws its icons at its own size", () => {
    const view = render(parts);
    const alone = partSizes(view.container);
    view.unmount();
    expect(Object.keys(alone)).toEqual(Object.keys(PARTS));
    for (const [name, sizes] of Object.entries(alone))
      expect(sizes, name).not.toEqual([]);
    expect(alone["an xs ToolbarSearch"]).toEqual(["size-3,size-4"]);
    const drawn = container(parts);
    expect(partSizes(within(drawn).getByTestId("parts"))).toEqual(alone);
  });
});
