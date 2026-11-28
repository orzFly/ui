import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import { Toolbar, ToolbarButton } from "../src/components/toolbar.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

const device = { fine: false, wide: false };

beforeEach(() => {
  device.fine = false;
  device.wide = false;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches:
      query === POINTER_FINE
        ? device.fine
        : query === MD_UP
          ? device.wide
          : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** What the page under a surface was pressed for. */
let reached: string[] = [];
beforeEach(() => {
  reached = [];
});

/** A page with a link and a button where a finger lands above a sheet. */
function Page({ children }: { children: ReactNode }) {
  return (
    <div data-pointer="coarse">
      <a
        href="/projects"
        data-testid="logo"
        onClick={(event) => {
          event.preventDefault();
          reached.push("logo");
        }}
      >
        Home
      </a>
      <button
        type="button"
        data-testid="switcher"
        onClick={() => reached.push("switcher")}
      >
        Switch project
      </button>
      {children}
    </div>
  );
}

const logo = () => screen.getByTestId("logo");
const switcher = () => screen.getByTestId("switcher");

/** The press that opens a surface: a finger's, then the click it ends with. */
function tap(target: Element) {
  fireEvent.pointerDown(target, { button: 0, pointerType: "touch" });
  fireEvent.click(target);
}

/**
 * A finger's tap on `under` while a surface may be open, as a browser plays
 * it: each event goes to the root while a modal surface keeps the page from
 * taking taps, and to `under` once it takes them again. The click is aimed
 * anew as the finger lifts.
 */
function tapOver(under: Element) {
  const aim = () =>
    document.body.style.pointerEvents === "none"
      ? document.documentElement
      : under;
  fireEvent.pointerDown(aim(), { button: 0, pointerType: "touch" });
  fireEvent.pointerUp(aim(), { button: 0, pointerType: "touch" });
  fireEvent.click(aim());
}

// Radix listens for a press outside from the task after a surface opens.
const listening = () => act(() => new Promise((r) => setTimeout(r, 0)));
const settle = () => act(async () => {});

function RowMenu({ modal }: { modal?: boolean }) {
  return (
    <Page>
      <DropdownMenu modal={modal}>
        <DropdownMenuTrigger>⋯</DropdownMenuTrigger>
        <DropdownMenuContent aria-label="Actions for T-58">
          <DropdownMenuItem>Show details</DropdownMenuItem>
          <DropdownMenuItem>Close</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </Page>
  );
}

const menuOpen = () =>
  document.querySelector('[data-slot="dropdown-menu-content"]') !== null;

async function openRowMenu() {
  tap(screen.getByRole("button", { name: "⋯" }));
  await listening();
  expect(menuOpen()).toBe(true);
}

describe("A tap outside a DropdownMenu", () => {
  it.each([
    ["the logo link", logo, "logo"],
    ["another surface's trigger", switcher, "switcher"],
  ])("closes its sheet, and does not press %s under it", async (_, under) => {
    render(<RowMenu />);
    const target = under();
    await openRowMenu();
    tapOver(target);
    await settle();
    expect(menuOpen()).toBe(false);
    expect(reached).toEqual([]);
  });

  it("closes a floating modal menu the same way", async () => {
    device.wide = true;
    render(<RowMenu />);
    const target = switcher();
    await openRowMenu();
    expect(
      document
        .querySelector('[data-slot="dropdown-menu-content"]')
        ?.hasAttribute("data-form"),
    ).toBe(false);
    tapOver(target);
    await settle();
    expect(menuOpen()).toBe(false);
    expect(reached).toEqual([]);
  });

  it("stays open until the finger lifts, and through a touch that ends in no click", async () => {
    render(<RowMenu />);
    await openRowMenu();
    // A finger that lands and then scrolls, or holds: no click follows.
    fireEvent.pointerDown(document.documentElement, {
      button: 0,
      pointerType: "touch",
    });
    await settle();
    expect(menuOpen()).toBe(true);
    // Its next tap, on a row, picks the row as any tap would.
    tap(screen.getByRole("menuitem", { name: "Show details" }));
    await settle();
    expect(menuOpen()).toBe(false);
  });

  it("still closes on a mouse's press, before the release", async () => {
    device.fine = true;
    render(<RowMenu />);
    await openRowMenu();
    fireEvent.pointerDown(document.documentElement, {
      button: 0,
      pointerType: "mouse",
    });
    await settle();
    expect(menuOpen()).toBe(false);
  });

  it("gives a non-modal menu's tap to the page, as before", async () => {
    device.wide = true;
    render(<RowMenu modal={false} />);
    const target = switcher();
    await openRowMenu();
    expect(document.body.style.pointerEvents).toBe("");
    tapOver(target);
    await settle();
    expect(menuOpen()).toBe(false);
    expect(reached).toEqual(["switcher"]);
  });
});

describe("A tap outside a Select's sheet", () => {
  function TimeZone() {
    const [zone, setZone] = useState("berlin");
    return (
      <Page>
        <Select value={zone} onValueChange={setZone}>
          <SelectTrigger aria-label="Time zone">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="berlin">Berlin</SelectItem>
            <SelectItem value="tokyo">Tokyo</SelectItem>
          </SelectContent>
        </Select>
      </Page>
    );
  }

  it("closes it, and does not press what is under it", async () => {
    render(<TimeZone />);
    const target = switcher();
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Time zone" }), {
      key: "Enter",
    });
    await listening();
    expect(screen.getByRole("dialog").getAttribute("data-form")).toBe("sheet");
    tapOver(target);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(reached).toEqual([]);
  });
});

describe("A tap outside a FilterMenu's sheet", () => {
  let layout: ReturnType<typeof stubToolbarLayout>;
  beforeEach(() => {
    layout = stubToolbarLayout(1000);
  });
  afterEach(() => layout.restore());

  function Filters() {
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("open");
    return (
      <Page>
        <Toolbar aria-label="Issues">
          <ToolbarButton aria-label="Archive">A</ToolbarButton>
          <FilterMenu
            query={query}
            onQueryChange={setQuery}
            sections={[
              {
                id: "all",
                rows: [
                  { id: "open", label: "Open" },
                  { id: "closed", label: "Closed" },
                ],
              },
            ]}
            renderRow={(row) => row.label}
            selectedId={status}
            onSelect={(row) => setStatus(row.id)}
            listLabel="Status"
            toolbarValue={status === "open" ? "Open" : "Closed"}
          >
            <button type="button" data-test-width="90">
              Status
            </button>
          </FilterMenu>
        </Toolbar>
      </Page>
    );
  }

  const more = () =>
    document.querySelector<HTMLElement>("[data-slot=toolbar-overflow-trigger]");
  const sheet = () =>
    document.querySelector('[data-form="sheet"][data-state="open"]');

  it("closes it, and does not press what is under it", async () => {
    render(<Filters />);
    await settle();
    const target = logo();
    tap(screen.getByRole("button", { name: "Status" }));
    await listening();
    expect(screen.getByRole("dialog", { name: "Status" })).toBeTruthy();
    tapOver(target);
    await settle();
    expect(sheet()).toBeNull();
    expect(reached).toEqual([]);
  });

  it("closes the ⋯ menu's sheet, and the one it hands over to, the same way", async () => {
    render(<Filters />);
    await settle();
    await layout.resize(60);
    const target = switcher();
    tap(more() as HTMLElement);
    await listening();
    expect(screen.getByRole("dialog", { name: "More actions" })).toBeTruthy();
    tapOver(target);
    await settle();
    expect(sheet()).toBeNull();
    expect(reached).toEqual([]);

    tap(more() as HTMLElement);
    await listening();
    tap(screen.getByRole("menuitem", { name: "Status Open" }));
    await settle();
    await listening();
    expect(screen.getByRole("dialog", { name: "Status" })).toBeTruthy();
    tapOver(target);
    await settle();
    expect(sheet()).toBeNull();
    expect(reached).toEqual([]);
  });
});
