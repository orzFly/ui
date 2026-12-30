import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "../src/components/confirm-dialog.tsx";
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
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";
import { dismissToasts } from "./toasts.ts";

// A delete inside an overlay is done at once and toasted with Undo, as the
// Destructive actions guideline has it; the toast comes up while the overlay
// is still open, over it (UI-363).

/** Controlled only, so it opens with state a dismissal can close. */
function OpenConfirmDialog() {
  const [open, setOpen] = useState(true);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title="Delete the label?"
      confirmLabel="Delete"
      onConfirm={() => {}}
    />
  );
}

interface Layer {
  name: string;
  ui: ReactElement;
  /** The overlay's surface while it is open. */
  surface: () => HTMLElement | null;
  /** Whether it holds the page still, the pointer turned off on it. */
  modal: boolean;
  /** Whether its focus trap takes branches: Radix's Select's does not. */
  keyboard: boolean;
  /** A menu hands focus that comes back to itself on to its first item. */
  roves?: boolean;
}

const LAYERS: Layer[] = [
  {
    name: "Dialog",
    ui: (
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>Labels</DialogTitle>
          <input aria-label="Name" />
        </DialogContent>
      </Dialog>
    ),
    surface: () => screen.queryByRole("dialog"),
    modal: true,
    keyboard: true,
  },
  {
    name: "ConfirmDialog",
    ui: <OpenConfirmDialog />,
    surface: () => screen.queryByRole("dialog"),
    modal: true,
    keyboard: true,
  },
  {
    name: "Sheet",
    ui: (
      <Sheet defaultOpen>
        <SheetContent>
          <SheetTitle>Labels</SheetTitle>
          <input aria-label="Name" />
        </SheetContent>
      </Sheet>
    ),
    surface: () => screen.queryByRole("dialog"),
    modal: true,
    keyboard: true,
  },
  {
    name: "DropdownMenu",
    ui: (
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
    surface: () => screen.queryByRole("menu"),
    modal: true,
    roves: true,
    keyboard: true,
  },
  {
    name: "modal Popover",
    ui: (
      <Popover defaultOpen modal>
        <PopoverTrigger>Labels</PopoverTrigger>
        <PopoverContent>
          <input aria-label="Name" />
        </PopoverContent>
      </Popover>
    ),
    surface: () => document.querySelector("[data-slot=popover-content]"),
    modal: true,
    keyboard: true,
  },
  {
    name: "Popover",
    ui: (
      <Popover defaultOpen>
        <PopoverTrigger>Labels</PopoverTrigger>
        <PopoverContent>
          <input aria-label="Name" />
        </PopoverContent>
      </Popover>
    ),
    surface: () => document.querySelector("[data-slot=popover-content]"),
    modal: false,
    keyboard: true,
  },
  {
    name: "Select",
    ui: (
      <Select defaultOpen defaultValue="pear">
        <SelectTrigger aria-label="Fruit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple">Apple</SelectItem>
          <SelectItem value="pear">Pear</SelectItem>
        </SelectContent>
      </Select>
    ),
    surface: () => screen.queryByRole("listbox"),
    modal: true,
    keyboard: false,
  },
];

afterEach(async () => {
  await dismissToasts();
  cleanup();
  vi.useRealTimers();
});

/** Toasts with an Undo, and finds the toast's action and region. */
async function raiseToast() {
  const onUndo = vi.fn();
  act(() => {
    toast("Label removed", {
      duration: Number.POSITIVE_INFINITY,
      action: { label: "Undo", onClick: onUndo },
    });
  });
  // The overlay hides the page from a screen reader, but not the toasts:
  // their region is a live one.
  const undo = await screen.findByRole("button", { name: "Undo" });
  const region = undo.closest("section");
  if (!region) throw new Error("the toast is in no region");
  return { onUndo, undo, region };
}

/** Opens the layer over a Toaster and toasts with an Undo once it is up. */
async function openWithToast(layer: Layer) {
  render(
    <>
      {layer.ui}
      <Toaster />
    </>,
  );
  await waitFor(() => expect(layer.surface()).not.toBeNull());
  // Radix starts listening for presses outside a tick after the layer opens.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  return raiseToast();
}

/** A mouse press and release on `el`, as a browser dispatches them. */
function press(el: HTMLElement) {
  fireEvent.pointerDown(el, { button: 0, pointerType: "mouse" });
  fireEvent.mouseDown(el, { button: 0 });
  fireEvent.pointerUp(el, { button: 0, pointerType: "mouse" });
  fireEvent.mouseUp(el, { button: 0 });
  fireEvent.click(el, { button: 0 });
}

const altT = (on: Element) =>
  fireEvent.keyDown(on, { key: "†", code: "KeyT", altKey: true });

describe.each(LAYERS)("a toast over an open $name", (layer) => {
  it.runIf(layer.modal)(
    "takes the pointer, which the open overlay turns off on the page",
    async () => {
      const { undo } = await openWithToast(layer);
      expect(getComputedStyle(document.body).pointerEvents).toBe("none");
      const toaster = undo.closest<HTMLElement>("[data-sonner-toaster]");
      expect(toaster && getComputedStyle(toaster).pointerEvents).toBe("auto");
    },
  );

  it("runs its action on a press, and the overlay stays open", async () => {
    const { onUndo, undo } = await openWithToast(layer);
    press(undo);
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(layer.surface()).not.toBeNull();
  });

  it.runIf(layer.keyboard)(
    "takes the focus on Alt+T past the overlay's trap, and hands it back on Escape",
    async () => {
      const { region } = await openWithToast(layer);
      const before = document.activeElement;
      expect(layer.surface()?.contains(before)).toBe(true);
      altT(before ?? document.body);
      expect(region.contains(document.activeElement)).toBe(true);
      fireEvent.keyDown(document.activeElement ?? document.body, {
        key: "Escape",
        code: "Escape",
      });
      expect(layer.surface()).not.toBeNull();
      await waitFor(() =>
        layer.roves
          ? expect(layer.surface()?.contains(document.activeElement)).toBe(true)
          : expect(document.activeElement).toBe(before),
      );
      expect(region.contains(document.activeElement)).toBe(false);
      expect(layer.surface()).not.toBeNull();
    },
  );

  it.runIf(layer.keyboard)(
    "hands the focus back once the action taken from the keyboard takes the toast away",
    async () => {
      const { onUndo, undo, region } = await openWithToast(layer);
      const before = document.activeElement;
      altT(before ?? document.body);
      // Tab, which happy-dom does not move, reaches the action next.
      act(() => undo.focus());
      expect(document.activeElement).toBe(undo);
      fireEvent.click(undo);
      expect(onUndo).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(region.contains(undo)).toBe(false));
      await waitFor(() => expect(document.activeElement).toBe(before));
      expect(layer.surface()).not.toBeNull();
    },
  );
});

describe("a Dialog under a toast", () => {
  const dialog = LAYERS[0];

  it("still closes on a press of its scrim", async () => {
    await openWithToast(dialog);
    const scrim = document.querySelector<HTMLElement>(
      "[data-slot=dialog-overlay]",
    );
    if (!scrim) throw new Error("no scrim");
    press(scrim);
    await waitFor(() => expect(dialog.surface()).toBeNull());
  });

  it("still keeps the focus off the page behind it", async () => {
    const page = render(<button type="button">Page</button>);
    await openWithToast(dialog);
    const before = document.activeElement;
    act(() => page.getByText("Page").focus());
    expect(document.activeElement).toBe(before);
    expect(dialog.surface()?.contains(document.activeElement)).toBe(true);
  });
});

describe("the toasts with no overlay open", () => {
  async function fromArchive() {
    render(
      <>
        <button type="button">Archive</button>
        <Toaster />
      </>,
    );
    const archive = screen.getByRole("button", { name: "Archive" });
    act(() => archive.focus());
    const raised = await raiseToast();
    altT(archive);
    expect(raised.region.contains(document.activeElement)).toBe(true);
    return { archive, ...raised };
  }

  it("hand the focus back once the action taken from the keyboard takes the toast away", async () => {
    const { archive, onUndo, undo } = await fromArchive();
    act(() => undo.focus());
    fireEvent.click(undo);
    expect(onUndo).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.activeElement).toBe(archive));
  });

  it("hand the focus back on Escape", async () => {
    const { archive } = await fromArchive();
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
      code: "Escape",
    });
    await waitFor(() => expect(document.activeElement).toBe(archive));
  });
});

/** What a browser gives the focus to on a press: WebKit nothing in a button's place, Chrome the button. */
const TAKERS = {
  WebKit: "[tabindex], input",
  Chrome: "[tabindex], input, button",
};

/** A finger's tap on `el`, or a mouse's, its `mousedown` moving the focus where nothing prevents that. */
function tap(
  el: HTMLElement,
  takers: string = TAKERS.WebKit,
  pointerType = "touch",
) {
  fireEvent.pointerDown(el, { button: 0, pointerType });
  fireEvent.pointerUp(el, { button: 0, pointerType });
  if (fireEvent.mouseDown(el, { button: 0 }))
    act(() => el.closest<HTMLElement>(takers)?.focus());
  fireEvent.mouseUp(el, { button: 0 });
  fireEvent.click(el, { button: 0 });
}

describe("a finger on a toast as the reader types (UI-796)", () => {
  /** With the focus in a field, and how often that has lost it. */
  async function typing(ui: ReactElement = <Toaster />) {
    render(
      <>
        <textarea aria-label="Comment" />
        {ui}
      </>,
    );
    const field = screen.getByLabelText("Comment");
    act(() => field.focus());
    const left = vi.fn();
    field.addEventListener("blur", left);
    return { field, left };
  }

  it.each(Object.entries(TAKERS))(
    "leaves the focus in the field, and the keyboard up, in %s",
    async (_, takers) => {
      const { field, left } = await typing();
      const { onUndo, undo, region } = await raiseToast();
      tap(undo, takers);
      expect(onUndo).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(region.contains(undo)).toBe(false));
      expect(document.activeElement).toBe(field);
      expect(left).not.toHaveBeenCalled();
    },
  );

  it("so does one on its words, and on one at the head of the window", async () => {
    const { field, left } = await typing(<Toaster position="top-center" />);
    const { undo } = await raiseToast();
    tap(screen.getByText("Label removed"));
    tap(undo);
    expect(document.activeElement).toBe(field);
    expect(left).not.toHaveBeenCalled();
  });

  it("so does one on a button of an app's own toast, but not on a field in it", async () => {
    const { field, left } = await typing();
    const onOpen = vi.fn();
    act(() => {
      toast.custom(
        () => (
          <div>
            <button type="button" onClick={onOpen}>
              Open
            </button>
            <input aria-label="Reply" />
          </div>
        ),
        { duration: Number.POSITIVE_INFINITY },
      );
    });
    tap(await screen.findByRole("button", { name: "Open" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(left).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field);
    const reply = screen.getByLabelText("Reply");
    tap(reply);
    expect(document.activeElement).toBe(reply);
  });

  it("so does one over a dialog that is typed in", async () => {
    const { onUndo, undo } = await openWithToast(LAYERS[0] as Layer);
    const name = screen.getByLabelText("Name");
    act(() => name.focus());
    const left = vi.fn();
    name.addEventListener("blur", left);
    tap(undo);
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(left).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeNull();
  });

  it("a mouse takes the focus as it did, and it comes back", async () => {
    const { field } = await typing();
    const { undo, region } = await raiseToast();
    fireEvent.pointerDown(undo, { button: 0, pointerType: "mouse" });
    expect(fireEvent.mouseDown(undo, { button: 0 })).toBe(true);
    act(() => undo.focus());
    fireEvent.click(undo);
    await waitFor(() => expect(region.contains(undo)).toBe(false));
    await waitFor(() => expect(document.activeElement).toBe(field));
  });

  it("nothing is prevented where nothing is typed", async () => {
    render(
      <>
        <button type="button">Archive</button>
        <Toaster />
      </>,
    );
    act(() => screen.getByRole("button", { name: "Archive" }).focus());
    const { undo } = await raiseToast();
    fireEvent.pointerDown(undo, { button: 0, pointerType: "touch" });
    expect(fireEvent.mouseDown(undo, { button: 0 })).toBe(true);
  });
});

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("the toasts in another window$where (UI-466)", ({ realm }) => {
  afterEach(closeWindows);
  if (realm) ownRealm();

  it("hand the focus back there on Escape", async () => {
    const other = openWindow();
    renderThere(
      other,
      <>
        <button type="button">Archive</button>
        <Toaster />
      </>,
    );
    const named = (name: string) =>
      [...other.querySelectorAll("button")].find(
        (el) => el.textContent === name,
      ) ?? null;
    const archive = named("Archive") as HTMLElement;
    act(() => archive.focus());
    act(() => {
      toast("Label removed", {
        duration: Number.POSITIVE_INFINITY,
        action: { label: "Undo", onClick: () => {} },
      });
    });
    const undo = await waitFor(() => {
      const found = named("Undo");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    // Tabbed into from the page, as the hotkey, heard in this window, cannot.
    act(() => undo.focus());

    fireEvent.keyDown(undo, { key: "Escape", code: "Escape" });

    await waitFor(() => expect(other.activeElement).toBe(archive));
  });
});
