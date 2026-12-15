import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLabel,
} from "../src/components/toolbar.tsx";
import { iconSize } from "./icon-size.ts";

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
