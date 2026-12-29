import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Fragment, type ReactNode, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FILTER_STATUS_MS } from "../src/components/dropdown-menu/filter-status.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { SHEET_ROOM } from "../src/components/menu-sheet/sheet-style.ts";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { isPlainClick } from "../src/lib/link.ts";
import { matches, rulesOf } from "./cascade.ts";
import { AT_REST, iphone } from "./iphone.ts";
import { compiledFile, drawn, partCascaded } from "./part-css.ts";
import { safariFocus } from "./safari-focus.ts";

/** A phone: no fine pointer, narrower than md. Either can be changed while a menu is open. */
const device = { fine: false, wide: false };

function stubDevice() {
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
}

beforeEach(() => {
  device.fine = false;
  device.wide = false;
  stubDevice();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const went: string[] = [];

function RowMenu({
  label,
  className,
  assigneeFilter = false,
  isPortaled = false,
  children,
}: {
  label?: string;
  className?: string;
  assigneeFilter?: boolean;
  /** The filtering submenu in a `DropdownMenuPortal` of its own, out of the menu's sheet. */
  isPortaled?: boolean;
  children?: ReactNode;
}) {
  const Around = isPortaled ? DropdownMenuPortal : Fragment;
  const [assignee, setAssignee] = useState("alice");
  const [query, setQuery] = useState("");
  const people = ["Alice", "bot-one", "Newcomer"].filter((name) =>
    name.toLowerCase().includes(query.toLowerCase()),
  );
  const rows = (
    <DropdownMenuRadioGroup value={assignee} onValueChange={setAssignee}>
      {people.map((name) => (
        <DropdownMenuRadioItem key={name} value={name.toLowerCase()}>
          {name}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
  return (
    <div data-pointer="coarse">
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="Actions for T-58">
          ⋯
        </DropdownMenuTrigger>
        <DropdownMenuContent aria-label={label} className={className}>
          <DropdownMenuItem>Show details</DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href="#copy">Copy link</a>
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Assign to</DropdownMenuSubTrigger>
            {assigneeFilter ? (
              <Around>
                <DropdownMenuSubContent query={query} onQueryChange={setQuery}>
                  {rows}
                </DropdownMenuSubContent>
              </Around>
            ) : (
              <DropdownMenuSubContent>{rows}</DropdownMenuSubContent>
            )}
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger asChild>
              <a
                href="/new"
                // A router's link: it goes only for a click nobody handled.
                onClick={(event) => {
                  if (!isPlainClick(event)) return;
                  event.preventDefault();
                  went.push("/new");
                }}
              >
                New in
              </a>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Atlas</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
      <button type="button">after</button>
    </div>
  );
}

const trigger = () => screen.getByRole("button", { name: "Actions for T-58" });

/** A finger's tap: the pointerdown, then the click the browser follows with. */
function tap(target: Element) {
  fireEvent.pointerDown(target, { button: 0, pointerType: "touch" });
  fireEvent.click(target);
}

function openMenu() {
  tap(trigger());
  return screen.getByRole("dialog");
}

/** The dialog a menu's sheet is, by its accessible name. */
function sheetNamed(name: string) {
  const sheet = screen.getByRole("dialog", { name });
  expect(sheet.getAttribute("data-form")).toBe("sheet");
  expect(sheet.getAttribute("aria-modal")).toBe("true");
  return sheet;
}

describe("DropdownMenu on a phone", () => {
  it("opens as a sheet, a dialog named by its title around the menu", () => {
    render(<RowMenu />);
    const sheet = openMenu();
    expect(sheetNamed("Actions for T-58")).toBe(sheet);
    expect(sheet.getAttribute("data-slot")).toBe("dropdown-menu-content");
    expect(sheet.hasAttribute("aria-orientation")).toBe(false);
    // Named by the sheet alone, or a screen reader would say the name twice in a row (UI-688).
    const menu = screen.getByRole("menu");
    expect(sheet.contains(menu)).toBe(true);
    expect(menu.hasAttribute("aria-label")).toBe(false);
    expect(menu.hasAttribute("aria-labelledby")).toBe(false);
    expect(
      menu.contains(screen.getByRole("menuitem", { name: "Show details" })),
    ).toBe(true);
    // The title bar's buttons are the dialog's, not the menu's.
    const close = screen.getByRole("button", { name: "Close" });
    expect(sheet.contains(close)).toBe(true);
    expect(menu.contains(close)).toBe(false);
  });

  it("names itself after the trigger's text as it opens", () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button">Sort</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Newest</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const button = screen.getByRole("button", { name: "Sort" });
    tap(button);
    // As a modal surface hides the page around it, the trigger with it.
    button.setAttribute("aria-hidden", "true");
    fireEvent.pointerMove(screen.getByRole("menuitem", { name: "Newest" }), {
      pointerType: "touch",
    });
    sheetNamed("Sort");
  });

  it("takes its title from the content's aria-label before the trigger's", () => {
    render(<RowMenu label="Task T-58" />);
    openMenu();
    sheetNamed("Task T-58");
  });

  it.each([
    ["a fine pointer", { fine: true, wide: false }],
    ["a screen at least md wide", { fine: false, wide: true }],
  ])("stays a floating menu with %s", (_, at) => {
    Object.assign(device, at);
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    tap(screen.getByRole("button", { name: "Actions" }));
    const menu = screen.getByRole("menu");
    expect(menu.hasAttribute("data-form")).toBe(false);
    expect(menu.getAttribute("data-slot")).toBe("dropdown-menu-content");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("keeps the form it opened in until it opens again", async () => {
    render(<RowMenu />);
    openMenu();
    // The phone turned, or a keyboard came and went.
    device.wide = true;
    fireEvent.pointerMove(
      screen.getByRole("menuitem", { name: "Show details" }),
      { pointerType: "touch" },
    );
    expect(screen.getByRole("dialog").getAttribute("data-form")).toBe("sheet");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    tap(trigger());
    expect(screen.getByRole("menu").hasAttribute("data-form")).toBe(false);
  });

  it("lets its own layout win over the caller's sizes, and keeps the rest", () => {
    render(<RowMenu className="w-48 min-w-56 max-h-40 font-mono" />);
    const sheet = openMenu();
    // Inline, which beats the caller's classes: those size the menu floating.
    expect({
      width: sheet.style.width,
      maxWidth: sheet.style.maxWidth,
      minWidth: sheet.style.minWidth,
      height: sheet.style.height,
      maxHeight: sheet.style.maxHeight,
    }).toEqual({
      width: "100%",
      maxWidth: "none",
      minWidth: "0",
      height: "auto",
      maxHeight: `min(85dvh, ${SHEET_ROOM})`,
    });
    // The rest of the caller's classes draw the sheet too.
    expect(partCascaded(sheet, "font-family")).toBe(
      drawn("dropdown-menu-content", "font-mono", "font-family"),
    );
  });

  it("closes from its close button, the focus back on the trigger", async () => {
    render(<RowMenu />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger()));
  });
});

describe("A submenu in a phone's sheet", () => {
  const assignTo = () => screen.getByRole("menuitem", { name: "Assign to" });

  it("takes the sheet's place, titled by its row, the menu hidden behind it", () => {
    render(<RowMenu />);
    const menu = openMenu();
    tap(assignTo());
    const sub = sheetNamed("Assign to");
    expect(sub.getAttribute("data-slot")).toBe("dropdown-menu-sub-content");
    const list = within(sub).getByRole("menu");
    expect(list.hasAttribute("aria-label")).toBe(false);
    expect(list.hasAttribute("aria-labelledby")).toBe(false);
    expect(screen.getByRole("menuitemradio", { name: "bot-one" })).toBeTruthy();
    expect(sub.getAttribute("data-state")).toBe("open");
    // Out of sight and out of a screen reader's reach alike, the submenu shown.
    expect(partCascaded(menu, "visibility")).toBe("hidden");
    expect(partCascaded(sub, "visibility")).toBeUndefined();
    expect(menu.contains(sub)).toBe(true);
    // A tap opened it: the focus is in it, not on the row now hidden.
    expect(sub.contains(document.activeElement)).toBe(true);
  });

  it("stands over the menu's one scrim, and adds none", () => {
    render(<RowMenu />);
    const menu = openMenu();
    tap(assignTo());
    const sub = sheetNamed("Assign to");
    // The scrim is the ::before of the wrapper Radix places a sheet in, which is no part.
    const scrim =
      /(\[data-radix-popper-content-wrapper\][^{}]*?)::?before \{\s*content/.exec(
        compiledFile("menu-sheet.css"),
      )?.[1];
    if (!scrim) throw new Error("no scrim");
    const drawsOne = (sheet: Element) =>
      matches(sheet.parentElement as Element, scrim);
    expect(drawsOne(menu)).toBe(true);
    expect(drawsOne(sub)).toBe(false);
  });

  it("goes back from Back, the focus on its row", async () => {
    render(<RowMenu />);
    openMenu();
    tap(assignTo());
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Assign to" })).toBeNull(),
    );
    expect(document.activeElement).toBe(assignTo());
    expect(
      screen.getByRole("dialog", { name: "Actions for T-58" }),
    ).toBeTruthy();
  });

  it.each(["Escape", "ArrowLeft"])(
    "goes back a level on %s, the menu left open",
    async (key) => {
      render(<RowMenu />);
      openMenu();
      tap(assignTo());
      fireEvent.keyDown(document.activeElement as Element, { key });
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: "Assign to" })).toBeNull(),
      );
      expect(document.activeElement).toBe(assignTo());
      expect(
        screen.getByRole("dialog", { name: "Actions for T-58" }),
      ).toBeTruthy();
    },
  );

  it("closes the whole menu from its own close button", async () => {
    render(<RowMenu />);
    openMenu();
    tap(assignTo());
    const close = screen
      .getAllByRole("button", { name: "Close" })
      .find((button) =>
        screen.getByRole("dialog", { name: "Assign to" }).contains(button),
      );
    fireEvent.click(close as Element);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("opens from a click, not from a mouse passing over its row", () => {
    render(<RowMenu />);
    openMenu();
    fireEvent.pointerMove(assignTo(), { pointerType: "mouse" });
    expect(screen.queryByRole("dialog", { name: "Assign to" })).toBeNull();
  });

  it("puts a filter box under the title bar, which a tap leaves unfocused", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    render(<RowMenu assigneeFilter />);
    openMenu();
    tap(assignTo());
    const sub = sheetNamed("Assign to");
    const box = screen.getByRole("combobox", { name: "Filter" });
    const bar = sub.querySelector('[data-slot="menu-sheet-title-bar"]');
    expect(bar?.nextElementSibling?.contains(box)).toBe(true);
    const list = within(sub).getByRole("listbox");
    expect(list.hasAttribute("aria-labelledby")).toBe(false);
    expect(box.getAttribute("aria-controls")).toBe(list.id);
    act(() => vi.advanceTimersByTime(1000));
    expect(document.activeElement).not.toBe(box);
    // What typing left is still spoken.
    fireEvent.change(box, { target: { value: "o" } });
    act(() => vi.advanceTimersByTime(FILTER_STATUS_MS));
    const said = screen
      .queryAllByRole("status")
      .map((el) => el.textContent)
      .join("");
    expect(said).toBe("2 results");
  });
});

// An app may give a submenu a `DropdownMenuPortal` of its own, and its sheet then stands beside the menu's in
// the page. It takes that one's place all the same (UI-771).
describe.each([
  ["inside", "inside"],
  ["portaled", "portaled"],
  ["inside", "portaled"],
  ["portaled", "inside"],
])("A submenu %s its menu's sheet, and one %s its own", (...written) => {
  function Level({ children }: { children?: ReactNode }) {
    return (
      <>
        {children}
        <DropdownMenuItem>Row</DropdownMenuItem>
      </>
    );
  }
  function Nested({ level = 0 }: { level?: number }) {
    const Around =
      written[level] === "portaled" ? DropdownMenuPortal : Fragment;
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>{`To ${level + 1}`}</DropdownMenuSubTrigger>
        <Around>
          <DropdownMenuSubContent>
            <Level>{level === 0 && <Nested level={1} />}</Level>
          </DropdownMenuSubContent>
        </Around>
      </DropdownMenuSub>
    );
  }
  const row = (name: string) => screen.getByRole("menuitem", { name });
  const isHidden = (el: Element) => partCascaded(el, "visibility") === "hidden";
  const focused = () => document.activeElement;

  /** The menu and both submenus, open one after the other as a finger does. */
  function openBoth() {
    render(
      <div data-pointer="coarse">
        <DropdownMenu>
          <DropdownMenuTrigger>open</DropdownMenuTrigger>
          <DropdownMenuContent aria-label="Menu">
            <Level>
              <Nested />
            </Level>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>,
    );
    tap(screen.getByRole("button", { name: "open" }));
    const menu = sheetNamed("Menu");
    expect(isHidden(menu)).toBe(false);
    tap(row("To 1"));
    const first = sheetNamed("To 1");
    expect(menu.contains(first)).toBe(written[0] === "inside");
    expect([menu, first].map(isHidden)).toEqual([true, false]);
    expect(focused()).toBe(first);
    tap(
      [...first.querySelectorAll('[role="menuitem"]')].find((el) =>
        el.textContent?.startsWith("To 2"),
      ) as Element,
    );
    const second = sheetNamed("To 2");
    expect(first.contains(second)).toBe(written[1] === "inside");
    expect([menu, first, second].map(isHidden)).toEqual([true, true, false]);
    expect(focused()).toBe(second);
    return { menu, first, second };
  }

  it("leaves the scrim over each to a press outside, which what Radix places them in would take (UI-776)", () => {
    // The wrapper Radix places a sheet in is no part, so its rules are read as they are.
    const rules = rulesOf(compiledFile("menu-sheet.base.css")).filter(
      ({ declarations, selector }) =>
        "pointer-events" in declarations &&
        !/:(?:before|after)$/.test(selector),
    );
    const takes = (el: Element) =>
      rules.findLast((rule) => matches(el, rule.selector))?.declarations[
        "pointer-events"
      ];
    for (const sheet of Object.values(openBoth())) {
      expect(takes(sheet.parentElement as Element)).toBe("none");
      expect(takes(sheet)).toBe("auto");
    }
  });

  it.each(["Escape", "ArrowLeft"])(
    "gives each its place back on %s, the focus on the row it came from",
    async (key) => {
      const { menu, first } = openBoth();
      fireEvent.keyDown(focused() as Element, { key });
      await waitFor(() => expect(document.contains(first)).toBe(true));
      expect([menu, first].map(isHidden)).toEqual([true, false]);
      expect(focused()?.textContent).toBe("To 2");
      fireEvent.keyDown(focused() as Element, { key });
      await waitFor(() => expect(document.contains(first)).toBe(false));
      expect(isHidden(menu)).toBe(false);
      expect(focused()?.textContent).toBe("To 1");
    },
  );

  it("closes them all from its own close button, the focus back on the menu's", async () => {
    const { second } = openBoth();
    fireEvent.click(within(second).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(focused()).toBe(screen.getByRole("button", { name: "open" })),
    );
  });
});

// Each of them is a sheet of its own to the keyboard, wherever it stands in the page.
describe.each([
  ["in the menu's sheet", false],
  ["portaled out of it", true],
])(
  "A submenu's filter over an iPhone's keyboard, %s (UI-770)",
  (_, isPortaled) => {
    function openFilter() {
      render(<RowMenu assigneeFilter isPortaled={isPortaled} />);
      tap(trigger());
      const menu = screen.getByRole("dialog", { name: "Actions for T-58" });
      tap(screen.getByRole("menuitem", { name: "Assign to" }));
      const sub = sheetNamed("Assign to");
      expect(menu.contains(sub)).toBe(!isPortaled);
      const box = screen.getByRole("combobox", { name: "Filter" });
      // Low in the window, where only what rises with the keyboard stays clear of it.
      box.getBoundingClientRect = () => new DOMRect(0, 500, 390, 32);
      return { menu, sub, box, wrapper: sub.parentElement as HTMLElement };
    }

    it.each([26, 27] as const)(
      "has Safari %i leave the page where it is as a finger comes to it",
      (version) => {
        iphone();
        stubDevice();
        const safari = safariFocus(version);
        const { box } = openFilter();
        safari.tap(box, 516);
        expect(document.activeElement).toBe(box);
        expect(safari.scrolls()).toBe(false);
      },
    );

    it("stands over the keys, and scrolls whole where they leave little", () => {
      const phone = iphone();
      stubDevice();
      const { sub, box, wrapper } = openFilter();
      const at = () => [
        wrapper.style.getPropertyValue("--orz-menu-sheet-bottom"),
        wrapper.style.getPropertyValue("--orz-menu-sheet-room"),
        sub.hasAttribute("data-short"),
      ];
      expect(at()).toEqual(["0px", "714px", false]);
      act(() => box.focus());
      phone({ innerHeight: 383, height: 383 }, "resize");
      expect(at()).toEqual(["331px", "383px", false]);
      phone({ innerHeight: 115, height: 115 }, "resize");
      expect(at()).toEqual(["599px", "115px", true]);
      phone(AT_REST, "resize");
      expect(at()).toEqual(["0px", "714px", false]);
    });
  },
);

describe("Links in a phone's sheet", () => {
  beforeEach(() => {
    went.length = 0;
  });

  it("goes by a link row's plain click, and closes", async () => {
    const stop = (event: MouseEvent) => event.preventDefault();
    window.addEventListener("click", stop);
    try {
      render(<RowMenu />);
      openMenu();
      const link = screen.getByRole("menuitem", { name: "Copy link" });
      expect(link.getAttribute("href")).toBe("#copy");
      fireEvent.click(link);
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    } finally {
      window.removeEventListener("click", stop);
    }
  });

  it("opens a link row's submenu from a tap, going nowhere", () => {
    render(<RowMenu />);
    openMenu();
    tap(screen.getByRole("menuitem", { name: "New in" }));
    expect(went).toEqual([]);
    sheetNamed("New in");
  });

  it("goes by a link row's plain click with a mouse, and closes", async () => {
    render(<RowMenu />);
    openMenu();
    const link = screen.getByRole("menuitem", { name: "New in" });
    fireEvent.pointerDown(link, { button: 0, pointerType: "mouse" });
    fireEvent.click(link);
    expect(went).toEqual(["/new"]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
