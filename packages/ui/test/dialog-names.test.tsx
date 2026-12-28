import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../src/components/button.tsx";
import { ColorPickerPopover } from "../src/components/color-picker.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import { InfoPopover } from "../src/components/info-popover.tsx";
import { MediaControls } from "../src/components/media-controls.tsx";
import { POINTER_FINE } from "../src/hooks/use-media-query.ts";

// What a screen reader says as one of the library's popovers opens: `popover-names.test.ts` holds
// each to having a name, and this to which.

afterEach(() => vi.unstubAllGlobals());

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

interface Row {
  id: string;
}

function Labels({
  listLabel,
  submenuLabel,
}: {
  listLabel?: string;
  submenuLabel?: (row: Row) => string;
}) {
  const [query, setQuery] = useState("");
  return (
    <FilterMenu<Row>
      query={query}
      onQueryChange={setQuery}
      sections={[{ id: "all", rows: [{ id: "bug" }, { id: "area" }] }]}
      renderRow={(row) => row.id}
      getSubmenu={(row) =>
        row.id === "area" ? [{ id: "docs" }, { id: "ui" }] : undefined
      }
      listLabel={listLabel}
      submenuLabel={submenuLabel}
    >
      <Button>Add a label</Button>
    </FilterMenu>
  );
}

describe("a FilterMenu beside its trigger", () => {
  it("is named after what it lists, as its list is", () => {
    render(<Labels listLabel="Labels" />);
    press("Add a label");
    const surface = screen.getByRole("dialog", { name: "Labels" });
    expect(surface.contains(screen.getByRole("listbox"))).toBe(true);
    expect(screen.getByRole("listbox", { name: "Labels" })).toBeTruthy();
  });

  it("is named after its trigger without that", () => {
    render(<Labels />);
    press("Add a label");
    expect(screen.getByRole("dialog", { name: "Add a label" })).toBeTruthy();
    expect(screen.getByRole("listbox", { name: "Add a label" })).toBeTruthy();
  });

  it("is named so when it is open from the start", () => {
    render(
      <FilterMenu<Row>
        defaultOpen
        query=""
        onQueryChange={() => {}}
        sections={[{ id: "all", rows: [{ id: "bug" }] }]}
        renderRow={(row) => row.id}
      >
        <Button>Add a label</Button>
      </FilterMenu>,
    );
    expect(screen.getByRole("dialog", { name: "Add a label" })).toBeTruthy();
  });

  // The focus goes to the list there, and a screen reader says the surface's name and then the
  // list's: one name, twice in a row.
  it("says its name once where the focus lands on the list, and the list's own from then on", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query !== POINTER_FINE,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    render(<Labels listLabel="Labels" />);
    const listed = () => screen.getByRole("listbox");
    for (let time = 0; time < 2; time++) {
      press("Add a label");
      expect(screen.getByRole("dialog", { name: "Labels" })).toBeTruthy();
      expect(document.activeElement).toBe(listed());
      expect(listed().hasAttribute("aria-label")).toBe(false);
      expect(listed().hasAttribute("aria-labelledby")).toBe(false);
      act(() => screen.getByRole("combobox").focus());
      expect(screen.getByRole("listbox", { name: "Labels" })).toBeTruthy();
      fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
    }
  });

  // Its list says what it is, and is all there is to it: a dialog round it would say the same.
  it("opens a submenu that is a named list of its own, and no second dialog", () => {
    const { unmount } = render(<Labels listLabel="Labels" />);
    const open = () => {
      press("Add a label");
      const box = screen.getByRole("combobox");
      fireEvent.keyDown(box, { key: "ArrowDown" });
      fireEvent.keyDown(box, { key: "ArrowDown" });
    };
    open();
    const sub = screen.getByRole("listbox", { name: "area" });
    const surface = screen.getByRole("dialog");
    expect(surface.contains(sub)).toBe(false);
    // Portalled out of the menu, it is still a part of it.
    const owned = surface.getAttribute("aria-owns") ?? "";
    expect(document.getElementById(owned)?.contains(sub)).toBe(true);
    unmount();

    render(<Labels submenuLabel={(row) => `${row.id}s`} />);
    open();
    expect(screen.getByRole("listbox", { name: "areas" })).toBeTruthy();
  });
});

describe("the other popovers of the library", () => {
  it("name the colour picker after what its trigger is called, without the value", () => {
    const { unmount } = render(
      <ColorPickerPopover value="#3b82f6" onValueChange={() => {}} />,
    );
    press("Pick colour: #3b82f6");
    expect(screen.getByRole("dialog", { name: "Pick colour" })).toBeTruthy();
    unmount();

    render(
      <ColorPickerPopover
        value="#3b82f6"
        onValueChange={() => {}}
        aria-label="Lane colour"
      />,
    );
    press("Lane colour: #3b82f6");
    expect(screen.getByRole("dialog", { name: "Lane colour" })).toBeTruthy();
  });

  it("name an explanation after its button", () => {
    render(
      <InfoPopover label="About format on save">On each save.</InfoPopover>,
    );
    press("About format on save");
    expect(
      screen.getByRole("dialog", { name: "About format on save" }),
    ).toBeTruthy();
  });

  it("name the volume's apart from its slider, which is read right after it", () => {
    render(
      <MediaControls
        playing={false}
        time={0}
        duration={60}
        speed={1}
        volume={{ level: 0.5, muted: false, onLevel() {}, onMute() {} }}
        onToggle={() => {}}
        onSeek={() => {}}
        onSpeed={() => {}}
      />,
    );
    press("Volume");
    const popover = screen.getByRole("dialog", { name: "Sound" });
    expect(popover.querySelector("[aria-label=Volume]")).not.toBeNull();
  });
});
