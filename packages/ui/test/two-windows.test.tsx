import { act, fireEvent, render } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../src/components/button.tsx";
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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
import { closeWindows, openWindow, ownRealm, there } from "./other-window.tsx";

// Radix has one list of the layers that are open and takes each for lying over the one before it,
// whichever windows they are in (UI-661), and gives a `<body>` its pointer back in the window of the
// last to close (UI-673). Measured with a real mouse and a Picture-in-Picture window; this is what a
// change could quietly undo.
afterEach(closeWindows);

/** Radix hears a press beside a layer from the next task on, and answers one with its click a task later. */
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 10)));

type Set = (open: boolean) => void;
interface Kind {
  name: string;
  modal: boolean;
  draw: (open: boolean, setOpen: Set) => ReactNode;
}
const words = (
  <>
    <button type="button">First</button>
    <button type="button">Last</button>
  </>
);
const KINDS: Kind[] = [
  {
    name: "dialog",
    modal: true,
    draw: (open, setOpen) => (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false}>
          <DialogTitle>Rename</DialogTitle>
          <DialogDescription>Old links keep working.</DialogDescription>
          {words}
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "sheet",
    modal: true,
    draw: (open, setOpen) => (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent showCloseButton={false}>
          <SheetTitle>Panel</SheetTitle>
          <SheetDescription>Words</SheetDescription>
          {words}
        </SheetContent>
      </Sheet>
    ),
  },
  ...[true, false].map((modal) => ({
    name: modal ? "modal popover" : "popover",
    modal,
    draw: (open: boolean, setOpen: Set) => (
      <Popover modal={modal} open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button>Pop</Button>
        </PopoverTrigger>
        <PopoverContent aria-label="Pop">{words}</PopoverContent>
      </Popover>
    ),
  })),
];

/** One layer in this window and one in another, each opened and closed from outside or by itself. */
function twoWindows(here: Kind, elsewhere: Kind) {
  const other = openWindow();
  const sets: Record<string, Set> = {};
  const changes = { here: vi.fn(), there: vi.fn() };
  const One = ({ kind, where }: { kind: Kind; where: "here" | "there" }) => {
    const [open, setOpen] = useState(false);
    sets[where] = setOpen;
    return kind.draw(open, (next) => {
      changes[where](next);
      setOpen(next);
    });
  };
  const behind = <p tabIndex={-1}>Behind</p>;
  render(
    <>
      {behind}
      <One kind={here} where="here" />
      {there(
        other,
        <>
          {behind}
          <One kind={elsewhere} where="there" />
        </>,
      )}
    </>,
  );
  const documentOf = (where: string) => (where === "here" ? document : other);
  const put = async (where: string, open: boolean) => {
    act(() => sets[where]?.(open));
    await settle();
  };
  const layer = (where: string) =>
    documentOf(where).querySelector<HTMLElement>("[role=dialog]");
  const inside = (where: string) =>
    [...(layer(where)?.querySelectorAll("button") ?? [])] as HTMLElement[];
  /** What is under the pointer beside a layer: its scrim, or the root with the page held. */
  const beside = (where: string) =>
    documentOf(where).querySelector<HTMLElement>(
      "[data-slot=dialog-overlay], [data-slot=sheet-overlay]",
    ) ?? documentOf(where).documentElement;
  return { other, changes, put, layer, inside, beside, documentOf };
}

const MOUSE = { button: 0, pointerId: 1, pointerType: "mouse" };
async function press(on: Element, init: object = {}) {
  const at = { ...MOUSE, ...init, view: on.ownerDocument.defaultView };
  fireEvent.pointerDown(on, at);
  fireEvent.mouseDown(on, at);
  fireEvent.pointerUp(on, at);
  fireEvent.mouseUp(on, at);
  if (at.button === 0) fireEvent.click(on, at);
  await settle();
}
async function pressEscape(where: Document) {
  fireEvent.keyDown(where.activeElement ?? where.body, { key: "Escape" });
  await settle();
}

const ORDERS = [
  ["here", "there"],
  ["there", "here"],
] as const;
// A sheet is a dialog to Radix, and shares its code here: beside one of its own kind it stands for the rest.
const PAIRS = KINDS.flatMap((here) =>
  KINDS.filter(({ name }) => (name === "sheet") === (here.name === "sheet"))
    .map((elsewhere) => [here, elsewhere] as const)
    .flatMap(([here, elsewhere]) =>
      ORDERS.map((order) => ({
        here,
        elsewhere,
        order,
        say: `${here.name} here, ${elsewhere.name} there, ${order[0]} first`,
      })),
    ),
);

describe.each(PAIRS)("$say", ({ here, elsewhere, order }) => {
  ownRealm();

  it("leaves nothing on either page, whichever closes first, time after time", async () => {
    const at = twoWindows(here, elsewhere);
    const said = () =>
      [document.body, at.other.body].map((b) => b.style.cssText);
    for (const closing of [order, [...order].reverse(), order]) {
      for (const where of order) await at.put(where, true);
      await at.put(closing[0] as string, false);
      // The page of the one that stays is held, that of the other is not.
      const stays = closing[1] === "here" ? here : elsewhere;
      const body = at.documentOf(closing[1] as string).body;
      expect(body.style.pointerEvents).toBe(stays.modal ? "none" : "");
      expect(at.documentOf(closing[0] as string).body.style.pointerEvents).toBe(
        "",
      );
      await at.put(closing[1] as string, false);
      expect(said()).toEqual(["", ""]);
    }
  });

  it("leaves each the pointer, and the focus in it", async () => {
    const at = twoWindows(here, elsewhere);
    for (const where of order) await at.put(where, true);
    for (const where of order) {
      expect(at.layer(where)?.style.pointerEvents).not.toBe("none");
      const [first, last] = at.inside(where);
      act(() => last?.focus());
      fireEvent.keyDown(last as Element, { key: "Tab" });
      expect(at.documentOf(where).activeElement).toBe(first);
      fireEvent.keyDown(first as Element, { key: "Tab", shiftKey: true });
      expect(at.documentOf(where).activeElement).toBe(last);
      if (!(where === "here" ? here : elsewhere).modal) continue;
      const behind = at.documentOf(where).querySelector("p") as HTMLElement;
      act(() => behind.focus());
      expect(at.documentOf(where).activeElement).toBe(last);
    }
  });

  // Over and over on one page, as a second opening has gone another way before (UI-677).
  it.each([
    ["Escape", (doc: Document) => pressEscape(doc)],
    ["a press outside", (_: Document, beside: Element) => press(beside)],
  ])("closes each by %s in its own window alone", async (_, shut) => {
    const at = twoWindows(here, elsewhere);
    for (const closing of [order, [...order].reverse()]) {
      const [one, two] = closing as ["here" | "there", "here" | "there"];
      for (const where of order) await at.put(where, true);
      for (const where of order) await press(at.inside(where)[0] as Element);
      expect(at.changes.here).not.toHaveBeenCalled();
      expect(at.changes.there).not.toHaveBeenCalled();
      await shut(at.documentOf(one), at.beside(one));
      expect(at.changes[one]).toHaveBeenCalledExactlyOnceWith(false);
      expect(at.changes[two]).not.toHaveBeenCalled();
      expect([at.layer(one), at.layer(two)]).toEqual([null, expect.anything()]);
      await shut(at.documentOf(two), at.beside(two));
      expect(at.changes[two]).toHaveBeenCalledExactlyOnceWith(false);
      expect(at.layer(two)).toBeNull();
      vi.clearAllMocks();
    }
  });
});

// Leaving a window closes the menu or the list open in it, so only an app opens a layer elsewhere over one.
describe("a menu here, once a dialog opens in another window", () => {
  ownRealm();

  const MENUS: Kind[] = [
    {
      name: "select",
      modal: true,
      draw: (open, setOpen) => (
        <Select open={open} onOpenChange={setOpen}>
          <SelectTrigger aria-label="Pick">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="One">One</SelectItem>
          </SelectContent>
        </Select>
      ),
    },
    {
      name: "menu",
      modal: true,
      draw: (open, setOpen) => (
        <DropdownMenu open={open} onOpenChange={setOpen}>
          <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>One</DropdownMenuItem>
            <DropdownMenuSub open>
              <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem>Two</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  it.each(MENUS)(
    "keeps the pointer in a $name, and closes on a press beside it",
    async (menu) => {
      const at = twoWindows(menu, KINDS[0] as Kind);
      for (const by of [
        () => press(document.documentElement),
        () => pressEscape(document),
      ]) {
        await at.put("here", true);
        await at.put("there", true);
        const lists = document.querySelectorAll<HTMLElement>(
          "[role=listbox], [role=menu]",
        );
        expect(lists).toHaveLength(menu.name === "menu" ? 2 : 1);
        for (const list of lists)
          expect(list.style.pointerEvents).not.toBe("none");
        await by();
        expect(at.changes.here).toHaveBeenCalledExactlyOnceWith(false);
        expect(at.changes.there).not.toHaveBeenCalled();
        expect(
          document.querySelector("[role=listbox], [role=menu]"),
        ).toBeNull();
        await at.put("there", false);
        expect(document.body.style.pointerEvents).toBe("");
        vi.clearAllMocks();
      }
    },
  );
});
