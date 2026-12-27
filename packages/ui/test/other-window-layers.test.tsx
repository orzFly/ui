import { act, fireEvent, waitFor } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
  there,
} from "./other-window.tsx";

afterEach(closeWindows);

const settle = () => act(() => new Promise((done) => setTimeout(done, 30)));

const LAYERS: { name: string; role: string; draw: () => ReactNode }[] = [
  {
    name: "Select",
    role: "listbox",
    draw: () => (
      <Select>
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
    name: "DropdownMenu",
    role: "menu",
    draw: () => (
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>One</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
];

/** Opens the layer by a press on its trigger, once what holds it stands: the later one is on top. */
async function openLayer(doc: Document, role: string) {
  await settle();
  const trigger = doc.querySelector(`[aria-haspopup=${role}], [role=combobox]`);
  if (!trigger) throw new Error("no trigger");
  // Radix takes the pointer's capture back from it, which happy-dom has no part of.
  Object.assign(trigger, {
    hasPointerCapture: () => false,
    releasePointerCapture: () => {},
  });
  const at = { button: 0, ctrlKey: false, pointerType: "mouse" };
  fireEvent.pointerDown(trigger, at);
  fireEvent.pointerUp(trigger, at);
  await waitFor(() =>
    expect(doc.querySelector(`[role=${role}]`)).not.toBeNull(),
  );
  await settle();
}

/** A whole press, by a mouse or a finger, as the browser sends one. */
function press(el: Element, pointerType: string, button = 0) {
  const at = { button, pointerType, view: el.ownerDocument.defaultView };
  fireEvent.pointerDown(el, at);
  fireEvent.pointerUp(el, at);
  if (button === 0) fireEvent.click(el, at);
}

/**
 * What the browser gives a press on the dialog's blank face or on its scrim: with the content off the
 * pointer, both come to the scrim. happy-dom tests no hits, so `content` below holds the first half.
 */
const scrimOf = (doc: Document) =>
  doc.querySelector("[data-slot=dialog-overlay]") as HTMLElement;

// Radix has the topmost layer alone take a press outside it. In another window the dialog's scrim is
// the library's own, and closed the dialog under an open list as well (UI-631).
// Only as a real window has it, its nodes of a realm of their own: a press on one of this realm's is
// Radix's to judge.
describe("a layer open in a dialog in another window (UI-631)", () => {
  ownRealm();

  describe.each(LAYERS)("a $name", ({ role, draw }) => {
    const shown = (doc: Document) =>
      doc.querySelector(`[role=${role}]`) !== null;

    const open = async () => {
      const other = openWindow();
      const onOpenChange = vi.fn();
      const onPointerDownOutside = vi.fn();
      renderThere(
        other,
        <Dialog defaultOpen onOpenChange={onOpenChange}>
          <DialogContent onPointerDownOutside={onPointerDownOutside}>
            <DialogTitle>Rename</DialogTitle>
            <DialogDescription>Old links keep working.</DialogDescription>
            {draw()}
          </DialogContent>
        </Dialog>,
      );
      await openLayer(other, role);
      return { other, onOpenChange, onPointerDownOutside };
    };
    const content = (doc: Document) =>
      doc.querySelector("[data-slot=dialog-content]") as HTMLElement;

    it.each(["mouse", "touch"])(
      "takes a press outside it alone, by a %s, and the dialog the next",
      async (pointerType) => {
        const { other, onOpenChange, onPointerDownOutside } = await open();
        press(scrimOf(other), pointerType);
        await waitFor(() => expect(shown(other)).toBe(false));
        await settle();
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(onPointerDownOutside).not.toHaveBeenCalled();

        press(scrimOf(other), pointerType);
        await settle();
        expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
        expect(onPointerDownOutside).toHaveBeenCalledTimes(1);
      },
    );

    it("takes one by the middle button alone too", async () => {
      const { other, onOpenChange } = await open();
      press(scrimOf(other), "mouse", 1);
      await waitFor(() => expect(shown(other)).toBe(false));
      await settle();
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("keeps the pointer from the dialog under it, until it closes", async () => {
      const { other } = await open();
      expect(content(other).style.pointerEvents).toBe("none");
      press(scrimOf(other), "mouse");
      await waitFor(() => expect(shown(other)).toBe(false));
      await waitFor(() =>
        expect(content(other).style.pointerEvents).not.toBe("none"),
      );
    });

    it("keeps it from a sheet as well", async () => {
      const other = openWindow();
      renderThere(
        other,
        <Sheet defaultOpen>
          <SheetContent style={{ width: 200 }}>
            <SheetTitle>Panel</SheetTitle>
            <SheetDescription>Words</SheetDescription>
            {draw()}
          </SheetContent>
        </Sheet>,
      );
      await openLayer(other, role);
      const sheet = other.querySelector(
        "[data-slot=sheet-content]",
      ) as HTMLElement;
      expect(sheet.style.pointerEvents).toBe("none");
      expect(sheet.style.width).toBe("200px");
    });
  });

  // Two menus: the one it was opened from, and one of its own.
  it("leaves the pointer to a dialog opened from a menu that stays open", async () => {
    const other = openWindow();
    const menu = (dialog: ReactNode) => (
      <DropdownMenu open onOpenChange={() => {}}>
        <DropdownMenuTrigger>First</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename…</DropdownMenuItem>
        </DropdownMenuContent>
        {dialog}
      </DropdownMenu>
    );
    const { rerender } = renderThere(other, menu(null));
    await settle();
    const again = (own: boolean) =>
      rerender(
        there(
          other,
          menu(
            <Dialog open>
              <DialogContent aria-describedby={undefined}>
                <DialogTitle>Rename</DialogTitle>
                <DropdownMenu open={own}>
                  <DropdownMenuTrigger>Second</DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem>One</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </DialogContent>
            </Dialog>,
          ),
        ),
      );
    const pointer = () =>
      other.querySelector<HTMLElement>("[data-slot=dialog-content]")?.style
        .pointerEvents;
    again(false);
    await settle();
    expect(pointer()).not.toBe("none");
    again(true);
    await settle();
    expect(pointer()).toBe("none");
    again(false);
    await settle();
    expect(pointer()).not.toBe("none");
  });
});

// `pointer-events: none` on that window's `<body>` never reached what sets its own (UI-641).
describe("what sets the pointer for itself in another window (UI-641)", () => {
  ownRealm();

  const heard = vi.fn();
  const Bar = () => (
    <div style={{ pointerEvents: "none" }}>
      <button
        type="button"
        aria-label="Mine"
        style={{ pointerEvents: "auto" }}
        ref={(button) => {
          for (const type of ["pointermove", "pointerdown", "click"])
            button?.addEventListener(type, heard);
        }}
      />
    </div>
  );
  const mine = (doc: Document) =>
    doc.querySelector("[aria-label=Mine]") as HTMLElement;
  const move = (el: Element) =>
    fireEvent.pointerMove(el, { view: el.ownerDocument.defaultView });

  it.each(LAYERS)(
    "hears nothing under a $name, which a press on it closes",
    async ({ role, draw }) => {
      heard.mockClear();
      const other = openWindow();
      renderThere(
        other,
        <>
          <Bar />
          {draw()}
        </>,
      );
      await openLayer(other, role);
      move(mine(other));
      expect(mine(other).style.pointerEvents).toBe("none");
      press(mine(other), "mouse");
      await waitFor(() =>
        expect(other.querySelector(`[role=${role}]`)).toBeNull(),
      );
      await settle();
      expect(heard).not.toHaveBeenCalled();
      expect(mine(other).style.pointerEvents).toBe("auto");
      press(mine(other), "mouse");
      expect(heard).toHaveBeenCalledTimes(2);
    },
  );

  // The scrim is all that hears a press outside a dialog there, and lies under a bar stacked over it.
  it.each(["mouse", "touch"])(
    "hands a dialog's scrim the press on it, by a %s",
    async (pointerType) => {
      heard.mockClear();
      const other = openWindow();
      const onOpenChange = vi.fn();
      renderThere(
        other,
        <>
          <Bar />
          <Dialog defaultOpen onOpenChange={onOpenChange}>
            <DialogContent>
              <DialogTitle>Rename</DialogTitle>
              <DialogDescription>Old links keep working.</DialogDescription>
            </DialogContent>
          </Dialog>
        </>,
      );
      await settle();
      other.elementsFromPoint = () => [
        mine(other),
        scrimOf(other),
        other.documentElement,
      ];
      press(mine(other), pointerType);
      await settle();
      expect(heard).not.toHaveBeenCalled();
      expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    },
  );
});

// Radix takes no node of another realm for one it can be pressed on, so there a sheet closed on
// Escape and its own button alone (UI-640).
describe("the scrim of a modal in another window (UI-640)", () => {
  ownRealm();

  const MODALS: {
    name: string;
    Root: typeof Dialog | typeof Sheet;
    content: ReactNode;
  }[] = [
    {
      name: "dialog",
      Root: Dialog,
      content: (
        <DialogContent>
          <DialogTitle>Rename</DialogTitle>
          <DialogDescription>Old links keep working.</DialogDescription>
        </DialogContent>
      ),
    },
    ...(["right", "left", "top", "bottom"] as const).map((side) => ({
      name: `sheet from the ${side}`,
      Root: Sheet,
      content: (
        <SheetContent side={side}>
          <SheetTitle>Panel</SheetTitle>
          <SheetDescription>Words</SheetDescription>
        </SheetContent>
      ),
    })),
  ];

  it.each(MODALS)("closes a $name on a press", async ({ Root, content }) => {
    const other = openWindow();
    const onOpenChange = vi.fn();
    renderThere(
      other,
      <Root defaultOpen onOpenChange={onOpenChange}>
        {content}
      </Root>,
    );
    await settle();
    const scrim = other.querySelector(
      "[data-slot=dialog-overlay], [data-slot=sheet-overlay]",
    ) as HTMLElement;
    press(scrim, "mouse", 2);
    await settle();
    expect(onOpenChange).not.toHaveBeenCalled();
    press(scrim, "touch");
    await settle();
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(other.querySelector("[role=dialog]")).toBeNull();
  });
});

// The menu and the dialog each held the page and each gave it back, in the wrong order: the dialog
// found the menu's hold there and put it back as its last act (UI-648).
describe("a dialog a menu opened in another window (UI-648)", () => {
  ownRealm();

  const Asks = ({ sheet }: { sheet: boolean }) => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => setOpen(true)}>
              Rename…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {sheet ? (
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent>
              <SheetTitle>Rename</SheetTitle>
              <SheetDescription>Old links keep working.</SheetDescription>
            </SheetContent>
          </Sheet>
        ) : (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogTitle>Rename</DialogTitle>
              <DialogDescription>Old links keep working.</DialogDescription>
            </DialogContent>
          </Dialog>
        )}
      </>
    );
  };
  const takesPointer = (doc: Document) =>
    (doc.defaultView ?? window).getComputedStyle(doc.body).pointerEvents !==
    "none";

  it.each([
    ["dialog", false],
    ["sheet", true],
  ])("gives the page back as the %s closes", async (_, sheet) => {
    const other = openWindow();
    renderThere(other, <Asks sheet={sheet} />);
    await openLayer(other, "menu");
    expect(takesPointer(other)).toBe(false);
    fireEvent.click(other.querySelector("[role=menuitem]") as Element);
    await waitFor(() =>
      expect(other.querySelector("[role=dialog]")).not.toBeNull(),
    );
    await settle();
    expect(other.querySelector("[role=menu]")).toBeNull();
    expect(takesPointer(other)).toBe(false);
    fireEvent.keyDown(other.querySelector("[role=dialog]") as Element, {
      key: "Escape",
    });
    await waitFor(() =>
      expect(other.querySelector("[role=dialog]")).toBeNull(),
    );
    await settle();
    expect(takesPointer(other)).toBe(true);
  });
});
