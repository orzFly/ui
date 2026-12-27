import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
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
import { Toaster } from "../src/components/sonner.tsx";
import { closeWindows, openWindow, renderThere } from "./other-window.tsx";

// An app's tests run in happy-dom or jsdom, older than ours or with less in it than a browser. What an
// overlay reads there as it opens, or a toast as it comes, must not throw: it does so in an observer or
// a frame, where no test of the app's catches it, and the run fails with every test in it passed
// (UI-652).

const thrown = vi.fn();
let undo: (() => void)[] = [];

/** Leaves `name` out of `target`, as a DOM without it reads. */
function without(target: object, name: string) {
  const own = Object.getOwnPropertyDescriptor(target, name);
  Object.defineProperty(target, name, {
    configurable: true,
    get: () => undefined,
    set: () => {},
  });
  undo.push(() => {
    if (own) Object.defineProperty(target, name, own);
    else Reflect.deleteProperty(target, name);
  });
}

function leaveOut(view: Window & typeof globalThis) {
  without(view.CSSStyleDeclaration.prototype, "translate");
  without(view.Element.prototype, "checkVisibility");
  without(view.Element.prototype, "hasPointerCapture");
  without(view.Element.prototype, "getAnimations");
  without(view.Document.prototype, "adoptedStyleSheets");
  without(view.Document.prototype, "elementsFromPoint");
  without(view, "matchMedia");
  without(view, "visualViewport");
}

beforeEach(() => {
  thrown.mockClear();
  process.on("uncaughtException", thrown);
  leaveOut(window);
});
afterEach(async () => {
  toast.dismiss();
  cleanup();
  process.off("uncaughtException", thrown);
  for (const each of undo) each();
  undo = [];
  await closeWindows();
});

/** Past the observers, the frames and the timers of what has just been done. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 80)));

const Menu = () => (
  <DropdownMenu>
    <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuItem>Rename</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);
const press = (el: Element) => {
  const at = { button: 0, pointerType: "mouse" };
  fireEvent.pointerDown(el, at);
  fireEvent.pointerUp(el, at);
  fireEvent.click(el, at);
};

it("shows a toast, over an open dialog too", async () => {
  without(window, "ResizeObserver");
  render(
    <>
      <Toaster />
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>Rename</DialogTitle>
          <DialogDescription>Old links keep working.</DialogDescription>
        </DialogContent>
      </Dialog>
    </>,
  );
  toast("Saved");
  expect(await screen.findByText("Saved")).toBeTruthy();
  await settle();
  expect(thrown).not.toHaveBeenCalled();
});

it("opens a menu, and closes it on a press outside", async () => {
  render(
    <>
      <button type="button">Elsewhere</button>
      <Menu />
    </>,
  );
  press(screen.getByText("Actions"));
  await settle();
  expect(screen.getByRole("menu")).toBeTruthy();
  fireEvent.pointerMove(screen.getByText("Elsewhere"));
  press(screen.getByText("Elsewhere"));
  await settle();
  expect(screen.queryByRole("menu")).toBeNull();
  expect(thrown).not.toHaveBeenCalled();
});

it("opens a menu in another window, and closes it", async () => {
  const other = openWindow();
  leaveOut(other.defaultView as Window & typeof globalThis);
  renderThere(other, <Menu />);
  press(other.querySelector("button") as Element);
  await settle();
  const menu = other.querySelector("[role=menu]");
  expect(menu).not.toBeNull();
  fireEvent.keyDown(menu as Element, { key: "Escape" });
  await settle();
  expect(other.querySelector("[role=menu]")).toBeNull();
  expect(thrown).not.toHaveBeenCalled();
});
