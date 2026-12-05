import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSearch,
} from "../src/components/toolbar.tsx";
import { box, STYLES } from "./control-box.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const settle = () => act(async () => {});

function Icon() {
  return <svg aria-hidden />;
}

const SIZES = ["xs", "sm", "default"] as const;

describe.each(STYLES)("ToolbarSearch's field under %s", (style) => {
  it.each(SIZES)(
    "is as tall as the commands of a bar of size %s, its clear button inside it",
    async (size) => {
      render(
        <Toolbar aria-label="Issues" size={size}>
          <ToolbarSearch label="Search issues" defaultValue="bug" />
          <ToolbarButton aria-label="Archive">
            <Icon />
          </ToolbarButton>
        </Toolbar>,
      );
      await settle();
      const field = box(screen.getByRole("searchbox"), style).height;
      expect(field).toBe(
        box(screen.getByRole("button", { name: "Archive" }), style).height,
      );
      // Inside the field's border, one pixel on each side.
      const clear = box(screen.getByRole("button", { name: "Clear" }), style);
      expect(clear.height).toBeLessThanOrEqual((field ?? 0) - 2);
    },
  );

  // A field's 16px below `md` would overfill an `xs` box; a finger still gets it.
  it("on an xs bar keeps a field's text with a mouse at every width, and 16px on touch", async () => {
    render(
      <Toolbar aria-label="Issues" size="xs">
        <ToolbarSearch label="Search issues" />
      </Toolbar>,
    );
    await settle();
    const classes = screen.getByRole("searchbox").className.split(/\s+/);
    expect(classes).toContain("text-ui");
    expect(classes).not.toContain("text-base");
    expect(classes).toContain("touch:text-base");
  });

  it("on an xs bar gives way to an icon of the bar's commands' size", async () => {
    render(
      <Toolbar aria-label="Issues" size="xs">
        <ToolbarSearch label="Search issues" />
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(60);
    expect(
      screen
        .getByRole("button", { name: "Search issues" })
        .getAttribute("data-size"),
    ).toBe(
      screen.getByRole("button", { name: "Archive" }).getAttribute("data-size"),
    );
  });
});
