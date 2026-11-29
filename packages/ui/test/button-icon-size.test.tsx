import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../src/components/dialog.tsx";
import { MenuSheetTitleBar } from "../src/components/menu-sheet/title-bar.tsx";
import { Sheet, SheetContent, SheetTitle } from "../src/components/sheet.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
} from "../src/components/toolbar.tsx";

const ICON_SIZE = "[&_svg:not([class*='size-'])]:size-";

/** The size class a button gives an icon that sets none of its own. */
const iconSize = (button: HTMLElement) => {
  const sizes = button.className
    .split(/\s+/)
    .filter((each) => each.startsWith(ICON_SIZE));
  expect(sizes).toHaveLength(1);
  return sizes[0];
};

describe("Button icon sizes", () => {
  // A command whose words a toolbar hides turns from the text size to its
  // icon size: the icon must not grow or shrink as it does.
  it.each([
    ["xs", "icon-xs"],
    ["sm", "icon-sm"],
    ["default", "icon"],
    ["lg", "icon-lg"],
  ] as const)("%s and %s draw an icon at one size", (text, icon) => {
    render(
      <>
        <Button size={text}>Words</Button>
        <Button size={icon} aria-label="Icon" />
      </>,
    );
    expect(iconSize(screen.getByRole("button", { name: "Icon" }))).toBe(
      iconSize(screen.getByRole("button", { name: "Words" })),
    );
  });

  // A bare `raymond:[&_svg]:size-*` ties with Button's own rule on
  // specificity and comes first in the stylesheet, so it never applies.
  it.each([
    [
      "Dialog",
      <Dialog key="dialog" open>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
        </DialogContent>
      </Dialog>,
    ],
    [
      "Sheet",
      <Sheet key="sheet" open>
        <SheetContent>
          <SheetTitle>Title</SheetTitle>
        </SheetContent>
      </Sheet>,
    ],
    [
      "a menu sheet's title bar",
      <MenuSheetTitleBar key="bar" id="t" title="Title" onClose={() => {}} />,
    ],
  ])(
    "%s sizes its close box's X under raymond as Button sizes icons",
    (_, ui) => {
      render(ui);
      const classes = screen
        .getByRole("button", { name: "Close" })
        .className.split(/\s+/);
      expect(classes.filter((each) => each.includes(":[&_svg]:size-"))).toEqual(
        [],
      );
      expect(classes).toContain(
        "raymond:[&_svg:not([class*='size-'])]:size-2.5",
      );
    },
  );

  it.each(["xs", "sm", "default"] as const)(
    "a toolbar of size %s draws a command with words and one without at one icon size",
    (size) => {
      render(
        <Toolbar aria-label="Bar" size={size} labelCollapse="never">
          <ToolbarButton>
            <ToolbarLabel>Assignee</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton aria-label="Archive" />
        </Toolbar>,
      );
      expect(iconSize(screen.getByRole("button", { name: "Archive" }))).toBe(
        iconSize(screen.getByRole("button", { name: "Assignee" })),
      );
    },
  );
});
