import { cleanup, render, screen } from "@testing-library/react";
import { type ReactElement, type ReactNode, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  PopoverAnchor,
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
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/tooltip.tsx";
import { steady, steadyRect } from "../src/lib/steady-rect.ts";
import { iphone } from "./iphone.ts";

// Recorded on iOS 26.4 and 27.3 (UI-780): a script scrolls the page from 1500 to 149 with the keyboard up, and
// for two frames `pageTop` still says 1500. What is pinned to the window is measured 1351 further down then: a
// bar's ⋯, at 55, at 1406. Radix placed its popover by that, and no event had it placed again.

const LATE = { pageTop: 1500, scrollY: 149, by: 1351 };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** An iPhone in those frames, or before and after them. */
function phone({ pageTop, scrollY }: { pageTop: number; scrollY: number }) {
  // Every box where it stands, and what is pinned as far off as Safari has it.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const top = Number(this.closest("[data-top]")?.getAttribute("data-top"));
      const isPinned = this.closest("[data-pinned]") !== null;
      return new DOMRect(16, top + (isPinned ? pageTop - scrollY : 0), 80, 32);
    },
  );
  const numbers = iphone();
  numbers({ fixedTop: pageTop - scrollY });
  Object.defineProperty(window.visualViewport, "pageTop", { value: pageTop });
  vi.spyOn(window, "scrollY", "get").mockReturnValue(scrollY);
}

const bar = (style: string, top: number, pinned: boolean) => {
  const el = document.createElement("div");
  el.style.cssText = style;
  el.dataset.top = String(top);
  if (pinned) el.dataset.pinned = "";
  const button = document.createElement("button");
  el.append(button);
  document.body.append(el);
  return button;
};

describe("where a float's anchor stands, as an iPhone's page is scrolled by a script", () => {
  it.each([
    ["in a fixed bar", "position: fixed", 55, true],
    ["in a sticky bar at the top", "position: sticky; top: 0px", 0, true],
    // 714 less its own 32.
    ["in one at the foot", "position: sticky; bottom: 0px", 682, true],
    ["in the text", "", 300, false],
    [
      "in a sticky bar that has not come to its edge",
      "position: sticky; top: 0px",
      300,
      false,
    ],
  ])("is where it was %s", (_, style, top, pinned) => {
    phone(LATE);
    const button = bar(style, top, pinned);
    expect(button.getBoundingClientRect().top).toBe(
      top + (pinned ? LATE.by : 0),
    );
    expect(steadyRect(button).top).toBe(top);
    steady(button);
    const { left, width, height } = button.getBoundingClientRect();
    expect(button.getBoundingClientRect().top).toBe(top);
    expect([left, width, height]).toEqual([16, 80, 32]);
  });

  it("is the browser's own answer in every other frame", () => {
    phone({ pageTop: 149, scrollY: 149 });
    const button = bar("position: fixed", 55, true);
    steady(button);
    expect(button.getBoundingClientRect().top).toBe(55);
  });

  it("is an app's own where it has one", () => {
    phone(LATE);
    const button = bar("position: fixed", 55, true);
    const own = () => new DOMRect(1, 2, 3, 4);
    button.getBoundingClientRect = own;
    steady(button);
    expect(button.getBoundingClientRect).toBe(own);
  });
});

const Bar = ({ children }: { children: ReactNode }) => (
  <div style={{ position: "fixed" }} data-top="55" data-pinned="">
    {children}
  </div>
);
function Virtual() {
  const at = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button type="button" ref={at}>
        Against
      </button>
      <Popover open>
        <PopoverAnchor virtualRef={at as never} />
        <PopoverContent>Words</PopoverContent>
      </Popover>
    </>
  );
}
const ANCHORS: [string, ReactElement][] = [
  [
    "a popover",
    <Popover key="" open>
      <PopoverTrigger>Against</PopoverTrigger>
      <PopoverContent>Words</PopoverContent>
    </Popover>,
  ],
  [
    "a popover by its anchor",
    <Popover key="" open>
      <PopoverAnchor>Against</PopoverAnchor>
      <PopoverContent>Words</PopoverContent>
    </Popover>,
  ],
  ["a popover by an element of the app's", <Virtual key="" />],
  [
    "a menu",
    <DropdownMenu key="" open>
      <DropdownMenuTrigger>Against</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>One</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
  ],
  [
    "a select",
    <Select key="" open>
      <SelectTrigger aria-label="Stage">
        <SelectValue placeholder="Against" />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value="a">Shipped</SelectItem>
      </SelectContent>
    </Select>,
  ],
  [
    "a tooltip",
    <TooltipProvider key="">
      <Tooltip open>
        <TooltipTrigger>Against</TooltipTrigger>
        <TooltipContent>Words</TooltipContent>
      </Tooltip>
    </TooltipProvider>,
  ],
  [
    "a hover card",
    <HoverCard key="" open>
      <HoverCardTrigger href="#a">Against</HoverCardTrigger>
      <HoverCardContent>Words</HoverCardContent>
    </HoverCard>,
  ],
];
const against = () => {
  const text = screen.getAllByText("Against", { ignore: false })[0];
  return (text?.closest("button, a") ?? text) as HTMLElement;
};

it.each(ANCHORS)("%s is placed against what says so", (_, tree) => {
  phone(LATE);
  render(<Bar>{tree}</Bar>);
  expect(against().getBoundingClientRect().top).toBe(55);
});

it("and so is a submenu, whose menu floats over the window", () => {
  phone(LATE);
  render(
    <DropdownMenu open>
      <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
      <DropdownMenuContent style={{ position: "fixed" }}>
        <div data-top="55" data-pinned="">
          <DropdownMenuSub open>
            <DropdownMenuSubTrigger>Against</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>One</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>,
  );
  expect(against().getBoundingClientRect().top).toBe(55);
});

it("no other browser's element answers for itself", () => {
  render(ANCHORS[0]?.[1]);
  expect(Object.hasOwn(against(), "getBoundingClientRect")).toBe(false);
});
