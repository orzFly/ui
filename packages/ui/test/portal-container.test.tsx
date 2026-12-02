import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../src/components/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/tooltip.tsx";
import { ThemeProvider } from "../src/theme/index.ts";
import {
  resetThemeEnvironment,
  store,
  stubDarkQuery,
} from "./theme-helpers.ts";

resetThemeEnvironment();
const roots: HTMLElement[] = [];
afterEach(() => {
  cleanup();
  for (const root of roots.splice(0)) root.remove();
});

/** Every overlay @orz/ui portals, open, each holding one word. */
function Overlays({ container }: { container?: HTMLElement }) {
  return (
    <TooltipProvider>
      <Popover open>
        <PopoverTrigger>p</PopoverTrigger>
        <PopoverContent container={container}>popover</PopoverContent>
      </Popover>
      <DropdownMenu open>
        <DropdownMenuTrigger>m</DropdownMenuTrigger>
        <DropdownMenuContent container={container}>
          <DropdownMenuItem>menu</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Tooltip open>
        <TooltipTrigger>t</TooltipTrigger>
        <TooltipContent container={container}>tooltip</TooltipContent>
      </Tooltip>
      <HoverCard open>
        <HoverCardTrigger>h</HoverCardTrigger>
        <HoverCardContent>hover card</HoverCardContent>
      </HoverCard>
      <Select open value="one">
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent container={container}>
          <SelectItem value="one">select</SelectItem>
        </SelectContent>
      </Select>
      <Dialog open modal={false}>
        <DialogContent container={container}>
          <DialogTitle>dialog</DialogTitle>
        </DialogContent>
      </Dialog>
      <Sheet open modal={false}>
        <SheetContent>
          <SheetTitle>sheet</SheetTitle>
        </SheetContent>
      </Sheet>
    </TooltipProvider>
  );
}

const WORDS = [
  "popover",
  "menu",
  "tooltip",
  "hover card",
  "dialog",
  "sheet",
] as const;

/** Where each word's overlay landed: the portal container it sits in, or null. */
function portalsOf(words: readonly string[]) {
  return words.map((word) =>
    // Radix's tooltip repeats its text for screen readers; the first is the one drawn.
    screen.getAllByText(word)[0].closest("[data-orz-theme-portal]"),
  );
}

function inRoot(children: ReactNode) {
  const root = document.createElement("div");
  document.body.append(root);
  roots.push(root);
  const themes = store({ root });
  themes.setPref({ ui: { theme: "tokyo-night", mode: "dark" } });
  render(<ThemeProvider store={themes}>{children}</ThemeProvider>);
  return themes;
}

describe("overlays opened inside a theme store's own root", () => {
  it("portal into the store's container, which wears the root's marks", () => {
    stubDarkQuery(false);
    const themes = inRoot(<Overlays />);
    const portal = themes.getPortalContainer();
    expect(portal?.classList.contains("dark")).toBe(true);
    for (const [i, landed] of portalsOf(WORDS).entries()) {
      expect(landed, WORDS[i]).toBe(portal);
    }
    // A select's list, which Radix renders apart from its items' text.
    expect(
      document
        .querySelector('[data-slot="select-content"]')
        ?.closest("[data-orz-theme-portal]"),
    ).toBe(portal);
  });

  it("still go where a container is given", () => {
    stubDarkQuery(false);
    const own = document.createElement("div");
    document.body.append(own);
    roots.push(own);
    inRoot(<Overlays container={own} />);
    for (const word of ["popover", "menu", "tooltip", "dialog"]) {
      expect(own.contains(screen.getAllByText(word)[0]), word).toBe(true);
    }
  });

  it("stay in <body> under a store on <html>", () => {
    stubDarkQuery(false);
    render(
      <ThemeProvider store={store()}>
        <Overlays />
      </ThemeProvider>,
    );
    for (const [i, landed] of portalsOf(WORDS).entries()) {
      expect(landed, WORDS[i]).toBeNull();
    }
  });
});
