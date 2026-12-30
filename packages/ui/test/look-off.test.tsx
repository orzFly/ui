import { act, render, screen } from "@testing-library/react";
import { XIcon } from "lucide-react";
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
import { LinkChipAction } from "../src/components/link-chip.tsx";
import { MediaControls } from "../src/components/media-controls.tsx";
import { SheetFormContext } from "../src/components/menu-sheet/form.ts";
import {
  NavList,
  NavListGroup,
  NavListGroupRow,
  NavListGroupToggle,
  NavListItem,
  NavListLink,
} from "../src/components/nav-list.tsx";
import { NumberInput } from "../src/components/number-input.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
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
import { Switch } from "../src/components/switch.tsx";
import { Tabs, TabsList, TabsTrigger } from "../src/components/tabs.tsx";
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

  it("a toast of one line, where a keyboard leaves next to nothing (UI-790)", async () => {
    render(<Toaster />);
    act(
      () =>
        void toast("Not saved", {
          description: "The server did not answer.",
          closeButton: true,
        }),
    );
    const el = (await screen.findByText("Not saved")).closest("li") as Element;
    const drawn = (part: Element | null, property: string) =>
      part === null
        ? undefined
        : partDeclaration(part, property, { ...touch, wide: true });
    const description = el.querySelector("[data-description]");
    expect(drawn(description, "clip-path")).toBeUndefined();
    el.setAttribute("data-one-line", "");
    el.setAttribute("data-front", "false");
    for (const [part, property, value] of [
      [el, "min-height", "var(--orz-spacing-touch, 36px)"],
      [el, "width", "max-content"],
      [el, "height", "auto"],
      [el, "opacity", "0"],
      [el.querySelector("[data-title]"), "white-space", "nowrap"],
      [el.querySelector("[data-title]"), "text-overflow", "ellipsis"],
      // In no way that takes it from a screen reader, as `display` and `visibility` would.
      [description, "clip-path", "inset(50%)"],
      [description, "display", undefined],
      [description, "visibility", undefined],
      [el.querySelector("[data-close-button]"), "position", "relative"],
    ] as const) {
      const found = drawn(part, property);
      expect(found?.value, property).toBe(value);
      if (value !== undefined) expect(found?.layer, property).toBe("orz.base");
    }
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

  // Held for half a second on one of these, which have no words of their own or a name that is pressed and
  // not read, iOS picked the words beside it (UI-755). A mouse still drags its selection over them.
  const presses: [part: string, tree: ReactElement][] = [
    ["checkbox", <SelectSlot key="" icon={<svg />} aria-label="Pick" />],
    [
      "radio-group-item",
      <RadioGroup key="">
        <RadioGroupItem value="a" aria-label="A" />
      </RadioGroup>,
    ],
    ["switch", <Switch key="" aria-label="Live" />],
    ["toggle", <Toggle key="">Bold</Toggle>],
    [
      "segmented-control-item",
      <SegmentedControl key="" value="a" aria-label="View">
        <SegmentedControlItem value="a">A</SegmentedControlItem>
      </SegmentedControl>,
    ],
    [
      "tabs-trigger",
      <Tabs key="" value="a">
        <TabsList>
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
      </Tabs>,
    ],
    ["nav-list-group-toggle", places("rows")],
    ["number-input-step", <NumberInput key="" aria-label="Minutes" />],
    [
      "media-marker",
      <MediaControls
        key=""
        playing={false}
        time={0}
        duration={60}
        speed={1}
        markers={[{ time: 15, label: "Intro" }]}
        onToggle={() => {}}
        onSeek={() => {}}
        onSpeed={() => {}}
      />,
    ],
    [
      "color-picker-area",
      <ColorPicker key="" value="#336699" onValueChange={() => {}} />,
    ],
    // Drawn only where a bar has no room, or a panel is open: the part's class alone.
    ...(
      [
        "segmented-control-menu",
        "tabs-overflow-trigger",
        "tab-nav-overflow-trigger",
        "color-picker-map",
        "color-picker-swatch",
        "theme-editor-mode-option",
        "theme-editor-swatch",
      ] as const
    ).map((part): (typeof presses)[number] => [
      part,
      <button
        key=""
        type="button"
        data-slot={part}
        className={partClass(part)}
      />,
    ]),
  ];
  it.each(presses)("no words picked by a finger held on a %s", (part, tree) => {
    render(tree);
    const el = slot(part);
    expect(partDeclaration(el, "user-select", touch)).toMatchObject({
      value: "none",
      layer: "orz.base",
    });
    expect(partDeclaration(el, "user-select")).toBeUndefined();
  });

  it.each([
    ["button", <Button key="">Save</Button>],
    [
      "link-chip-action",
      <LinkChipAction key="" aria-label="Remove">
        <XIcon />
      </LinkChipAction>,
    ],
    // A row is taken hold of whole, its box with it, which takes no press of its own.
    [
      "tree-row",
      <div key="" data-slot="tree-row" className={partClass("tree-row")} />,
    ],
  ])("nor on a %s, whose words no pointer picks", (part, tree) => {
    render(tree);
    for (const query of [touch, {}])
      expect(partDeclaration(slot(part), "user-select", query)).toMatchObject({
        value: "none",
        layer: "orz.base",
      });
  });
});

it("leaves a link outside any list as it finds it", () => {
  render(<NavListLink href="#a">A</NavListLink>);
  expect(partDeclaration(screen.getByRole("link"), "display")).toBeUndefined();
});
