import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../src/components/hover-card.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarOverflow,
} from "../src/components/toolbar.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/tooltip.tsx";
import { closeWindows, openWindow, renderThere } from "./other-window.tsx";

const shown = (doc: Document, slot = "tooltip-content") =>
  [...doc.querySelectorAll(`[data-slot="${slot}"]`)]
    .filter((el) => el.getAttribute("data-state") !== "closed")
    .map((el) => el.firstChild?.textContent);

const named = (doc: Document, name: string) =>
  [...doc.querySelectorAll<HTMLElement>("button, a, input, [role=menuitem]")]
    .filter((el) => !el.closest("[data-slot=tooltip-content]"))
    .find(
      (el) =>
        (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
    ) as HTMLElement;

/** A whole press, as a browser sends it: a mouse's or a finger's. */
function press(el: HTMLElement, pointerType: string) {
  const at = { pointerType, button: 0, pointerId: 1, detail: 1 };
  fireEvent.pointerDown(el, at);
  fireEvent.pointerUp(el, at);
  fireEvent.click(el, at);
}
/** Once the menu has gone, and what its closing does with the focus is done. */
async function closed(doc: Document) {
  await waitFor(() => expect(doc.querySelector("[role=menu]")).toBeNull());
  await settle();
}
const settle = () => act(() => new Promise((done) => setTimeout(done, 50)));
const key = (el: Element, name: string) => fireEvent.keyDown(el, { key: name });

// What a test's last act was stays with the document; each starts as a page just opened, from keys.
beforeEach(() => {
  key(document.body, "Tab");
});
afterEach(closeWindows);

function Menu() {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button type="button">More</button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>More actions</TooltipContent>
      </Tooltip>
      <DropdownMenuContent>
        <DropdownMenuItem>Archive</DropdownMenuItem>
      </DropdownMenuContent>
    </TooltipProvider>
  );
}

describe("a menu's button with a tooltip (UI-606)", () => {
  const draw = () =>
    render(
      <DropdownMenu>
        <Menu />
      </DropdownMenu>,
    );

  it.each(["touch", "mouse"])(
    "has the focus back without its tooltip once a %s picked",
    async (pointerType) => {
      draw();
      press(named(document, "More"), pointerType);
      await waitFor(() => expect(named(document, "Archive")).toBeDefined());

      press(named(document, "Archive"), pointerType);

      await closed(document);
      expect(document.activeElement).toBe(named(document, "More"));
      expect(shown(document)).toEqual([]);
    },
  );

  it("opens its tooltip with the focus back once a key picked", async () => {
    draw();
    act(() => named(document, "More").focus());
    key(named(document, "More"), "Enter");
    await waitFor(() => expect(named(document, "Archive")).toBeDefined());

    key(named(document, "Archive"), "Enter");

    await closed(document);
    expect(document.activeElement).toBe(named(document, "More"));
    expect(shown(document)).toEqual(["More actions"]);
  });
});

describe("a toolbar's ⋯ (UI-606)", () => {
  const draw = () =>
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Reply">
          <svg aria-hidden />
        </ToolbarButton>
        <ToolbarOverflow>
          <DropdownMenuItem>Archive</DropdownMenuItem>
        </ToolbarOverflow>
      </Toolbar>,
    );

  it("has the focus back without its tooltip once a finger picked", async () => {
    draw();
    press(named(document, "More actions"), "touch");
    await waitFor(() => expect(named(document, "Archive")).toBeDefined());
    press(named(document, "Archive"), "touch");
    await closed(document);
    expect(document.activeElement).toBe(named(document, "More actions"));
    expect(shown(document)).toEqual([]);
  });

  it("opens its tooltip when a key moves the focus to it after a press", () => {
    draw();
    press(named(document, "Reply"), "touch");
    act(() => {
      key(document.body, "ArrowRight");
      named(document, "More actions").focus();
    });
    expect(shown(document)).toEqual(["More actions"]);
  });
});

describe("what counts as a press (UI-606)", () => {
  const draw = () =>
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button">Archive</button>
          </TooltipTrigger>
          <TooltipContent>Archive it</TooltipContent>
        </Tooltip>
        <input aria-label="Name" />
        <button type="button">Elsewhere</button>
      </TooltipProvider>,
    );

  it("keeps a tooltip shut for the focus a finger's own tap brings", () => {
    draw();
    const button = named(document, "Archive");
    // A finger's focus comes once it has lifted.
    fireEvent.pointerDown(button, { pointerType: "touch" });
    fireEvent.pointerUp(button, { pointerType: "touch" });
    act(() => button.focus());
    expect(shown(document)).toEqual([]);
  });

  it.each([
    ["Enter typed into a field", "Name", "Enter"],
    ["a letter typed into a field", "Name", "a"],
    ["a modifier held", "Elsewhere", "Shift"],
  ])("is not undone by %s", (_, on, name) => {
    draw();
    press(named(document, "Elsewhere"), "touch");
    key(named(document, on), name);
    act(() => named(document, "Archive").focus());
    expect(shown(document)).toEqual([]);
  });

  it.each([
    ["Tab", "Name"],
    ["Escape", "Name"],
    ["Enter", "Elsewhere"],
  ])("is by %s on %s", (name, on) => {
    draw();
    press(named(document, "Elsewhere"), "touch");
    key(named(document, on), name);
    act(() => named(document, "Archive").focus());
    expect(shown(document)).toEqual(["Archive it"]);
  });

  it("still opens for a mouse resting on the button after a press", async () => {
    draw();
    press(named(document, "Archive"), "mouse");
    fireEvent.pointerMove(named(document, "Archive"), { pointerType: "mouse" });
    await waitFor(() => expect(shown(document)).toEqual(["Archive it"]));
  });

  it("keeps the caller's onFocus and ref", () => {
    const heard: string[] = [];
    let node: HTMLElement | null = null;
    render(
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger
            ref={(el) => {
              node = el;
            }}
            onFocus={(event) => heard.push(String(event.defaultPrevented))}
          >
            Archive
          </TooltipTrigger>
          <TooltipContent>Archive it</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );
    press(document.body, "touch");
    act(() => named(document, "Archive").focus());
    expect(heard).toEqual(["false"]);
    expect(node).toBe(named(document, "Archive"));
  });
});

describe("another window (UI-606)", () => {
  const draw = () => {
    const other = openWindow();
    renderThere(
      other,
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger>Archive</TooltipTrigger>
          <TooltipContent>Archive it</TooltipContent>
        </Tooltip>
        <button type="button">Elsewhere</button>
      </TooltipProvider>,
    );
    return other;
  };

  it("goes by its own presses", () => {
    const other = draw();
    press(named(other, "Elsewhere"), "touch");
    act(() => named(other, "Archive").focus());
    expect(shown(other)).toEqual([]);
  });

  it("goes by its own keys, whatever was pressed here", () => {
    const other = draw();
    press(document.body, "touch");
    key(other.body, "Tab");
    act(() => named(other, "Archive").focus());
    expect(shown(other)).toEqual(["Archive it"]);
  });
});

describe("a dialog a press opened (UI-606)", () => {
  it("opens with its Close focused and no tooltip on it", async () => {
    press(document.body, "touch");
    render(
      <TooltipProvider>
        <Dialog open>
          <DialogContent showCloseButton={false} aria-describedby={undefined}>
            <DialogTitle>Labels</DialogTitle>
            <Tooltip>
              <TooltipTrigger>Close</TooltipTrigger>
              <TooltipContent>Close it</TooltipContent>
            </Tooltip>
          </DialogContent>
        </Dialog>
      </TooltipProvider>,
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(named(document, "Close")),
    );
    expect(shown(document)).toEqual([]);
  });
});

describe("a HoverCard (UI-606)", () => {
  const draw = () =>
    render(
      <HoverCard openDelay={0}>
        <HoverCardTrigger href="#alice">alice</HoverCardTrigger>
        <HoverCardContent>Alice, away</HoverCardContent>
      </HoverCard>,
    );
  const cards = () => shown(document, "hover-card-content");

  it("stays shut for the focus a finger's tap brings", async () => {
    draw();
    const link = named(document, "alice");
    fireEvent.pointerDown(link, { pointerType: "touch" });
    fireEvent.pointerUp(link, { pointerType: "touch" });
    act(() => link.focus());
    await settle();
    expect(cards()).toEqual([]);
  });

  it("opens for a key's focus and for a mouse", async () => {
    draw();
    const link = named(document, "alice");
    act(() => link.focus());
    await waitFor(() => expect(cards()).toEqual(["Alice, away"]));
    act(() => link.blur());
    await waitFor(() => expect(cards()).toEqual([]));

    press(document.body, "mouse");
    fireEvent.pointerEnter(link, { pointerType: "mouse" });
    await waitFor(() => expect(cards()).toEqual(["Alice, away"]));
  });
});
