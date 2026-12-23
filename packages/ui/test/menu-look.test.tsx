import { act, render, screen } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Badge } from "../src/components/badge.tsx";
import { FilterStatus } from "../src/components/dropdown-menu/filter-status.tsx";
import { MARK_ROOM } from "../src/components/dropdown-menu/mark.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import {
  type PartInput,
  type PartName,
  partClass,
  readPart,
} from "../src/names/index.ts";
import { drawnIconSize } from "./icon-size.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

// What the dropdown-menu and select looks draw, read from their CSS (part-css.ts) and held to the
// classes they were written in: the rows and their lit words, the marks and the room kept for
// them, a menu's two forms, a filtering submenu, and a select's value, items and list. Each case
// renders a tree of its own: happy-dom keeps a selector's match after an ancestor changes.

beforeEach(() => {
  // A floating menu, not a phone's sheet.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE || query === MD_UP,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
  vi.unstubAllGlobals();
});

/** A bare element of `part`, with the modifiers `input` names and `attributes`, in the page. */
function bare<P extends PartName>(
  part: P,
  input: PartInput<P> = {},
  attributes: Record<string, string> = {},
) {
  const el = document.createElement("div");
  el.className = partClass(part, input);
  for (const [name, value] of Object.entries(attributes))
    el.setAttribute(name, value);
  document.body.append(el);
  made.push(el);
  return el;
}

function Menu({ children }: { children: ReactNode }) {
  return (
    <DropdownMenu open>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

const slot = (name: string) => {
  const el = document.querySelector(`[data-slot="${name}"]`);
  if (el === null) throw new Error(`no ${name}`);
  return el;
};

const ACCENT = () =>
  drawn("dropdown-menu-item", "text-accent-foreground", "color");

describe("DropdownMenu's rows", () => {
  it("are each a row of the UI's text, a row tall", () => {
    render(
      <Menu>
        <DropdownMenuItem>Open</DropdownMenuItem>
        <DropdownMenuCheckboxItem checked>Wrap</DropdownMenuCheckboxItem>
        <DropdownMenuRadioGroup value="a">
          <DropdownMenuRadioItem value="a">Newest</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
        </DropdownMenuSub>
      </Menu>,
    );
    for (const part of [
      "dropdown-menu-item",
      "dropdown-menu-checkbox-item",
      "dropdown-menu-radio-item",
      "dropdown-menu-sub-trigger",
    ] as const) {
      const row = slot(part);
      expect(readPart(row, part), part).not.toBeNull();
      expect(partCascaded(row, "display"), part).toBe("flex");
      expect(partCascaded(row, "font-size"), part).toBe(
        drawn(part, "text-ui", "font-size"),
      );
      expect(partCascaded(row, "padding-top"), part).toBe(
        drawn(part, "py-1", "padding-top"),
      );
      expect(partCascaded(row, "min-height"), part).toMatch(
        /^var\(--spacing-row\b/,
      );
    }
  });

  it("light a highlighted row, its fill, its words and what the caller put in it", () => {
    render(
      <Menu>
        <DropdownMenuItem data-highlighted="">
          Open <span data-testid="count" className="text-muted-foreground" />
        </DropdownMenuItem>
      </Menu>,
    );
    const row = slot("dropdown-menu-item");
    expect(partCascaded(row, "background-color")).toBe(
      drawn("dropdown-menu-item", "bg-accent", "background-color"),
    );
    expect(partCascaded(row, "color")).toBe(ACCENT());
    expect(partCascaded(row, "background-image")).toBe("var(--state-cue)");
    expect(partCascaded(row, "--menu-item-lit")).toBe("1");
    // The highlight's words reach the caller's own muted ones.
    expect(partCascaded(screen.getByTestId("count"), "color")).toBe(ACCENT());
  });

  it("leave a row in an intent unlit: the caller's words keep their colour", () => {
    render(
      <Menu>
        <DropdownMenuItem intent="danger" data-highlighted="">
          Delete <span data-testid="count" className="text-muted-foreground" />
        </DropdownMenuItem>
      </Menu>,
    );
    const row = slot("dropdown-menu-item");
    expect(readPart(row, "dropdown-menu-item")).toEqual({
      variant: "default",
      intent: "danger",
    });
    expect(partCascaded(row, "--menu-item-lit")).toBeUndefined();
    expect(partCascaded(screen.getByTestId("count"), "color")).toBe(
      drawn("dropdown-menu-item", "text-muted-foreground", "color"),
    );
  });

  it("draw a destructive item in the danger intent", () => {
    render(
      <Menu>
        <DropdownMenuItem variant="destructive">Delete</DropdownMenuItem>
      </Menu>,
    );
    expect(readPart(slot("dropdown-menu-item"), "dropdown-menu-item")).toEqual({
      variant: "destructive",
      intent: "danger",
    });
  });

  it("light whatever a caller coloured in a row of any kind, but for a check's box and a tag's ink", () => {
    const inside = (row: string) => (
      <>
        <span data-testid={`${row} count`} className="text-muted-foreground" />
        <svg data-testid={`${row} icon`} className="text-destructive" />
        <Badge data-testid={`${row} tag`} variant="marker" color="blue">
          ops <b data-testid={`${row} in the tag`}>1</b>
        </Badge>
        <Badge data-testid={`${row} marker`} variant="marker">
          beta
        </Badge>
      </>
    );
    render(
      <Menu>
        <DropdownMenuItem data-highlighted="">
          {inside("item")}
        </DropdownMenuItem>
        <DropdownMenuCheckboxItem checked data-highlighted="">
          {inside("check")}
        </DropdownMenuCheckboxItem>
        <DropdownMenuRadioGroup value="a">
          <DropdownMenuRadioItem value="a" data-highlighted="">
            {inside("radio")}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>{inside("sub")}</DropdownMenuSubTrigger>
        </DropdownMenuSub>
      </Menu>,
    );
    act(() => (slot("dropdown-menu-sub-trigger") as HTMLElement).focus());
    const color = (id: string) =>
      partDeclaration(screen.getByTestId(id), "color");
    for (const row of ["item", "check", "radio", "sub"]) {
      for (const lit of ["count", "icon", "in the tag", "marker"])
        expect(color(`${row} ${lit}`), `${row} ${lit}`).toMatchObject({
          value: ACCENT(),
          layer: "utilities",
        });
      expect(color(`${row} tag`), `${row} tag`).toMatchObject({
        value: drawn("badge", "text-(color:--tag-ink,var(--primary))", "color"),
        layer: "orz.default",
      });
    }
    const mark = slot("checkbox-mark");
    for (const el of [mark, ...mark.querySelectorAll("*")])
      expect(partCascaded(el, "color")).not.toBe(ACCENT());
  });

  // A caller's utility stands in the same layer, and in a stylesheet that may load after the look's:
  // one under two variants weighs three classes (`dark:hover:`).
  it("light a caller's colour under any two variants, and not one it insists on", () => {
    render(
      <Menu>
        <DropdownMenuItem data-highlighted="">
          <i data-testid="three" className="[&&&]:text-destructive" />
          <i data-testid="four" className="[&&&&]:text-destructive" />
        </DropdownMenuItem>
      </Menu>,
    );
    expect(partCascaded(screen.getByTestId("three"), "color")).toBe(ACCENT());
    expect(partCascaded(screen.getByTestId("four"), "color")).toBe(
      drawn("dropdown-menu-item", "text-destructive", "color"),
    );
  });

  it("light a submenu's trigger while it is open, and what is in it while it is focused", () => {
    render(
      <Menu>
        <DropdownMenuSub open>
          <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem>Atlas</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </Menu>,
    );
    const trigger = slot("dropdown-menu-sub-trigger") as HTMLElement;
    expect(partCascaded(trigger, "background-color")).toBe(
      drawn("dropdown-menu-sub-trigger", "bg-accent", "background-color"),
    );
    act(() => trigger.focus());
    expect(partCascaded(trigger, "--menu-item-lit")).toBe("1");
  });

  it("set a shortcut in the highlight's words, an intent's row's too", () => {
    render(
      <Menu>
        <DropdownMenuItem intent="warning" data-highlighted="">
          Archive{" "}
          <DropdownMenuShortcut data-testid="lit">⌘E</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem>
          Copy{" "}
          <DropdownMenuShortcut data-testid="rest">⌘C</DropdownMenuShortcut>
        </DropdownMenuItem>
      </Menu>,
    );
    expect(partCascaded(screen.getByTestId("lit"), "color")).toBe(ACCENT());
    expect(partCascaded(screen.getByTestId("rest"), "color")).toBe(
      drawn("dropdown-menu-shortcut", "text-muted-foreground", "color"),
    );
  });

  it("set an inset row's words in as far as an icon row's", () => {
    render(
      <Menu>
        <DropdownMenuLabel inset>Sort</DropdownMenuLabel>
        <DropdownMenuItem inset>Open</DropdownMenuItem>
        <DropdownMenuRadioGroup value="a">
          <DropdownMenuRadioItem inset value="a">
            Newest
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger inset>More</DropdownMenuSubTrigger>
        </DropdownMenuSub>
      </Menu>,
    );
    for (const part of [
      "dropdown-menu-label",
      "dropdown-menu-item",
      "dropdown-menu-radio-item",
      "dropdown-menu-sub-trigger",
    ] as const) {
      expect(partCascaded(slot(part), "padding-left"), part).toBe(
        drawn(part, "pl-7", "padding-left"),
      );
    }
  });
});

describe("A row's mark", () => {
  it("stands at a radio item's end, in the room the row keeps for it, and takes no press", () => {
    render(
      <Menu>
        <DropdownMenuRadioGroup value="a">
          <DropdownMenuRadioItem value="a" data-highlighted="">
            Newest
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </Menu>,
    );
    const row = slot("dropdown-menu-radio-item");
    const room = partDeclaration(row, "padding-right");
    expect(room?.value).toBe(
      drawn("dropdown-menu-radio-item", "pr-8", "padding-right"),
    );
    // A part of this family on rows of others, over their own padding as a caller's class is.
    expect(room?.layer).toBe("orz.context");
    const place = slot("dropdown-menu-radio-item-indicator");
    expect(readPart(place, "dropdown-menu-mark-place")).toEqual({});
    expect(partCascaded(place, "position")).toBe("absolute");
    expect(partCascaded(place, "pointer-events")).toBe("none");
  });

  it("keeps its room on any menu row given MARK_ROOM", () => {
    render(
      <Menu>
        <DropdownMenuItem className={MARK_ROOM}>Docs</DropdownMenuItem>
      </Menu>,
    );
    expect(partCascaded(slot("dropdown-menu-item"), "padding-right")).toBe(
      drawn("dropdown-menu-item", "pr-8", "padding-right"),
    );
  });
});

describe("A menu's two forms", () => {
  it("draws its zoom and its slide out of a side only floating", () => {
    const at = { "data-side": "right", "data-state": "open" };
    for (const part of [
      "dropdown-menu-content",
      "dropdown-menu-sub-content",
    ] as const) {
      const floating = bare(part, {}, at);
      expect(partCascaded(floating, "--tw-enter-scale"), part).toBe(
        "var(--overlay-zoom)",
      );
      expect(
        partCascaded(floating, "--tw-enter-translate-x"),
        part,
      ).toBeDefined();
      expect(partCascaded(floating, "transform-origin"), part).toBeDefined();
      const sheet = bare(part, {}, { ...at, "data-form": "sheet" });
      expect(partCascaded(sheet, "--tw-enter-scale"), part).toBeUndefined();
      expect(
        partCascaded(sheet, "--tw-enter-translate-x"),
        part,
      ).toBeUndefined();
      expect(partCascaded(sheet, "transform-origin"), part).toBeUndefined();
      expect(partCascaded(sheet, "padding-top"), part).toBe("0");
    }
  });

  it("slides a menu's sheet in from the bottom, and a submenu's, or one handed over, not at all", () => {
    const sheet = { "data-form": "sheet", "data-state": "open" };
    expect(
      partCascaded(bare("dropdown-menu-content", {}, sheet), "animation"),
    ).toMatch(/^enter\b/);
    expect(
      partCascaded(
        bare("dropdown-menu-content", {}, sheet),
        "--tw-enter-translate-y",
      ),
    ).toMatch(/^var\(--translate-sheet\b/);
    expect(
      partCascaded(
        bare("dropdown-menu-content", {}, { ...sheet, "data-handoff": "" }),
        "animation",
      ),
    ).toBe("none");
    expect(
      partCascaded(bare("dropdown-menu-sub-content", {}, sheet), "animation"),
    ).toBe("none");
  });
});

function Filtering({ rows }: { rows: string[] }) {
  const [query, setQuery] = useState("");
  return (
    <Menu>
      <DropdownMenuSub open>
        <DropdownMenuSubTrigger>Move to</DropdownMenuSubTrigger>
        <DropdownMenuSubContent query={query} onQueryChange={setQuery}>
          {rows.map((row) => (
            <DropdownMenuItem key={row}>{row}</DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </Menu>
  );
}

describe("A filtering submenu", () => {
  // The rows take the height the box leaves and scroll there, which takes a column: in the flow
  // the submenu's cap cut the rows past it off, and nothing scrolled to them.
  it("keeps its rows scrolling under the box with the look off", async () => {
    render(<Filtering rows={["Atlas"]} />);
    await act(async () => {});
    const sub = slot("dropdown-menu-sub-content");
    for (const [property, value] of [
      ["display", "flex"],
      ["flex-direction", "column"],
    ] as const) {
      const won = partDeclaration(sub, property);
      expect(won?.value, property).toBe(value);
      expect(won?.layer, property).toBe("orz.base");
    }
  });

  it("holds its box over a list that scrolls", async () => {
    render(<Filtering rows={["Atlas", "Borealis"]} />);
    await act(async () => {});
    const sub = slot("dropdown-menu-sub-content");
    expect(sub.hasAttribute("data-filtering")).toBe(true);
    expect(partCascaded(sub, "display")).toBe("flex");
    expect(partCascaded(sub, "flex-direction")).toBe("column");
    expect(partCascaded(sub, "padding-top")).toBe("0");
    expect(partCascaded(sub, "overflow")).toBe("hidden");
    expect(partCascaded(sub, "max-height")).toMatch(/^min\(24rem,/);
    const list = slot("dropdown-menu-filter-list");
    expect(partCascaded(list, "overflow-y")).toBe("auto");
    expect(partCascaded(list, "flex")).toBe("1");
    expect(partCascaded(list, "padding-top")).toBe(
      drawn("dropdown-menu-filter-list", "p-1", "padding-top"),
    );
    const box = screen.getByRole("combobox", { name: "Filter" });
    expect(readPart(box, "dropdown-menu-filter-input")).toEqual({});
    expect(partCascaded(box, "height")).toMatch(/^var\(--spacing-control-lg\b/);
    expect(partCascaded(box, "height", { touch: true })).toMatch(
      /^var\(--spacing-field-touch\b/,
    );
    // Its magnifier is 16px, from its own base: no container round it sizes svgs any more.
    expect(drawnIconSize(slot("dropdown-menu-filter-icon"))).toBe("size-4");
    expect(slot("dropdown-menu-filter-icon").getAttribute("class")).not.toMatch(
      /(^|\s)size-/,
    );
  });

  it("says so where its rows would be when none is left", async () => {
    render(<Filtering rows={[]} />);
    await act(async () => {});
    const empty = slot("dropdown-menu-filter-empty");
    expect(partCascaded(empty, "text-align")).toBe("center");
    expect(partCascaded(empty, "color")).toBe(
      drawn("dropdown-menu-filter-empty", "text-muted-foreground", "color"),
    );
  });
});

describe("FilterStatus", () => {
  it("is spoken, never shown", () => {
    render(
      <FilterStatus
        edits={0}
        count={0}
        empty={{ current: null }}
        countLabel={(count) => `${count}`}
      />,
    );
    for (const status of screen.getAllByRole("status")) {
      expect(readPart(status, "dropdown-menu-filter-status")).toEqual({});
      expect(partCascaded(status, "position")).toBe("absolute");
      expect(partCascaded(status, "clip-path")).toBe("inset(50%)");
      expect(partCascaded(status, "width")).toBe("1px");
    }
  });
});

describe("DropdownMenuSeparator", () => {
  it("is a hairline of the edge's colour", () => {
    render(
      <Menu>
        <DropdownMenuItem>Open</DropdownMenuItem>
        <DropdownMenuSeparator />
      </Menu>,
    );
    const line = slot("dropdown-menu-separator");
    expect(partCascaded(line, "height")).toBe("1px");
    expect(partCascaded(line, "background-color")).toBe(
      drawn("dropdown-menu-separator", "bg-border", "background-color"),
    );
  });
});

function Fruit({ position }: { position?: "popper" | "item-aligned" }) {
  return (
    <Select open defaultValue="pear">
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position={position}>
        <SelectItem value="apple">
          Apple <span data-testid="word" className="text-muted-foreground" />
          <Badge data-testid="tag" variant="marker" color="blue">
            ops
          </Badge>
        </SelectItem>
        <SelectItem value="pear">Pear</SelectItem>
      </SelectContent>
    </Select>
  );
}

describe("Select", () => {
  it("sets its value on one line beside the ▾", () => {
    render(<Fruit />);
    const value = slot("select-value");
    expect(partCascaded(value, "display")).toBe("flex");
    expect(partCascaded(value, "overflow")).toBe("hidden");
  });

  it("sets an item's words beside the check, which stands at its end and takes no press", () => {
    render(<Fruit />);
    const item = screen.getByRole("option", { name: /Pear/ });
    const text = item.querySelector("[data-slot=select-item-text]");
    const check = item.querySelector("[data-slot=select-item-indicator]");
    if (!text || !check) throw new Error("no text or check");
    expect(partCascaded(text, "display")).toBe("flex");
    expect(partCascaded(check, "position")).toBe("absolute");
    expect(partCascaded(check, "pointer-events")).toBe("none");
    expect(partCascaded(item, "padding-right")).toBe(
      drawn("select-item", "pr-8", "padding-right"),
    );
  });

  it("lights a focused item, and what the caller put in it", () => {
    render(<Fruit position="popper" />);
    const item = screen.getByRole("option", { name: /Apple/ });
    act(() => item.focus());
    expect(partCascaded(item, "background-color")).toBe(
      drawn("select-item", "bg-accent", "background-color"),
    );
    expect(partCascaded(item, "--select-item-lit")).toBe("1");
    // The focus's words reach the caller's own muted ones.
    expect(partCascaded(screen.getByTestId("word"), "color")).toBe(
      drawn("select-item", "text-accent-foreground", "color"),
    );
    // A tag keeps its ink.
    expect(partCascaded(screen.getByTestId("tag"), "color")).toBe(
      drawn("badge", "text-(color:--tag-ink,var(--primary))", "color"),
    );
  });

  it("stands a popper's list off its field floating, and an item-aligned one over it", () => {
    const bottom = { "data-side": "bottom" };
    expect(
      partCascaded(
        bare("select-content", { position: "popper" }, bottom),
        "translate",
      ),
    ).toBe("0 .25rem");
    expect(
      partCascaded(
        bare(
          "select-content",
          { position: "popper" },
          { ...bottom, "data-form": "sheet" },
        ),
        "translate",
      ),
    ).toBeUndefined();
    expect(
      partCascaded(
        bare("select-content", { position: "item-aligned" }, bottom),
        "translate",
      ),
    ).toBeUndefined();
  });
});
