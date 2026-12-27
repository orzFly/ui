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

// A modal overlay takes the page off the pointer without `<body>` changing in anything the page
// inherits, which would restyle every element of it, twice (UI-616). What it cost, and that a press,
// a hover, a selection and the focus go where they went, was measured in the browsers; here is what
// a change could quietly undo.

const TAILWIND = postcss.parse(
  readFileSync(
    join(fileURLToPath(import.meta.url), "../../tailwind.css"),
    "utf8",
  ),
);
const HELD = "data-orz-held";
const cover = () => document.documentElement.getAttribute("data-orz-cover");

/** The page's own rules for it, out of their layer, which happy-dom does not read. */
function pageRules(): string {
  const rules: string[] = [];
  TAILWIND.walkRules((rule) => {
    if (/data-orz-held|data-orz-cover/.test(rule.selector))
      rules.push(rule.toString());
    if (rule.toString().includes("--orz-page-hold"))
      rules.push(rule.toString());
  });
  // happy-dom inherits no `pointer-events`, which a browser does.
  rules.push(`[${HELD}]:not(body) * { pointer-events: none }`);
  // Nor has it a `z-index` where none is set, "auto" in a browser.
  rules.push("* { z-index: auto }");
  // The overlays' own place, from their base stylesheets.
  rules.push('[data-side], [role="listbox"] { z-index: 50 }');
  return rules.join("\n");
}

let sheet: HTMLStyleElement;
beforeEach(() => {
  sheet = document.createElement("style");
  sheet.textContent = pageRules();
  document.head.append(sheet);
});
afterEach(() => {
  sheet.remove();
  document.documentElement.removeAttribute("data-orz-cover");
  vi.restoreAllMocks();
});

const onBody = () => getComputedStyle(document.body).pointerEvents;

function press(el: Element) {
  fireEvent.pointerDown(el, { button: 0, pointerType: "mouse" });
  fireEvent.mouseDown(el, { button: 0 });
  fireEvent.pointerUp(el, { button: 0, pointerType: "mouse" });
  fireEvent.mouseUp(el, { button: 0 });
  fireEvent.click(el, { button: 0 });
}
/** The overlay's own effects, and the microtask that lets go of the page. */
const settle = () => act(async () => {});
const pressEscape = async () => {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  await settle();
};

interface Overlay {
  name: string;
  /** Whether it draws no scrim, and the page is covered instead. */
  covers: boolean;
  draw: (container?: HTMLElement) => ReactNode;
}
const MENU: Overlay = {
  name: "DropdownMenu",
  covers: true,
  draw: (container) => (
    <DropdownMenu>
      <DropdownMenuTrigger>Open</DropdownMenuTrigger>
      <DropdownMenuContent container={container}>
        <DropdownMenuItem>One</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};
const OVERLAYS: Overlay[] = [
  MENU,
  {
    name: "Select",
    covers: true,
    draw: (container) => (
      <Select defaultValue="one">
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent container={container}>
          <SelectItem value="one">One</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
  {
    name: "Popover, modal",
    covers: true,
    draw: (container) => (
      <Popover modal>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent container={container}>
          <button type="button">One</button>
        </PopoverContent>
      </Popover>
    ),
  },
  {
    name: "Dialog",
    covers: false,
    draw: (container) => (
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent container={container}>
          <DialogTitle>One</DialogTitle>
          <DialogDescription>Two</DialogDescription>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "Sheet",
    covers: false,
    draw: () => (
      <Sheet>
        <SheetTrigger>Open</SheetTrigger>
        <SheetContent>
          <SheetTitle>One</SheetTitle>
          <SheetDescription>Two</SheetDescription>
        </SheetContent>
      </Sheet>
    ),
  },
];
const trigger = () =>
  screen.queryByRole("combobox") ??
  screen.getByRole("button", { name: "Open", hidden: true });

describe.each(OVERLAYS)("$name", ({ covers, draw }) => {
  it("leaves the page the style it has, from the moment it opens to the moment it is gone", async () => {
    render(draw());
    // The focus moves into the overlay straight after Radix writes on <body>, and lays the page out.
    const seen: string[] = [];
    const look = () => {
      if (document.body.style.pointerEvents === "none") seen.push(onBody());
    };
    document.addEventListener("focusin", look);
    press(trigger());
    await settle();
    document.removeEventListener("focusin", look);
    expect(document.body.style.pointerEvents).toBe("none");
    expect([...seen, onBody()]).not.toContain("none");
    expect(cover() === "on").toBe(covers);

    await pressEscape();
    expect(document.body.style.pointerEvents).toBe("");
    expect(document.body.hasAttribute(HELD)).toBe(false);
    expect(cover()).not.toBe("on");
  });

  it("does nothing of it on a page without the library's rules for one", async () => {
    sheet.remove();
    render(draw());
    press(trigger());
    await settle();
    expect(onBody()).toBe("none");
    expect(document.body.hasAttribute(HELD)).toBe(false);
    expect(cover()).not.toBe("on");
  });
});

// An app's own way to the browser's file chooser, or to a download: no pointer is in it.
describe("what an app presses by script while an overlay is open", () => {
  it.each(OVERLAYS)("is pressed, under a $name", async ({ draw }) => {
    const chosen = vi.fn((event: Event) => !event.defaultPrevented);
    render(
      <>
        <input type="file" aria-label="Files" />
        {draw()}
      </>,
    );
    const field = screen.getByLabelText("Files");
    field.addEventListener("click", chosen);
    press(trigger());
    await settle();
    field.click();
    expect(chosen).toHaveReturnedWith(true);
  });

  it("is pressed from the row of a menu, which closes", async () => {
    const chosen = vi.fn();
    render(
      <>
        <input type="file" aria-label="Files" />
        <DropdownMenu>
          <DropdownMenuTrigger>Open</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onSelect={() => screen.getByLabelText("Files").click()}
            >
              Upload
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </>,
    );
    screen.getByLabelText("Files").addEventListener("click", chosen);
    press(trigger());
    await settle();
    fireEvent.click(screen.getByRole("menuitem"));
    await settle();
    expect(chosen).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("the page under a menu", () => {
  it.each(OVERLAYS.filter(({ name }) => name !== "Sheet"))(
    "is held as Radix holds it for a $name in a container of its own, which the cover may stand over",
    async ({ draw }) => {
      const container = document.createElement("div");
      document.body.append(container);
      render(draw(container));
      press(trigger());
      await settle();
      expect(onBody()).toBe("none");
      expect(cover()).not.toBe("on");
      container.remove();
    },
  );

  it("is held as Radix holds it when the app stacks the menu lower than the cover", async () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent style={{ zIndex: 20 }}>
          <DropdownMenuItem>One</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    press(trigger());
    await settle();
    expect(onBody()).toBe("none");
    expect(cover()).not.toBe("on");
  });

  it("stays held by a dialog whose menu has closed", async () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>One</DialogTitle>
          <DialogDescription>Two</DialogDescription>
          {MENU.draw()}
        </DialogContent>
      </Dialog>,
    );
    await settle();
    press(trigger());
    await settle();
    expect(cover()).toBe("on");
    await pressEscape();
    expect(cover()).not.toBe("on");
    expect(document.body.style.pointerEvents).toBe("none");
    expect(onBody()).not.toBe("none");
  });

  it("is not held by a menu or a dialog that is not modal", async () => {
    render(
      <>
        <DropdownMenu defaultOpen modal={false}>
          <DropdownMenuTrigger>Open</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>One</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Dialog defaultOpen modal={false}>
          <DialogContent>
            <DialogTitle>One</DialogTitle>
            <DialogDescription>Two</DialogDescription>
          </DialogContent>
        </Dialog>
      </>,
    );
    await settle();
    expect(document.body.hasAttribute(HELD)).toBe(false);
    expect(cover()).not.toBe("on");
  });
});

// Stacked over the overlays' 50, a header stands in front of the cover, and the pointer comes to it.
describe("what the app stacks in front of a menu", () => {
  const heard: string[] = [];
  /** As an app listens on an element of its own. */
  const hear = (el: Element) => {
    for (const type of [
      "pointerdown",
      "mousedown",
      "pointerover",
      "mousemove",
      "click",
    ])
      el.addEventListener(type, (event) => {
        event.preventDefault();
        heard.push(type);
      });
  };
  const Header = ({ children }: { children?: ReactNode }) => (
    <>
      <header style={{ position: "fixed", zIndex: 60 }}>
        <a href="/away">Away</a>
        {children}
      </header>
      {MENU.draw()}
    </>
  );
  const link = () => screen.getByText("Away");
  beforeEach(() => {
    heard.length = 0;
  });

  it("is taken off the pointer as the pointer comes to it, and given back", async () => {
    render(<Header />);
    hear(link());
    press(trigger());
    await settle();
    for (const move of [
      fireEvent.pointerOver,
      fireEvent.pointerMove,
      fireEvent.mouseOver,
      fireEvent.mouseMove,
    ])
      move(link());
    expect(heard).toEqual([]);
    expect(getComputedStyle(link()).pointerEvents).toBe("none");
    expect(onBody()).not.toBe("none");
    await pressEscape();
    expect(getComputedStyle(link()).pointerEvents).not.toBe("none");
    press(link());
    expect(heard).toEqual(["pointerdown", "mousedown", "click"]);
  });

  it("hears nothing of a press that comes with no move before it, which closes the menu", async () => {
    render(<Header />);
    hear(link());
    press(trigger());
    await settle();
    fireEvent.pointerDown(link(), { button: 0, pointerType: "mouse" });
    fireEvent.mouseDown(link(), { button: 0 });
    await settle();
    expect(screen.queryByRole("menu")).toBeNull();
    // The release and its click come once the page has the pointer back.
    fireEvent.pointerUp(link(), { button: 0, pointerType: "mouse" });
    fireEvent.mouseUp(link(), { button: 0 });
    expect(fireEvent.click(link(), { button: 0 })).toBe(false);
    expect(heard).toEqual([]);
    press(link());
    expect(heard).toEqual(["pointerdown", "mousedown", "click"]);
  });

  it("keeps the pointer where it sets a pointer-events of its own", async () => {
    render(
      <Header>
        <button type="button" style={{ pointerEvents: "auto" }}>
          Mine
        </button>
      </Header>,
    );
    hear(screen.getByText("Mine"));
    press(trigger());
    await settle();
    fireEvent.pointerDown(screen.getByText("Mine"), {
      button: 0,
      pointerType: "mouse",
    });
    expect(heard).toEqual(["pointerdown"]);
  });
});

// `<body>` off the pointer never took it from what was being pressed or dragged already (UI-650).
describe("a press under way as an overlay opens", () => {
  /** An overlay that opens by itself, as one a timer or a drag opens does. */
  const Opens = ({ open, dialog }: { open: boolean; dialog: boolean }) => (
    <>
      <button type="button">Card</button>
      {dialog ? (
        <Dialog open={open}>
          <DialogContent>
            <DialogTitle>One</DialogTitle>
            <DialogDescription>Two</DialogDescription>
          </DialogContent>
        </Dialog>
      ) : (
        <DropdownMenu open={open}>
          <DropdownMenuTrigger>Open</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>One</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
  const start = async (dialog: boolean) => {
    const heard: string[] = [];
    const { rerender } = render(<Opens open={false} dialog={dialog} />);
    const card = screen.getByText("Card");
    for (const type of ["pointermove", "mousemove", "pointerup", "touchend"])
      card.addEventListener(type, () => heard.push(type));
    fireEvent.pointerDown(card, { pointerType: "touch", pointerId: 7 });
    fireEvent.touchStart(card);
    rerender(<Opens open dialog={dialog} />);
    await settle();
    return { card, heard };
  };

  it.each([
    ["menu", false],
    ["dialog", true],
  ])(
    "is heard to its end where it began, over a %s it opened",
    async (_, dialog) => {
      const { card, heard } = await start(dialog);
      fireEvent.pointerUp(card, { pointerType: "touch", pointerId: 7 });
      fireEvent.touchEnd(card);
      expect(heard).toEqual(["pointerup", "touchend"]);
      expect(getComputedStyle(card).pointerEvents).not.toBe("none");
    },
  );

  it("is not cut off by another finger's, which the page does not hear", async () => {
    const { card } = await start(false);
    const all: string[] = [];
    for (const type of ["pointerdown", "pointerup", "pointercancel"])
      card.addEventListener(type, () => all.push(type));
    // The second finger comes down on the card too, beside the first.
    fireEvent.pointerDown(card, {
      pointerType: "touch",
      pointerId: 8,
      isPrimary: false,
    });
    expect(all).toEqual([]);
    fireEvent.pointerUp(card, { pointerType: "touch", pointerId: 7 });
    fireEvent.pointerCancel(card, { pointerType: "touch", pointerId: 8 });
    expect(all).toEqual(["pointerup"]);
  });

  it.each([
    ["menu", false],
    ["dialog", true],
  ])(
    "goes on as a drag that captured the pointer, over a %s",
    async (_, dialog) => {
      const { card, heard } = await start(dialog);
      card.hasPointerCapture = (id) => id === 7;
      fireEvent.pointerMove(card, { pointerId: 7 });
      fireEvent.mouseMove(card);
      expect(heard).toEqual(["pointermove", "mousemove"]);
      // Let go of, the card is the page's again.
      card.hasPointerCapture = () => false;
      fireEvent.pointerMove(card, { pointerId: 7 });
      fireEvent.mouseMove(card);
      expect(heard).toHaveLength(2);
    },
  );
});

// Firefox lays the whole page out again when the root gains or loses its `::before`.
it("a menu's cover stands on the page before the menu ever opens, and after", async () => {
  vi.useFakeTimers();
  render(MENU.draw());
  vi.runAllTimers();
  vi.useRealTimers();
  expect(cover()).toBe("");
  press(trigger());
  await settle();
  expect(cover()).toBe("on");
  await pressEscape();
  expect(cover()).toBe("");
});

it("a press on the cover that is dragged selects the words it crosses, where the browser would not", async () => {
  // Firefox, which begins no selection on the root's `::before`.
  vi.spyOn(CSS, "supports").mockReturnValue(true);
  render(
    <>
      <p>Some words of the page</p>
      {MENU.draw()}
    </>,
  );
  const words = screen.getByText(/^Some words/).firstChild as Text;
  document.caretPositionFromPoint = (x) =>
    ({ offsetNode: words, offset: x }) as unknown as CaretPosition;
  document.elementsFromPoint = () => [document.documentElement, document.body];
  press(trigger());
  await settle();
  const root = document.documentElement;
  fireEvent.pointerDown(root, { button: 0, pointerType: "mouse", clientX: 5 });
  fireEvent.mouseDown(root, { button: 0, clientX: 5 });
  await settle();
  expect(screen.queryByRole("menu")).toBeNull();
  fireEvent.mouseMove(words.parentElement as Element, { clientX: 10 });
  expect(String(getSelection())).toBe("words");
  fireEvent.pointerUp(root, { button: 0, pointerType: "mouse", clientX: 10 });
  fireEvent.mouseMove(words.parentElement as Element, { clientX: 15 });
  expect(String(getSelection())).toBe("words");
});

it("the width of the scroll bar an overlay takes away is not handed down the page", () => {
  const registered: Record<string, Record<string, string>> = {};
  TAILWIND.walkAtRules("property", (rule) => {
    const set: Record<string, string> = {};
    rule.walkDecls((decl) => {
      set[decl.prop] = decl.value;
    });
    registered[rule.params] = set;
  });
  expect(registered["--removed-body-scroll-bar-size"]).toEqual({
    syntax: '"*"',
    inherits: "false",
  });
});
