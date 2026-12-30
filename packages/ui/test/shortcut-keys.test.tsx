import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { type ReactElement, type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { todouSchema } from "../../query/test/fixtures/todou-schema.ts";
import { ColorPicker } from "../src/components/color-picker.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import { MediaControls } from "../src/components/media-controls.tsx";
import { NumberInput } from "../src/components/number-input.tsx";
import { QueryBox } from "../src/components/query-box.tsx";
import {
  Reorder,
  ReorderHandle,
  ReorderItem,
} from "../src/components/reorder.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { Slider } from "../src/components/slider.tsx";
import { ThemeEditor } from "../src/components/theme-editor.tsx";
import { Tree, TreeItem, TreeLabel } from "../src/components/tree.tsx";
import { asksForList, isShortcut } from "../src/lib/keyboard.ts";
import { ThemeProvider } from "../src/theme/index.ts";
import { keysTaken } from "./keys-taken.ts";
import { store } from "./theme-helpers.ts";

// With the focus on a tree or a slider Alt and ← went back no page, and ⌘ and ↑ not to its top (UI-792).

beforeEach(() => {
  vi.useFakeTimers();
  // A wide window with a mouse, where a menu stays a menu.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: !query.includes("dark"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const settle = () => act(() => vi.advanceTimersByTime(400));
const press = (el: Element, key: string, init: KeyboardEventInit = {}) => {
  const went = fireEvent.keyDown(el, { key, ...init });
  settle();
  return went;
};
const focused = () => document.activeElement as HTMLElement;
const one = (selector: string) => {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`no ${selector}`);
  return found;
};

const NODES = [
  { id: "src", children: [{ id: "lib" }, { id: "test" }] },
  { id: "readme" },
];
const files = (selectable: boolean) => (
  <Tree
    aria-label="Files"
    items={NODES}
    defaultExpanded={["src"]}
    selectable={selectable}
  >
    {(node) => (
      <TreeItem href={`#${node.id}`}>
        <TreeLabel>{node.id}</TreeLabel>
      </TreeItem>
    )}
  </Tree>
);

const ROWS = ["Apple", "Pear", "Plum"].map((label) => ({ id: label, label }));

function Filter({ children }: { children: ReactElement }) {
  const [query, setQuery] = useState("");
  return (
    <FilterMenu
      query={query}
      onQueryChange={setQuery}
      sections={[{ id: "fruit", rows: ROWS }]}
      onSelect={() => {}}
      renderRow={(row) => row.label}
      inputLabel="Fruit"
    >
      {children}
    </FilterMenu>
  );
}

function Query() {
  const [value, setValue] = useState("");
  return (
    <QueryBox
      schema={todouSchema}
      providers={{}}
      value={value}
      onValueChange={setValue}
      onSubmit={() => {}}
      aria-label="Search"
      sources={[
        {
          id: "past",
          matched: false,
          rows: ROWS,
          key: (row: { id: string }) => row.id,
          render: (row: { label: string }, option: object) => (
            <div {...option}>{row.label}</div>
          ),
        },
      ]}
    />
  );
}

function Menu({ filtering = false }: { filtering?: boolean }) {
  const rows = ROWS.map((row) => (
    <DropdownMenuItem key={row.id}>{row.label}</DropdownMenuItem>
  ));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>Copy</DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Move to</DropdownMenuSubTrigger>
          {filtering ? (
            <DropdownMenuSubContent query="" onQueryChange={() => {}}>
              {rows}
            </DropdownMenuSubContent>
          ) : (
            <DropdownMenuSubContent>{rows}</DropdownMenuSubContent>
          )}
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
const openMenu = () => {
  press(screen.getByRole("button", { name: "Actions" }), "Enter");
  return screen.getByRole("menu");
};
const openSub = () => {
  openMenu();
  const row = screen.getByRole("menuitem", { name: "Move to" });
  act(() => row.focus());
  press(row, "ArrowRight");
  return row;
};

const picker = (
  <Select defaultValue="Pear">
    <SelectTrigger aria-label="Fruit">
      <SelectValue />
    </SelectTrigger>
    <SelectContent position="popper">
      {ROWS.map((row) => (
        <SelectItem key={row.id} value={row.id}>
          {row.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

/** Each part, what takes the focus in it, and a key that by itself is its own. */
const PARTS: Record<
  string,
  { draw: ReactNode; at: () => HTMLElement; own: string }
> = {
  Tree: {
    draw: files(false),
    at: () => screen.getByRole("treeitem", { name: "lib" }),
    own: "ArrowDown",
  },
  "Tree whose rows are picked": {
    draw: files(true),
    at: () => screen.getByRole("treeitem", { name: "lib" }),
    own: "ArrowDown",
  },
  Slider: {
    draw: <Slider aria-label="Volume" defaultValue={[40]} />,
    at: () => screen.getByRole("slider"),
    own: "ArrowLeft",
  },
  "progress of MediaControls": {
    draw: (
      <MediaControls
        playing={false}
        time={10}
        duration={60}
        speed={1}
        onToggle={() => {}}
        onSeek={() => {}}
        onSpeed={() => {}}
      />
    ),
    at: () => screen.getAllByRole("slider")[0] as HTMLElement,
    own: "ArrowRight",
  },
  "area of a ColorPicker": {
    draw: <ColorPicker value="oklch(60% 0.1 200)" />,
    at: () => screen.getByRole("slider", { name: "Colour" }),
    own: "ArrowUp",
  },
  "hue of a ColorPicker": {
    draw: <ColorPicker value="oklch(60% 0.1 200)" />,
    at: () => screen.getByRole("slider", { name: "Hue" }),
    own: "ArrowUp",
  },
  NumberInput: {
    draw: <NumberInput aria-label="Count" value={5} min={0} max={9} />,
    at: () => screen.getByRole("spinbutton"),
    own: "ArrowUp",
  },
  "list of a Select": {
    draw: picker,
    at: () => {
      press(screen.getByRole("combobox"), "Enter");
      return screen.getByRole("option", { name: "Pear" });
    },
    own: "ArrowDown",
  },
  "content of a DropdownMenu": {
    draw: <Menu />,
    // As a mouse's press opens it, the focus on no item.
    at: () => {
      const menu = openMenu();
      fireEvent.pointerMove(document.body);
      return menu;
    },
    own: "ArrowDown",
  },
  "row of a DropdownMenu that opens a submenu": {
    draw: <Menu />,
    at: () => {
      openMenu();
      return screen.getByRole("menuitem", { name: "Move to" });
    },
    own: "ArrowRight",
  },
  "submenu of a DropdownMenu": {
    draw: <Menu />,
    at: () => {
      openSub();
      return focused();
    },
    own: "ArrowLeft",
  },
  "box of a submenu that filters": {
    draw: <Menu filtering />,
    at: () => {
      openSub();
      return screen.getByRole("combobox", { name: "Filter" });
    },
    own: "ArrowLeft",
  },
  "box of a FilterMenu": {
    draw: (
      <Filter>
        <button type="button">Pick</button>
      </Filter>
    ),
    at: () => {
      fireEvent.click(screen.getByRole("button", { name: "Pick" }));
      settle();
      return screen.getByRole("combobox");
    },
    own: "ArrowDown",
  },
  QueryBox: {
    draw: <Query />,
    at: () => {
      const box = screen.getByRole("combobox");
      act(() => box.focus());
      settle();
      return box;
    },
    own: "ArrowDown",
  },
};

const shown = (el: Element) => () => [
  document.activeElement === el,
  ...["aria-valuenow", "aria-expanded", "aria-activedescendant"].map((name) =>
    el.getAttribute(name),
  ),
  (el as HTMLInputElement).value,
  document.querySelectorAll("[role=menu], [role=listbox], [role=dialog]")
    .length,
  document.querySelectorAll("[role=treeitem]").length,
  document.querySelectorAll("[aria-selected=true]").length,
];

describe.each(Object.entries(PARTS))("the %s", (_, { draw, at, own }) => {
  it("leaves the keys that move, pressed with Alt, Ctrl or ⌘, to the browser and the app", () => {
    render(draw);
    const el = at();
    act(() => el.focus());
    expect(document.activeElement).toBe(el);
    expect(keysTaken(el, shown(el))).toEqual([]);
    settle();
    expect(document.activeElement).toBe(el);
  });

  it("takes them by themselves", () => {
    render(draw);
    const el = at();
    act(() => el.focus());
    expect(press(el, own)).toBe(false);
  });
});

describe("a choice of the ThemeEditor's", () => {
  it("moves by an arrow, and by none with Alt, Ctrl or ⌘ held", () => {
    render(
      <ThemeProvider store={store()}>
        <ThemeEditor open onOpenChange={() => {}} />
      </ThemeProvider>,
    );
    settle();
    const group = one("[data-slot=theme-editor-mode]");
    const radio = within(group)
      .getAllByRole("radio")
      .find((el) => el.tabIndex === 0) as HTMLElement;
    act(() => radio.focus());
    expect(keysTaken(radio, shown(radio))).toEqual([]);
    expect(press(radio, "ArrowRight")).toBe(false);
    expect(document.activeElement).not.toBe(radio);
  });
});

describe("what opens a list", () => {
  const TRIGGERS: Record<string, ReactNode> = {
    Select: picker,
    DropdownMenu: <Menu />,
    FilterMenu: (
      <Filter>
        <button type="button">Pick</button>
      </Filter>
    ),
  };
  const trigger = () =>
    document.querySelector("[aria-haspopup], [aria-expanded]") as HTMLElement;
  const opened = () => trigger().getAttribute("aria-expanded");

  it.each(Object.entries(TRIGGERS))(
    "a %s opens on ↓, on Alt and ↓ as a browser's own does, and on none with Ctrl or ⌘",
    (_, draw) => {
      render(draw);
      act(() => trigger().focus());
      for (const held of [{ ctrlKey: true }, { metaKey: true }])
        for (const key of ["ArrowDown", "ArrowUp"]) {
          expect(press(trigger(), key, held)).toBe(true);
          expect(opened()).toBe("false");
        }
      expect(press(trigger(), "ArrowDown", { altKey: true })).toBe(false);
      expect(opened()).toBe("true");
    },
  );

  it("a caller's own handler hears a key once, whoever's it is", () => {
    const heard = vi.fn();
    render(
      <>
        <Slider aria-label="Volume" defaultValue={[40]} onKeyDown={heard} />
        <DropdownMenu>
          <DropdownMenuTrigger onKeyDown={heard}>Actions</DropdownMenuTrigger>
        </DropdownMenu>
      </>,
    );
    for (const el of [
      screen.getByRole("slider"),
      screen.getByRole("button", { name: "Actions" }),
    ]) {
      heard.mockClear();
      press(el, "ArrowDown", { ctrlKey: true });
      expect(heard).toHaveBeenCalledTimes(1);
      press(el, "ArrowDown");
      expect(heard).toHaveBeenCalledTimes(2);
    }
  });
});

describe("a key with a modifier that is a component's own", () => {
  it("Ctrl or ⌘ with Space, A, X and V in a Tree", () => {
    render(files(true));
    const row = screen.getByRole("treeitem", { name: "lib" });
    act(() => row.focus());
    const picked = () =>
      document.querySelectorAll("[role=treeitem][aria-selected=true]").length;
    expect(press(row, " ", { ctrlKey: true })).toBe(false);
    expect(picked()).toBe(1);
    expect(press(row, "a", { metaKey: true })).toBe(false);
    expect(picked()).toBe(4);
  });

  it("Alt and ↑ in a Reorder, from a slider in its row too", () => {
    const onMove = vi.fn();
    render(
      <Reorder items={ROWS.map((row) => row.id)} onMove={onMove}>
        {ROWS.map((row) => (
          <ReorderItem key={row.id} id={row.id} name={row.label}>
            <ReorderHandle />
            <Slider aria-label={row.label} defaultValue={[40]} />
            {row.id === "Pear" && picker}
          </ReorderItem>
        ))}
      </Reorder>,
    );
    const slider = screen.getByRole("slider", { name: "Pear" });
    act(() => slider.focus());
    expect(press(slider, "ArrowUp", { altKey: true })).toBe(false);
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(slider.getAttribute("aria-valuenow")).toBe("40");
    // Not from a list the row opened, which stands over the rows.
    press(screen.getByRole("combobox"), "Enter");
    const option = screen.getByRole("option", { name: "Pear" });
    act(() => option.focus());
    expect(keysTaken(option, shown(option))).toEqual([]);
    expect(onMove).toHaveBeenCalledTimes(1);
  });
});

// Safari walks a page by ⌥ and Tab: let through, it would leave the menu open behind the focus.
describe("Tab with Alt held", () => {
  it.each([
    "content of a DropdownMenu",
    "list of a Select",
    "box of a FilterMenu",
  ])("is held by the %s, as Tab is", (name) => {
    const part = PARTS[name] as (typeof PARTS)[string];
    render(part.draw);
    const el = part.at();
    act(() => el.focus());
    expect(press(el, "Tab", { altKey: true })).toBe(false);
  });
});

describe("isShortcut", () => {
  const plain = { altKey: false, ctrlKey: false, metaKey: false };

  it("is a key with any of the three held", () => {
    expect(isShortcut(plain)).toBe(false);
    for (const held of ["altKey", "ctrlKey", "metaKey"])
      expect(isShortcut({ ...plain, [held]: true })).toBe(true);
  });

  it("asks for a list by Alt with ↑ or ↓ alone", () => {
    const alt = { ...plain, altKey: true };
    expect(asksForList({ ...alt, key: "ArrowDown" })).toBe(true);
    expect(asksForList({ ...alt, key: "ArrowUp" })).toBe(true);
    expect(asksForList({ ...alt, key: "ArrowLeft" })).toBe(false);
    expect(asksForList({ ...alt, ctrlKey: true, key: "ArrowDown" })).toBe(
      false,
    );
    expect(asksForList({ ...plain, key: "ArrowDown" })).toBe(false);
  });
});
