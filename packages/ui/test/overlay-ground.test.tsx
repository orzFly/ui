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
import { drawn, partCascaded } from "./part-css.ts";
import { dismissToasts } from "./toasts.ts";

/**
 * Every overlay hands its own colour down as `--orz-background`: portalled to the page's root, it
 * would otherwise hand down the page's, and what mixes its fill with the ground, a tag, is drawn
 * a step off from the same tag on a card (UI-468).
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

/**
 * The tokens a surface's fill and the ground it hands down as `--orz-background` read, from the
 * cascade of its look and the caller's classes.
 */
function grounds(el: Element): { fill: string | null; ground: string | null } {
  const token = (value: string | undefined) =>
    /^var\(--orz-([\w-]+)\)$/.exec(value ?? "")?.[1] ?? null;
  return {
    fill: token(partCascaded(el, "background-color")),
    ground: token(partCascaded(el, "--orz-background")),
  };
}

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
      const el = surface(slot);
      // Drawn as the form named: a sheet carries its form, and its own sizes inline.
      expect(el.getAttribute("data-form")).toBe(wide ? null : "sheet");
      expect(el.style.maxWidth).toBe(wide ? "" : "none");
      // An explicit pair, not "the two agree": two missing values would agree too.
      expect([slot, grounds(el)]).toEqual([
        slot,
        { fill: "popover", ground: "popover" },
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
    expect(grounds(surface("hover-card-content"))).toEqual({
      fill: "popover",
      ground: "popover",
    });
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
    // Drawn from their looks: the fill they paint and the ground they hand down, both the
    // popover's.
    for (const slot of ["dialog-content", "sheet-content"]) {
      expect([slot, partCascaded(surface(slot), "--orz-background")]).toEqual([
        slot,
        drawn(
          "dialog-content",
          "[--orz-background:var(--orz-popover)]",
          "--orz-background",
        ),
      ]);
      expect([slot, partCascaded(surface(slot), "background-color")]).toEqual([
        slot,
        drawn("dialog-content", "bg-popover", "background-color"),
      ]);
    }
  });

  it("a toast hands its own colour down", async () => {
    render(<Toaster />);
    act(() => {
      toast("Label removed", { duration: Number.POSITIVE_INFINITY });
    });
    const shown = await screen.findByText("Label removed");
    const item = shown.closest<HTMLElement>("[data-sonner-toast]");
    if (!item) throw new Error("no toast");
    // sonner paints the toast itself, from `--normal-bg`, which the look sets to the face it hands
    // down as the ground: the page's ink on light, a popover's colour on dark (sonner.css).
    for (const name of ["--normal-bg", "--orz-background"])
      expect(partCascaded(item, name), name).toBe("var(--orz-sonner-face)");
    expect(partCascaded(item, "--orz-sonner-face")).toBe(
      "var(--orz-foreground)",
    );
    expect(partCascaded(item, "--orz-sonner-face", { dark: true })).toBe(
      "var(--orz-popover)",
    );
  });
});
