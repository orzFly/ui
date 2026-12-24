import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { todouSchema } from "../../query/test/fixtures/todou-schema.ts";
import {
  Board,
  BoardCard,
  BoardCardActions,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardColumn,
  BoardColumnHeader,
} from "../src/components/board.tsx";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
  BreadcrumbText,
} from "../src/components/breadcrumb.tsx";
import { Button } from "../src/components/button.tsx";
import { Checkbox } from "../src/components/checkbox.tsx";
import { ColorPicker } from "../src/components/color-picker.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import {
  FilterMenu,
  type FilterMenuSection,
} from "../src/components/filter-menu.tsx";
import { HighlightedInput } from "../src/components/highlighted-input.tsx";
import { Input } from "../src/components/input.tsx";
import {
  NavList,
  NavListGroup,
  NavListGroupContent,
  NavListGroupRow,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
} from "../src/components/nav-list.tsx";
import { NumberInput } from "../src/components/number-input.tsx";
import { QueryBox } from "../src/components/query-box.tsx";
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
import {
  Reorder,
  ReorderButtons,
  ReorderHandle,
  ReorderItem,
} from "../src/components/reorder.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { Slider } from "../src/components/slider.tsx";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "../src/components/split-button.tsx";
import { Switch } from "../src/components/switch.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
  TableRowLink,
} from "../src/components/table.tsx";
import { Tabs, TabsList, TabsTrigger } from "../src/components/tabs.tsx";
import { Textarea } from "../src/components/textarea.tsx";
import { ThemeEditor } from "../src/components/theme-editor.tsx";
import { ThemeMenu } from "../src/components/theme-menu.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarOverflow,
} from "../src/components/toolbar.tsx";
import { readPart } from "../src/names/index.ts";
import { ThemeProvider } from "../src/theme/index.ts";
import { buttonCascaded, buttonOf } from "./button-css.ts";
import {
  drawn,
  partCascaded,
  partDeclaration,
  partLength,
  partPx,
} from "./part-css.ts";
import { store, sunrise } from "./theme-helpers.ts";
import { buttonLengths, tokenPx } from "./touch-lengths.ts";

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's
// class, which node:fs refuses as a file URL.
const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

// A Button draws from its CSS, not its classes: what it draws is read from the cascade there,
// the caller's classes on it included (button-css.ts); any other part in the contract the same
// way (part-css.ts).
const TOUCH = { touch: true } as const;

/** A Button's hit area: on touch only, a centred ::after of at least the touch spacing. */
function expectButtonHitArea(button: Element) {
  const after = { touch: true, after: true } as const;
  expect(buttonCascaded(button, "content", after)).toBe('""');
  expect(buttonCascaded(button, "position", after)).toBe("absolute");
  expect(buttonCascaded(button, "translate", after)).toBe("-50% -50%");
  for (const side of ["min-width", "min-height"])
    expect(buttonLengths(button, side, after), side).toEqual(
      tokenPx("spacing-touch"),
    );
  expect(buttonCascaded(button, "content", { after: true })).toBeUndefined();
}

/**
 * On touch a button is a field's height, an icon one that square, and takes the ::after of the
 * touch spacing, which its contained layout keeps out of a scroller's overflow; it lines up by
 * its middle.
 */
function expectFieldHeight(el: Element) {
  expect(buttonOf(el)).toBe(el);
  for (const touch of [false, true])
    expect(buttonCascaded(el, "position", { touch })).toBe("relative");
  expectButtonHitArea(el);
  expect(buttonCascaded(el, "contain", TOUCH)).toBe("layout");
  expect(buttonCascaded(el, "vertical-align", TOUCH)).toBe("middle");
  const field = tokenPx("spacing-field-touch");
  expect(buttonLengths(el, "height", TOUCH)).toEqual(field);
  if (readPart(el, "button")?.size.startsWith("icon"))
    expect(buttonLengths(el, "width", TOUCH)).toEqual(field);
  // Touch sets no least height of its own.
  expect(buttonCascaded(el, "min-height", TOUCH)).toBe(
    buttonCascaded(el, "min-height"),
  );
}

/**
 * An icon button of control `size` is its square; it keeps the room beside it as margin under
 * any pointer, which on touch, a field's height, is what a field leaves of the touch spacing.
 */
function expectIconRoom(button: Element, size: string) {
  for (const side of ["width", "height"])
    expect(buttonLengths(button, side), side).toEqual(
      tokenPx(`spacing-${size}`),
    );
  for (const side of ["margin-left", "margin-right"]) {
    for (const touch of [false, true])
      expect(buttonCascaded(button, side, { touch }), side).toBe(
        "var(--orz-hit-room)",
      );
    expect(buttonLengths(button, side, TOUCH), side).toEqual(
      tokenPx("spacing-hit-field"),
    );
  }
  expect(buttonLengths(button, "--orz-hit-room", TOUCH)).toEqual(
    tokenPx("spacing-hit-field"),
  );
}

/**
 * A field's text on touch: 16px, which iOS does not zoom into, at every width, a tablet's
 * included, over md's UI size; read from its look and the caller's classes on it.
 */
function expectFieldText(el: Element) {
  for (const wide of [false, true])
    expect(partPx(el, "font-size", { touch: true, wide }), `wide ${wide}`).toBe(
      16,
    );
}

/** A field's height on touch, the touch token's, read from its base. */
function expectFieldTouchHeight(el: Element) {
  expect(partCascaded(el, "height", TOUCH)).toMatch(
    /^var\(--orz-spacing-field-touch\b/,
  );
  expect(partPx(el, "height", TOUCH)).toBe(tokenPx("spacing-field-touch")[0]);
}

/**
 * The drawn box keeps its size, and touch only adds the ::after of the touch spacing, read from
 * the part's CSS (part-css.ts): positioned under any pointer, on touch a centred ::after of at
 * least the touch spacing, which its contained layout keeps out of a scroller's overflow, and no
 * size of its own there. Without touch it draws no ::after, unless it has a `strip`: one drawn
 * under any pointer, past its edges, that takes a press (a slider's thumb), which touch only
 * replaces. One whose faces join its neighbours' (a tab) is at least the touch spacing wide on
 * touch (`minWidth`), which the caller reads itself.
 */
function expectPartHitAreaOnly(
  el: Element,
  { strip = false, minWidth = false } = {},
) {
  const after = { touch: true, pseudo: "::after" } as const;
  for (const touch of [false, true])
    expect(partCascaded(el, "position", { touch })).toBe("relative");
  expect(partCascaded(el, "content", after)).toBe('""');
  expect(partCascaded(el, "position", after)).toBe("absolute");
  expect(partCascaded(el, "translate", after)).toBe("-50% -50%");
  for (const side of ["min-width", "min-height"])
    expect(partPx(el, side, after), side).toBe(tokenPx("spacing-touch")[0]);
  expect(partCascaded(el, "contain", TOUCH)).toBe("layout");
  expect(partCascaded(el, "vertical-align", TOUCH)).toBe("middle");
  if (!strip)
    expect(partCascaded(el, "content", { pseudo: "::after" })).toBeUndefined();
  for (const side of ["width", "height", "min-width", "min-height"]) {
    if (minWidth && side === "min-width") continue;
    expect(partCascaded(el, side, TOUCH), side).toBe(partCascaded(el, side));
  }
}

// How touch:, can-hover: and no-hover: read the pointer and the nearest
// data-pointer is pointer-variants.test.ts's, compiled and evaluated.
describe("theme.css touch variant", () => {
  it("defines hit-area as a centred ::after of at least the touch spacing", () => {
    const start = THEME.indexOf("@utility hit-area");
    const block = THEME.slice(start, THEME.indexOf("\n}", start));
    expect(block).toContain("&::after");
    expect(block).toContain("min-width: var(--orz-spacing-touch)");
    expect(block).toContain("min-height: var(--orz-spacing-touch)");
    expect(block).not.toContain("position: relative");
  });

  it("keeps the hit area out of a scroller's overflow, and lines the control up by its middle", () => {
    const start = THEME.indexOf("@utility hit-area");
    const block = THEME.slice(start, THEME.indexOf("\n}", start));
    expect(block).toContain("contain: layout");
    expect(block).toContain("vertical-align: middle");
  });

  it("defines hit-area-inline as the same ::after, leaving the control its baseline", () => {
    const start = THEME.indexOf("@utility hit-area-inline");
    expect(start).toBeGreaterThan(THEME.indexOf("@utility hit-area {"));
    const block = THEME.slice(start, THEME.indexOf("\n}", start));
    const pseudo = (from: number) => {
      const open = THEME.indexOf("&::after", from);
      return THEME.slice(open, THEME.indexOf("}", open));
    };
    expect(pseudo(start)).toBe(pseudo(THEME.indexOf("@utility hit-area {")));
    expect(block).not.toContain("contain");
    expect(block).not.toContain("vertical-align");
  });
});

describe("touch sizes", () => {
  it.each([
    "default",
    "xs",
    "sm",
    "lg",
    "icon",
    "icon-xs",
    "icon-sm",
    "icon-lg",
  ] as const)("Button %s is a field's height, with a hit area", (size) => {
    render(<Button size={size}>B</Button>);
    expectFieldHeight(screen.getByRole("button"));
  });

  it.each(["default", "xs", "sm", "lg"] as const)(
    "Button %s, as wide as its words, is drawn at least the touch spacing wide",
    (size) => {
      render(<Button size={size}>OK</Button>);
      expect(
        buttonLengths(screen.getByRole("button"), "min-width", TOUCH),
      ).toEqual(tokenPx("spacing-touch"));
    },
  );

  it("a caller's position wins over Button's relative", () => {
    render(<Button className="absolute">B</Button>);
    const button = screen.getByRole("button");
    for (const touch of [false, true])
      expect(buttonCascaded(button, "position", { touch })).toBe("absolute");
  });

  it("Switch, Checkbox and RadioGroupItem keep their drawn size", () => {
    render(
      <>
        <Switch aria-label="S" />
        <Checkbox aria-label="C" />
        <RadioGroup aria-label="R">
          <RadioGroupItem value="a" aria-label="A" />
        </RadioGroup>
      </>,
    );
    expectPartHitAreaOnly(screen.getByRole("switch"));
    expectPartHitAreaOnly(screen.getByRole("checkbox"));
    expectPartHitAreaOnly(screen.getByRole("radio"));
  });

  it("RadioGroup spaces its rows the touch spacing apart, so hit areas do not overlap", () => {
    render(
      <RadioGroup aria-label="R">
        <RadioGroupItem value="a" aria-label="A" />
      </RadioGroup>,
    );
    // What a 16px radio leaves of the spacing.
    const group = screen.getByRole("radiogroup");
    expect(partCascaded(group, "row-gap", TOUCH)).toBe(
      drawn(
        "radio-group",
        "touch:gap-y-[calc(var(--orz-spacing-touch)-1rem)]",
        "row-gap",
        TOUCH,
      ),
    );
    expect(
      (partLength(group, "row-gap", TOUCH) ?? 0) +
        (partLength(screen.getByRole("radio"), "height") ?? 0),
    ).toBe(tokenPx("spacing-touch")[0]);
  });

  // A pointer's gap outranks a caller's plain one, so on both axes it would
  // stand a row of radios each against the label before it.
  it("RadioGroup leaves the gap between options in a row to its caller", () => {
    render(
      <RadioGroup aria-label="R" className="flex gap-x-4">
        <RadioGroupItem value="a" aria-label="A" />
      </RadioGroup>,
    );
    const group = screen.getByRole("radiogroup");
    for (const touch of [false, true])
      expect(partCascaded(group, "column-gap", { touch })).toBe(
        drawn("radio-group", "gap-x-4", "column-gap"),
      );
    // On touch the group's own CSS spaces its rows alone: across, it is as with a mouse.
    for (const property of ["gap", "column-gap"])
      expect(
        partDeclaration(group, property, { touch: true, utilities: false })
          ?.selector,
        property,
      ).toBe(partDeclaration(group, property, { utilities: false })?.selector);
  });

  it("Input draws its 16px text, which iOS does not zoom, in a field tall enough for it", () => {
    render(<Input aria-label="I" />);
    const field = screen.getByRole("textbox");
    expectFieldText(field);
    expectFieldTouchHeight(field);
  });

  it("NumberInput draws a field's height with 16px text, its step buttons side by side and the touch spacing wide", () => {
    const { container } = render(<NumberInput aria-label="N" />);
    const box = container.querySelector(
      '[data-slot="number-input"]',
    ) as Element;
    expectFieldTouchHeight(box);
    // 16px on touch at every width, over md's UI size.
    for (const wide of [false, true])
      expect(partCascaded(box, "font-size", { touch: true, wide })).toBe(
        drawn("number-input", "text-base", "font-size"),
      );
    const steps = container.querySelector(
      '[data-slot="number-input-steps"]',
    ) as Element;
    expect(partCascaded(steps, "flex-direction", TOUCH)).toBe("row-reverse");
    expect(partCascaded(steps, "flex-direction")).toBe("column");
    for (const name of ["Increase", "Decrease"]) {
      const step = screen.getByRole("button", { name });
      expect(partCascaded(step, "width", TOUCH)).toMatch(
        /^var\(--orz-spacing-touch\b/,
      );
      expect(partPx(step, "width", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    }
  });

  it("Textarea keeps 16px text at every width", () => {
    render(<Textarea aria-label="T" />);
    expectFieldText(screen.getByRole("textbox"));
  });

  it("HighlightedInput draws a field's height, with 16px text in both layers", () => {
    const { container } = render(
      <HighlightedInput
        aria-label="H"
        value="a"
        onValueChange={() => {}}
        render={(text) => text}
      />,
    );
    const box = container.firstElementChild as Element;
    expect(readPart(box, "highlighted-input")).not.toBeNull();
    expectFieldTouchHeight(box);
    const mirror = box.querySelector("[aria-hidden]") as Element;
    for (const layer of [mirror, screen.getByRole("textbox")]) {
      expectFieldText(layer);
    }
  });

  it("QueryBox suggestion rows are the touch spacing tall", () => {
    render(
      <QueryBox
        schema={todouSchema}
        providers={{}}
        value="har"
        onValueChange={() => {}}
        onSubmit={() => {}}
        renderSubmitRow={(query, option) => <div {...option}>{query}</div>}
        inputProps={{ "aria-label": "Search" }}
      />,
    );
    act(() => screen.getByLabelText("Search").focus());
    const rows = screen.getAllByRole("option");
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      expect(partCascaded(row, "min-height", TOUCH)).toMatch(
        /^var\(--orz-spacing-touch\b/,
      );
      expect(partPx(row, "min-height", TOUCH)).toBe(
        tokenPx("spacing-touch")[0],
      );
    }
  });

  it("QueryBox history rows are the touch spacing tall, their × always shown on touch", () => {
    render(
      <QueryBox
        schema={todouSchema}
        providers={{}}
        value=""
        onValueChange={() => {}}
        onSubmit={() => {}}
        history={{
          entries: [{ q: "flaky test", t: 0 }],
          remove: () => {},
        }}
        renderSubmitRow={(query, option) => <div {...option}>{query}</div>}
        inputProps={{ "aria-label": "Search" }}
      />,
    );
    act(() => screen.getByLabelText("Search").focus());
    const row = screen.getAllByRole("option")[0] as HTMLElement;
    expect(row.textContent).toBe("flaky test");
    expect(partCascaded(row, "min-height", TOUCH)).toMatch(
      /^var\(--orz-spacing-touch\b/,
    );
    expect(partPx(row, "min-height", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    const remove = row.querySelector(
      "[data-slot=query-history-remove]",
    ) as HTMLElement;
    expectFieldHeight(remove);
    // Hidden only where a pointer can hover onto the row to bring it up, which it is not.
    expect(row.getAttribute("aria-selected")).toBe("false");
    expect(partCascaded(remove, "visibility")).toBe("hidden");
    expect(partCascaded(remove, "visibility", TOUCH)).toBeUndefined();
  });

  it("ThemeMenu's custom rows keep their ✎ to a hit area, always shown on touch", () => {
    const themes = store();
    themes.setCustomThemes([sunrise]);
    try {
      render(
        <ThemeProvider store={themes}>
          <ThemeMenu onCustomize={() => {}} />
        </ThemeProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Theme" }));
      const row = screen
        .getAllByRole("treeitem")
        .find((el) => el.textContent === "Sunrise") as HTMLElement;
      expect(partCascaded(row, "min-height", TOUCH)).toMatch(
        /^var\(--orz-spacing-touch\b/,
      );
      expect(partPx(row, "min-height", TOUCH)).toBe(
        tokenPx("spacing-touch")[0],
      );
      const edit = row.querySelector(
        "[data-slot=theme-menu-edit]",
      ) as HTMLElement;
      expectFieldHeight(edit);
      // Hidden only where a pointer can hover onto the row to bring it up, which it is not.
      expect(row.hasAttribute("data-highlighted")).toBe(false);
      expect(partCascaded(edit, "visibility")).toBe("hidden");
      expect(partCascaded(edit, "visibility", TOUCH)).toBeUndefined();
    } finally {
      themes.dispose();
    }
  });

  it("FilterMenu rows are the touch spacing tall; its search field keeps 16px text", () => {
    const sections: FilterMenuSection<{ id: string }>[] = [
      { id: "s", label: "S", rows: [{ id: "a" }, { id: "b" }] },
    ];
    render(
      <FilterMenu
        query=""
        onQueryChange={() => {}}
        sections={sections}
        onSelect={() => {}}
        renderRow={(row) => row.id}
        inputLabel="Filter"
        listLabel="Rows"
      >
        <button type="button">Pick</button>
      </FilterMenu>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Pick" }));
    const box = screen.getByRole("combobox", { name: "Filter" });
    expectFieldTouchHeight(box);
    expectFieldText(box);
    const rows = screen.getAllByRole("option");
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(partCascaded(row, "min-height", TOUCH)).toMatch(
        /^var\(--orz-spacing-touch\b/,
      );
      expect(partPx(row, "min-height", TOUCH)).toBe(
        tokenPx("spacing-touch")[0],
      );
    }
  });

  it("Select trigger takes a field's height at either size; its items are rows the touch spacing tall", () => {
    render(
      <Select open defaultValue="a">
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
        </SelectContent>
      </Select>,
    );
    const trigger = document.querySelector(
      '[data-slot="select-trigger"]',
    ) as Element;
    const after = { touch: true, pseudo: "::after" } as const;
    for (const touch of [false, true])
      expect(partCascaded(trigger, "position", { touch })).toBe("relative");
    expect(partCascaded(trigger, "contain", TOUCH)).toBe("layout");
    expect(partCascaded(trigger, "content", after)).toBe('""');
    for (const side of ["min-width", "min-height"])
      expect(partPx(trigger, side, after), side).toBe(
        tokenPx("spacing-touch")[0],
      );
    expectFieldTouchHeight(trigger);
    const item = document.querySelector('[data-slot="select-item"]') as Element;
    expect(partCascaded(item, "min-height", TOUCH)).toMatch(
      /^var\(--orz-spacing-touch\b/,
    );
    expect(partPx(item, "min-height", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
  });

  it("DropdownMenu items of every kind are the touch spacing tall", () => {
    render(
      <DropdownMenu open>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Item</DropdownMenuItem>
          <DropdownMenuCheckboxItem checked>Check</DropdownMenuCheckboxItem>
          <DropdownMenuRadioGroup value="a">
            <DropdownMenuRadioItem value="a">Radio</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    for (const slot of [
      "dropdown-menu-item",
      "dropdown-menu-checkbox-item",
      "dropdown-menu-radio-item",
      "dropdown-menu-sub-trigger",
    ]) {
      const row = document.querySelector(`[data-slot="${slot}"]`) as Element;
      expect(partCascaded(row, "min-height", TOUCH), slot).toMatch(
        /^var\(--orz-spacing-touch\b/,
      );
      expect(partPx(row, "min-height", TOUCH), slot).toBe(
        tokenPx("spacing-touch")[0],
      );
    }
  });

  it("Tabs triggers keep their drawn height, with a hit area, the touch spacing wide at least", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const tab = screen.getByRole("tab");
    expectPartHitAreaOnly(tab, { minWidth: true });
    expect(partCascaded(tab, "min-width")).toBeUndefined();
    expect(partPx(tab, "min-width", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
  });

  // Keys joined as a SegmentedControl's are, a radio group a form's choice; unlike the
  // segmented control's, the group stays a control tall on touch.
  it("ThemeEditor's mode keys keep their drawn size, with a hit area", () => {
    const themes = store();
    themes.setCustomThemes([sunrise]);
    try {
      render(
        <ThemeProvider store={themes}>
          <ThemeEditor open themeId={sunrise.id} onOpenChange={() => {}} />
        </ThemeProvider>,
      );
      const group = screen.getByRole("radiogroup", { name: "Light side" });
      const keys = [...group.querySelectorAll("[role=radio]")];
      expect(keys).toHaveLength(3);
      for (const key of keys) expectPartHitAreaOnly(key);
      expect(partCascaded(group, "height", TOUCH)).toBe(
        partCascaded(group, "height"),
      );
      expect(partPx(group, "height")).toBe(tokenPx("spacing-control")[0]);
    } finally {
      themes.dispose();
    }
  });

  it("TabNav links stand in a row the touch spacing tall, with a hit area", () => {
    render(
      <TabNav aria-label="Sections">
        <TabNavLink href="#a" current>
          A
        </TabNavLink>
      </TabNav>,
    );
    expectPartHitAreaOnly(screen.getByRole("link"));
    const nav = screen.getByRole("navigation");
    expect(partCascaded(nav, "min-height")).toBeUndefined();
    expect(partPx(nav, "min-height", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    expect(partCascaded(nav, "align-items")).toBe("center");
  });

  it("a TabNav's ⋯ is a tab with a hit area, at least the touch spacing wide", () => {
    render(
      <TabNav aria-label="Sections">
        <TabNavLink href="#a" current>
          A
        </TabNavLink>
      </TabNav>,
    );
    const more = document.querySelector(
      "[data-slot=tab-nav-overflow-trigger]",
    ) as Element;
    // Read from its look: with nothing folded it is held out of sight on the element
    // (`outOfFlow`), which wins over it and these reads leave out. Not expectPartHitAreaOnly,
    // as touch widens it.
    expect(more.hasAttribute("data-out-of-flow")).toBe(true);
    const after = { touch: true, pseudo: "::after" } as const;
    for (const touch of [false, true])
      expect(partCascaded(more, "position", { touch })).toBe("relative");
    expect(partCascaded(more, "content", after)).toBe('""');
    expect(partCascaded(more, "position", after)).toBe("absolute");
    expect(partCascaded(more, "translate", after)).toBe("-50% -50%");
    for (const side of ["min-width", "min-height"])
      expect(partPx(more, side, after), side).toBe(tokenPx("spacing-touch")[0]);
    expect(partCascaded(more, "contain", TOUCH)).toBe("layout");
    expect(partCascaded(more, "vertical-align", TOUCH)).toBe("middle");
    expect(
      partCascaded(more, "content", { pseudo: "::after" }),
    ).toBeUndefined();
    expect(partCascaded(more, "min-width")).toBeUndefined();
    expect(partPx(more, "min-width", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    for (const side of ["width", "height", "min-height"])
      expect(partCascaded(more, side, TOUCH), side).toBe(
        partCascaded(more, side),
      );
  });

  it.each(["rows", "rail"] as const)(
    "NavList links are the touch spacing tall in %s",
    (variant) => {
      render(
        <NavList variant={variant}>
          <NavListItem>
            <NavListLink href="#a">A</NavListLink>
          </NavListItem>
        </NavList>,
      );
      const link = screen.getByRole("link");
      expect(partCascaded(link, "min-height", TOUCH)).toMatch(
        /^var\(--orz-spacing-touch\b/,
      );
      expect(partPx(link, "min-height", TOUCH)).toBe(
        tokenPx("spacing-touch")[0],
      );
    },
  );

  it("a NavList group's toggle is a square of the touch spacing in its row, a hit area in its heading", () => {
    render(
      <>
        <NavListGroup>
          <NavListGroupRow>
            <NavListLink href="#a">A</NavListLink>
            <NavListGroupToggle />
          </NavListGroupRow>
          <NavListGroupContent />
        </NavListGroup>
        <NavListGroup>
          <NavListHeading>
            <NavListGroupToggle>B</NavListGroupToggle>
          </NavListHeading>
          <NavListGroupContent />
        </NavListGroup>
      </>,
    );
    const [inRow, inHeading] = screen.getAllByRole("button");
    expect(partPx(inRow, "width")).toBe(tokenPx("spacing-row")[0]);
    expect(partPx(inRow, "width", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    expectPartHitAreaOnly(inHeading);
  });

  it("a TableRowLink keeps its drawn line, with a hit area its row is the touch spacing tall for", () => {
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell>
              <TableRowLink
                href="#a"
                className="truncate touch:overflow-x-clip touch:overflow-y-visible"
              >
                A
              </TableRowLink>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const link = screen.getByRole("link");
    const after = { touch: true, pseudo: "::after" } as const;
    for (const touch of [false, true])
      expect(partCascaded(link, "position", { touch })).toBe("relative");
    expect(partCascaded(link, "content", after)).toBe('""');
    expect(partCascaded(link, "position", after)).toBe("absolute");
    expect(partCascaded(link, "translate", after)).toBe("-50% -50%");
    for (const side of ["min-width", "min-height"])
      expect(partPx(link, side, after), side).toBe(tokenPx("spacing-touch")[0]);
    expect(
      partCascaded(link, "content", { pseudo: "::after" }),
    ).toBeUndefined();
    // On its line: no size of its own, and no containment, as it keeps its baseline.
    for (const side of ["height", "min-height", "width"])
      expect(partCascaded(link, side, TOUCH), side).toBeUndefined();
    expect(partCascaded(link, "contain", TOUCH)).toBeUndefined();
    // Cut short to fit, it clips along the line only, or the hit area is
    // cut off at the words' height: the caller's truncate hides both, so it
    // writes the clip back beside it.
    expect(partCascaded(link, "overflow")).toBe(
      drawn("table-row-link", "truncate", "overflow"),
    );
    expect(partCascaded(link, "overflow-x", TOUCH)).toBe("clip");
    expect(partCascaded(link, "overflow-y", TOUCH)).toBe("visible");
    expect(partCascaded(link, "text-overflow", TOUCH)).toBe("ellipsis");
    // A clip is no scroll container: a flex or grid item would keep its
    // words' width as its least and never be cut at all.
    expect(partCascaded(link, "min-width")).toBeUndefined();
    expect(partCascaded(link, "min-width", TOUCH)).toBe("0");
    const cell = link.closest("td") as Element;
    expect(partPx(cell, "height", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
  });

  it("a TableRowLink not cut short clips along its line on touch, its hit area whole", () => {
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell>
              <TableRowLink href="#b">B</TableRowLink>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const link = screen.getByRole("link");
    expect(partCascaded(link, "overflow")).toBeUndefined();
    // The two axes, which the compiled base writes as one overflow.
    expect(partCascaded(link, "overflow", TOUCH)).toBe("clip visible");
    expect(partCascaded(link, "min-width", TOUCH)).toBe("0");
  });

  it("Slider keeps its drawn size; its bar and its thumb have hit areas", () => {
    const { container } = render(
      <>
        <Slider aria-label="H" defaultValue={[50]} />
        <Slider aria-label="V" orientation="vertical" defaultValue={[50]} />
      </>,
    );
    const roots = container.querySelectorAll('[data-slot="slider"]');
    expect(roots).toHaveLength(2);
    for (const root of roots) {
      expectPartHitAreaOnly(root);
      // Under the thumb, so a press on it grabs it instead of jumping.
      expect(partCascaded(root, "isolation", TOUCH)).toBe("isolate");
      expect(partCascaded(root, "isolation")).toBeUndefined();
      expect(
        Number(
          partCascaded(root, "z-index", { touch: true, pseudo: "::after" }),
        ),
      ).toBeLessThan(0);
    }
    for (const thumb of screen.getAllByRole("slider"))
      expectPartHitAreaOnly(thumb, { strip: true });
  });

  it("ColorPicker swatches widen to six a row, with a hit area, and its tracks are bars the touch spacing tall", () => {
    render(
      <ColorPicker
        value="#3b82f6"
        onValueChange={() => {}}
        swatches={["#ef4444", "#3b82f6"]}
      />,
    );
    const swatch = screen.getByRole("button", { name: "#ef4444" });
    expectPartHitAreaOnly(swatch);
    // Hidden while the colour is in sRGB, it holds its place and its hit area.
    expectPartHitAreaOnly(screen.getByText("map to sRGB"));
    const grid = swatch.parentElement as Element;
    for (const [property, rest, touch] of [
      ["grid-template-columns", "grid-cols-10", "grid-cols-6"],
      ["gap", "gap-[5px]", "gap-2"],
    ]) {
      expect(partCascaded(grid, property), property).toBe(
        drawn("color-picker-swatches", rest, property),
      );
      expect(partCascaded(grid, property, TOUCH), property).toBe(
        drawn("color-picker-swatches", touch, property),
      );
    }
    // The bar, not the drawn track: the thumb's slider role is on its child.
    const hue = screen.getByRole("slider", { name: "Hue" });
    const bar = hue.closest('[data-slot="color-picker-slider"]') as Element;
    expect(partPx(bar, "height")).toBe(
      partPx(bar.firstElementChild as Element, "height"),
    );
    expect(partPx(bar, "height", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
  });

  it("Reorder rows are the touch spacing tall, the handle as wide, the move buttons as far apart", () => {
    const { container } = render(
      <>
        <Reorder items={["a", "b"]} onMove={() => {}}>
          {["a", "b"].map((id) => (
            <ReorderItem key={id} id={id} name={id}>
              <ReorderHandle />
              <ReorderButtons />
            </ReorderItem>
          ))}
        </Reorder>
        <table>
          <Reorder items={["c"]} onMove={() => {}} asChild>
            <tbody>
              <ReorderItem id="c" name="c" asChild>
                <tr>
                  <td>c</td>
                </tr>
              </ReorderItem>
            </tbody>
          </Reorder>
        </table>
      </>,
    );
    const slot = (name: string) =>
      container.querySelector(`[data-slot="${name}"]`) as Element;
    const touch = tokenPx("spacing-touch")[0];
    const row = slot("reorder-item");
    expect(partCascaded(row, "min-height")).toBeUndefined();
    expect(partPx(row, "min-height", TOUCH)).toBe(touch);
    // A table row takes a height, which it holds as its least.
    const tr = container.querySelector("tr") as Element;
    expect(partCascaded(tr, "height")).toBeUndefined();
    expect(partPx(tr, "height", TOUCH)).toBe(touch);
    expect(partCascaded(row, "height", TOUCH)).toBeUndefined();
    const handle = slot("reorder-handle");
    expect(partCascaded(handle, "width")).toBe(
      drawn("reorder-handle", "w-6", "width"),
    );
    expect(partPx(handle, "width", TOUCH)).toBe(touch);
    // Centres at least the touch spacing apart, whatever the buttons' size:
    // each button keeps the rest of it beside it, so the pair needs no touch
    // gap of its own.
    const buttons = slot("reorder-buttons");
    expect(partCascaded(buttons, "gap")).toBe(
      drawn("reorder-buttons", "gap-0.5", "gap"),
    );
    for (const property of ["gap", "column-gap", "margin-left", "margin-right"])
      expect(partCascaded(buttons, property, TOUCH), property).toBe(
        partCascaded(buttons, property),
      );
    for (const name of ["Move a up", "Move a down"]) {
      const button = screen.getByRole("button", { name });
      expectIconRoom(button, "control-xs");
      expectFieldHeight(button);
    }
  });

  it("a board card's box keeps the room its hit area reaches below it, and its actions are a strip the touch spacing tall", () => {
    const { container } = render(
      <Board columns={[{ id: "todo", items: ["a"] }]} onMove={() => {}}>
        <BoardColumn id="todo">
          <BoardCards>
            <BoardCard id="a" name="A">
              <BoardCardLink href="#a">A</BoardCardLink>
              <BoardCardSelect id="a" />
              <BoardCardActions>
                <Button size="icon-sm" aria-label="Actions for A">
                  …
                </Button>
              </BoardCardActions>
            </BoardCard>
          </BoardCards>
        </BoardColumn>
      </Board>,
    );
    const slot = (name: string) =>
      container.querySelector(`[data-slot="${name}"]`) as Element;
    // The ⋯ on the line under the box stands the touch spacing from it: the
    // box keeps the rest of it below a 16px box, and the strip keeps the ⋯'s
    // hit area whole above it.
    const box = screen.getByRole("checkbox");
    expectPartHitAreaOnly(box);
    for (const side of ["width", "height"])
      expect(partCascaded(box, side), side).toBe(
        drawn("checkbox", "size-4", side),
      );
    const select = slot("board-card-select");
    const room = (tokenPx("spacing-touch")[0] - 16) / 2;
    expect(partPx(select, "margin-bottom", TOUCH)).toBe(room);
    // None above: the box stays on the title's first line, and the link it overlaps there
    // covers the whole card. None under a pointer.
    expect(partLength(select, "margin-top", TOUCH)).toBeUndefined();
    expect(partLength(select, "margin-bottom")).toBeUndefined();
    expect(partPx(slot("board-card-actions"), "min-height", TOUCH)).toBe(
      tokenPx("spacing-touch")[0],
    );
    expect(
      partLength(slot("board-card-actions"), "min-height"),
    ).toBeUndefined();
  });

  it("a board card's box drawn over an icon is a 16px cell that keeps the room its hit area reaches above and below it (UI-495)", () => {
    const { container } = render(
      <Board columns={[{ id: "todo", items: ["a"] }]} onMove={() => {}}>
        <BoardColumn id="todo">
          <BoardCards>
            <BoardCard id="a" name="A">
              <BoardCardLink href="#a">A</BoardCardLink>
              <div className="flex items-center gap-2">
                <BoardCardSelect id="a" icon={<svg />} />
                <span>Tags</span>
              </div>
            </BoardCard>
          </BoardCards>
        </BoardColumn>
      </Board>,
    );
    // It leads a line of the card's content, centred in it: the line is the touch spacing tall
    // on touch, so nothing on the lines above and below stands in its hit area.
    const box = screen.getByRole("checkbox");
    expectPartHitAreaOnly(box);
    const cell = container.querySelector(
      "[data-slot=board-card-select]",
    ) as Element;
    const room = (tokenPx("spacing-touch")[0] - 16) / 2;
    for (const touch of [false, true])
      for (const side of ["width", "height"])
        expect(partPx(cell, side, { touch }), side).toBe(16);
    for (const side of ["margin-top", "margin-bottom"]) {
      expect(partPx(cell, side, TOUCH), side).toBe(room);
      expect(partLength(cell, side), side).toBeUndefined();
    }
  });

  it("a board column's button to fold keeps a hit area the touch spacing across, which a folded strip holds, and shows where nothing hovers (UI-486)", () => {
    render(
      <Board
        columns={[
          { id: "todo", items: [] },
          { id: "done", items: [] },
        ]}
        onMove={() => {}}
        folded={["done"]}
        onFoldedChange={() => {}}
      >
        <BoardColumn id="todo" name="To do">
          <BoardColumnHeader>To do</BoardColumnHeader>
        </BoardColumn>
        <BoardColumn id="done" name="Done">
          <BoardColumnHeader>Done</BoardColumnHeader>
        </BoardColumn>
      </Board>,
    );
    const open = screen.getByRole("button", { name: "Fold To do" });
    const shut = screen.getByRole("button", { name: "Unfold Done" });
    expectFieldHeight(open);
    // Folded, the strip places the hit area, which covers it, as the button's ::before does.
    expectButtonHitArea(shut);
    const strip = shut.closest("[data-slot=board-column]") as Element;
    for (const looks of [{}, TOUCH, { wide: true }, { ...TOUCH, wide: true }])
      expect(partPx(strip, "width", looks)).toBe(40);
    const touch = /--orz-spacing-touch:\s*(\d+)px/.exec(THEME)?.[1];
    expect(Number(touch)).toBeLessThanOrEqual(40);
    // Nothing hides either button where the pointer cannot hover, neither the board's look nor
    // the Button's own: only where it can hover does the open one wait for it (board.test), and
    // a drag under way hides it.
    expect(buttonCascaded(open, "opacity")).toBe("0");
    for (const button of [open, shut]) {
      expect(buttonCascaded(button, "opacity", TOUCH)).not.toBe("0");
      expect(buttonCascaded(button, "visibility", TOUCH)).not.toBe("hidden");
      expect(buttonCascaded(button, "display", TOUCH)).not.toBe("none");
    }
  });

  it("a Breadcrumb's separator button is a field's height with a hit area, narrow; a squeezed name keeps the touch spacing as its least width", () => {
    render(
      <Breadcrumb>
        <BreadcrumbItem>
          <BreadcrumbLink href="#guides">Guides</BreadcrumbLink>
          <BreadcrumbMenu label="Pages in Guides">
            <BreadcrumbMenuLink href="#setup">Setup</BreadcrumbMenuLink>
          </BreadcrumbMenu>
        </BreadcrumbItem>
        <BreadcrumbItem>
          <BreadcrumbText>Patterns</BreadcrumbText>
          <BreadcrumbSeparator />
        </BreadcrumbItem>
        <BreadcrumbItem>
          <BreadcrumbPage>Forms</BreadcrumbPage>
        </BreadcrumbItem>
      </Breadcrumb>,
    );
    // Its room beside it, not a field's square, makes up the touch spacing (touch-room.test.tsx).
    const trigger = screen.getByRole("button", { name: "Pages in Guides" });
    expectButtonHitArea(trigger);
    expect(buttonLengths(trigger, "height", TOUCH)).toEqual(
      tokenPx("spacing-field-touch"),
    );
    expect(buttonLengths(trigger, "width", TOUCH)).not.toEqual(
      tokenPx("spacing-field-touch"),
    );
    // Before it is measured every name may be cut short, giving its width up: on touch no
    // further than the touch spacing, a link keeping its Button's hit area.
    const link = screen.getByRole("link", { name: "Guides" });
    expectButtonHitArea(link);
    const names = [
      link,
      screen.getByText("Patterns").closest("[data-slot=breadcrumb-text]"),
      screen.getByText("Forms").closest("[data-slot=breadcrumb-page]"),
    ] as Element[];
    for (const name of names) {
      const slot = name.getAttribute("data-slot");
      expect(name.hasAttribute("data-squeeze"), slot ?? "").toBe(true);
      expect(partCascaded(name, "min-width"), slot ?? "").toBe("0");
      expect(partPx(name, "min-width", TOUCH), slot ?? "").toBe(
        tokenPx("spacing-touch")[0],
      );
    }
    // A plain separator takes no press: no hit area.
    const plain = document.querySelector(
      "[data-slot=breadcrumb-separator]",
    ) as Element;
    expect(
      partCascaded(plain, "content", { touch: true, pseudo: "::after" }),
    ).toBeUndefined();
  });

  it("a Toolbar is at least the touch spacing tall; its icon commands and its ⋯ keep the room beside them", () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <svg aria-hidden />
        </ToolbarButton>
        <ToolbarOverflow>
          <DropdownMenuItem>Forward</DropdownMenuItem>
        </ToolbarOverflow>
      </Toolbar>,
    );
    // A Toolbar is a toolbar Pane, whose look makes it the touch spacing tall.
    const bar = screen.getByRole("toolbar");
    expect(readPart(bar, "pane")?.variant).toBe("toolbar");
    expect(partCascaded(bar, "min-height")).toBeUndefined();
    expect(partPx(bar, "min-height", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    // A coarse pointer draws each command a field's height and moves the
    // commands apart: the room beside each is the margin an icon button
    // keeps, what that height leaves of the touch spacing.
    for (const name of ["Archive", "More actions"]) {
      const button = screen.getByRole("button", { name });
      expectIconRoom(button, "control");
      expectFieldHeight(button);
    }
  });

  it("SplitButton's halves join: each is the touch spacing wide, with no room between", () => {
    render(
      <SplitButton>
        <SplitButtonAction>Merge</SplitButtonAction>
        <SplitButtonMenu triggerLabel="Merge options">
          <DropdownMenuItem>Squash and merge</DropdownMenuItem>
        </SplitButtonMenu>
      </SplitButton>,
    );
    const action = screen.getByRole("button", { name: "Merge" });
    const arrow = screen.getByRole("button", { name: "Merge options" });
    expect(buttonLengths(action, "min-width", TOUCH)).toEqual(
      tokenPx("spacing-touch"),
    );
    expectFieldHeight(action);
    expectFieldHeight(arrow);
    // In the group an icon button is drawn the touch spacing wide, and keeps no room beside it
    // under any pointer; the outline arrow steps back over the action's edge, so the two edges
    // draw as one.
    expect(buttonLengths(arrow, "min-width", TOUCH)).toEqual(
      tokenPx("spacing-touch"),
    );
    for (const [side, length] of [
      ["margin-right", 0],
      ["margin-left", -1],
    ] as const)
      for (const touch of [false, true])
        expect(
          buttonLengths(arrow, side, { touch }),
          `${side}${touch ? " on touch" : ""}`,
        ).toEqual([length, length]);
  });
});
