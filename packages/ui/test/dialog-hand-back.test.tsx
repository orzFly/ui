import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { type ComponentProps, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogClose,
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
  ModalPage,
  ModalPageContent,
  ModalPageTitle,
} from "../src/components/modal-page.tsx";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "../src/components/sheet.tsx";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";

// The focus goes from a dialog to what opened it as the dialog begins to close, and is on `<body>` at no
// time (UI-685). Where it was was seen in the browsers; here is what a change could quietly undo.

// A dialog that takes its time to go, which happy-dom draws no motion for.
let motion: HTMLStyleElement;
beforeEach(() => {
  motion = document.createElement("style");
  motion.textContent =
    '[data-state="open"] { animation-name: enter } [data-state="closed"] { animation-name: exit }';
  document.head.append(motion);
});
afterEach(() => motion.remove());

const surface = () => document.querySelector<HTMLElement>("[role=dialog]");
const scrim = () =>
  document.querySelector(
    "[data-slot=dialog-overlay], [data-slot=sheet-overlay]",
  ) as Element;
const button = (name: string) =>
  screen.getByRole("button", { name, hidden: true });
const isHidden = (el: Element) => el.closest("[aria-hidden=true]") !== null;
const settle = () => act(async () => {});
/** Its motion over, it leaves the page. */
const go = async () => {
  for (const each of document.querySelectorAll('[data-state="closed"]'))
    fireEvent.animationEnd(each, { animationName: "exit" });
  await act(() => new Promise((done) => setTimeout(done, 5)));
};

function press(el: Element) {
  fireEvent.pointerDown(el, { button: 0, pointerType: "mouse" });
  const goesOn = fireEvent.mouseDown(el, { button: 0 });
  // As a browser does, which happy-dom does not.
  if (goesOn) {
    const to = el.closest<HTMLElement>("button, input, [tabindex]");
    if (to) act(() => to.focus());
    else act(() => (document.activeElement as HTMLElement | null)?.blur());
  }
  fireEvent.pointerUp(el, { button: 0, pointerType: "mouse" });
  fireEvent.mouseUp(el, { button: 0 });
  fireEvent.click(el, { button: 0 });
}

type Content = Pick<
  ComponentProps<typeof DialogContent>,
  "onCloseAutoFocus" | "onInteractOutside" | "onOpenAutoFocus"
>;
type Draw = (own?: Content & { onBlur?: () => void }) => React.ReactNode;
const DRAWN: [string, Draw][] = [
  [
    "Dialog",
    ({ onBlur, ...own } = {}) => (
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent {...own}>
          <DialogTitle>Rename</DialogTitle>
          <DialogDescription>It</DialogDescription>
          <input aria-label="Name" onBlur={onBlur} />
          <DialogClose>Cancel</DialogClose>
        </DialogContent>
      </Dialog>
    ),
  ],
  [
    "Sheet",
    ({ onBlur, ...own } = {}) => (
      <Sheet>
        <SheetTrigger>Open</SheetTrigger>
        <SheetContent {...own}>
          <SheetTitle>Rename</SheetTitle>
          <SheetDescription>It</SheetDescription>
          <input aria-label="Name" onBlur={onBlur} />
          <SheetClose>Cancel</SheetClose>
        </SheetContent>
      </Sheet>
    ),
  ],
];

describe.each(DRAWN)("%s", (_, draw) => {
  const open = async () => {
    press(button("Open"));
    await settle();
    expect(document.activeElement).toBe(screen.getByLabelText("Name"));
    expect(isHidden(button("Open"))).toBe(true);
  };

  it("hands the focus back as it begins to close, to what a screen reader reaches again", async () => {
    const closed = vi.fn();
    const outside = vi.fn();
    render(draw({ onCloseAutoFocus: closed, onInteractOutside: outside }));
    for (let time = 1; time <= 2; time++) {
      await open();
      fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
      await settle();
      expect(surface()?.dataset.state).toBe("closed");
      expect(document.activeElement).toBe(button("Open"));
      expect(isHidden(button("Open"))).toBe(false);

      await go();
      expect(surface()).toBeNull();
      expect(document.activeElement).toBe(button("Open"));
      // The caller hears of each closing once, and of no focus that went outside.
      expect(closed).toHaveBeenCalledTimes(time);
      expect(outside).not.toHaveBeenCalled();
    }
  });

  it("keeps the focus through a press on its scrim, and has the field say it was left", async () => {
    const left = vi.fn(() => expect(surface()?.dataset.state).toBe("open"));
    render(draw({ onBlur: left }));
    await open();
    fireEvent.pointerDown(scrim(), { button: 0, pointerType: "mouse" });
    expect(fireEvent.mouseDown(scrim(), { button: 0 })).toBe(false);
    expect(document.activeElement).toBe(surface());
    expect(left).toHaveBeenCalledOnce();
    fireEvent.click(scrim(), { button: 0 });
    await settle();
    expect(document.activeElement).toBe(button("Open"));
    // One on the scrim as it goes takes nothing from the button.
    expect(fireEvent.mouseDown(scrim(), { button: 0 })).toBe(false);
    expect(document.activeElement).toBe(button("Open"));
  });

  it("waits for Enter to be let go, which would press the button it goes to", async () => {
    render(draw());
    await open();
    const cancel = button("Cancel");
    act(() => cancel.focus());
    fireEvent.keyDown(cancel, { key: "Enter" });
    fireEvent.click(cancel);
    await settle();
    expect(surface()?.dataset.state).toBe("closed");
    expect(document.activeElement).toBe(cancel);
    fireEvent.keyUp(cancel, { key: "Enter" });
    await waitFor(() => expect(document.activeElement).toBe(button("Open")));
    expect(surface()?.dataset.state).toBe("closed");
  });

  it("takes the focus again when it is opened before it has gone", async () => {
    const opened = vi.fn();
    render(draw({ onOpenAutoFocus: opened }));
    await open();
    const name = screen.getByLabelText("Name");
    fireEvent.keyDown(name, { key: "Escape" });
    await settle();
    fireEvent.click(button("Open"));
    await settle();
    expect(surface()?.dataset.state).toBe("open");
    expect(document.activeElement).toBe(name);
    expect(isHidden(button("Open"))).toBe(true);
    expect(opened).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(name, { key: "Escape" });
    await settle();
    await go();
    expect(document.activeElement).toBe(button("Open"));
    expect(isHidden(button("Open"))).toBe(false);
  });

  it("leaves the focus where the caller's handler sends it", async () => {
    const closed = vi.fn((event: Event) => {
      event.preventDefault();
      screen.getByLabelText("Beside").focus();
    });
    render(
      <>
        <input aria-label="Beside" />
        {draw({ onCloseAutoFocus: closed })}
      </>,
    );
    await open();
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    await settle();
    expect(document.activeElement).toBe(screen.getByLabelText("Beside"));
    expect(isHidden(screen.getByLabelText("Beside"))).toBe(false);
    await go();
    expect(document.activeElement).toBe(screen.getByLabelText("Beside"));
    expect(closed).toHaveBeenCalledOnce();
  });
});

const Plain = ({
  title,
  children,
  ...props
}: ComponentProps<typeof Dialog> & { title: string }) => (
  <Dialog {...props}>
    <DialogContent showCloseButton={false}>
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>It</DialogDescription>
      {children}
    </DialogContent>
  </Dialog>
);

describe("several dialogs", () => {
  it.each([
    ["the outer first", false],
    ["the inner first", true],
  ])(
    "that close at once hand it to what opened the first, drawn %s",
    async (_, flip) => {
      function Both() {
        const [outer, setOuter] = useState(false);
        const [inner, setInner] = useState(false);
        const drawn = [
          <Plain key="outer" title="Outer" open={outer} onOpenChange={setOuter}>
            <button type="button" onClick={() => setInner(true)}>
              More
            </button>
          </Plain>,
          <Plain key="inner" title="Inner" open={inner} onOpenChange={setInner}>
            <button
              type="button"
              onClick={() => {
                setOuter(false);
                setInner(false);
              }}
            >
              Done
            </button>
          </Plain>,
        ];
        return (
          <>
            <button type="button" onClick={() => setOuter(true)}>
              Start
            </button>
            {flip ? drawn.reverse() : drawn}
          </>
        );
      }
      render(<Both />);
      press(button("Start"));
      await settle();
      press(button("More"));
      await settle();
      press(button("Done"));
      await settle();
      expect(document.querySelectorAll("[role=dialog]")).toHaveLength(2);
      expect(document.activeElement).toBe(button("Start"));
      await go();
      expect(document.activeElement).toBe(button("Start"));
    },
  );

  it("hand it on from the first to the next, and back to what opened the first", async () => {
    function Steps() {
      const [step, setStep] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setStep(1)}>
            Start
          </button>
          <Plain title="One" open={step === 1}>
            <button type="button" onClick={() => setStep(2)}>
              Next
            </button>
          </Plain>
          <Plain title="Two" open={step === 2}>
            <button type="button" onClick={() => setStep(0)}>
              Finish
            </button>
          </Plain>
        </>
      );
    }
    render(<Steps />);
    press(button("Start"));
    await settle();
    press(button("Next"));
    await settle();
    await go();
    expect(document.activeElement).toBe(button("Finish"));
    press(button("Finish"));
    await settle();
    expect(document.activeElement).toBe(button("Start"));
  });
});

it("hands it to the menu's button when a row of it opened the dialog, whatever id that has", async () => {
  function FromMenu() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" id="an-id-of-its-own">
              Actions
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => setOpen(true)}>
              Rename…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Plain title="Rename" open={open} onOpenChange={setOpen}>
          <button type="button" onClick={() => setOpen(false)}>
            Done
          </button>
        </Plain>
      </>
    );
  }
  render(<FromMenu />);
  fireEvent.keyDown(button("Actions"), { key: "Enter" });
  fireEvent.keyUp(button("Actions"), { key: "Enter" });
  const row = screen.getByRole("menuitem", { name: "Rename…" });
  act(() => row.focus());
  fireEvent.click(row);
  await settle();
  await go();
  press(button("Done"));
  await settle();
  expect(document.activeElement).toBe(button("Actions"));
});

it("leaves the focus in what the reader pressed beside one that is not modal", async () => {
  render(
    <>
      <input aria-label="Beside" />
      <Dialog modal={false}>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent>
          <DialogTitle>Notes</DialogTitle>
          <DialogDescription>It</DialogDescription>
        </DialogContent>
      </Dialog>
    </>,
  );
  press(button("Open"));
  await settle();
  // Radix listens for a press outside from the next turn on.
  await act(() => new Promise((done) => setTimeout(done, 5)));
  press(screen.getByLabelText("Beside"));
  await settle();
  expect(surface()?.dataset.state).toBe("closed");
  expect(document.activeElement).toBe(screen.getByLabelText("Beside"));
  await go();
  expect(document.activeElement).toBe(screen.getByLabelText("Beside"));
});

// The first, once it had gone, took the focus back to its own button from inside the second, which
// closed for it (UI-696).
it.each([
  ["Dialog", Dialog, DialogTrigger, DialogContent, DialogTitle],
  ["Sheet", Sheet, SheetTrigger, SheetContent, SheetTitle],
] as const)(
  "keeps a %s open that is opened beside another, neither modal",
  async (_, Root, Trigger, Content, Title) => {
    render(
      <main>
        {["One", "Two"].map((name) => (
          <Root key={name} modal={false}>
            <Trigger>{name}</Trigger>
            <Content aria-describedby={undefined}>
              <Title>{name}</Title>
              <input aria-label={`${name} name`} />
            </Content>
          </Root>
        ))}
      </main>,
    );
    const heard = () => act(() => new Promise((done) => setTimeout(done, 5)));
    press(button("One"));
    await heard();
    press(button("Two"));
    await heard();
    await go();
    await heard();
    expect(screen.queryByRole("dialog", { name: "One" })).toBeNull();
    const second = screen.getByRole("dialog", { name: "Two" });
    expect(second.dataset.state).toBe("open");
    expect(second.contains(document.activeElement)).toBe(true);
  },
);

it("keeps the focus in a ModalPage through a press on its scrim", async () => {
  render(
    <ModalPage defaultOpen>
      <ModalPageContent>
        <ModalPageTitle>Task</ModalPageTitle>
      </ModalPageContent>
    </ModalPage>,
  );
  await settle();
  const under = document.querySelector("[data-slot=modal-page-scrim]");
  expect(fireEvent.mouseDown(under as Element, { button: 0 })).toBe(false);
  expect(document.activeElement).toBe(surface());
});

describe("in another window", () => {
  ownRealm();
  afterEach(closeWindows);

  // Where the library keeps the focus in a dialog, Radix not looking there, the outermost took a focus
  // on what the last had hidden for one that had left it.
  it("goes back one dialog at a time, with a third over the second", async () => {
    function Deeper({ names }: { names: string[] }) {
      const [open, setOpen] = useState(false);
      const [name, ...more] = names;
      if (name === undefined) return null;
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            {name}
          </button>
          <Plain title={name} open={open} onOpenChange={setOpen}>
            <button type="button">First</button>
            <Deeper names={more} />
          </Plain>
        </>
      );
    }
    const other = openWindow();
    other.head.append(other.importNode(motion, true));
    renderThere(other, <Deeper names={["One", "Two", "Three"]} />);
    const of = (name: string) =>
      [...other.querySelectorAll("button")].find(
        (each) => each.textContent === name,
      ) as HTMLElement;
    for (const name of ["One", "Two", "Three"]) {
      act(() => of(name).focus());
      fireEvent.click(of(name));
      await settle();
    }
    expect(other.querySelectorAll("[role=dialog]")).toHaveLength(3);
    fireEvent.keyDown(other.activeElement as Element, { key: "Escape" });
    await settle();
    expect(
      other.querySelectorAll('[role=dialog][data-state="closed"]'),
    ).toHaveLength(1);
    expect(other.activeElement).toBe(of("Three"));
  });
});
