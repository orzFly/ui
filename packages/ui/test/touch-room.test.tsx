import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { CustomTheme } from "@orz/themes";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
} from "../src/components/breadcrumb.tsx";
import { BUTTON_IN_FIELD, Button } from "../src/components/button.tsx";
import {
  Card,
  CardAction,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../src/components/card.tsx";
import { Checkbox } from "../src/components/checkbox.tsx";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../src/components/dialog.tsx";
import { FrameBar } from "../src/components/frame.tsx";
import { InfoPopover } from "../src/components/info-popover.tsx";
import { List, ListItem } from "../src/components/list.tsx";
import { MediaControls } from "../src/components/media-controls.tsx";
import { Pane } from "../src/components/pane.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { SelectionBar } from "../src/components/selection-bar.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../src/components/table.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import { ThemeEditor } from "../src/components/theme-editor.tsx";
import { Toggle } from "../src/components/toggle.tsx";
import { WindowTitleBar } from "../src/components/window.tsx";
import { cls, readPart } from "../src/names/index.ts";
import { ThemeProvider } from "../src/theme/index.ts";
import { buttonCascaded, buttonPx } from "./button-css.ts";
import { partCascaded, partPx } from "./part-css.ts";
import { store, sunrise } from "./theme-helpers.ts";
import { buttonLengths, tokenPx } from "./touch-lengths.ts";

// What a box that clips its controls leaves them on touch, so a hit area
// stays whole inside it. The geometry itself needs a browser; this holds the
// classes that make it, and for a part that draws from its CSS, the cascade
// there (button-css.ts for a Button, part-css.ts for the rest).

const TOUCH = { touch: true } as const;
const SIDES = ["margin-left", "margin-right"];

const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

/** The rule that works out the touch tokens, on one line as the formatter would not keep it. */
function touchTokens(): string {
  const start = THEME.indexOf("--orz-spacing-hit-xs: calc(");
  expect(start).toBeGreaterThan(-1);
  return THEME.slice(start, THEME.indexOf("}", start))
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")");
}

describe("touch tokens", () => {
  it("make P, the touch spacing, 36px, in px", () => {
    expect(THEME).toContain("\n    --orz-spacing-touch: 36px;");
  });

  it("are what the hit area reaches past a control of each size", () => {
    const block = touchTokens();
    for (const [token, size] of [
      ["hit-xs", "control-xs"],
      ["hit-sm", "control-sm"],
      ["hit", "control"],
      ["hit-lg", "control-lg"],
    ]) {
      expect(block).toContain(
        `--orz-spacing-${token}: calc((var(--orz-spacing-touch) - var(--orz-spacing-${size})) / 2);`,
      );
    }
  });

  it("make a field on touch tall enough for 16px text, and no shorter than a control", () => {
    expect(touchTokens()).toContain(
      "--orz-spacing-field-touch: max(var(--orz-spacing-control), 2rem);",
    );
  });
});

describe("an icon button's room on touch", () => {
  // On touch every size is a field's height; a link keeps its own size,
  // and the room of it.
  it.each([
    ["icon-xs", "hit-xs"],
    ["icon-sm", "hit-sm"],
    ["icon", "hit"],
    ["icon-lg", "hit-lg"],
  ] as const)(
    "Button %s keeps the rest of the touch spacing as inline margin: hit-field, or %s as a link",
    (size, token) => {
      render(
        <>
          <Button size={size} aria-label="Key" />
          <Button size={size} variant="link" aria-label="Link" />
        </>,
      );
      const key = screen.getByRole("button", { name: "Key" });
      const link = screen.getByRole("button", { name: "Link" });
      for (const button of [key, link])
        for (const side of SIDES)
          for (const touch of [false, true])
            expect(buttonCascaded(button, side, { touch }), side).toBe(
              "var(--orz-hit-room)",
            );
      for (const side of ["width", "height"])
        expect(buttonLengths(key, side, TOUCH), side).toEqual(
          tokenPx("spacing-field-touch"),
        );
      expect(buttonLengths(key, "--orz-hit-room", TOUCH)).toEqual(
        tokenPx("spacing-hit-field"),
      );
      expect(buttonLengths(key, "--orz-hit-room", TOUCH)).not.toEqual(
        tokenPx(`spacing-${token}`),
      );
      expect(buttonLengths(link, "--orz-hit-room", TOUCH)).toEqual(
        tokenPx(`spacing-${token}`),
      );
    },
  );

  it("draws a button inside a field's well an xs one, with an xs one's room", () => {
    render(
      <Button size="icon-sm" aria-label="Clear" className={BUTTON_IN_FIELD} />,
    );
    const button = screen.getByRole("button");
    for (const side of ["width", "height"]) {
      expect(buttonLengths(button, side, TOUCH), side).toEqual(
        tokenPx("spacing-control-xs"),
      );
      expect(buttonLengths(button, side, TOUCH), side).not.toEqual(
        tokenPx("spacing-field-touch"),
      );
    }
    expect(buttonLengths(button, "--orz-hit-room", TOUCH)).toEqual(
      tokenPx("spacing-hit-xs"),
    );
    expect(buttonLengths(button, "--orz-hit-room", TOUCH)).not.toEqual(
      tokenPx("spacing-hit-field"),
    );
  });

  it("gives a text size no room: it is as wide as its words", () => {
    render(<Button size="xs">Words</Button>);
    const button = screen.getByRole("button");
    for (const side of SIDES)
      for (const touch of [false, true])
        expect(buttonCascaded(button, side, { touch }), side).toBeUndefined();
  });

  it("lets a caller's margin place it: ml-auto keeps its push, mx replaces the room", () => {
    render(
      <>
        <Button size="icon-xs" className="ml-auto" aria-label="Pushed" />
        <Button size="icon-xs" className="mx-0.5" aria-label="Own room" />
      </>,
    );
    const pushed = screen.getByRole("button", { name: "Pushed" });
    const own = screen.getByRole("button", { name: "Own room" });
    for (const touch of [false, true]) {
      expect(buttonCascaded(pushed, "margin-left", { touch })).toBe("auto");
      expect(buttonCascaded(pushed, "margin-right", { touch })).toBe(
        "var(--orz-hit-room)",
      );
      for (const side of SIDES) {
        expect(buttonCascaded(own, side, { touch }), side).not.toBe(
          "var(--orz-hit-room)",
        );
        // mx-0.5
        expect(buttonPx(own, side, { touch }), side).toBe(2);
      }
    }
  });

  it("in a button group, joins its neighbours and is drawn the touch spacing wide instead", () => {
    render(
      <div data-slot="button-group" className={cls("orz-button-group")}>
        <Button size="icon-sm" aria-label="Bold" />
      </div>,
    );
    const button = screen.getByRole("button");
    for (const side of SIDES)
      for (const touch of [false, true])
        expect(buttonLengths(button, side, { touch }), side).toEqual([0, 0]);
    expect(buttonLengths(button, "min-width", TOUCH)).toEqual(
      tokenPx("spacing-touch"),
    );
  });

  // Narrower than an icon button: its room is worked out from its own width, so with the room
  // either side it is the touch spacing across, and its hit area stays off its neighbours'.
  it.each([
    ["xs", "icon-xs", 16],
    ["sm", "icon-sm", 20],
    ["default", "icon", 20],
  ] as const)(
    "draws a %s Breadcrumb's separator button (%s) %ipx wide, the rest of the touch spacing beside it on touch",
    (size, icon, narrow) => {
      render(
        <Breadcrumb size={size}>
          <BreadcrumbItem>
            <BreadcrumbLink href="#guides">Guides</BreadcrumbLink>
            <BreadcrumbMenu label="Pages in Guides">
              <BreadcrumbMenuLink href="#setup">Setup</BreadcrumbMenuLink>
            </BreadcrumbMenu>
          </BreadcrumbItem>
        </Breadcrumb>,
      );
      const button = screen.getByRole("button", { name: "Pages in Guides" });
      expect(readPart(button, "button")?.size).toBe(icon);
      for (const touch of [false, true])
        expect(
          buttonLengths(button, "width", { touch }),
          `touch ${touch}`,
        ).toEqual([narrow, narrow]);
      // On touch a field's height, as any key.
      expect(buttonLengths(button, "height", TOUCH)).toEqual(
        tokenPx("spacing-field-touch"),
      );
      for (const side of SIDES)
        for (const touch of [false, true])
          expect(buttonCascaded(button, side, { touch }), side).toBe(
            "var(--orz-hit-room)",
          );
      expect(buttonCascaded(button, "--orz-hit-room")).toBeUndefined();
      const room = buttonLengths(button, "--orz-hit-room", TOUCH);
      expect(room).toEqual(
        tokenPx("spacing-touch").map((touch) => (touch - narrow) / 2),
      );
      // Not the room a key of a field's height square keeps.
      expect(room).not.toEqual(tokenPx("spacing-hit-field"));
    },
  );

  it("leaves InfoPopover's trigger none beside the text it explains, and its room above and below", () => {
    render(<InfoPopover>Why</InfoPopover>);
    const trigger = screen.getByRole("button", { name: "More information" });
    for (const side of SIDES)
      for (const touch of [false, true]) {
        expect(buttonCascaded(trigger, side, { touch }), side).not.toBe(
          "var(--orz-hit-room)",
        );
        expect(buttonPx(trigger, side, { touch }), side).toBe(0);
      }
    // With a pointer it keeps the label's line no taller; on touch, a
    // field's height, it makes it the touch spacing.
    for (const side of ["margin-top", "margin-bottom"]) {
      expect(buttonPx(trigger, side), side).toBe(-4);
      expect(buttonLengths(trigger, side, TOUCH), side).toEqual(
        tokenPx("spacing-hit-field"),
      );
    }
  });
});

describe("parts that space themselves on touch", () => {
  it("a Toggle chip keeps its room above and below and is at least the touch spacing wide", () => {
    render(<Toggle>#ui</Toggle>);
    const toggle = screen.getByRole("button");
    // What an xs control leaves of the touch spacing, on touch only, and none beside it.
    for (const side of ["margin-top", "margin-bottom"]) {
      expect(partCascaded(toggle, side), side).toBeUndefined();
      expect(partCascaded(toggle, side, TOUCH), side).toContain(
        "--orz-spacing-control-xs",
      );
      expect(partPx(toggle, side, TOUCH), side).toBe(
        tokenPx("spacing-hit-xs")[0],
      );
    }
    for (const side of SIDES)
      expect(partCascaded(toggle, side, TOUCH), side).toBeUndefined();
    expect(partCascaded(toggle, "min-width")).toBeUndefined();
    expect(partPx(toggle, "min-width", TOUCH)).toBe(
      tokenPx("spacing-touch")[0],
    );
  });

  it("a segment and a tab are at least the touch spacing wide, since their faces join", () => {
    render(
      <>
        <SegmentedControl aria-label="View" value="a" onValueChange={() => {}}>
          <SegmentedControlItem value="a">A</SegmentedControlItem>
        </SegmentedControl>
        <Tabs defaultValue="b">
          <TabsList>
            <TabsTrigger value="b">B</TabsTrigger>
          </TabsList>
        </Tabs>
      </>,
    );
    const segment = screen.getByRole("button", { name: "A" });
    expect(partCascaded(segment, "min-width")).toBeUndefined();
    expect(partPx(segment, "min-width", TOUCH)).toBe(
      tokenPx("spacing-touch")[0],
    );
    const tab = screen.getByRole("tab", { name: "B" });
    expect(partCascaded(tab, "min-width")).toBeUndefined();
    expect(partPx(tab, "min-width", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
  });

  it("a vertical ListItem that is a button or a link is the touch spacing tall", () => {
    render(
      <List variant="collection">
        <ListItem asChild>
          <button type="button">Inbox</button>
        </ListItem>
        <ListItem asChild>
          <a href="#sent">Sent</a>
        </ListItem>
      </List>,
    );
    for (const row of [screen.getByRole("button"), screen.getByRole("link")]) {
      expect(partCascaded(row, "min-height"), row.tagName).toBeUndefined();
      expect(partPx(row, "min-height", TOUCH), row.tagName).toBe(
        tokenPx("spacing-touch")[0],
      );
    }
  });

  it("a vertical ListItem that holds a control is a hit area tall; one that holds none, or runs across, is not", () => {
    render(
      <>
        <List variant="collection">
          <ListItem data-testid="row">
            <Button size="icon-xs" aria-label="More" />
          </ListItem>
          <ListItem data-testid="words">Words</ListItem>
        </List>
        <List variant="collection" orientation="horizontal">
          <ListItem data-testid="column">
            <Button size="icon-xs" aria-label="Less" />
          </ListItem>
        </List>
      </>,
    );
    const row = screen.getByTestId("row");
    expect(partCascaded(row, "min-height")).toBeUndefined();
    expect(partPx(row, "min-height", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    for (const id of ["words", "column"])
      expect(
        partCascaded(screen.getByTestId(id), "min-height", TOUCH),
        id,
      ).toBeUndefined();
  });

  // A row's own least height is the caller's, which wins over the list's on touch as well: a
  // row that is or holds a control writes the touch spacing back beside it.
  it("a ListItem's own least height replaces the touch spacing unless the row writes it back", () => {
    render(
      <List variant="listbox">
        <ListItem asChild>
          <button type="button" className="min-h-row">
            Inbox
          </button>
        </ListItem>
        <ListItem asChild>
          <button type="button" className="min-h-row touch:min-h-touch">
            Sent
          </button>
        </ListItem>
      </List>,
    );
    expect(
      partPx(
        screen.getByRole("button", { name: "Inbox" }),
        "min-height",
        TOUCH,
      ),
    ).toBe(tokenPx("spacing-row")[0]);
    expect(
      partPx(screen.getByRole("button", { name: "Sent" }), "min-height", TOUCH),
    ).toBe(tokenPx("spacing-touch")[0]);
  });
});

describe("room on touch", () => {
  it("leaves the Dialog's corner X's hit area inside the frame, which would clip it", () => {
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Title</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    const close = screen.getByRole("button", { name: "Close" });
    for (const side of SIDES)
      for (const touch of [false, true])
        expect(buttonCascaded(close, side, { touch }), side).toBe(
          "var(--orz-hit-room)",
        );
    const overhang = Math.max(...tokenPx("spacing-hit-field"));
    for (const side of ["top", "inset-inline-end"] as const)
      for (const length of buttonLengths(close, side, TOUCH) ?? [Number.NaN])
        expect(length, side).toBeGreaterThanOrEqual(overhang);
  });

  it("makes a Card's header that holds a target and its footer the touch spacing tall, an icon button's own room at its end", () => {
    const { container } = render(
      <>
        <Card>
          <CardHeader>
            <CardTitle>Title</CardTitle>
            <CardAction>
              <button type="button">Edit</button>
            </CardAction>
          </CardHeader>
          <CardFooter>
            <button type="button">Done</button>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader data-testid="quiet">
            <CardTitle>Title</CardTitle>
          </CardHeader>
        </Card>
      </>,
    );
    const header = container.querySelector(
      "[data-slot=card-header]",
    ) as Element;
    // At least the touch spacing: a header the card made taller stays so.
    expect(partCascaded(header, "min-height", TOUCH)).toMatch(
      /^max\(var\(--orz-card-header-h\b/,
    );
    expect(partCascaded(header, "min-height", TOUCH)).toContain(
      "var(--orz-spacing-touch",
    );
    expect(partPx(header, "min-height", TOUCH)).toBe(
      Math.max(tokenPx("spacing-row")[0], tokenPx("spacing-touch")[0]),
    );
    // A header with no target in it keeps a row's height on touch too.
    const quiet = screen.getByTestId("quiet");
    expect(partCascaded(quiet, "min-height", TOUCH)).toBe(
      partCascaded(quiet, "min-height"),
    );
    // No room at its end for a hit area: an icon button keeps its own.
    expect(partCascaded(header, "padding-right", TOUCH)).toBe(
      partCascaded(header, "padding-right"),
    );
    const footer = container.querySelector(
      "[data-slot=card-footer]",
    ) as Element;
    expect(partCascaded(footer, "min-height")).toBeUndefined();
    expect(partPx(footer, "min-height", TOUCH)).toBe(
      tokenPx("spacing-touch")[0],
    );
  });

  it("stands a lone box on the first line of a prose Table's row, whose padding it keeps", () => {
    render(
      <Table variant="prose">
        <TableBody>
          <TableRow>
            <TableCell>
              <Checkbox aria-label="Select one" />
            </TableCell>
            <TableCell>Loaded, nothing there</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const box = screen.getByRole("checkbox").closest("td") as Element;
    const words = screen.getByText("Loaded, nothing there");
    for (const side of ["padding-top", "padding-bottom"])
      expect(partCascaded(box, side, { touch: true }), side).toBe(
        partCascaded(words, side, { touch: true }),
      );
  });

  it("makes a Table row with a checkbox a hit area tall, the box in from the table's edge", () => {
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>
              <Checkbox aria-label="Select all" />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>
              <Checkbox aria-label="Select one" />
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const touch = tokenPx("spacing-touch")[0];
    for (const name of ["Select all", "Select one"]) {
      const cell = screen.getByRole("checkbox", { name })
        .parentElement as Element;
      expect(partPx(cell, "height", TOUCH), name).toBe(touch);
      // In by the rest of its hit area, what the 16px box leaves of P.
      expect(partPx(cell, "padding-left", TOUCH), name).toBe((touch - 16) / 2);
      expect(partCascaded(cell, "padding-left"), name).not.toBe(
        partCascaded(cell, "padding-left", TOUCH),
      );
    }
  });

  // A small select in a row of one line drew rows shorter than its hit area,
  // so the selects of rows one above the other shared a tap.
  it("makes a Table row with any control a hit area tall, and leaves a row of text as it is", () => {
    render(
      <Table>
        <TableBody>
          <TableRow>
            <TableCell data-testid="text">Ready</TableCell>
            <TableCell data-testid="select">
              <Select defaultValue="a">
                <SelectTrigger size="sm" aria-label="Status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="a">A</SelectItem>
                </SelectContent>
              </Select>
            </TableCell>
            <TableCell data-testid="button">
              <Button size="icon-sm" aria-label="Actions" />
            </TableCell>
            <TableCell data-testid="link-button">
              <Button asChild size="sm">
                <a href="#open">Open</a>
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const row = tokenPx("spacing-row")[0];
    for (const id of ["text", "select", "button", "link-button"]) {
      const cell = screen.getByTestId(id);
      expect(partPx(cell, "height"), id).toBe(row);
      if (id === "text") {
        expect(partPx(cell, "height", TOUCH), id).toBe(row);
        for (const side of ["padding-top", "padding-bottom"])
          expect(partCascaded(cell, side, TOUCH), id).toBe(
            partCascaded(cell, side),
          );
        continue;
      }
      expect(partPx(cell, "height", TOUCH), id).toBe(
        tokenPx("spacing-touch")[0],
      );
      // On touch a control stands a field's height, which the row's own
      // height holds with what is left of it above and below.
      const left =
        tokenPx("spacing-touch")[0] - tokenPx("spacing-field-touch")[0];
      for (const side of ["padding-top", "padding-bottom"])
        expect(partPx(cell, side, TOUCH), `${id} ${side}`).toBe(left / 2);
    }
  });

  it("makes a frame's bar the touch spacing tall and its lip, and tabs on it as tall as a command there", () => {
    render(
      <Tabs variant="framed" defaultValue="a">
        <FrameBar aria-label="Views">
          <TabsList>
            <TabsTrigger value="a">Framed</TabsTrigger>
          </TabsList>
        </FrameBar>
        <TabsContent value="a">
          <Tabs defaultValue="b">
            <TabsList>
              <TabsTrigger value="b">Nested</TabsTrigger>
            </TabsList>
          </Tabs>
        </TabsContent>
      </Tabs>,
    );
    const bar = screen.getByRole("toolbar", { name: "Views" });
    // The frame clips at the bar's top: a hit area is whole above the lip between it and the block.
    const [touch, lip] = [
      tokenPx("spacing-touch")[0],
      tokenPx("spacing-lip")[0],
    ];
    expect(partPx(bar, "min-height", TOUCH)).toBe(touch + lip);
    expect(partPx(bar, "padding-bottom", TOUCH)).toBe(lip);
    const framed = screen.getByRole("tab", { name: "Framed" });
    expect(partPx(framed, "min-height")).toBe(tokenPx("spacing-control-sm")[0]);
    expect(partPx(framed, "min-height", TOUCH)).toBe(
      tokenPx("spacing-field-touch")[0],
    );
    // Only on a bar, which the nested set's strip does not stand on: a control tall at least,
    // under either pointer, with its hit area round it on touch.
    const nested = screen.getByRole("tab", { name: "Nested" });
    expect(nested.closest(`.${cls("orz-frame-bar")}`)).toBeNull();
    for (const touch of [false, true])
      expect(partPx(nested, "min-height", { touch }), String(touch)).toBe(
        tokenPx("spacing-control")[0],
      );
  });

  it("makes a Pane toolbar or a window title bar the touch spacing tall", () => {
    const { container } = render(
      <>
        <Pane variant="toolbar" data-testid="toolbar" />
        <WindowTitleBar data-testid="title-bar" />
      </>,
    );
    const toolbar = container.querySelector("[data-testid=toolbar]") as Element;
    const titleBar = container.querySelector(
      "[data-testid=title-bar]",
    ) as Element;
    for (const el of [toolbar, titleBar]) {
      expect(partCascaded(el, "min-height")).toBeUndefined();
      expect(partPx(el, "min-height", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    }
    // A pane that is no bar sizes from what it holds.
    const plain = render(<Pane data-testid="plain" />).container
      .firstElementChild as Element;
    expect(partCascaded(plain, "min-height", TOUCH)).toBeUndefined();
  });

  it("makes the media bar the touch spacing tall, its end buttons' own room at its sides", () => {
    const { container } = render(
      <MediaControls
        playing={false}
        time={0}
        duration={60}
        speed={1}
        onToggle={() => {}}
        onSeek={() => {}}
        onSpeed={() => {}}
      />,
    );
    const bar = container.querySelector(
      "[data-slot=media-controls]",
    ) as Element;
    expect(partCascaded(bar, "min-height")).toBeUndefined();
    expect(partPx(bar, "min-height", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    // Its sides keep their padding on touch: the end buttons' own margins
    // leave the room there.
    for (const side of ["padding-left", "padding-right"])
      expect(partCascaded(bar, side, TOUCH), side).toBe(
        partCascaded(bar, side),
      );
  });

  it("makes SelectionBar's box slot as wide as the box's hit area, and pads no room before Clear", () => {
    const { container } = render(
      <SelectionBar
        count={1}
        total={2}
        onSelectAll={() => {}}
        onClear={() => {}}
      />,
    );
    const bar = container.querySelector("[data-slot=selection-bar]") as Element;
    expect(partCascaded(bar, "padding-right", TOUCH)).toBe(
      partCascaded(bar, "padding-right"),
    );
    const slot = screen.getByRole("checkbox").parentElement as Element;
    expect(slot.getAttribute("data-slot")).toBe("selection-bar-box");
    expect(partPx(slot, "width")).toBe(32);
    expect(partPx(slot, "height")).toBe(32);
    expect(partPx(slot, "width", TOUCH)).toBe(tokenPx("spacing-touch")[0]);
    // At the bar's end, past a ToolbarSpacer, rather than pushed there itself.
    const clear = screen.getByRole("button", { name: "Clear selection" });
    for (const side of SIDES)
      for (const touch of [false, true]) {
        expect(buttonCascaded(clear, side, { touch }), side).toBe(
          "var(--orz-hit-room)",
        );
        expect(buttonCascaded(clear, side, { touch }), side).not.toBe("auto");
      }
    expect(
      clear.closest("[data-slot=toolbar-item]")?.previousElementSibling,
    ).toHaveProperty("dataset.slot", "toolbar-spacer");
  });

  // An (i) keeps the rest of its hit area above and below it (InfoPopover's case above), so the
  // line it stands on is the touch spacing tall; the heads of the fields beside it take that
  // height too, so their fields still line up. A row without an (i) keeps its heads' own height.
  it("makes the heads of a ThemeEditor's row of fields the touch spacing tall where one holds an (i)", () => {
    const orphan: CustomTheme = {
      id: "custom-orphan",
      label: "Orphan",
      dark: { base: { theme: "not-here" } },
    };
    const themes = store();
    themes.setCustomThemes([sunrise, orphan]);
    const heads = () => {
      const row = document.querySelector("[data-slot=theme-editor-fields]");
      if (row === null) throw new Error("no row of fields");
      return [...row.querySelectorAll("[data-slot=theme-editor-field-head]")];
    };
    try {
      // Sunrise's light side is based on a theme that is there: its Base theme field explains
      // itself behind an (i), its Variant field beside it does not.
      const { unmount } = render(
        <ThemeProvider store={themes}>
          <ThemeEditor open themeId={sunrise.id} onOpenChange={() => {}} />
        </ThemeProvider>,
      );
      const withInfo = heads();
      expect(withInfo).toHaveLength(2);
      expect(
        withInfo.map((head) =>
          head.querySelector("[data-slot=info-popover-trigger]"),
        ),
      ).toEqual([expect.anything(), null]);
      for (const head of withInfo) {
        expect(partCascaded(head, "min-height")).toBeUndefined();
        expect(partPx(head, "min-height", TOUCH)).toBe(
          tokenPx("spacing-touch")[0],
        );
      }
      unmount();
      // The orphan's dark side names a base that is gone: no (i) explains it.
      render(
        <ThemeProvider store={themes}>
          <ThemeEditor open themeId={orphan.id} onOpenChange={() => {}} />
        </ThemeProvider>,
      );
      fireEvent.mouseDown(screen.getByRole("tab", { name: /^Dark/ }));
      const without = heads();
      expect(without).toHaveLength(2);
      for (const head of without) {
        expect(head.querySelector("[data-slot=info-popover-trigger]")).toBe(
          null,
        );
        expect(partCascaded(head, "min-height", TOUCH)).toBeUndefined();
      }
    } finally {
      themes.dispose();
    }
  });
});
