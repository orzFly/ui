import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../src/components/dialog.tsx";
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
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../src/components/hover-card.tsx";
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
import { Sheet, SheetContent, SheetTitle } from "../src/components/sheet.tsx";
import { Toaster } from "../src/components/sonner.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { partedGrounds } from "./ground.ts";
import { dismissToasts } from "./toasts.ts";

/**
 * Every overlay hands its own colour down as `--background`, under each style: portalled to the
 * page's root, it would otherwise hand down the page's, and what mixes its fill with the ground,
 * a tag, is drawn a step off from the same tag on a card (UI-468).
 */

const device = { fine: true, wide: true };

beforeEach(() => {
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

afterEach(async () => {
  await dismissToasts();
  cleanup();
  vi.unstubAllGlobals();
});

const surface = (slot: string) => {
  const el = document.querySelector<HTMLElement>(`[data-slot=${slot}]`);
  if (!el) throw new Error(`no ${slot}`);
  return el;
};

const MENU = (
  <DropdownMenu open>
    <DropdownMenuTrigger>Labels</DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuItem>bug</DropdownMenuItem>
      <DropdownMenuSub open>
        <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem>docs</DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </DropdownMenuContent>
  </DropdownMenu>
);

const SELECT = (
  <Select open defaultValue="bug">
    <SelectTrigger>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="bug">bug</SelectItem>
    </SelectContent>
  </Select>
);

const POPOVER = (
  <Popover open>
    <PopoverTrigger>Labels</PopoverTrigger>
    <PopoverContent>bug</PopoverContent>
  </Popover>
);

type Overlay = [name: string, ui: ReactNode, slots: string[]];
const MENUS: Overlay[] = [
  [
    "a menu and its submenu",
    MENU,
    ["dropdown-menu-content", "dropdown-menu-sub-content"],
  ],
  ["a select's list", SELECT, ["select-content"]],
];
// A popover is a sheet only as a FilterMenu's, which draws it in its own form.
const FLOATING: Overlay[] = [
  ...MENUS,
  ["a popover", POPOVER, ["popover-content"]],
];

describe.each([
  ["floating", true, FLOATING],
  ["as a sheet", false, MENUS],
] as const)("an overlay %s", (_form, wide, overlays) => {
  it.each(overlays)("%s hands its own colour down", (_name, ui, slots) => {
    device.fine = wide;
    device.wide = wide;
    render(ui);
    for (const slot of slots) {
      // The sheet's own class: drawn as the form named.
      expect(surface(slot).className.includes("max-w-none")).toBe(!wide);
      expect([slot, partedGrounds(surface(slot).className)]).toEqual([
        slot,
        [],
      ]);
    }
  });
});

describe("the other overlays", () => {
  it("a hover card hands its own colour down", () => {
    render(
      <HoverCard open>
        <HoverCardTrigger>alice</HoverCardTrigger>
        <HoverCardContent>Alice</HoverCardContent>
      </HoverCard>,
    );
    expect(partedGrounds(surface("hover-card-content").className)).toEqual([]);
  });

  it("a dialog and a sheet hand their own colours down", () => {
    render(
      <>
        <Dialog open>
          <DialogContent>
            <DialogTitle>Edit labels</DialogTitle>
          </DialogContent>
        </Dialog>
        <Sheet open>
          <SheetContent>
            <SheetTitle>Labels</SheetTitle>
          </SheetContent>
        </Sheet>
      </>,
    );
    expect(partedGrounds(surface("dialog-content").className)).toEqual([]);
    expect(partedGrounds(surface("sheet-content").className)).toEqual([]);
  });

  it("a toast hands its own colour down", async () => {
    render(<Toaster />);
    act(() => {
      toast("Label removed", { duration: Number.POSITIVE_INFINITY });
    });
    const shown = await screen.findByText("Label removed");
    const item = shown.closest<HTMLElement>("[data-sonner-toast]");
    if (!item) throw new Error("no toast");
    // Sonner paints the toast itself, from `--normal-bg`, which the Toaster
    // sets to the popover's colour; raymond paints it with a class.
    expect(
      (
        item.closest("[data-sonner-toaster]") as HTMLElement
      ).style.getPropertyValue("--normal-bg"),
    ).toBe("var(--popover)");
    expect(partedGrounds(item.className)).toEqual([
      { style: "", fill: null, ground: "popover" },
    ]);
  });
});
