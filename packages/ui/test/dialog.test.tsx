import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Window } from "happy-dom";
import {
  type ComponentProps,
  type ReactElement,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "../src/components/confirm-dialog.tsx";
import {
  Dialog,
  DialogBody,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
  DialogTitleBar,
  DialogTrigger,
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
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../src/components/hover-card.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../src/components/sheet.tsx";
import { ToolbarButton } from "../src/components/toolbar.tsx";
import { PortalContainerContext } from "../src/lib/portal-container.ts";
import { cls } from "../src/names/index.ts";
import { byName } from "./by-name.ts";
import { drawn, partCascaded, partPx, px } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

/**
 * The release `dialog.tsx` performs for a finger (T-450, T-471) needs two
 * things happy-dom cannot produce: a shadow root that retargets `event.target`
 * to its host, and a box with room to scroll. Both are staged here, because
 * what this file grades is the origin bookkeeping between one touchstart and
 * the next, not the geometry — the real gesture over a real shadow root needs
 * a browser.
 *
 * happy-dom does not retarget at all: its `event.target` stays the node the
 * event was dispatched on, while `composedPath()` reads an internal field, so
 * an own `target` property shadows the one without disturbing the other — the
 * same pair of answers a real open shadow root gives.
 */
const HOST = "shadow-host";
const SCROLLER = "shadow-scroller";

function stageScroller(): { host: HTMLElement; scroller: HTMLElement } {
  const host = document.querySelector<HTMLElement>(`[data-testid="${HOST}"]`);
  const scroller = document.querySelector<HTMLElement>(
    `[data-testid="${SCROLLER}"]`,
  );
  if (host === null || scroller === null)
    throw new Error("dialog never opened");
  for (const [property, value] of [
    ["scrollWidth", 500],
    ["clientWidth", 100],
    ["scrollLeft", 0],
  ] as const) {
    Object.defineProperty(scroller, property, {
      value,
      configurable: true,
      writable: true,
    });
  }
  return { host, scroller };
}

function touch(x: number, y: number, identifier: number, target: EventTarget) {
  return new Touch({ identifier, target, clientX: x, clientY: y });
}

/**
 * One touch event, dispatched on the scroller but claiming the host as its
 * target, which is what the lock and the release both read.
 */
function sendTouch(
  type: "touchstart" | "touchmove" | "touchend",
  points: Touch[],
  { host, scroller }: { host: HTMLElement; scroller: HTMLElement },
) {
  const event = new TouchEvent(type, {
    bubbles: true,
    cancelable: true,
    touches: points,
    targetTouches: points,
    changedTouches: points,
  });
  Object.defineProperty(event, "target", { value: host, configurable: true });
  fireEvent(scroller, event);
}

function openDialog() {
  return render(
    <Dialog open>
      <DialogContent>
        <DialogTitle>Revision</DialogTitle>
        <div data-testid={HOST}>
          <div data-testid={SCROLLER} style={{ overflowX: "scroll" }}>
            a very long line
          </div>
        </div>
      </DialogContent>
    </Dialog>,
  );
}

/** Touchmoves the release let through to the document — the lock's reach. */
function countArrivals(): { count: () => number; stop: () => void } {
  let arrived = 0;
  const listener = () => {
    arrived += 1;
  };
  window.addEventListener("touchmove", listener);
  return {
    count: () => arrived,
    stop: () => window.removeEventListener("touchmove", listener),
  };
}

describe("a sideways drag inside a dialog's shadow scroller", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it("stays released after a second finger joins and leaves (T-490)", () => {
    const view = openDialog();
    cleanups.push(() => view.unmount());
    const nodes = stageScroller();
    const window_ = countArrivals();
    cleanups.push(window_.stop);

    const first = (x: number) => touch(x, 100, 1, nodes.host);
    sendTouch("touchstart", [first(300)], nodes);
    sendTouch("touchmove", [first(280)], nodes);
    expect(window_.count()).toBe(0);

    // The interlude: a second finger lands and lifts again, with the first
    // never leaving the glass.
    sendTouch(
      "touchstart",
      [first(280), touch(120, 300, 2, nodes.host)],
      nodes,
    );
    sendTouch("touchend", [first(280)], nodes);

    sendTouch("touchmove", [first(240)], nodes);
    expect(window_.count()).toBe(0);
  });

  it("still stands down while two fingers are on the glass", () => {
    const view = openDialog();
    cleanups.push(() => view.unmount());
    const nodes = stageScroller();
    const window_ = countArrivals();
    cleanups.push(window_.stop);

    const first = (x: number) => touch(x, 100, 1, nodes.host);
    sendTouch("touchstart", [first(300)], nodes);
    sendTouch(
      "touchstart",
      [first(300), touch(120, 300, 2, nodes.host)],
      nodes,
    );
    sendTouch("touchmove", [first(260), touch(140, 300, 2, nodes.host)], nodes);

    // The lock answers a pinch before it asks about scrollers, so this one has
    // to reach it rather than be handed past it.
    expect(window_.count()).toBe(1);
  });
});

async function openMenu() {
  render(
    <DropdownMenu>
      <DropdownMenuTrigger>Status</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>Backlog</DropdownMenuItem>
        <DropdownMenuItem>In Progress</DropdownMenuItem>
        <DropdownMenuItem>Shipped</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
  );
  const trigger = screen.getByRole("button", { name: "Status" });
  fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
  await waitFor(() => expect(screen.getByRole("menu")).toBeTruthy());
  return trigger;
}

async function openPopover() {
  render(
    <Popover>
      <PopoverTrigger>Edit labels</PopoverTrigger>
      <PopoverContent>
        <button type="button">bug</button>
      </PopoverContent>
    </Popover>,
  );
  const trigger = screen.getByRole("button", { name: "Edit labels" });
  fireEvent.click(trigger);
  await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
  return trigger;
}

/** Record every focus() the restore makes, arguments included. */
function watchFocus(element: HTMLElement) {
  const calls: (FocusOptions | undefined)[] = [];
  const original = element.focus.bind(element);
  element.focus = (options?: FocusOptions) => {
    calls.push(options);
    original(options);
  };
  return calls;
}

describe.each([
  ["dropdown menu", openMenu],
  ["popover", openPopover],
])("%s focus restore", (_name, open) => {
  it("hands focus back to the trigger on close", async () => {
    const trigger = await open();

    fireEvent.keyDown(document, { key: "Escape" });

    // Compare the element itself: `document.activeElement?.something` passes
    // vacuously while focus is nowhere, which is the failure being guarded —
    // taking the restore over from Radix is what could drop it on the floor.
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("restores without letting the browser scroll the trigger into view", async () => {
    const trigger = await open();
    const calls = watchFocus(trigger);

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(trigger));

    // happy-dom has no layout, so the scroll itself is unobservable here and
    // only the argument that suppresses it can be asserted. Radix's own
    // restore passes none, which is what sends the page travelling; the
    // viewport-level version of this needs a browser.
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every((options) => options?.preventScroll === true)).toBe(
      true,
    );
  });
});

describe("overlay focus restore stands aside for an outside interaction", () => {
  it("leaves focus in the field a click outside the popover moved it to", async () => {
    render(
      <>
        <Popover>
          <PopoverTrigger>Edit labels</PopoverTrigger>
          <PopoverContent>
            <button type="button">bug</button>
          </PopoverContent>
        </Popover>
        <textarea aria-label="Write a comment" />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit labels" }));
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());

    // A popover is non-modal: the click reaches the textarea and focuses it
    // before the dismissal is even decided. Pulling focus back to the trigger
    // from here is what takes a phone's keyboard down under the user.
    const field = screen.getByLabelText("Write a comment");
    field.focus();
    fireEvent.pointerDown(field, { button: 0, pointerType: "mouse" });
    fireEvent.pointerUp(field, { button: 0, pointerType: "mouse" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    expect(document.activeElement).toBe(field);
  });

  // The popover's rule deliberately does not transfer to the menu. A menu is
  // modal, so its layer puts `pointer-events: none` on the body and the
  // element under an outside right click never receives it — the pointerdown
  // lands on `html`, focus never leaves the menu, and there is nothing the
  // user placed to preserve. Standing aside for Radix here buys
  // `document.body` instead, measured in Chromium both ways on T-388. The
  // restore stays, and this pins that it does.
  it("still restores the trigger after a right click outside the menu", async () => {
    render(
      <>
        <DropdownMenu>
          <DropdownMenuTrigger>Status</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>Backlog</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <textarea aria-label="Write a comment" />
      </>,
    );
    const trigger = screen.getByRole("button", { name: "Status" });
    fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
    await waitFor(() => expect(screen.getByRole("menu")).toBeTruthy());

    const field = screen.getByLabelText("Write a comment");
    field.focus();
    fireEvent.pointerDown(field, { button: 2, pointerType: "mouse" });
    fireEvent.pointerUp(field, { button: 2, pointerType: "mouse" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

    expect(document.activeElement).toBe(trigger);
  });
});

/**
 * A row that opens an overlay through `open` alone, with no Trigger. With
 * `pick`, the caller picks the first focus in `onOpenAutoFocus`, the way Radix
 * documents: a field inside, or the content itself, as AttachmentViewer does
 * over a title bar's search.
 */
function OpenedByState({
  as,
  pick,
}: {
  as: "dialog" | "sheet";
  pick?: "field" | "content";
}) {
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const Root = as === "dialog" ? Dialog : Sheet;
  const Content = as === "dialog" ? DialogContent : SheetContent;
  const Title = as === "dialog" ? DialogTitle : SheetTitle;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        notes.txt
      </button>
      <Root open={open} onOpenChange={setOpen}>
        <Content
          aria-describedby={undefined}
          onOpenAutoFocus={
            pick === undefined
              ? undefined
              : (event) => {
                  event.preventDefault();
                  if (pick === "field") field.current?.focus();
                  else (event.currentTarget as HTMLElement).focus();
                }
          }
        >
          <Title>notes.txt</Title>
          {pick === "field" && <input ref={field} aria-label="Name" />}
        </Content>
      </Root>
    </>
  );
}

describe.each(["dialog", "sheet"] as const)(
  "%s opened without a trigger",
  (as) => {
    it("hands focus back to what opened it on close (UI-183)", async () => {
      render(<OpenedByState as={as} />);
      const row = screen.getByRole("button", { name: "notes.txt" });
      row.focus();
      fireEvent.click(row);
      await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
      const calls = watchFocus(row);

      fireEvent.keyDown(document, { key: "Escape" });

      await waitFor(() => expect(document.activeElement).toBe(row));
      expect(calls.every((options) => options?.preventScroll === true)).toBe(
        true,
      );
    });

    // happy-dom's click moves no focus, which is Safari's press on a button
    // or a link, and any browser's on an image.
    it("hands focus back to a control its press left unfocused (UI-249)", async () => {
      render(<OpenedByState as={as} />);
      const row = screen.getByRole("button", { name: "notes.txt" });
      expect(document.activeElement).toBe(document.body);
      fireEvent.pointerDown(row);
      fireEvent.click(row);
      await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());

      fireEvent.keyDown(document, { key: "Escape" });

      await waitFor(() => expect(document.activeElement).toBe(row));
    });

    it("hands it to the control, not to the box Safari focuses round it (UI-249)", async () => {
      render(
        <div tabIndex={-1} data-testid="box">
          <OpenedByState as={as} />
        </div>,
      );
      const row = screen.getByRole("button", { name: "notes.txt" });
      fireEvent.pointerDown(row);
      screen.getByTestId("box").focus();
      fireEvent.click(row);
      await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());

      fireEvent.keyDown(document, { key: "Escape" });

      await waitFor(() => expect(document.activeElement).toBe(row));
    });

    // The opener is read while it still holds the focus: after the caller's
    // handler it read the field, gone on close, and the focus fell on <body>.
    it.each([
      ["a field inside", "field"],
      ["the content itself", "content"],
    ] as const)(
      "hands focus back to what opened it when the caller focuses %s first",
      async (_name, pick) => {
        render(<OpenedByState as={as} pick={pick} />);
        const row = screen.getByRole("button", { name: "notes.txt" });
        row.focus();
        fireEvent.click(row);
        await waitFor(() =>
          expect(document.activeElement).toBe(
            pick === "field"
              ? screen.getByLabelText("Name")
              : screen.getByRole("dialog"),
          ),
        );

        fireEvent.keyDown(document, { key: "Escape" });

        await waitFor(() => expect(document.activeElement).toBe(row));
      },
    );

    it("forgets a press once the focus has moved on", async () => {
      render(
        <>
          <OpenedByState as={as} />
          <input aria-label="Comment" />
        </>,
      );
      const row = screen.getByRole("button", { name: "notes.txt" });
      const field = screen.getByLabelText("Comment");
      fireEvent.pointerDown(row);
      field.focus();
      field.blur();
      fireEvent.click(row);
      await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());

      fireEvent.keyDown(document, { key: "Escape" });

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(document.activeElement).toBe(document.body);
    });
  },
);

it("still hands a dialog's focus to its trigger", async () => {
  render(
    <Dialog>
      <DialogTrigger>Rename</DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Rename</DialogTitle>
      </DialogContent>
    </Dialog>,
  );
  const trigger = screen.getByRole("button", { name: "Rename" });
  trigger.focus();
  fireEvent.click(trigger);
  await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());

  fireEvent.keyDown(document, { key: "Escape" });

  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

// The docs' header Search opens the site's nav sheet, whose Trigger is its
// Menu button, and the sheet focuses its search box.
it("hands a sheet's focus back to what opened it, not to its trigger, when it picks its first focus", async () => {
  function SearchOrMenu() {
    const [open, setOpen] = useState(false);
    const field = useRef<HTMLInputElement>(null);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Search
        </button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger>Menu</SheetTrigger>
          <SheetContent
            aria-describedby={undefined}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              field.current?.focus();
            }}
          >
            <SheetTitle>Site</SheetTitle>
            <input ref={field} aria-label="Search the site" />
          </SheetContent>
        </Sheet>
      </>
    );
  }
  render(<SearchOrMenu />);
  const search = screen.getByRole("button", { name: "Search" });
  search.focus();
  fireEvent.click(search);
  await waitFor(() =>
    expect(document.activeElement).toBe(
      screen.getByLabelText("Search the site"),
    ),
  );

  fireEvent.keyDown(document, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(search));
});

/** A menu whose item opens an overlay through `open` alone, as a ⋯'s "Delete forever…" does. */
function OpenedFromMenu({
  as,
  sub = false,
  backToTree = false,
}: {
  as: "dialog" | "sheet";
  sub?: boolean;
  /** The menu hands the focus elsewhere as it closes, as a tree's row menu hands it to the tree. */
  backToTree?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const Root = as === "dialog" ? Dialog : Sheet;
  const Content = as === "dialog" ? DialogContent : SheetContent;
  const Title = as === "dialog" ? DialogTitle : SheetTitle;
  const item = (
    <DropdownMenuItem onSelect={() => setOpen(true)}>
      Delete forever…
    </DropdownMenuItem>
  );
  return (
    <>
      {backToTree && <textarea aria-label="Rows" />}
      <DropdownMenu>
        <DropdownMenuTrigger>More</DropdownMenuTrigger>
        <DropdownMenuContent
          onCloseAutoFocus={
            backToTree
              ? (event) => {
                  event.preventDefault();
                  screen.getByLabelText("Rows").focus();
                }
              : undefined
          }
        >
          <DropdownMenuItem>Forward</DropdownMenuItem>
          {sub ? (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Danger</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>{item}</DropdownMenuSubContent>
            </DropdownMenuSub>
          ) : (
            item
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Root open={open} onOpenChange={setOpen}>
        <Content aria-describedby={undefined}>
          <Title>Delete forever?</Title>
        </Content>
      </Root>
    </>
  );
}

describe.each(["dialog", "sheet"] as const)(
  "%s opened from a menu item",
  (as) => {
    // The item had the focus as it opened the overlay, and went with the
    // menu: the menu's trigger is where the focus was before it.
    it("hands focus back to the menu's trigger on close (UI-339)", async () => {
      render(<OpenedFromMenu as={as} />);
      const trigger = screen.getByRole("button", { name: "More" });
      fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
      const item = await screen.findByRole("menuitem", {
        name: "Delete forever…",
      });
      item.focus();
      fireEvent.keyDown(item, { key: "Enter" });
      await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      expect(item.isConnected).toBe(false);

      fireEvent.keyDown(document, { key: "Escape" });

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await waitFor(() => expect(document.activeElement).toBe(trigger));
    });

    it("hands it to the menu's trigger from a submenu's item too", async () => {
      render(<OpenedFromMenu as={as} sub />);
      const trigger = screen.getByRole("button", { name: "More" });
      fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
      const danger = await screen.findByRole("menuitem", { name: "Danger" });
      danger.focus();
      fireEvent.keyDown(danger, { key: "ArrowRight" });
      const item = await screen.findByRole("menuitem", {
        name: "Delete forever…",
      });
      item.focus();
      fireEvent.keyDown(item, { key: "Enter" });
      await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

      fireEvent.keyDown(document, { key: "Escape" });

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await waitFor(() => expect(document.activeElement).toBe(trigger));
    });

    it("hands it to where the menu handed it, when that was not the trigger", async () => {
      render(<OpenedFromMenu as={as} backToTree />);
      const trigger = screen.getByRole("button", { name: "More" });
      fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
      const item = await screen.findByRole("menuitem", {
        name: "Delete forever…",
      });
      item.focus();
      fireEvent.keyDown(item, { key: "Enter" });
      await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      // The menu's own restore, a task after it went: the dialog keeps the focus.
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(screen.getByRole("dialog").contains(document.activeElement)).toBe(
        true,
      );

      fireEvent.keyDown(document, { key: "Escape" });

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByLabelText("Rows")),
      );
    });
  },
);

/** Two rows, the first deleted once a confirm says so, which takes its button away. */
function DeletedRow() {
  const [rows, setRows] = useState(["draft.md", "notes.txt"]);
  const [open, setOpen] = useState(false);
  const next = useRef<HTMLButtonElement>(null);
  return (
    <>
      {rows.map((name) => (
        <button
          key={name}
          ref={name === "notes.txt" ? next : undefined}
          type="button"
          onClick={() => setOpen(true)}
        >
          {name}
        </button>
      ))}
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Delete draft.md?"
        confirmLabel="Delete"
        onConfirm={() => {
          setRows((all) => all.slice(1));
          setOpen(false);
        }}
        onCloseAutoFocus={(event) => {
          if (rows[0] === "draft.md") return;
          event.preventDefault();
          next.current?.focus();
        }}
      />
    </>
  );
}

describe("a confirm whose action takes its opener away", () => {
  it("hands the focus where its caller sends it as it closes", async () => {
    render(<DeletedRow />);
    const row = screen.getByRole("button", { name: "draft.md" });
    row.focus();
    fireEvent.click(row);
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "notes.txt" }),
      ),
    );
  });

  it("still hands it back to the opener when the caller lets it", async () => {
    render(<DeletedRow />);
    const row = screen.getByRole("button", { name: "draft.md" });
    row.focus();
    fireEvent.click(row);
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(row));
  });
});

/** A part of the page rendered into another document, asking from there. */
function AskedElsewhere({ body }: { body: HTMLElement }) {
  const [open, setOpen] = useState(false);
  return createPortal(
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Submit
      </button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Submit with 2 unanswered?"
        onConfirm={() => setOpen(false)}
        container={body}
      />
    </>,
    body,
  );
}

/**
 * The other window's document. happy-dom loads no frame, so it is a bare
 * document: it keeps its own focus apart from this one's, which is what the
 * restore has to tell apart, but shares this realm, so the `instanceof`
 * across realms that a real Picture-in-Picture window brings needs a browser.
 */
describe("a confirm portalled into another window (UI-231)", () => {
  const left = document.createElement("button");
  afterEach(() => left.remove());

  it("opens in the container, not in this document", async () => {
    const other = document.implementation.createHTMLDocument("");
    render(<AskedElsewhere body={other.body} />);
    act(() => (other.querySelector("button") as HTMLElement).click());

    await waitFor(() =>
      expect(other.querySelector("[role=dialog]")).not.toBeNull(),
    );
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("hands the focus back to its opener there, not to this window's", async () => {
    const other = document.implementation.createHTMLDocument("");
    // What last had the focus in the page the other window was opened from.
    document.body.append(left);
    left.focus();
    render(<AskedElsewhere body={other.body} />);
    const submit = other.querySelector("button") as HTMLElement;
    submit.focus();
    act(() => submit.click());
    await waitFor(() =>
      expect(other.querySelector("[role=dialog]")).not.toBeNull(),
    );
    const cancel = [...other.querySelectorAll("button")].find(
      (button) => button.textContent === "Cancel",
    ) as HTMLElement;

    act(() => cancel.click());

    await waitFor(() =>
      expect(other.querySelector("[role=dialog]")).toBeNull(),
    );
    await waitFor(() => expect(other.activeElement).toBe(submit));
    expect(document.activeElement).toBe(left);
  });

  it("hands it back to a control there its press left unfocused (UI-249)", async () => {
    const other = document.implementation.createHTMLDocument("");
    render(<AskedElsewhere body={other.body} />);
    const submit = other.querySelector("button") as HTMLElement;
    const cancel = () =>
      [...other.querySelectorAll("button")].find(
        (button) => button.textContent === "Cancel",
      ) as HTMLElement;
    const ask = async () => {
      // A bare document has no window for fireEvent to build the event in.
      submit.dispatchEvent(new Event("pointerdown", { bubbles: true }));
      act(() => submit.click());
      await waitFor(() =>
        expect(other.querySelector("[role=dialog]")).not.toBeNull(),
      );
      act(() => cancel().click());
      await waitFor(() =>
        expect(other.querySelector("[role=dialog]")).toBeNull(),
      );
    };
    // The first confirm there starts watching that window's presses.
    submit.focus();
    await ask();
    submit.blur();
    expect(other.activeElement).toBe(other.body);

    await ask();

    await waitFor(() => expect(other.activeElement).toBe(submit));
  });
});

/** A rename dialog in another window, or a sheet, opened from a trigger there. */
function RenameElsewhere({
  body,
  as,
  ...props
}: { body: HTMLElement; as: "dialog" | "sheet" } & Pick<
  ComponentProps<typeof DialogContent>,
  "onPointerDownOutside" | "onInteractOutside"
> &
  Pick<ComponentProps<typeof Dialog>, "onOpenChange">) {
  const [line, setLine] = useState(true);
  const { onOpenChange, ...outside } = props;
  const inside = (
    <>
      <input aria-label="Name" defaultValue="orzui" />
      {line && <p>Taken by another project</p>}
      <button type="button" onClick={() => setLine(false)}>
        Clear
      </button>
    </>
  );
  return createPortal(
    as === "dialog" ? (
      <Dialog onOpenChange={onOpenChange}>
        <DialogTrigger>Rename</DialogTrigger>
        <DialogContent container={body} {...outside}>
          <DialogTitle>Rename project</DialogTitle>
          {inside}
        </DialogContent>
      </Dialog>
    ) : (
      // Its container is the one of the root it is in.
      <PortalContainerContext.Provider value={body}>
        <Sheet onOpenChange={onOpenChange}>
          <SheetTrigger>Rename</SheetTrigger>
          <SheetContent {...outside}>
            <SheetTitle>Rename project</SheetTitle>
            {inside}
          </SheetContent>
        </Sheet>
      </PortalContainerContext.Provider>
    ),
    body,
  );
}

/**
 * Another happy-dom window, for what Radix does with this window's document
 * while its dialog is in that one's. It shares this realm, so its press on
 * the scrim is one Radix would handle too; that it is handled once is what
 * keeps a Radix that judges it across realms from closing the dialog twice.
 */
describe.each(["dialog", "sheet"] as const)(
  "a %s portalled into another window (UI-232, UI-640)",
  (as) => {
    const windows: Window[] = [];
    afterEach(async () => {
      // Unmounted first: a closed window's document no longer gives the
      // portal back.
      cleanup();
      for (const other of windows.splice(0)) await other.happyDOM.close();
    });

    async function open(
      props: Omit<Parameters<typeof RenameElsewhere>[0], "body" | "as"> = {},
    ) {
      const view = new Window();
      windows.push(view);
      const other = view.document as unknown as Document;
      render(<RenameElsewhere body={other.body} as={as} {...props} />);
      const trigger = other.querySelector("button") as HTMLElement;
      trigger.focus();
      act(() => trigger.click());
      await waitFor(() =>
        expect(other.querySelector("[role=dialog]")).not.toBeNull(),
      );
      const field = other.querySelector("input") as HTMLInputElement;
      const scrim = other.querySelector(
        `[data-slot=${as}-overlay]`,
      ) as HTMLElement;
      // Radix listens for a press outside from the next task on.
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
      return { other, trigger, field, scrim };
    }

    it("opens with the focus on its first field there", async () => {
      const { other, field } = await open();
      await waitFor(() => expect(other.activeElement).toBe(field));
    });

    it("brings Tab round from its last control to its first, and back", async () => {
      const { other, field } = await open();
      const close = other.querySelector(
        `[data-slot=${as}-content] > [data-slot=${as}-close]`,
      ) as HTMLElement;
      close.focus();

      fireEvent.keyDown(close, { key: "Tab" });
      expect(other.activeElement).toBe(field);

      fireEvent.keyDown(field, { key: "Tab", shiftKey: true });
      expect(other.activeElement).toBe(close);
    });

    it("sends the focus back when it lands behind the dialog", async () => {
      const { other, trigger, field } = await open();
      await waitFor(() => expect(other.activeElement).toBe(field));

      act(() => trigger.focus());

      expect(other.activeElement).toBe(field);
    });

    it("keeps the focus on its field when a line inside is removed", async () => {
      const { other, field } = await open();
      // Nothing holds the focus in this window, as when the button that
      // opened the other one has gone: Radix takes that for the focused node
      // having been removed.
      expect(document.activeElement).toBe(document.body);
      const clear = [...other.querySelectorAll("button")].find(
        (button) => button.textContent === "Clear",
      ) as HTMLElement;
      act(() => field.focus());
      act(() => clear.click());
      await waitFor(() => expect(other.querySelector("p")).toBeNull());
      await act(() => Promise.resolve());

      expect(other.activeElement).toBe(field);
    });

    it("closes on a press of its scrim, once", async () => {
      const onOpenChange = vi.fn();
      const onPointerDownOutside = vi.fn();
      const { other, scrim } = await open({
        onOpenChange,
        onPointerDownOutside,
      });

      fireEvent.pointerDown(scrim, { button: 0 });
      fireEvent.click(scrim);

      await waitFor(() =>
        expect(other.querySelector("[role=dialog]")).toBeNull(),
      );
      expect(onPointerDownOutside).toHaveBeenCalledTimes(1);
      expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    });

    it("stays open under a right press of its scrim, whose menu is the browser's", async () => {
      const onPointerDownOutside = vi.fn();
      const { other, scrim } = await open({ onPointerDownOutside });

      fireEvent.pointerDown(scrim, { button: 2 });
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

      expect(onPointerDownOutside).toHaveBeenCalledTimes(1);
      expect(other.querySelector("[role=dialog]")).not.toBeNull();
    });

    it("stays open when the press is prevented", async () => {
      const { other, scrim } = await open({
        onInteractOutside: (event) => event.preventDefault(),
      });

      fireEvent.pointerDown(scrim, { button: 0 });
      fireEvent.click(scrim);
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

      expect(other.querySelector("[role=dialog]")).not.toBeNull();
    });

    it("locks scrolling in its own window, not in this one", async () => {
      const { other, scrim } = await open();
      expect(other.documentElement.style.overflow).toBe("hidden");
      expect(document.body.hasAttribute("data-scroll-locked")).toBe(false);

      fireEvent.pointerDown(scrim, { button: 0 });
      fireEvent.click(scrim);

      await waitFor(() =>
        expect(other.querySelector("[role=dialog]")).toBeNull(),
      );
      expect(other.documentElement.style.overflow).toBe("");
    });
  },
);

/** The part drawn with `data-slot={slot}`, once it is there. */
const shownPart = (slot: string) =>
  waitFor(() => {
    const el = document.querySelector(`[data-slot="${slot}"]`);
    if (el === null) throw new Error(`no ${slot} yet`);
    return el;
  });

// An overlay's duration is meant for its open/close keyframes; with the
// initial `transition-property: all` it would also ease every size change
// made while the overlay is open.
describe("overlay contents ease nothing while open", () => {
  const overlays: [string, ReactElement][] = [
    [
      "dialog-content",
      <Dialog key="dialog" defaultOpen>
        <DialogContent>
          <DialogTitle>Viewer</DialogTitle>
        </DialogContent>
      </Dialog>,
    ],
    [
      "popover-content",
      <Popover key="popover" defaultOpen>
        <PopoverTrigger>Files</PopoverTrigger>
        <PopoverContent>list</PopoverContent>
      </Popover>,
    ],
    [
      "dropdown-menu-content",
      <DropdownMenu key="menu" defaultOpen>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Rename</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    ],
  ];
  for (const [slot, element] of overlays) {
    it(`${slot} sets transition-none beside the keyframe duration`, async () => {
      render(element);
      const el = await shownPart(slot);
      expect(partCascaded(el, "transition-duration")).toBeDefined();
      expect(partCascaded(el, "transition-property")).toBe(
        drawn("dialog-content", "transition-none", "transition-property"),
      );
    });
  }
});

// A code block or a fade inside paints the ground it sits on, which in an
// overlay is the overlay's fill rather than the page's.
describe("overlay contents hand their fill down as the ground", () => {
  const overlays: [string, ReactElement][] = [
    [
      "dialog-content",
      <Dialog key="dialog" defaultOpen>
        <DialogContent>
          <DialogTitle>Viewer</DialogTitle>
        </DialogContent>
      </Dialog>,
    ],
    [
      "sheet-content",
      <Sheet key="sheet" defaultOpen>
        <SheetContent>
          <SheetTitle>Menu</SheetTitle>
        </SheetContent>
      </Sheet>,
    ],
    [
      "popover-content",
      <Popover key="popover" defaultOpen>
        <PopoverTrigger>Files</PopoverTrigger>
        <PopoverContent>list</PopoverContent>
      </Popover>,
    ],
    [
      "hover-card-content",
      <HoverCard key="hover-card" defaultOpen>
        <HoverCardTrigger>alice</HoverCardTrigger>
        <HoverCardContent>profile</HoverCardContent>
      </HoverCard>,
    ],
  ];
  for (const [slot, element] of overlays) {
    it(`${slot} sets --orz-background to the popover colour`, async () => {
      render(element);
      const el = await shownPart(slot);
      expect(partCascaded(el, "--orz-background")).toBe(
        drawn(
          "dialog-content",
          "[--orz-background:var(--orz-popover)]",
          "--orz-background",
        ),
      );
    });
  }
});

// A field's focus ring is drawn outside it, which a scroller clips: a body
// leaves it room at its first and last lines. happy-dom lays nothing out, so
// the cascade that makes the room is what is read.
describe("overlay bodies leave a focus ring room above and below", () => {
  const body = (slot: string) => {
    const el = document.querySelector(`[data-slot="${slot}"]`);
    if (el === null) throw new Error(`no ${slot}`);
    return el;
  };

  it("pads a dialog's body into the dialog's gaps, so its content stays put", async () => {
    render(
      <Dialog defaultOpen>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Rename</DialogTitle>
          <DialogBody>
            <input aria-label="Name" />
          </DialogBody>
        </DialogContent>
      </Dialog>,
    );
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());

    for (const side of ["top", "bottom"]) {
      expect(partCascaded(body("dialog-body"), `padding-${side}`), side).toBe(
        drawn("dialog-body", "py-1", `padding-${side}`),
      );
      expect(partCascaded(body("dialog-body"), `margin-${side}`), side).toBe(
        drawn("dialog-body", "-my-1", `margin-${side}`),
      );
    }
  });

  // A sheet has no padding for a margin to reach into, and a caller that
  // sets its parts edge to edge would have it overlap the part above.
  it("pads a sheet's body with no margin out", async () => {
    render(
      <Sheet defaultOpen>
        <SheetContent aria-describedby={undefined} className="gap-0">
          <SheetTitle>Rename</SheetTitle>
          <SheetBody>
            <input aria-label="Name" />
          </SheetBody>
          <SheetFooter />
        </SheetContent>
      </Sheet>,
    );
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());

    for (const side of ["top", "bottom"]) {
      expect(partCascaded(body("sheet-body"), `padding-${side}`), side).toBe(
        drawn("sheet-body", "py-1", `padding-${side}`),
      );
      expect(
        partCascaded(body("sheet-body"), `margin-${side}`),
        side,
      ).toBeUndefined();
    }
    // The last thing in the sheet, it leaves the room the sheet's foot needs.
    document.querySelector("[data-slot=sheet-footer]")?.remove();
    expect(partCascaded(body("sheet-body"), "padding-bottom")).toBe(
      drawn("sheet-body", "pb-5", "padding-bottom"),
    );
  });
});

// The X and a title bar's commands are placed by numbers of their own, which have to come to the
// middle of the title's line whatever height a pointer or a finger gives them.
describe("a dialog's title row", () => {
  it.each([
    ["a pointer", {}],
    ["a finger", { touch: true }],
  ] as const)(
    "has the X on the middle of the title's line under %s",
    (_, on) => {
      render(
        <Dialog open>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Rename</DialogTitle>
          </DialogContent>
        </Dialog>,
      );
      const content = screen.getByRole("dialog");
      const x = screen.getByRole("button", { name: "Close" });
      const line =
        partPx(content, "padding-top") +
        px("var(--orz-text-title--line-height)") / 2;
      expect(partPx(x, "top", on) + partPx(x, "height", on) / 2).toBe(line);
    },
  );

  // A sheet's title stands where a dialog's does, but in the theme editor, whose head is closer.
  it.each([
    ["a sheet", "a pointer", {}, "", ""],
    ["a sheet", "a finger", { touch: true }, "", ""],
    [
      "the theme editor",
      "a pointer",
      {},
      cls("orz-theme-editor"),
      cls("orz-theme-editor-header"),
    ],
    [
      "the theme editor",
      "a finger",
      { touch: true },
      cls("orz-theme-editor"),
      cls("orz-theme-editor-header"),
    ],
  ] as const)(
    "has the X on the middle of %s's title under %s",
    (_, __, on, content, header) => {
      render(
        <Sheet open>
          <SheetContent aria-describedby={undefined} className={content}>
            <SheetHeader className={header}>
              <SheetTitle>Rename</SheetTitle>
            </SheetHeader>
          </SheetContent>
        </Sheet>,
      );
      const head = document.querySelector(
        "[data-slot=sheet-header]",
      ) as Element;
      const x = screen.getByRole("button", { name: "Close" });
      expect(partPx(x, "top", on) + partPx(x, "height", on) / 2).toBe(
        partPx(head, "padding-top") +
          px("var(--orz-text-title--line-height)") / 2,
      );
    },
  );

  it.each([
    ["a pointer", {}],
    ["a finger", { touch: true }],
  ] as const)(
    "is as tall in a bar as alone, and as far down, under %s",
    async (_, on) => {
      const layout = stubToolbarLayout(1000);
      try {
        render(
          <Dialog open>
            <DialogContent showCloseButton={false} aria-describedby={undefined}>
              <DialogTitleBar aria-label="report.pdf">
                <DialogTitle>report.pdf</DialogTitle>
                <DialogCloseButton />
              </DialogTitleBar>
            </DialogContent>
          </Dialog>,
        );
        await act(async () => {});
        const bar = screen.getByRole("toolbar", { name: "report.pdf" });
        const x = screen.getByRole("button", { name: "Close" });
        const room = [
          "margin-top",
          "margin-bottom",
          "padding-top",
          "padding-bottom",
        ]
          .map((side) => partPx(bar, side, on))
          .reduce((sum, each) => sum + each, 0);
        expect(partPx(bar, "margin-top", on)).toBe(
          partPx(bar, "margin-bottom", on),
        );
        expect(room + partPx(x, "height", on)).toBe(
          px("var(--orz-text-title--line-height)"),
        );
      } finally {
        layout.restore();
      }
    },
  );
});

describe("a DialogTitleBar short of room", () => {
  let layout: ReturnType<typeof stubToolbarLayout>;
  afterEach(() => layout.restore());

  function Viewer() {
    return (
      <Dialog open>
        <DialogContent showCloseButton={false} aria-describedby={undefined}>
          <DialogTitleBar aria-label="report.pdf">
            <DialogTitle>report.pdf</DialogTitle>
            <ToolbarButton aria-label="Download">
              <svg aria-hidden />
            </ToolbarButton>
            <ToolbarButton aria-label="Share">
              <svg aria-hidden />
            </ToolbarButton>
            <DialogCloseButton />
          </DialogTitleBar>
        </DialogContent>
      </Dialog>
    );
  }
  const settle = () => act(async () => {});
  const close = () => screen.getByRole("button", { name: "Close" });
  const more = () =>
    document.querySelector<HTMLElement>("[data-slot=toolbar-overflow-trigger]");

  it("rests its commands in quiet ink, unruled, its title in ink", async () => {
    layout = stubToolbarLayout(1000);
    render(<Viewer />);
    await settle();
    const bar = screen.getByRole("toolbar", { name: "report.pdf" });
    for (const [property, from] of [
      ["color", "text-muted-foreground"],
      ["margin-left", "-ml-5"],
      ["padding-left", "pl-5"],
    ] as const)
      expect(partCascaded(bar, property), property).toBe(
        drawn("dialog-title-bar", from, property),
      );
    expect(partCascaded(bar, "border-bottom-width")).toBeUndefined();
    const title = document.querySelector("[data-slot=dialog-title]");
    if (title === null) throw new Error("no title");
    expect(title.hasAttribute("data-in-bar")).toBe(true);
    expect(partCascaded(title, "color")).toBe(
      drawn("dialog-title", "text-foreground", "color"),
    );
    // Its words are cut on a line one font size tall: the padding widens the
    // clip to their descenders, the margin gives the height back.
    const words = title.querySelector("[data-slot=toolbar-item-text]");
    if (words === null) throw new Error("no title text");
    for (const [property, from] of [
      ["padding-top", "py-1"],
      ["padding-bottom", "py-1"],
      ["margin-top", "-my-1"],
      ["margin-bottom", "-my-1"],
    ] as const)
      expect(partCascaded(words, property), property).toBe(
        drawn("dialog-title-text", from, property),
      );
  });

  it("moves its commands into a ⋯ before the X, which stays", async () => {
    // The title (its marker and 10 characters) 86px, and three 24px buttons.
    layout = stubToolbarLayout(86 + 3 * 24);
    render(<Viewer />);
    await settle();
    const bar = screen.getByRole("toolbar", { name: "report.pdf" });
    expect(bar.dataset.slot).toBe("dialog-title-bar");
    expect(more()).toBeNull();
    await layout.resize(140);
    const trigger = more();
    expect(trigger).not.toBeNull();
    expect(byName("button", "Download").hasAttribute("data-overflowed")).toBe(
      true,
    );
    expect(close().closest("[data-overflowed]")).toBeNull();
    expect(
      (trigger as HTMLElement).compareDocumentPosition(close()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("holds its controls and the X in one arrow-key order", async () => {
    layout = stubToolbarLayout(1000);
    render(<Viewer />);
    await settle();
    act(() => screen.getByRole("button", { name: "Download" }).focus());
    const arrow = async () => {
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: "ArrowRight",
      });
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    };
    await arrow();
    await arrow();
    expect(document.activeElement).toBe(close());
    expect(close().tabIndex).toBe(0);
    expect(screen.getByRole("button", { name: "Download" }).tabIndex).toBe(-1);
  });
});
