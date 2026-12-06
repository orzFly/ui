import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSearch,
} from "../src/components/toolbar.tsx";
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

// Under a finger Button keeps its hit room beside it as margin, which
// happy-dom, drawing no stylesheet, does not apply: written here inline, on
// every pointer, so a mouse's widths show they do not read it.
const ROOM = { marginLeft: 7, marginRight: 7 };

/** A field of the caller's own, with two buttons beside its input, one laid over it, and one not drawn. */
function Field() {
  return (
    <div className="flex">
      <input type="search" aria-label="Search log" />
      <Button size="icon-xs" aria-label="Previous match" style={ROOM}>
        <Icon />
      </Button>
      <Button size="icon-xs" aria-label="Next match" style={ROOM}>
        <Icon />
      </Button>
      <Button
        size="icon-xs"
        aria-label="Clear"
        style={{ ...ROOM, position: "absolute" }}
      >
        <Icon />
      </Button>
      <Button
        size="icon-xs"
        aria-label="Hidden"
        style={{ ...ROOM, display: "none" }}
      >
        <Icon />
      </Button>
    </div>
  );
}

function Bar({ pointer }: { pointer: "fine" | "coarse" }) {
  return (
    <div data-pointer={pointer}>
      <Toolbar aria-label="Log">
        <ToolbarSearch
          label="Search log"
          value=""
          minWidth={200}
          maxWidth={320}
        >
          <Field />
        </ToolbarSearch>
        <ToolbarButton aria-label="Wrap lines">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Copy">
          <Icon />
        </ToolbarButton>
      </Toolbar>
    </div>
  );
}

const search = () =>
  document.querySelector<HTMLElement>("[data-slot=toolbar-search]");
const holdsBar = () =>
  document
    .querySelector("[data-slot=toolbar]")
    ?.hasAttribute("data-search-takeover") ?? false;

describe("ToolbarSearch with buttons in its field", () => {
  it("under a finger widens by the hit room beside them, which a mouse's widths leave out", async () => {
    const { unmount } = render(<Bar pointer="fine" />);
    await settle();
    expect(search()?.style.minWidth).toBe("200px");
    expect(search()?.style.maxWidth).toBe("320px");
    unmount();

    render(<Bar pointer="coarse" />);
    await settle();
    await settle();
    // Two buttons beside the input, 14px each; the one laid over it and the
    // one not drawn take no room.
    expect(search()?.style.minWidth).toBe("228px");
    expect(search()?.style.maxWidth).toBe("348px");
    expect(search()?.style.flex).toBe("0 1 348px");
  });

  // Opened from its icon, 200 and the ⋯ (28) fit 240; 228 and the ⋯ do not.
  it.each([
    ["fine", false],
    ["coarse", true],
  ] as const)(
    "opened on a narrow bar under a %s pointer, holds the bar: %s",
    async (pointer, holds) => {
      render(<Bar pointer={pointer} />);
      await settle();
      await settle();
      await layout.resize(240);
      fireEvent.click(screen.getByRole("button", { name: "Search log" }));
      await settle();
      await settle();
      expect(search()?.hasAttribute("data-collapsed")).toBe(false);
      expect(holdsBar()).toBe(holds);
      expect(screen.queryByRole("button", { name: "Back" }) !== null).toBe(
        holds,
      );
    },
  );
});
