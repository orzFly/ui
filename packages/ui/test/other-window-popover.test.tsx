import { act, fireEvent, waitFor } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "../src/components/sheet.tsx";
import { Toaster } from "../src/components/sonner.tsx";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";

// Radix knows a press outside, and the focus, by this window's document and this realm's nodes: a
// popover in another window closed on no press outside it, opened with the focus on itself and let Tab
// walk out of it (UI-649), and so did a dialog or a sheet that is not modal (UI-640).

ownRealm();
afterEach(async () => {
  toast.dismiss();
  await closeWindows();
});

const settle = () => act(() => new Promise((done) => setTimeout(done, 30)));

type Outside = Pick<
  ComponentProps<typeof PopoverContent>,
  "onPointerDownOutside" | "onInteractOutside"
>;
interface Layer {
  name: string;
  modal: boolean;
  draw: (inside: ReactNode, outside?: Outside) => ReactNode;
}
const inBody = (inside: ReactNode) => (
  <>
    <input aria-label="Name" />
    {inside}
    <button type="button">Last</button>
  </>
);
const popover = (modal: boolean): Layer => ({
  name: modal ? "modal popover" : "popover",
  modal,
  draw: (inside, outside) => (
    <Popover modal={modal}>
      <PopoverTrigger>Open</PopoverTrigger>
      <PopoverContent aria-label="Layer" {...outside}>
        {inBody(inside)}
      </PopoverContent>
    </Popover>
  ),
});
const LAYERS: Layer[] = [
  popover(false),
  popover(true),
  {
    name: "dialog that is not modal",
    modal: false,
    draw: (inside, outside) => (
      <Dialog modal={false}>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent showCloseButton={false} {...outside}>
          <DialogTitle>Layer</DialogTitle>
          <DialogDescription>Words</DialogDescription>
          {inBody(inside)}
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "sheet that is not modal",
    modal: false,
    draw: (inside, outside) => (
      <Sheet modal={false}>
        <SheetTrigger>Open</SheetTrigger>
        <SheetContent showCloseButton={false} {...outside}>
          <SheetTitle>Layer</SheetTitle>
          <SheetDescription>Words</SheetDescription>
          {inBody(inside)}
        </SheetContent>
      </Sheet>
    ),
  },
];

/** A whole press, as the browser sends one, by a mouse or a finger. */
function press(el: Element, pointerType = "mouse") {
  const at = { button: 0, pointerType, view: el.ownerDocument.defaultView };
  fireEvent.pointerDown(el, at);
  fireEvent.pointerUp(el, at);
  fireEvent.click(el, at);
}

describe.each(LAYERS)("a $name in another window", ({ modal, draw }) => {
  const open = async (inside: ReactNode = null, outside?: Outside) => {
    const doc = openWindow();
    renderThere(
      doc,
      <>
        <button type="button">Beside</button>
        {draw(inside, outside)}
        <Toaster />
      </>,
    );
    const named = (text: string) =>
      [...doc.querySelectorAll<HTMLElement>("button, [role=menuitem]")].find(
        ({ textContent }) => textContent === text,
      ) as HTMLElement;
    const trigger = named("Open");
    trigger.focus();
    press(trigger);
    await settle();
    const shown = () => doc.querySelector("[role=dialog]") !== null;
    expect(shown()).toBe(true);
    return { doc, trigger, named, shown };
  };

  it("takes the focus on its first field, and keeps Tab to itself", async () => {
    const { doc, named } = await open();
    const field = doc.querySelector("input");
    expect(doc.activeElement).toBe(field);
    named("Last").focus();
    fireEvent.keyDown(named("Last"), { key: "Tab" });
    expect(doc.activeElement).toBe(field);
    fireEvent.keyDown(field as Element, { key: "Tab", shiftKey: true });
    expect(doc.activeElement).toBe(named("Last"));
  });

  it.each(["mouse", "touch"])(
    "closes on a press outside it by a %s, a finger's as the tap ends",
    async (pointerType) => {
      const { named, shown } = await open();
      const at = { button: 0, pointerType };
      fireEvent.pointerDown(named("Beside"), at);
      await settle();
      expect(shown()).toBe(pointerType === "touch");
      fireEvent.pointerUp(named("Beside"), at);
      fireEvent.click(named("Beside"), at);
      await waitFor(() => expect(shown()).toBe(false));
    },
  );

  it.each([
    ["onPointerDownOutside", "mouse"],
    ["onPointerDownOutside", "touch"],
    ["onInteractOutside", "mouse"],
    ["onInteractOutside", "touch"],
  ] as const)(
    "stays open where %s prevents it, by a %s",
    async (handler, pointerType) => {
      const prevent = vi.fn((event: Event) => event.preventDefault());
      const { named, shown } = await open(null, { [handler]: prevent });
      press(named("Beside"), pointerType);
      await settle();
      expect(prevent).toHaveBeenCalledOnce();
      expect(shown()).toBe(true);
    },
  );

  it("stays open under a press on what it opened, and on a toast", async () => {
    const { doc, named, shown } = await open(
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    press(named("Actions"));
    await settle();
    expect(doc.querySelector("[role=menu]")).not.toBeNull();
    press(named("Rename"));
    await settle();
    expect(doc.querySelector("[role=menu]")).toBeNull();
    expect(shown()).toBe(true);

    act(() => {
      toast("Saved");
    });
    await settle();
    const saved = doc.querySelector("[data-sonner-toast]") as Element;
    press(saved);
    await settle();
    expect(shown()).toBe(true);
  });

  it("leaves a press to the menu open over it, which closes alone", async () => {
    const { doc, named, shown } = await open(
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    press(named("Actions"));
    await settle();
    // With the page off the pointer it lands on the root.
    press(doc.documentElement);
    await settle();
    expect(doc.querySelector("[role=menu]")).toBeNull();
    expect(shown()).toBe(true);
    press(doc.documentElement);
    await waitFor(() => expect(shown()).toBe(false));
  });

  it("is closed by its own trigger, and does not open again", async () => {
    if (modal) return;
    const { trigger, shown } = await open();
    press(trigger);
    await settle();
    expect(shown()).toBe(false);
  });

  it("holds the page there only where it is modal", async () => {
    const { doc } = await open();
    expect(doc.documentElement.style.overflow).toBe(modal ? "hidden" : "");
    expect(doc.querySelector("[data-slot$=-overlay]")).toBeNull();
    fireEvent.keyDown(doc.activeElement as Element, { key: "Escape" });
    await settle();
    expect(doc.documentElement.style.overflow).toBe("");
  });
});

// Radix hands the focus back after a press outside a modal popover, and after another leaves it where
// the press put it.
it.each([true, false])(
  "a popover there, modal: %s, hands the focus back as one here does",
  async (modal) => {
    const doc = openWindow();
    renderThere(
      doc,
      <>
        <input aria-label="Beside" />
        {popover(modal).draw(null)}
      </>,
    );
    const trigger = doc.querySelector("button") as HTMLElement;
    const beside = doc.querySelector("[aria-label=Beside]") as HTMLElement;
    press(trigger);
    await settle();
    fireEvent.pointerDown(beside, { button: 0, pointerType: "mouse" });
    if (!modal) act(() => beside.focus());
    await settle();
    expect(doc.querySelector("[role=dialog]")).toBeNull();
    expect(doc.activeElement).toBe(modal ? trigger : beside);
  },
);

it("a menu there stays open under a press on a toast", async () => {
  const doc = openWindow();
  renderThere(
    doc,
    <>
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Toaster />
    </>,
  );
  act(() => {
    toast("Saved");
  });
  await settle();
  press(doc.querySelector("button") as Element);
  await settle();
  press(doc.querySelector("[data-sonner-toast]") as Element);
  await settle();
  expect(doc.querySelector("[role=menu]")).not.toBeNull();
});
