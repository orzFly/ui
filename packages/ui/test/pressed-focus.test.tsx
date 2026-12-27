import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { ToggleGroup } from "radix-ui";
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
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
import { Tabs, TabsList, TabsTrigger } from "../src/components/tabs.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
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

/** A whole press as a browser sends it, the focus it brings with it: a finger's comes once it lifts. */
function pressAndFocus(el: HTMLElement, pointerType: string) {
  const at = { pointerType, button: 0, pointerId: 1, detail: 1 };
  const compat = () => {
    fireEvent.mouseDown(el, at);
    act(() => el.focus());
  };
  fireEvent.pointerDown(el, at);
  if (pointerType === "mouse") compat();
  fireEvent.pointerUp(el, at);
  if (pointerType === "touch") compat();
  fireEvent.mouseUp(el, at);
  fireEvent.click(el, at);
}

/** Tab, or Shift+Tab: the key, then the focus to the next stop, as a browser moves it. */
function tab(back = false) {
  const from = document.activeElement as HTMLElement;
  fireEvent.keyDown(from, { key: "Tab", shiftKey: back });
  // Read once the key has been heard: a group takes itself out of the way of a Shift+Tab.
  const all = [...document.querySelectorAll<HTMLElement>("*")];
  const stops = all.filter((el) => el === from || el.tabIndex >= 0);
  const next = stops[stops.indexOf(from) + (back ? -1 : 1)];
  act(() => next?.focus());
}

const NAMES = ["One", "Two", "Three"];

// Out of a Toolbar, which keeps its stop on its buttons, a group is a stop itself: Radix hands the
// focus on from it, unless the last one there came from a press, which it learns as the focus
// passes it on its way up.
describe.each([
  {
    of: "a ToggleGroup",
    group: (
      <ToggleGroup.Root type="single" defaultValue="One">
        {NAMES.map((name) => (
          <Tooltip key={name}>
            <TooltipTrigger asChild>
              <ToggleGroup.Item value={name}>{name}</ToggleGroup.Item>
            </TooltipTrigger>
            <TooltipContent>{`${name} tip`}</TooltipContent>
          </Tooltip>
        ))}
      </ToggleGroup.Root>
    ),
  },
  {
    of: "a ToolbarGroup with a selection",
    group: (
      <ToolbarGroup label="Align" selection="single" defaultValue="One">
        {NAMES.map((name) => (
          <ToolbarButton
            key={name}
            value={name}
            aria-label={name}
            tooltip={`${name} tip`}
          >
            <svg aria-hidden />
          </ToolbarButton>
        ))}
      </ToolbarGroup>
    ),
  },
])("the items of $of, each with a tooltip (UI-606)", ({ group }) => {
  it.each(["touch", "mouse"])(
    "have the focus back, and the arrows, after a %s pressed one and Tab left and returned",
    async (pointerType) => {
      render(
        <TooltipProvider>
          <button type="button">Before</button>
          {group}
        </TooltipProvider>,
      );
      pressAndFocus(named(document, "Two"), pointerType);
      expect(document.activeElement).toBe(named(document, "Two"));
      expect(shown(document)).toEqual([]);

      tab(true);
      expect(document.activeElement).toBe(named(document, "Before"));
      tab();
      expect(document.activeElement).toBe(named(document, "Two"));
      expect(shown(document)).toEqual(["Two tip"]);

      key(named(document, "Two"), "ArrowRight");
      await waitFor(() =>
        expect(document.activeElement).toBe(named(document, "Three")),
      );
    },
  );
});

const tabs = (activationMode?: "manual") => (
  <Tabs defaultValue="One" activationMode={activationMode}>
    <TabsList aria-label="Set">
      {NAMES.map((name) => (
        <TabsTrigger key={name} value={name}>
          {name}
        </TabsTrigger>
      ))}
    </TabsList>
  </Tabs>
);

describe.each([
  { of: "Tabs", group: tabs() },
  { of: "Tabs changed by Enter", group: tabs("manual") },
  {
    of: "a RadioGroup",
    group: (
      <RadioGroup aria-label="Set" defaultValue="One">
        {NAMES.map((name) => (
          <RadioGroupItem key={name} value={name} aria-label={name} />
        ))}
      </RadioGroup>
    ),
  },
  ...(["single", "multiple"] as const).map((selection) => ({
    of: `a ToolbarGroup of its own, ${selection}`,
    group: (
      <ToolbarGroup label="Set" selection={selection}>
        {NAMES.map((name) => (
          <ToolbarButton key={name} value={name} aria-label={name}>
            <svg aria-hidden />
          </ToolbarButton>
        ))}
      </ToolbarGroup>
    ),
  })),
])("$of, a tab stop that hands its focus on (UI-609)", ({ group }) => {
  const draw = () =>
    render(
      <TooltipProvider>
        <button type="button">Before</button>
        {group}
      </TooltipProvider>,
    );
  const item = (name: string) =>
    document.querySelector<HTMLElement>(
      `[aria-label="${name}"], [role="tab"]:nth-child(${NAMES.indexOf(name) + 1})`,
    ) as HTMLElement;
  const set = () => document.querySelector('[aria-label="Set"]') as HTMLElement;

  it.each([
    ["mouse", 1],
    ["mouse", 2],
    ["touch", 1],
    ["touch", 2],
  ])(
    "gives the item a %s pressed the focus, and the arrows, once Tab has left and returned (pressed %i times)",
    async (pointerType, times) => {
      draw();
      for (let i = 0; i < times; i++) pressAndFocus(item("Two"), pointerType);
      expect(document.activeElement).toBe(item("Two"));
      await settle();
      tab(true);
      expect(document.activeElement).toBe(named(document, "Before"));
      tab();
      expect(document.activeElement).toBe(item("Two"));
      key(item("Two"), "ArrowRight");
      await waitFor(() => expect(document.activeElement).toBe(item("Three")));
    },
  );

  it("keeps the focus a press brings the group itself, as Safari gives it, and hands on the next", async () => {
    draw();
    const at = { pointerType: "mouse", button: 0, pointerId: 1 };
    fireEvent.pointerDown(set(), at);
    fireEvent.mouseDown(set(), at);
    act(() => set().focus());
    fireEvent.pointerUp(set(), at);
    expect(document.activeElement).toBe(set());
    await settle();
    act(() => named(document, "Before").focus());
    act(() => set().focus());
    expect(document.activeElement).toBe(item("One"));
  });
});

describe("a group's own handlers (UI-609)", () => {
  it.each([
    [
      "TabsList",
      (props: object) => (
        <Tabs defaultValue="One">
          <TabsList {...props}>
            <TabsTrigger value="One">One</TabsTrigger>
          </TabsList>
        </Tabs>
      ),
    ],
    [
      "RadioGroup",
      (props: object) => (
        <RadioGroup {...props}>
          <RadioGroupItem value="One" aria-label="One" />
        </RadioGroup>
      ),
    ],
    [
      "ToolbarGroup",
      (props: object) => (
        <ToolbarGroup selection="single" {...props}>
          <ToolbarButton value="One" aria-label="One" />
        </ToolbarGroup>
      ),
    ],
    [
      "ToolbarGroup without a selection",
      (props: object) => (
        <ToolbarGroup {...props}>
          <ToolbarButton aria-label="One" />
        </ToolbarGroup>
      ),
    ],
  ])("are each heard once, as given to a %s", (_, draw) => {
    const heard: string[] = [];
    let node: HTMLElement | null = null;
    render(
      <TooltipProvider>
        {draw({
          "aria-label": "Set",
          ref: (el: HTMLElement | null) => {
            node = el;
          },
          onMouseDown: () => heard.push("press"),
          onFocus: () => heard.push("focus"),
        })}
      </TooltipProvider>,
    );
    const one = named(document, "One");
    fireEvent.mouseDown(one, { button: 0 });
    act(() => one.focus());
    expect(heard.filter((each) => each === "press")).toHaveLength(1);
    expect(heard.filter((each) => each === "focus")).toHaveLength(1);
    expect(node).toBe(document.querySelector('[aria-label="Set"]'));
  });
});

describe("the focus a press brought (UI-606)", () => {
  it.each([
    [
      "a tooltip's",
      <Tooltip key="tip">
        <TooltipTrigger>Alice</TooltipTrigger>
        <TooltipContent>Alice, away</TooltipContent>
      </Tooltip>,
    ],
    [
      "a HoverCard's",
      <HoverCard key="card">
        <HoverCardTrigger href="#alice">Alice</HoverCardTrigger>
        <HoverCardContent>Alice, away</HoverCardContent>
      </HoverCard>,
    ],
  ])("passes %s trigger as it came, for what is around it", (_, part) => {
    const heard: boolean[] = [];
    render(
      <TooltipProvider>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: it only listens */}
        <div onFocus={(event) => heard.push(event.defaultPrevented)}>
          {part}
        </div>
      </TooltipProvider>,
    );
    press(document.body, "touch");
    act(() => named(document, "Alice").focus());
    expect(heard).toEqual([false]);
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

  it("leaves a finger's touch alone, which the browser would not let it refuse, and tells the caller of it once (UI-611)", () => {
    const heard: string[] = [];
    render(
      <HoverCard>
        <HoverCardTrigger
          href="#alice"
          onTouchStart={() => heard.push("trigger")}
        >
          alice
        </HoverCardTrigger>
        <HoverCardTrigger asChild onTouchStart={() => heard.push("outer")}>
          <a href="#bob" onTouchStart={() => heard.push("own")}>
            bob
          </a>
        </HoverCardTrigger>
        <HoverCardContent>Alice, away</HoverCardContent>
      </HoverCard>,
    );
    // False from a listener that called preventDefault().
    expect(fireEvent.touchStart(named(document, "alice"))).toBe(true);
    expect(fireEvent.touchStart(named(document, "bob"))).toBe(true);
    expect(heard).toEqual(["trigger", "own", "outer"]);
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
