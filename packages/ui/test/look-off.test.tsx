import { act, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardColumn,
} from "../src/components/board.tsx";
import { Button } from "../src/components/button.tsx";
import { SelectSlot } from "../src/components/checkbox.tsx";
import { ColorPicker } from "../src/components/color-picker.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { LinkCard, LinkCardTitle } from "../src/components/link-card.tsx";
import { SheetFormContext } from "../src/components/menu-sheet/form.ts";
import {
  NavList,
  NavListGroup,
  NavListGroupRow,
  NavListGroupToggle,
  NavListItem,
  NavListLink,
} from "../src/components/nav-list.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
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
import { Slider } from "../src/components/slider.tsx";
import { Toaster } from "../src/components/sonner.tsx";
import { Toggle } from "../src/components/toggle.tsx";
import { partClass } from "../src/names/index.ts";
import { matches, rulesOf } from "./cascade.ts";
import { compiledFile, type PartQuery, partDeclaration } from "./part-css.ts";

// A size in a part's base holds only on a box, and a share of a row only in a row: where the part
// is an inline element or its parts would lie one under another, the `display` it takes is in the
// base with it, though a part's display is the look's elsewhere. With the look off and that
// `display` in it, the base's own rules did nothing: a place to tap was a line of text tall, a
// box to tick lay over the row below. Each case reads one such declaration, and that no look says
// it. The sheets' (shared-looks.test.ts), the tree's and the colour picker's are in their files.

const slot = (name: string) => {
  const found = document.querySelector(`[data-slot="${name}"]`);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

const places = (variant: "rows" | "rail") => (
  <NavList variant={variant}>
    <NavListItem>
      <NavListGroup>
        <NavListGroupRow>
          <NavListLink href="#a">A</NavListLink>
          <NavListGroupToggle />
        </NavListGroupRow>
      </NavListGroup>
    </NavListItem>
  </NavList>
);

const card = (
  <Board
    columns={[{ id: "todo", items: ["a"] }]}
    onMove={() => {}}
    onSelectedChange={() => {}}
    aria-label="Board"
  >
    <BoardColumn id="todo">
      <BoardCards>
        <BoardCard id="a">
          <BoardCardLink href="#a">A</BoardCardLink>
          <BoardCardSelect id="a" icon={<svg />} />
        </BoardCard>
      </BoardCards>
    </BoardColumn>
  </Board>
);

const CASES: [
  what: string,
  tree: ReactElement,
  part: string,
  declared: Record<string, string>,
][] = [
  [
    "a button's icon and words on one line, at their width",
    <Button key="">Save changes</Button>,
    "button",
    { display: "inline-flex", "white-space": "nowrap", "flex-shrink": "0" },
  ],
  [
    "a select's value and its ▾ on one line",
    <SelectButton key="">Two words</SelectButton>,
    "select-button",
    { display: "flex", "white-space": "nowrap" },
  ],
  [
    "a toggle's icon and words on one line",
    <Toggle key="">Two words</Toggle>,
    "toggle",
    { display: "inline-flex" },
  ],
  [
    "a key's icon and words on one line",
    <SegmentedControl key="" value="a" aria-label="View">
      <SegmentedControlItem value="a">A</SegmentedControlItem>
    </SegmentedControl>,
    "segmented-control-item",
    { display: "inline-flex" },
  ],
  [
    "a slot's icon and box in one cell",
    <SelectSlot key="" icon={<svg />} aria-label="Pick" />,
    "select-slot",
    { display: "inline-grid" },
  ],
  ...(["select-slot-icon", "select-slot-box"] as const).map(
    (part): (typeof CASES)[number] => [
      `a slot's ${part} in that cell`,
      <SelectSlot key="" icon={<svg />} aria-label="Pick" />,
      part,
      { "grid-area": "1 / 1" },
    ],
  ),
  [
    "a card's icon and box in one cell",
    card,
    "board-card-select",
    { display: "inline-grid" },
  ],
  ...(["board-card-select-icon", "board-card-select-box"] as const).map(
    (part): (typeof CASES)[number] => [
      `a card's ${part} in that cell`,
      card,
      part,
      { "grid-area": "1 / 1" },
    ],
  ),
  ...(["rows", "rail"] as const).flatMap((variant): typeof CASES => [
    [
      `a place's height on a link in ${variant}`,
      places(variant),
      "nav-list-link",
      { display: "flex" },
    ],
    [
      `a group's place and toggle side by side in ${variant}`,
      places(variant),
      "nav-list-group-row",
      { display: "flex" },
    ],
  ]),
  ...(["card", "tile", "row"] as const).map(
    (variant): (typeof CASES)[number] => [
      `a link ${variant}'s height`,
      <LinkCard key="" href="#a" variant={variant}>
        <LinkCardTitle>A</LinkCardTitle>
      </LinkCard>,
      "link-card",
      { display: variant === "row" ? "grid" : "flex" },
    ],
  ),
  [
    "a menu row's height on a link",
    <DropdownMenu key="" defaultOpen>
      <DropdownMenuTrigger>Open</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem asChild>
          <a href="#a">A</a>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
    "dropdown-menu-item",
    { display: "flex" },
  ],
  // A row an app renders as a link wears the part's class alone.
  ...(["filter-menu-row", "query-box-option"] as const).map(
    (part): (typeof CASES)[number] => [
      `a ${part}'s height on a link`,
      <a key="" href="#a" data-slot={part} className={partClass(part)}>
        A
      </a>,
      part,
      { display: "flex" },
    ],
  ),
];

describe("With its look off a part keeps", () => {
  it.each(CASES)("%s", (_, tree, part, declared) => {
    render(tree);
    for (const [property, value] of Object.entries(declared))
      expect(partDeclaration(slot(part), property), property).toMatchObject({
        value,
        layer: "orz.base",
      });
  });
});

// What only a phone shows, and a skin's author would not know to draw (UI-754). No look says any of
// it again, or `layer` below would be the look's.
describe("With its look off a phone still has", () => {
  afterEach(() => vi.unstubAllGlobals());

  const touch = { touch: true } as const;
  const layerOf = (el: Element, property: string, query: PartQuery = touch) =>
    partDeclaration(el, property, query)?.layer;

  it("a toast that keeps off the window's edge, coming, going and pulled", async () => {
    render(<Toaster />);
    act(() => void toast("Saved"));
    const el = (await screen.findByText("Saved")).closest("li") as Element;
    const states = {
      mounted: "false",
      removed: "true",
      front: "false",
      expanded: "true",
      swiping: "true",
      "swipe-out": "true",
      "swipe-direction": "down",
      "y-position": "bottom",
    };
    for (const [name, value] of Object.entries(states))
      el.setAttribute(`data-${name}`, value);
    for (const property of [
      "--y",
      "--orz-sonner-pull",
      "transform",
      "opacity",
      "animation-name",
    ])
      expect(layerOf(el, property), property).toBe("orz.base");
    for (const pseudo of ["::before", "::after"] as const)
      expect(layerOf(el, "content", { ...touch, pseudo }), pseudo).toBe(
        "orz.base",
      );
    act(() => void toast.dismiss());
  });

  it.each([
    [
      "a menu",
      "dropdown-menu-content",
      <DropdownMenu key="" open>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>A</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    ],
    [
      "a select",
      "select-content",
      <Select key="" open value="a">
        <SelectTrigger aria-label="Pick">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>,
    ],
    [
      "a filter menu",
      "popover-content",
      <Popover key="" open>
        <PopoverTrigger>Open</PopoverTrigger>
        <SheetFormContext.Provider value={true}>
          <PopoverContent>A</PopoverContent>
        </SheetFormContext.Provider>
      </Popover>,
    ],
  ])(
    "%s clear of the screen's insets, and its ground down to the keys",
    (_, part, tree) => {
      // Neither a fine pointer nor a wide window: a phone.
      vi.stubGlobal("matchMedia", (media: string) => ({
        matches: false,
        media,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
      render(tree);
      const surface = slot(part);
      expect(surface.getAttribute("data-form")).toBe("sheet");
      for (const side of ["right", "bottom", "left"])
        expect(
          partDeclaration(surface, `border-${side}-width`, touch),
          side,
        ).toMatchObject({
          value: `env(safe-area-inset-${side})`,
          layer: "orz.base",
        });

      // Radix's wrapper is no part, so what draws below the sheet is read from the base file itself.
      const wrapper = surface.parentElement as Element;
      const ground = () =>
        rulesOf(compiledFile("menu-sheet.base.css"))
          .filter(
            ({ selector }) =>
              selector.endsWith(":after") &&
              matches(wrapper, selector.replace(/::?after$/, "")),
          )
          .map(({ declarations }) => declarations["background-color"]);
      surface.removeAttribute("data-over-keyboard");
      expect(ground()).toEqual([]);
      surface.setAttribute("data-over-keyboard", "");
      expect(ground()).toEqual(["var(--orz-popover, #fff)"]);
      surface.setAttribute("data-state", "closed");
      expect(ground()).toEqual([]);
    },
  );

  it.each([
    ["a slider", <Slider key="" aria-label="Volume" />, "slider"],
    [
      "a colour's",
      <ColorPicker key="" value="#336699" onValueChange={() => {}} />,
      "color-picker-slider",
    ],
  ])("%s that a finger drags, and picks no words with", (_, tree, part) => {
    render(tree);
    for (const property of ["touch-action", "user-select"])
      expect(
        partDeclaration(slot(part), property, touch),
        property,
      ).toMatchObject({ value: "none", layer: "orz.base" });
  });
});

it("leaves a link outside any list as it finds it", () => {
  render(<NavListLink href="#a">A</NavListLink>);
  expect(partDeclaration(screen.getByRole("link"), "display")).toBeUndefined();
});
