import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
import { Input } from "../src/components/input.tsx";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "../src/components/popover.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "../src/components/sheet.tsx";
import { UnsavedChangesDialog } from "../src/components/unsaved-changes-dialog.tsx";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";

// An `autoFocus` in an overlay takes the focus before Radix looks, which then tells nobody that the
// overlay opened: what opened it was not noted, and the focus ended on `<body>` (UI-690).

interface Drawn {
  open: boolean;
  setOpen: (open: boolean) => void;
  children: ReactNode;
  own?: (event: Event) => void;
}
const KINDS: [string, (drawn: Drawn) => ReactNode][] = [
  [
    "Dialog",
    ({ open, setOpen, children, own }) => (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent onCloseAutoFocus={own}>
          <DialogTitle>Rename</DialogTitle>
          <DialogDescription>It</DialogDescription>
          {children}
        </DialogContent>
      </Dialog>
    ),
  ],
  [
    "Sheet",
    ({ open, setOpen, children, own }) => (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent onCloseAutoFocus={own}>
          <SheetTitle>Rename</SheetTitle>
          <SheetDescription>It</SheetDescription>
          {children}
        </SheetContent>
      </Sheet>
    ),
  ],
  [
    "ConfirmDialog",
    ({ open, setOpen, children, own }) => (
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete it?"
        onConfirm={() => setOpen(false)}
        onCloseAutoFocus={own}
      >
        {children}
      </ConfirmDialog>
    ),
  ],
  ...([true, false] as const).map(
    (modal): [string, (drawn: Drawn) => ReactNode] => [
      modal ? "Popover, modal" : "Popover",
      ({ open, setOpen, children, own }) => (
        <Popover modal={modal} open={open} onOpenChange={setOpen}>
          <PopoverAnchor />
          <PopoverContent aria-label="Rename" onCloseAutoFocus={own}>
            {children}
          </PopoverContent>
        </Popover>
      ),
    ],
  ),
];

const settle = () =>
  act(() => new Promise<void>((done) => setTimeout(done, 5)));
const button = (name: string) =>
  screen.getByRole("button", { name, hidden: true });
const pressEscape = async (owner = document) => {
  fireEvent.keyDown(owner.activeElement as Element, { key: "Escape" });
  await settle();
};
/** By a key, which focuses the button before it is pressed. */
const byKey = async (el: HTMLElement) => {
  act(() => el.focus());
  fireEvent.click(el);
  await settle();
};
/** By a press as Safari has it, which focuses no button. */
const byPress = async (el: HTMLElement) => {
  act(() => (el.ownerDocument.activeElement as HTMLElement | null)?.blur());
  fireEvent.pointerDown(el, { button: 0, pointerType: "mouse" });
  fireEvent.pointerUp(el, { button: 0, pointerType: "mouse" });
  fireEvent.click(el);
  await settle();
};

describe.each(KINDS)("%s", (kind, Kind) => {
  function Opened({
    name = "Open",
    auto = true,
    own,
    children,
  }: {
    name?: string;
    auto?: boolean;
    own?: (event: Event) => void;
    children?: ReactNode;
  }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          {name}
        </button>
        <Kind open={open} setOpen={setOpen} own={own}>
          <button type="button">First</button>
          <Input autoFocus={auto} aria-label={`${name} name`} />
          {children}
        </Kind>
      </>
    );
  }

  it.each([
    ["a key", byKey],
    ["a press", byPress],
  ])(
    "hands the focus back to the button that opened it by %s",
    async (_, open) => {
      render(<Opened />);
      for (let time = 0; time < 2; time++) {
        await open(button("Open"));
        expect(document.activeElement).toBe(screen.getByLabelText("Open name"));
        await pressEscape();
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(document.activeElement).toBe(button("Open"));
      }
    },
  );

  it("does without an autoFocus too", async () => {
    render(<Opened auto={false} />);
    await byKey(button("Open"));
    expect(document.activeElement).not.toBe(button("Open"));
    await pressEscape();
    expect(document.activeElement).toBe(button("Open"));
  });

  it("leaves it where the caller's handler sends it", async () => {
    const own = vi.fn((event: Event) => {
      event.preventDefault();
      screen.getByLabelText("Beside").focus();
    });
    render(
      <>
        <input aria-label="Beside" />
        <Opened own={own} />
      </>,
    );
    await byKey(button("Open"));
    await pressEscape();
    expect(document.activeElement).toBe(screen.getByLabelText("Beside"));
    expect(own).toHaveBeenCalledOnce();
  });

  // The one around it keeps the focus in itself, and took it back from the field (UI-694).
  it("starts on the field in one opened from another, and goes back a level at a time", async () => {
    render(
      <Opened>
        <Opened name="More">
          <Opened name="Last" />
        </Opened>
      </Opened>,
    );
    for (const name of ["Open", "More", "Last"]) {
      await byKey(button(name));
      expect(document.activeElement).toBe(
        screen.getByLabelText(`${name} name`),
      );
    }
    for (const name of ["Last", "More", "Open"]) {
      await pressEscape();
      expect(document.activeElement).toBe(button(name));
    }
  });

  it("starts on the first control where there is no such field, in one opened from another", async () => {
    render(
      <Opened>
        <Opened name="More" auto={false} />
      </Opened>,
    );
    await byKey(button("Open"));
    await byKey(button("More"));
    const [, inner] = document.querySelectorAll("[role=dialog]");
    expect(inner?.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(screen.getByLabelText("More name"));
  });

  // A popover that is not modal closes as the menu, on its way out, hands the focus back.
  it.skipIf(kind === "Popover")(
    "goes back to a menu's button from what a row of it opened",
    async () => {
      function FromMenu() {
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
            <Kind open={open} setOpen={setOpen}>
              <Input autoFocus aria-label="Name" />
            </Kind>
          </>
        );
      }
      render(<FromMenu />);
      fireEvent.keyDown(button("Actions"), { key: "Enter" });
      fireEvent.keyUp(button("Actions"), { key: "Enter" });
      await settle();
      await byKey(screen.getByRole("menuitem", { name: "Rename…" }));
      expect(document.activeElement).toBe(screen.getByLabelText("Name"));
      await pressEscape();
      expect(document.activeElement).toBe(button("Actions"));
    },
  );

  describe("in another window", () => {
    ownRealm();
    afterEach(closeWindows);

    it("starts on the field, and goes back to the button there", async () => {
      const other = openWindow();
      renderThere(other, <Opened />);
      const from = within(other.body).getByRole("button", { name: "Open" });
      await byKey(from);
      expect(other.activeElement?.getAttribute("aria-label")).toBe("Open name");
      await pressEscape(other);
      expect(other.activeElement).toBe(from);
    });
  });
});

it("starts UnsavedChangesDialog on what keeps the work, and goes back from it", async () => {
  function Leaving() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Leave
        </button>
        <UnsavedChangesDialog
          open={open}
          onStay={() => setOpen(false)}
          onProceed={() => setOpen(false)}
        />
      </>
    );
  }
  render(<Leaving />);
  await byKey(button("Leave"));
  expect(document.activeElement).toBe(button("Keep editing"));
  await pressEscape();
  expect(document.activeElement).toBe(button("Leave"));
});
