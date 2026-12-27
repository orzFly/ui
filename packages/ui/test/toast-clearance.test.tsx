import { act, fireEvent, render, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from "../src/components/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetTitle,
} from "../src/components/sheet.tsx";
import { Toaster } from "../src/components/sonner.tsx";
import { dismissToasts } from "./toasts.ts";

// happy-dom lays nothing out: a phone's window, 390 by 844, with the toasts' list at its foot, 16px in,
// each toast 40px tall, and what is open over it as each case places it. Where they come to stand was
// looked at in the browsers, on four screens (UI-632).
const FOOT = 828;
const TOAST = 40;
const GAP = 12;

/** The place of each part on the screen, by its slot. */
let places: Record<
  string,
  [left: number, top: number, right: number, bottom: number]
> = {};
const lifted = (list: Element) =>
  0 -
  Number.parseFloat((list as HTMLElement).style.translate.split(" ")[1] ?? "0");

beforeEach(() => {
  places = {};
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      if (this.matches("[data-sonner-toaster]"))
        return new DOMRect(16, FOOT - lifted(this), 358, 0);
      const [left, top, right, bottom] = places[
        this.getAttribute("data-slot") ?? ""
      ] ?? [0, 0, 0, 0];
      return new DOMRect(left, top, right - left, bottom - top);
    },
  );
  for (const [name, size] of [
    ["offsetWidth", 358],
    ["offsetHeight", TOAST],
  ] as const)
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.matches("[data-sonner-toast]") ? size : 0;
    });
});
afterEach(async () => {
  await dismissToasts();
  vi.restoreAllMocks();
});

const list = () => {
  const found = document.querySelector("[data-sonner-toaster]");
  if (!found) throw new Error("no toasts");
  return found as HTMLElement;
};
/** How far off the window's foot, past their own room, the toasts stand. */
const lift = () => lifted(list());
const say = async (words = "Assigned") => {
  act(() => {
    toast(words, { duration: Number.POSITIVE_INFINITY });
  });
  await waitFor(() =>
    expect(document.body.textContent?.includes(words)).toBe(true),
  );
};
/** The frames it is looked at for, until it is at rest: for a place it is to keep. */
const rest = () => act(() => new Promise((done) => setTimeout(done, 250)));

/** Until they stand that far up, however long a busy machine's frames take. */
const stands = (far: number) => waitFor(() => expect(lift()).toBe(far));

interface Case {
  name: string;
  slot: string;
  draw: (open: boolean) => ReactElement;
}
const CASES: Case[] = [
  {
    name: "a menu",
    slot: "dropdown-menu-content",
    draw: (open) => (
      <DropdownMenu open={open}>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Delete…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
  {
    name: "a Select's list",
    slot: "select-content",
    draw: (open) => (
      <Select open={open}>
        <SelectTrigger aria-label="Stage">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="a">Shipped</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
  {
    name: "a popover",
    slot: "popover-content",
    draw: (open) => (
      <Popover open={open}>
        <PopoverTrigger>Filter</PopoverTrigger>
        <PopoverContent aria-label="Filter">Words</PopoverContent>
      </Popover>
    ),
  },
  {
    name: "a dialog's buttons",
    slot: "dialog-footer",
    draw: (open) => (
      <Dialog open={open}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Rename</DialogTitle>
          <DialogFooter>
            <button type="button">Save</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "a side sheet's buttons",
    slot: "sheet-footer",
    draw: (open) => (
      <Sheet open={open}>
        <SheetContent aria-describedby={undefined}>
          <SheetTitle>Details</SheetTitle>
          <SheetFooter>
            <button type="button">Save</button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    ),
  },
  {
    name: "a sheet from the bottom edge",
    slot: "sheet-content",
    draw: (open) => (
      <Sheet open={open}>
        <SheetContent side="bottom" aria-describedby={undefined}>
          <SheetTitle>Details</SheetTitle>
        </SheetContent>
      </Sheet>
    ),
  },
];

const page = (what: ReactElement) => (
  <>
    {what}
    <Toaster />
  </>
);

describe("the toasts over an open overlay (UI-632)", () => {
  it.each(CASES)(
    "stand clear of $name, and go back down as it closes",
    async ({ slot, draw }) => {
      const { rerender } = render(page(draw(false)));
      await say();
      await rest();
      expect(lift()).toBe(0);

      places[slot] = [0, 614, 390, 844];
      rerender(page(draw(true)));
      await stands(FOOT - 614 + GAP);
      // Moved there, not put there.
      expect(list().style.transition).toContain("translate");

      rerender(page(draw(false)));
      await stands(0);
    },
  );

  const [MENU, , , DIALOG, SIDE] = CASES as [Case, Case, Case, Case, Case];

  it("come up over one that is open already", async () => {
    places[MENU.slot] = [0, 614, 390, 844];
    render(page(MENU.draw(true)));
    await rest();
    let first: number | undefined;
    // Before the frame that draws the first.
    const seen = new MutationObserver(() => {
      if (document.querySelector("[data-sonner-toast]"))
        first ??= requestAnimationFrame(() => {
          first = lift();
        });
    });
    seen.observe(document.body, { childList: true, subtree: true });
    await say();
    await rest();
    seen.disconnect();
    expect(first).toBe(FOOT - 614 + GAP);
  });

  it("stay where they are over what they do not reach", async () => {
    // Over them, and beside them.
    for (const place of [
      [0, 100, 390, 700],
      [380, 614, 700, 844],
    ] as const) {
      places[MENU.slot] = [...place];
      const { unmount } = render(page(MENU.draw(true)));
      await say();
      await rest();
      expect(lift()).toBe(0);
      unmount();
      await dismissToasts();
    }
  });

  it("clear a menu over the buttons of its dialog too", async () => {
    places[DIALOG.slot] = [16, 740, 374, 820];
    places[MENU.slot] = [16, 560, 374, 735];
    render(
      page(
        <>
          {DIALOG.draw(true)}
          {MENU.draw(true)}
        </>,
      ),
    );
    await say();
    await stands(FOOT - 560 + GAP);
  });

  it("leave the body of a side sheet to scroll under them", async () => {
    places["sheet-content"] = [98, 0, 390, 844];
    places[SIDE.slot] = [98, 750, 390, 844];
    render(page(SIDE.draw(true)));
    await say();
    await stands(FOOT - 750 + GAP);
  });

  it("go no higher than the window, over one as tall as it", async () => {
    places[MENU.slot] = [0, 20, 390, 844];
    render(page(MENU.draw(true)));
    await say();
    await stands(FOOT - TOAST);
  });

  it("wait for the pointer to leave them, a press on Undo being on its way", async () => {
    const [, , POPOVER] = CASES as [Case, Case, Case];
    const { rerender } = render(page(POPOVER.draw(false)));
    await say();
    await rest();
    const one = document.querySelector("[data-sonner-toast]") as HTMLElement;
    const hovered = vi
      .spyOn(list(), "matches")
      .mockImplementation((selector) => selector.includes(":hover"));
    places[POPOVER.slot] = [0, 614, 390, 844];
    rerender(page(POPOVER.draw(true)));
    await rest();
    expect(lift()).toBe(0);

    hovered.mockRestore();
    fireEvent.mouseLeave(one.closest("section") as HTMLElement);
    await stands(FOOT - 614 + GAP);
  });

  it("stay at the head of the window where an app puts them there", async () => {
    places[MENU.slot] = [0, 0, 390, 844];
    render(
      <>
        {MENU.draw(true)}
        <Toaster position="top-center" />
      </>,
    );
    await say();
    await rest();
    expect(list().style.translate).toBe("");
  });

  it("move at once under reduced motion", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        ({
          matches: query.includes("reduced-motion"),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
        }) as unknown as MediaQueryList,
    );
    places[MENU.slot] = [0, 614, 390, 844];
    render(page(MENU.draw(true)));
    await say();
    await stands(FOOT - 614 + GAP);
    expect(list().style.transition).toBe("none");
  });
});
