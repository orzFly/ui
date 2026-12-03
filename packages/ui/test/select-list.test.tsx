import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";

// A floating list, as a fine pointer on a wide window opens it.
beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE || query === MD_UP,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const classes = (el: Element | null) =>
  el?.getAttribute("class")?.split(/\s+/) ?? [];
/** The padding classes of an element: `p-1`, `raymond:p-0`. */
const padding = (el: Element | null) =>
  classes(el).filter((c) => /^(raymond:)?p-/.test(c));

function Fruit({ position }: { position?: "popper" | "item-aligned" }) {
  return (
    <Select open defaultValue="pear">
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position={position}>
        <SelectGroup>
          <SelectLabel>Fruit</SelectLabel>
          <SelectItem value="apple">Apple</SelectItem>
          <SelectItem value="pear">Pear</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

describe("Select's list", () => {
  for (const position of ["item-aligned", "popper"] as const) {
    it(`is padded as a menu is, its groups adding nothing (${position})`, () => {
      const menu = render(
        <DropdownMenu open>
          <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Edit</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>,
      );
      const menuPadding = padding(
        document.querySelector("[data-slot=dropdown-menu-content]"),
      ).filter((c) => !c.startsWith("raymond:"));
      expect(menuPadding).toEqual(["p-1"]);
      menu.unmount();
      render(<Fruit position={position} />);
      const viewport = document.querySelector("[data-radix-select-viewport]");
      expect(viewport?.getAttribute("data-position")).toBe(position);
      // Under raymond a list box, its rows against its frame.
      expect(padding(viewport)).toEqual([...menuPadding, "raymond:p-0"]);
      expect(
        padding(document.querySelector("[data-slot=select-group]")),
      ).toEqual([]);
    });
  }

  it("sets its rows' words and its group labels in as far as the field's under raymond, laid over it", () => {
    render(<Fruit />);
    const aligned = "raymond:in-data-[position=item-aligned]:pl-2.5";
    for (const slot of ["select-item", "select-label"]) {
      for (const el of document.querySelectorAll(`[data-slot=${slot}]`)) {
        expect(classes(el), slot).toContain(aligned);
      }
    }
    // The field's words stand that far in: its padding, inside its border.
    expect(
      classes(document.querySelector("[data-slot=select-trigger]")),
    ).toContain("pl-2.5");
  });
});
