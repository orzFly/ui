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
import { readPart } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";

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

const SIDES = ["top", "right", "bottom", "left"] as const;

/** An element's padding on each side, as its look and its caller's classes draw it. */
const padding = (el: Element | null) => {
  if (el === null) throw new Error("no element");
  return SIDES.map((side) => partCascaded(el, `padding-${side}`));
};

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
      );
      expect(menuPadding).toEqual(Array(4).fill("var(--orz-spacing-lip)"));
      menu.unmount();
      render(<Fruit position={position} />);
      const viewport = document.querySelector("[data-radix-select-viewport]");
      expect(viewport && readPart(viewport, "select-viewport")?.position).toBe(
        position,
      );
      expect(padding(viewport)).toEqual(menuPadding);
      // The list's own padding is its viewport's.
      expect(
        padding(document.querySelector("[data-slot=select-content]")),
      ).toEqual(Array(4).fill(undefined));
      expect(
        padding(document.querySelector("[data-slot=select-group]")),
      ).toEqual(Array(4).fill(undefined));
    });
  }
});
