import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "../src/components/confirm-dialog.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  SheetDescription,
  SheetTitle,
} from "../src/components/sheet.tsx";

// The first press beside a dialog closes it, whatever was open in it before (UI-651), and whatever
// inside it kept the last press to itself (UI-660). Both were found, and are measured, with a real mouse
// in three browsers; here is what a change could quietly undo.

// A browser lets React draw what a press changed as soon as React's own listener returns, before the
// press has gone on to the document. An event a test fires goes the whole way first, and hides it.
const drawOnTheWay = () => flushSync(() => {});
beforeEach(() => {
  document.documentElement.addEventListener("pointerdown", drawOnTheWay);
});
afterEach(() => {
  document.documentElement.removeEventListener("pointerdown", drawOnTheWay);
});

/** Radix hears a press beside a layer from the next task on. */
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 5)));

const MOUSE = { button: 0, pointerId: 1, pointerType: "mouse" };
async function press(from: Element, init: object = {}, to: Element = from) {
  const mouse = { ...MOUSE, ...init };
  fireEvent.pointerDown(from, mouse);
  fireEvent.mouseDown(from, mouse);
  fireEvent.pointerUp(to, mouse);
  fireEvent.mouseUp(to, mouse);
  // The browser clicks what the press and the release share.
  if (mouse.button === 0) {
    let shared: Element | null = from;
    while (shared && !shared.contains(to)) shared = shared.parentElement;
    fireEvent.click(shared ?? document.body, mouse);
  }
  await settle();
}

/** A part that keeps its press to itself, as a handle that is dragged does. */
const Handle = () => (
  // biome-ignore lint/a11y/noStaticElementInteractions: see above
  <div onPointerDown={(event) => event.stopPropagation()}>Handle</div>
);

const Inside = () => (
  <>
    <Handle />
    <DropdownMenu>
      <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>One</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <Select defaultValue="One">
      <SelectTrigger aria-label="Select">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectItem value="One">One</SelectItem>
      </SelectContent>
    </Select>
    <p>Words</p>
  </>
);

type Outer = (props: { onOpenChange: (open: boolean) => void }) => ReactNode;
const OUTERS: Record<string, Outer> = {
  dialog: (props) => (
    <Dialog defaultOpen {...props}>
      <DialogContent>
        <DialogTitle>Rename</DialogTitle>
        <DialogDescription>Old links keep working.</DialogDescription>
        <Inside />
      </DialogContent>
    </Dialog>
  ),
  sheet: (props) => (
    <Sheet defaultOpen {...props}>
      <SheetContent>
        <SheetTitle>Panel</SheetTitle>
        <SheetDescription>What it holds.</SheetDescription>
        <Inside />
      </SheetContent>
    </Sheet>
  ),
  confirm: (props) => (
    <ConfirmDialog open title="Sure?" onConfirm={() => {}} {...props}>
      <Inside />
    </ConfirmDialog>
  ),
  "modal popover": (props) => (
    <Popover modal defaultOpen {...props}>
      <PopoverTrigger>Pop</PopoverTrigger>
      <PopoverContent aria-label="Pop">
        <Inside />
      </PopoverContent>
    </Popover>
  ),
  popover: (props) => (
    <Popover defaultOpen {...props}>
      <PopoverTrigger>Pop</PopoverTrigger>
      <PopoverContent aria-label="Pop">
        <Inside />
      </PopoverContent>
    </Popover>
  ),
};

/** What lies beside it: its scrim, or the page, which with `<body>` off the pointer is the root. */
const beside = () =>
  document.querySelector(
    '[data-slot="dialog-overlay"], [data-slot="sheet-overlay"]',
  ) ?? document.documentElement;

const INNERS = {
  menu: { trigger: ["button", "Menu"], role: "menu", row: "menuitem" },
  select: { trigger: ["combobox", "Select"], role: "listbox", row: "option" },
} as const;
type Inner = keyof typeof INNERS;
const openInner = async (inner: Inner) => {
  const [role, name] = INNERS[inner].trigger;
  fireEvent.pointerDown(screen.getByRole(role, { name }), MOUSE);
  expect(screen.queryByRole(INNERS[inner].role)).not.toBeNull();
  fireEvent.pointerUp(document.documentElement, MOUSE);
  await settle();
};

const CLOSES: Record<string, (inner: Inner) => Promise<void>> = {
  Escape: async () => {
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    await settle();
  },
  "a press beside it": () => press(document.documentElement),
  "a pick": (inner) =>
    press(screen.getByRole(INNERS[inner].row, { name: "One" })),
};

/** Something opened in `outer` and closed again; returned is what the outer tells its caller. */
async function openedAndClosed(outer: string, inner: Inner, how: string) {
  const onOpenChange = vi.fn();
  const Outer = OUTERS[outer] as Outer;
  render(<Outer onOpenChange={onOpenChange} />);
  await settle();
  await openInner(inner);
  await CLOSES[how]?.(inner);
  expect(screen.queryByRole(INNERS[inner].role)).toBeNull();
  // Closing it is all that did.
  expect(onOpenChange).not.toHaveBeenCalled();
  return onOpenChange;
}

describe("the first press beside an overlay closes it", () => {
  for (const outer of Object.keys(OUTERS))
    for (const inner of Object.keys(INNERS) as Inner[])
      for (const how of Object.keys(CLOSES))
        it(`a ${outer}, once a ${inner} in it was closed by ${how}`, async () => {
          const onOpenChange = await openedAndClosed(outer, inner, how);
          await press(beside());
          expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
        });
});

describe("what does not close a dialog leaves it open once a menu was open in it", () => {
  it("a right press on the scrim, and one with Ctrl held", async () => {
    const onOpenChange = await openedAndClosed("dialog", "menu", "Escape");
    await press(beside(), { button: 2 });
    await press(beside(), { ctrlKey: true });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("a drag from inside it that lets go on the scrim", async () => {
    const onOpenChange = await openedAndClosed("dialog", "menu", "Escape");
    await press(screen.getByText("Words"), {}, beside());
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("once a part inside kept a press to itself (UI-660)", () => {
  const LISTS: Record<string, Outer> = {
    menu: (props) => (
      <DropdownMenu defaultOpen {...props}>
        <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>One</DropdownMenuItem>
          <Handle />
        </DropdownMenuContent>
      </DropdownMenu>
    ),
    select: (props) => (
      <Select defaultOpen {...props}>
        <SelectTrigger aria-label="Select">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="One">One</SelectItem>
          <Handle />
        </SelectContent>
      </Select>
    ),
  };
  const draw = async (Outer: Outer) => {
    const onOpenChange = vi.fn();
    render(<Outer onOpenChange={onOpenChange} />);
    await settle();
    // Twice: the mark a second one leaves is no other than the first's.
    for (const _ of [1, 2]) await press(screen.getByText("Handle"));
    expect(onOpenChange).not.toHaveBeenCalled();
    return onOpenChange;
  };

  for (const [name, Outer] of Object.entries({ ...OUTERS, ...LISTS })) {
    it(`the first press beside a ${name} closes it`, async () => {
      const onOpenChange = await draw(Outer);
      await press(beside());
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    });

    it(`one inside a ${name} does not, nor is the next one lost`, async () => {
      const onOpenChange = await draw(Outer);
      const inside = screen.getByText(name in OUTERS ? "Words" : "One");
      // Radix picks a row on the release, so the press alone.
      fireEvent.pointerDown(inside, MOUSE);
      await settle();
      expect(onOpenChange).not.toHaveBeenCalled();
      await press(beside());
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    });
  }

  it("a right press on the scrim, one with Ctrl held, and a drag out onto it do not close a dialog", async () => {
    const init = [{ button: 2 }, { ctrlKey: true }];
    for (const each of init) {
      const onOpenChange = await draw(OUTERS.dialog as Outer);
      await press(beside(), each);
      expect(onOpenChange).not.toHaveBeenCalled();
      cleanup();
    }
    const onOpenChange = await draw(OUTERS.dialog as Outer);
    await press(screen.getByText("Handle"), {}, beside());
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("a press the caller refuses does not, told of once and as Radix tells of it", async () => {
    const heard = vi.fn((event: Event) => event.preventDefault());
    const onOpenChange = await draw((props) => (
      <Dialog defaultOpen {...props}>
        <DialogContent
          aria-describedby={undefined}
          onPointerDownOutside={heard}
        >
          <DialogTitle>Rename</DialogTitle>
          <Handle />
        </DialogContent>
      </Dialog>
    ));
    const scrim = beside();
    await press(scrim);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(heard).toHaveBeenCalledOnce();
    const [event] = heard.mock.calls[0] as unknown as [
      CustomEvent<{ originalEvent: Event }>,
    ];
    expect(event.target).toBe(scrim);
    expect(event.detail.originalEvent.target).toBe(scrim);
  });

  it("a press on a panel another library put there, which keeps the rest of it, does not", async () => {
    const panel = document.body.appendChild(document.createElement("div"));
    for (const type of ["mousedown", "click"]) {
      const keep = (event: Event) => event.stopPropagation();
      panel.addEventListener(type, keep);
      const onOpenChange = await draw(OUTERS.popover as Outer);
      await press(panel);
      expect(onOpenChange).not.toHaveBeenCalled();
      panel.removeEventListener(type, keep);
      cleanup();
    }
    const onOpenChange = await draw(OUTERS.popover as Outer);
    await press(panel);
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    panel.remove();
  });

  it("the press beside a menu open in it closes the menu alone", async () => {
    const onOpenChange = await draw(OUTERS.dialog as Outer);
    await openInner("menu");
    await press(document.documentElement);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    await press(beside());
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  // The focus stays where the press put it, as it does when Radix heard the press.
  it("a popover leaves the focus on what was pressed", async () => {
    const field = document.body.appendChild(document.createElement("input"));
    await draw(OUTERS.popover as Outer);
    fireEvent.pointerDown(field, MOUSE);
    act(() => field.focus());
    fireEvent.click(field, MOUSE);
    await settle();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(field);
    field.remove();
  });
});

describe("a menu and a select open as their press is heard", () => {
  const ROOTS = {
    menu: (onOpenChange: () => void) => (
      <DropdownMenu onOpenChange={onOpenChange}>
        <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>One</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
    select: (onOpenChange: () => void) => (
      <Select onOpenChange={onOpenChange}>
        <SelectTrigger aria-label="Select">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="One">One</SelectItem>
        </SelectContent>
      </Select>
    ),
  };
  for (const inner of Object.keys(INNERS) as Inner[]) {
    const [role, name] = INNERS[inner].trigger;
    const list = () => screen.queryByRole(INNERS[inner].role);

    it(`the ${inner} after the document, and before the press is over`, () => {
      const onOpenChange = vi.fn();
      const asked: number[] = [];
      const heard = () => asked.push(onOpenChange.mock.calls.length);
      document.addEventListener("pointerdown", heard);
      render(ROOTS[inner](onOpenChange));
      fireEvent.pointerDown(screen.getByRole(role, { name }), MOUSE);
      document.removeEventListener("pointerdown", heard);
      expect(asked).toEqual([0]);
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true);
      expect(list()).not.toBeNull();
    });

    it(`the ${inner} where something around its trigger stops the press`, async () => {
      const onOpenChange = vi.fn();
      render(
        // biome-ignore lint/a11y/noStaticElementInteractions: a row that is dragged by its press
        <div onPointerDown={(event) => event.stopPropagation()}>
          {ROOTS[inner](onOpenChange)}
        </div>,
      );
      fireEvent.pointerDown(screen.getByRole(role, { name }), MOUSE);
      await settle();
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true);
      expect(list()).not.toBeNull();
    });

    it(`the ${inner} at once from a key, whatever pressed it before`, async () => {
      render(ROOTS[inner](() => {}));
      const trigger = screen.getByRole(role, { name });
      await press(trigger, { button: 2 });
      expect(list()).toBeNull();
      fireEvent.keyDown(trigger, { key: "Enter" });
      expect(list()).not.toBeNull();
    });
  }
});
