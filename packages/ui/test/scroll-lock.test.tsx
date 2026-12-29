import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, fireEvent, render, screen } from "@testing-library/react";
import postcss from "postcss";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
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
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "../src/components/sheet.tsx";
import { lockScroll } from "../src/lib/other-window.ts";

// Where the scroll bar takes room, the page is laid out for one width alone as an overlay locks it and
// as it lets go: at any other, every box of a long page is laid out anew (UI-732). What it cost was
// counted in the browsers; here is a page that is laid out as they do it, in the widths they try.

const WINDOW = 1000;
const BAR = 10;
const { body, documentElement: root } = document;

/** Every width `<body>` was laid out in, in turn. */
let tried: number[] = [];
let bar = true;
const gutter = () =>
  /^stable/.test(getComputedStyle(root).scrollbarGutter ?? "");
/** The page is longer than the window: tried as it stood, and with the bar when it does not fit. */
function layOut() {
  const { marginRight, overflow, overflowY } = getComputedStyle(body);
  const own = getComputedStyle(root).overflow;
  const attempt = (shown: boolean) => {
    bar = shown;
    const width =
      WINDOW -
      (shown || gutter() ? BAR : 0) -
      (Number.parseFloat(marginRight) || 0);
    if (tried.at(-1) !== width) tried.push(width);
  };
  // happy-dom does not take `overflow` apart: the lock writes that, and what brings the bar back one side.
  const says = own || overflowY || overflow;
  if (says === "hidden") attempt(false);
  else {
    if (says !== "scroll") attempt(bar);
    if (!bar || says === "scroll") attempt(true);
  }
}

/** The page's own rule for the lock, which stands in a layer happy-dom does not read. */
function pageRule(): string {
  const at = join(fileURLToPath(import.meta.url), "../../tailwind.css");
  let found = "";
  postcss.parse(readFileSync(at, "utf8")).walkRules((rule) => {
    if (rule.selector.includes("data-scroll-locked")) found += rule.toString();
  });
  return found;
}

let sheet: HTMLStyleElement;
beforeEach(() => {
  sheet = document.createElement("style");
  // After the lock's own as well: in a browser an important rule in a layer beats one in none.
  // And happy-dom has no `overflow-y` where none is set.
  sheet.textContent = `${pageRule().replace("body[", "html body[")} :root { overflow-y: visible }`;
  document.head.append(sheet);
  bar = true;
  tried = [];
  // happy-dom supports whatever it is asked about, and would pass for WebKit.
  vi.stubGlobal("CSS", { supports: () => false });
  vi.spyOn(window, "innerWidth", "get").mockReturnValue(WINDOW);
  vi.spyOn(root, "clientWidth", "get").mockImplementation(() => {
    layOut();
    return WINDOW - (bar || gutter() ? BAR : 0);
  });
  vi.spyOn(root, "offsetHeight", "get").mockImplementation(() => {
    layOut();
    return 0;
  });
  const { getBoundingClientRect } = Element.prototype;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      layOut();
      return getBoundingClientRect.call(this);
    },
  );
  layOut();
});
afterEach(() => {
  sheet.remove();
  root.removeAttribute("style");
  body.removeAttribute("style");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const settle = () => act(async () => {});
const press = async (el: Element) => {
  fireEvent.pointerDown(el, { button: 0, pointerType: "mouse" });
  fireEvent.pointerUp(el, { button: 0, pointerType: "mouse" });
  fireEvent.click(el, { button: 0 });
  await settle();
};
const trigger = () =>
  screen.queryByRole("combobox") ?? screen.getByRole("button");
const open = () => press(trigger());
const close = async () => {
  fireEvent.keyDown(document.activeElement ?? body, { key: "Escape" });
  await settle();
};
const isLocked = () => body.hasAttribute("data-scroll-locked");

const MENU = (
  <DropdownMenu>
    <DropdownMenuTrigger>Open</DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuItem>One</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);
const OVERLAYS: [name: string, drawn: ReactNode][] = [
  ["menu", MENU],
  [
    "Select",
    <Select key="select" defaultValue="one">
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="one">One</SelectItem>
      </SelectContent>
    </Select>,
  ],
  [
    "modal Popover",
    <Popover key="popover" modal>
      <PopoverTrigger>Open</PopoverTrigger>
      <PopoverContent aria-label="Layer">One</PopoverContent>
    </Popover>,
  ],
  [
    "Dialog",
    <Dialog key="dialog">
      <DialogTrigger>Open</DialogTrigger>
      <DialogContent>
        <DialogTitle>One</DialogTitle>
        <DialogDescription>Two</DialogDescription>
      </DialogContent>
    </Dialog>,
  ],
  [
    "Sheet",
    <Sheet key="sheet">
      <SheetTrigger>Open</SheetTrigger>
      <SheetContent>
        <SheetTitle>One</SheetTitle>
        <SheetDescription>Two</SheetDescription>
      </SheetContent>
    </Sheet>,
  ],
];

describe.each(OVERLAYS)("a %s", (_, drawn) => {
  it("has the page laid out in one width, twice over", async () => {
    render(drawn);
    for (const _time of [1, 2]) {
      await open();
      expect(isLocked()).toBe(true);
      layOut();
      expect(bar).toBe(false);
      await close();
      expect(isLocked()).toBe(false);
      layOut();
      expect(bar).toBe(true);
    }
    expect(tried).toEqual([WINDOW - BAR]);
    expect(body.style.overflowY).toBe("");
  });

  it("does not push the page aside where the root keeps the bar's gutter", async () => {
    root.style.scrollbarGutter = "stable";
    render(drawn);
    await open();
    layOut();
    await close();
    layOut();
    expect(tried).toEqual([WINDOW - BAR]);
  });
});

it("a gutter written on the root while a menu is open counts from then on", async () => {
  render(MENU);
  await open();
  root.style.scrollbarGutter = "stable";
  await settle();
  layOut();
  root.style.scrollbarGutter = "";
  await settle();
  layOut();
  await close();
  layOut();
  expect(tried).toEqual([WINDOW - BAR]);
});

it("a page whose bar takes no room, or that has none, is left alone", async () => {
  vi.spyOn(root, "clientWidth", "get").mockReturnValue(WINDOW);
  const wrote: (string | null)[] = [];
  const look = new MutationObserver((records) => {
    for (const { oldValue } of records) wrote.push(oldValue);
  });
  look.observe(body, { attributeFilter: ["style"], attributeOldValue: true });
  render(MENU);
  await open();
  await close();
  look.disconnect();
  expect(wrote.join()).not.toMatch(/overflow|margin/);
  expect(body.hasAttribute("data-orz-gutter")).toBe(false);
});

it("gives the app's own `overflow-y` on <body> back", async () => {
  body.style.overflowY = "auto";
  render(MENU);
  await open();
  await close();
  expect(body.style.overflowY).toBe("auto");
});

it("leaves WebKit alone, where laying the bar out by name costs more than it saves", async () => {
  vi.stubGlobal("CSS", {
    supports: (asked: string) => asked === "-webkit-hyphens: none",
  });
  render(MENU);
  await open();
  await close();
  // As it was: nothing on the way back asked for the bar.
  layOut();
  expect(tried).toEqual([WINDOW - BAR, WINDOW, WINDOW - BAR]);
});

it("the lock of another window has its page laid out in one width too", () => {
  const release = lockScroll(document);
  layOut();
  expect(bar).toBe(false);
  release();
  layOut();
  expect(tried).toEqual([WINDOW - BAR]);
  expect(root.style.scrollbarGutter).toBe("");
});
