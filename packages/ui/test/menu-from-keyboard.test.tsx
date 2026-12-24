import { defineQuerySchema } from "@orz/query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import {
  FilterMenu,
  type FilterMenuRow,
} from "../src/components/filter-menu.tsx";
import { QueryBox } from "../src/components/query-box.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";

// The row the keys brought the highlight to is ringed, and the one the pointer is on is not. In a
// menu both move the focus, and a browser matches `:focus-visible` on either, and in a FilterMenu and
// a QueryBox the focus stays in the box: so the row says which it was.

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE || query === MD_UP,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => vi.unstubAllGlobals());

/** Radix moves the focus between rows a task after the key. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve));
  });
const key = (name: string) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key: name });
const mouse = { pointerType: "mouse", button: 0, ctrlKey: false } as const;
const move = (el: Element) => fireEvent.pointerMove(el, mouse);
const row = (name: string) =>
  screen.getByRole(/^(Apple|Pear)$/.test(name) ? "option" : "menuitem", {
    name,
  });
const ringed = () =>
  [...document.querySelectorAll("[data-from-keyboard]")].map(
    (el) => el.textContent,
  );

function Menu() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>Edit</DropdownMenuItem>
        <DropdownMenuItem>Copy</DropdownMenuItem>
        <DropdownMenuItem>Archive</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

describe("a menu's row", () => {
  it("has it opened from a key, and moved to with one", async () => {
    render(<Menu />);
    screen.getByRole("button", { name: "Actions" }).focus();
    key("Enter");
    await settle();
    expect(document.activeElement).toBe(row("Edit"));
    expect(ringed()).toEqual(["Edit"]);
    key("ArrowDown");
    await settle();
    expect(ringed()).toEqual(["Copy"]);
  });

  it("has none under the pointer, and has it again from the next key", async () => {
    render(<Menu />);
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Actions" }),
      mouse,
    );
    await settle();
    expect(ringed()).toEqual([]);
    move(row("Copy"));
    expect(document.activeElement).toBe(row("Copy"));
    expect(ringed()).toEqual([]);
    key("ArrowDown");
    await settle();
    expect(ringed()).toEqual(["Archive"]);
    // On the very row the keys are on, and on another.
    move(row("Archive"));
    expect(ringed()).toEqual([]);
    move(row("Edit"));
    expect(ringed()).toEqual([]);
  });

  it("does not take a modifier held for a click for a key", async () => {
    render(<Menu />);
    fireEvent.pointerDown(
      screen.getByRole("button", { name: "Actions" }),
      mouse,
    );
    await settle();
    move(row("Copy"));
    key("Control");
    expect(ringed()).toEqual([]);
  });
});

function Filtering() {
  const [query, setQuery] = useState("");
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuSub open>
          <DropdownMenuSubTrigger>Move to</DropdownMenuSubTrigger>
          <DropdownMenuSubContent query={query} onQueryChange={setQuery}>
            {["Atlas", "Borealis"]
              .filter((name) => name.toLowerCase().includes(query))
              .map((name) => (
                <DropdownMenuItem key={name}>{name}</DropdownMenuItem>
              ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// The focus stays in the box there, and the highlight is the submenu's own.
it("a filtering submenu's row has it from the keys and from typing, not from the pointer", async () => {
  render(<Filtering />);
  await settle();
  const box = screen.getByRole("combobox", { name: "Filter" });
  act(() => box.focus());
  const option = (name: string) => screen.getByRole("option", { name });
  key("ArrowDown");
  expect(ringed()).toEqual(["Atlas"]);
  move(option("Atlas"));
  expect(option("Atlas").hasAttribute("data-highlighted")).toBe(true);
  expect(ringed()).toEqual([]);
  move(option("Borealis"));
  expect(ringed()).toEqual([]);
  key("ArrowUp");
  expect(ringed()).toEqual(["Atlas"]);
  fireEvent.change(box, { target: { value: "b" } });
  await settle();
  expect(ringed()).toEqual(["Borealis"]);
});

describe("a select's item, focused as its list opens", () => {
  const Fruit = () => (
    <Select defaultValue="pear">
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value="apple">Apple</SelectItem>
        <SelectItem value="pear">Pear</SelectItem>
      </SelectContent>
    </Select>
  );

  it("has it opened from a key", async () => {
    render(<Fruit />);
    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    act(() => trigger.focus());
    key("ArrowDown");
    await settle();
    expect(document.activeElement).toBe(row("Pear"));
    expect(ringed()).toEqual(["Pear"]);
  });

  it("has none opened with the pointer, until a key moves on", async () => {
    render(<Fruit />);
    fireEvent.pointerDown(
      screen.getByRole("combobox", { name: "Fruit" }),
      mouse,
    );
    await settle();
    expect(document.activeElement).toBe(row("Pear"));
    expect(ringed()).toEqual([]);
    key("ArrowUp");
    await settle();
    expect(ringed()).toEqual(["Apple"]);
  });
});

type City = FilterMenuRow & { label: string };
const CITIES: City[] = ["Lisbon", "Malmö", "Porto"].map((label) => ({
  id: label.toLowerCase(),
  label,
}));
const PARTS: Record<string, City[]> = {
  lisbon: ["Alfama", "Belém"].map((label) => ({
    id: label.toLowerCase(),
    label,
  })),
};

/** A city to pick, Lisbon's parts in a submenu; `add`, its header's button, puts the highlight back. */
function Cities({ selectedId = "malmö" }: { selectedId?: string }) {
  const [query, setQuery] = useState("");
  return (
    <FilterMenu<City>
      query={query}
      onQueryChange={setQuery}
      sections={[
        {
          id: "all",
          rows: CITIES.filter(({ label }) =>
            label.toLowerCase().includes(query),
          ),
        },
      ]}
      renderRow={(row) => row.label}
      selectedId={selectedId}
      getSubmenu={(row) => PARTS[row.id]}
      submenuLabel={(row) => `${row.label} parts`}
      inputLabel="Filter cities"
      listLabel="Cities"
    >
      <button type="button">City</button>
    </FilterMenu>
  );
}

// The focus stays in the box there too, and the highlight rests on the picked row as the menu opens.
describe("a FilterMenu's row", () => {
  const option = (name: string) => screen.getByRole("option", { name });
  const trigger = () => screen.getByRole("button", { name: "City" });
  const byPointer = async () => {
    render(<Cities />);
    fireEvent.pointerDown(trigger(), mouse);
    fireEvent.click(trigger());
    await settle();
    expect(option("Malmö").hasAttribute("data-highlighted")).toBe(true);
  };

  it("has it opened from a key, on the row the highlight rests on", async () => {
    render(<Cities />);
    act(() => trigger().focus());
    key("ArrowDown");
    await settle();
    expect(ringed()).toEqual(["Malmö"]);
  });

  it("has none opened with the pointer, until a key moves on", async () => {
    await byPointer();
    expect(ringed()).toEqual([]);
    key("ArrowDown");
    expect(ringed()).toEqual(["Porto"]);
  });

  it("loses it as the pointer moves, on the very row and on another, until the next key", async () => {
    await byPointer();
    key("ArrowDown");
    move(option("Porto"));
    expect(option("Porto").hasAttribute("data-highlighted")).toBe(true);
    expect(ringed()).toEqual([]);
    move(option("Malmö"));
    expect(ringed()).toEqual([]);
    // On the last row there is nowhere to go, and the ring still says where the keys are.
    move(option("Porto"));
    key("End");
    expect(ringed()).toEqual(["Porto"]);
  });

  it("has it from typing, which puts the highlight on the first hit", async () => {
    await byPointer();
    fireEvent.change(screen.getByRole("combobox", { name: "Filter cities" }), {
      target: { value: "p" },
    });
    await settle();
    expect(ringed()).toEqual(["Porto"]);
  });

  it("hands it to the submenu's row with the keys, and back", async () => {
    await byPointer();
    key("ArrowUp");
    expect(ringed()).toEqual(["Lisbon"]);
    key("ArrowRight");
    await settle();
    // The row it opened from stays lit, without the ring.
    expect(option("Lisbon").hasAttribute("data-highlighted")).toBe(true);
    expect(ringed()).toEqual(["Alfama"]);
    const parts = within(screen.getByRole("listbox", { name: "Lisbon parts" }));
    move(parts.getByRole("option", { name: "Alfama" }));
    expect(ringed()).toEqual([]);
    key("ArrowDown");
    expect(ringed()).toEqual(["Belém"]);
    key("ArrowLeft");
    expect(ringed()).toEqual(["Lisbon"]);
  });
});

describe("a QueryBox's row", () => {
  const schema = defineQuerySchema({ qualifiers: {}, maxFilters: 4 });

  function Search({ first = false }: { first?: boolean }) {
    const [value, setValue] = useState("");
    return (
      <QueryBox
        schema={schema}
        providers={{}}
        value={value}
        onValueChange={setValue}
        onSubmit={() => {}}
        highlightFirst={first}
        history={{
          entries: ["one", "two", "three"].map((q, i) => ({ q, t: -i })),
          remove: () => {},
        }}
        inputProps={{ "aria-label": "Search" }}
      />
    );
  }
  const option = (name: string) => screen.getByRole("option", { name });
  const open = (first = false) => {
    render(<Search first={first} />);
    const box = screen.getByRole("combobox", { name: "Search" });
    act(() => box.focus());
    return box;
  };

  it("has it from the keys, and none under the pointer until the next one", () => {
    open();
    expect(ringed()).toEqual([]);
    key("ArrowDown");
    expect(ringed()).toEqual(["one"]);
    fireEvent.mouseMove(option("one"));
    expect(option("one").getAttribute("aria-selected")).toBe("true");
    expect(ringed()).toEqual([]);
    fireEvent.mouseMove(option("three"));
    expect(ringed()).toEqual([]);
    key("ArrowUp");
    expect(ringed()).toEqual(["two"]);
  });

  it("has it on the first found while a word is typed, in a box that takes it", () => {
    const box = open(true);
    fireEvent.change(box, { target: { value: "t" } });
    expect(ringed()).toEqual(["two"]);
  });
});
