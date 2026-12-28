import { act, fireEvent, render, screen, within } from "@testing-library/react";
import {
  createRef,
  type ReactNode,
  type RefObject,
  useContext,
  useState,
} from "react";
import { renderToString } from "react-dom/server";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  onTestFinished,
  vi,
} from "vitest";
import { Button } from "../src/components/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import {
  SplitButton,
  SplitButtonAction,
  SplitButtonMenu,
} from "../src/components/split-button.tsx";
import {
  ToolbarInternalContext,
  type ToolbarStore,
} from "../src/components/toolbar/store.ts";
import {
  Toolbar,
  ToolbarButton,
  ToolbarFocusable,
  ToolbarGroup,
  ToolbarItem,
  ToolbarItemText,
  ToolbarLabel,
  ToolbarMenu,
  ToolbarMenuButton,
  ToolbarOverflow,
  ToolbarSearch,
  type ToolbarSearchHandle,
  ToolbarSeparator,
  ToolbarSpacer,
  useToolbarItem,
} from "../src/components/toolbar.tsx";
import { TOOLTIP_DELAY_MS } from "../src/components/tooltip.tsx";
import { partClass, readPart } from "../src/names/index.ts";
import { buttonDeclaration } from "./button-css.ts";
import { byName } from "./by-name.ts";
import { FIELD_TOUCH, token } from "./control-box.ts";
import { drawn, partCascaded, partLength, putAway } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const Icon = () => <svg aria-hidden />;

const overflowed = (name: string) =>
  screen
    .getAllByRole("button", { hidden: true })
    .find(
      (el) => el.getAttribute("aria-label") === name || el.textContent === name,
    )
    ?.hasAttribute("data-overflowed");

const trigger = () =>
  document.querySelector<HTMLElement>("[data-slot=toolbar-overflow-trigger]");

const row = () =>
  document.querySelector<HTMLElement>("[data-slot=toolbar-row]");

/** What the server drew, in the page as the client finds it before it hydrates. */
function prerendered(html: string) {
  const host = document.createElement("div");
  host.innerHTML = html;
  document.body.append(host);
  onTestFinished(() => host.remove());
  return host;
}

/** A Button's size, as its classes name it. */
const sizeOf = (el: Element | null) =>
  el ? readPart(el, "button")?.size : undefined;

/** Opens the ⋯ menu as Enter does, and returns its items' text. */
async function openMore() {
  const more = trigger();
  if (!more) throw new Error("no ⋯");
  fireEvent.keyDown(more, { key: "Enter" });
  await act(async () => {});
  return [...document.querySelectorAll("[role=menu] [role^=menuitem]")].map(
    (item) => item.textContent,
  );
}

const settle = () => act(async () => {});

/** What Tab stops on in the bar, in order, by name. */
const tabStops = (bar: HTMLElement) =>
  [bar, ...bar.querySelectorAll<HTMLElement>("*")]
    .filter(
      (el) =>
        el.tabIndex >= 0 &&
        !el.closest("[inert]") &&
        !el.matches(":disabled") &&
        getComputedStyle(el).display !== "none",
    )
    .map((el) => el.getAttribute("aria-label") ?? el.textContent);

function Commands() {
  return (
    <Toolbar aria-label="Commands">
      <ToolbarButton aria-label="Archive">
        <Icon />
      </ToolbarButton>
      <ToolbarButton aria-label="Delete">
        <Icon />
      </ToolbarButton>
      <ToolbarButton aria-label="Unread">
        <Icon />
      </ToolbarButton>
      <ToolbarButton aria-label="Snooze">
        <Icon />
      </ToolbarButton>
    </Toolbar>
  );
}

describe("Toolbar", () => {
  it("moves what does not fit into the ⋯ menu, from the end, and brings it back", async () => {
    render(<Commands />);
    await settle();
    expect(trigger()).toBeNull();
    // 4 × 28 = 112; at 90, two go and the ⋯ takes 28.
    await layout.resize(90);
    expect(overflowed("Archive")).toBe(false);
    expect(overflowed("Delete")).toBe(false);
    expect(overflowed("Unread")).toBe(true);
    expect(overflowed("Snooze")).toBe(true);
    expect(byName("button", "Snooze")).toHaveProperty("inert", true);
    expect(await openMore()).toEqual(["Unread", "Snooze"]);
    await layout.resize(1000);
    expect(trigger()).toBeNull();
    expect(overflowed("Snooze")).toBe(false);
  });

  it("holds one Tab stop for its commands: the first, then the one last focused", async () => {
    render(<Commands />);
    await settle();
    const bar = screen.getByRole("toolbar", { name: "Commands" });
    expect(tabStops(bar)).toEqual(["Archive"]);
    act(() => screen.getByRole("button", { name: "Unread" }).focus());
    await settle();
    expect(tabStops(bar)).toEqual(["Unread"]);
  });

  it("gives the stop to the first command while the last one focused is in the ⋯ menu", async () => {
    render(<Commands />);
    await settle();
    const bar = screen.getByRole("toolbar", { name: "Commands" });
    act(() => screen.getByRole("button", { name: "Snooze" }).focus());
    act(() => (document.activeElement as HTMLElement).blur());
    await layout.resize(90);
    expect(tabStops(bar)).toEqual(["Archive"]);
    await layout.resize(1000);
    expect(tabStops(bar)).toEqual(["Snooze"]);
  });

  it("gives the stop past a command its caller undisplays, and back once it shows", async () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Back" style={{ display: "none" }}>
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const bar = screen.getByRole("toolbar", { name: "Thread" });
    const back = bar.querySelector<HTMLElement>("[aria-label=Back]");
    if (!back) throw new Error("no Back");
    expect(back.tabIndex).toBe(-1);
    expect(tabStops(bar)).toEqual(["Archive"]);
    // A wider window shows it, and the bar lays itself out again.
    back.style.display = "";
    await layout.resize(900);
    expect(tabStops(bar)).toEqual(["Back"]);
  });

  it("keeps its stop while it is hidden from outside", async () => {
    render(
      <div style={{ display: "none" }}>
        <Commands />
      </div>,
    );
    await settle();
    expect(
      document.querySelector<HTMLElement>("[aria-label=Archive]")?.tabIndex,
    ).toBe(0);
  });

  it("hides labels on a fine pointer, keeping the button, its name and a tooltip", async () => {
    render(
      <Toolbar aria-label="Message">
        <ToolbarButton>
          <Icon />
          <ToolbarLabel>Reply</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton>
          <Icon />
          <ToolbarLabel>Forward</ToolbarLabel>
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const reply = screen.getByRole("button", { name: "Reply" });
    reply.focus();
    // Full: 20 + 16 + 6 + 35 = 77 and 91; with labels hidden, 28 each.
    await layout.resize(100);
    const after = screen.getByRole("button", { name: "Reply" });
    expect(after).toBe(reply);
    expect(document.activeElement).toBe(reply);
    expect(after.getAttribute("aria-label")).toBe("Reply");
    expect(sizeOf(after)).toBe("icon");
    expect(
      after
        .querySelector("[data-slot=toolbar-label]")
        ?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(trigger()).toBeNull();
  });

  it("opens a tooltip only on a hover or a focus made while the words are hidden", async () => {
    render(
      <Toolbar aria-label="Message">
        <ToolbarButton>
          <Icon />
          <ToolbarLabel>Reply</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton>
          <Icon />
          <ToolbarLabel>Forward</ToolbarLabel>
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const tooltips = () =>
      [...document.querySelectorAll("[data-slot=tooltip-content]")].map(
        (tooltip) => tooltip.firstChild?.textContent,
      );
    // Each heard while its words show, then left.
    const reply = screen.getByRole("button", { name: "Reply" });
    fireEvent.pointerMove(reply, { pointerType: "mouse" });
    fireEvent.pointerLeave(reply, { pointerType: "mouse" });
    const forward = screen.getByRole("button", { name: "Forward" });
    act(() => forward.focus());
    act(() => forward.blur());
    await layout.resize(100);
    expect(sizeOf(reply)).toBe("icon");
    expect(tooltips()).toEqual([]);
    fireEvent.pointerMove(reply, { pointerType: "mouse" });
    await settle();
    expect(tooltips()).toEqual(["Reply"]);
  });

  it("moves labelled commands whole on a coarse pointer", async () => {
    render(
      <div data-pointer="coarse">
        <Toolbar aria-label="Message">
          <ToolbarButton>
            <Icon />
            <ToolbarLabel>Reply</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton>
            <Icon />
            <ToolbarLabel>Forward</ToolbarLabel>
          </ToolbarButton>
        </Toolbar>
      </div>,
    );
    await settle();
    await layout.resize(110);
    expect(sizeOf(screen.getByRole("button", { name: "Reply" }))).toBe(
      "default",
    );
    expect(overflowed("Forward")).toBe(true);
  });

  it("hides the words under a finger too where labelCollapse is always, before moving a command", async () => {
    render(
      <div data-pointer="coarse">
        <Toolbar aria-label="Message" labelCollapse="always">
          <ToolbarButton>
            <Icon />
            <ToolbarLabel>Reply</ToolbarLabel>
          </ToolbarButton>
          <ToolbarButton>
            <Icon />
            <ToolbarLabel>Forward</ToolbarLabel>
          </ToolbarButton>
        </Toolbar>
      </div>,
    );
    await settle();
    await layout.resize(110);
    // Named by the words it hides.
    const reply = screen.getByRole("button", { name: "Reply" });
    expect(sizeOf(reply)).toBe("icon");
    expect(overflowed("Forward")).toBe(false);
    expect(sizeOf(screen.getByRole("button", { name: "Forward" }))).toBe(
      "icon",
    );
  });

  it("keeps a primary command's words", async () => {
    render(
      <Toolbar aria-label="Compose">
        <ToolbarButton>
          <Icon />
          <ToolbarLabel>Attach</ToolbarLabel>
        </ToolbarButton>
        <ToolbarButton variant="default" priority="pin">
          <Icon />
          <ToolbarLabel>Send</ToolbarLabel>
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(100);
    expect(sizeOf(screen.getByRole("button", { name: "Send" }))).toBe(
      "default",
    );
    expect(sizeOf(screen.getByRole("button", { name: "Attach" }))).toBe("icon");
  });

  it("moves the cluster before the spacer first, and puts the ⋯ at its end", async () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Unread">
          <Icon />
        </ToolbarButton>
        <ToolbarSpacer />
        <ToolbarButton aria-label="Star">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    // 112 does not fit 85; without Unread and Delete, Archive, the ⋯ and Star do.
    await layout.resize(85);
    expect(overflowed("Archive")).toBe(false);
    expect(overflowed("Delete")).toBe(true);
    expect(overflowed("Star")).toBe(false);
    const more = trigger();
    expect(more?.nextElementSibling?.getAttribute("data-slot")).toBe(
      "toolbar-spacer",
    );
  });

  it("moves a group whole, and keeps its menu form in step with the bar", async () => {
    const onValueChange = vi.fn();
    function Align() {
      const [value, setValue] = useState("left");
      return (
        <Toolbar aria-label="Format">
          <ToolbarButton aria-label="Bold">
            <Icon />
          </ToolbarButton>
          <ToolbarGroup
            label="Alignment"
            selection="single"
            value={value}
            onValueChange={(next) => {
              onValueChange(next);
              setValue(next);
            }}
          >
            <ToolbarButton value="left" aria-label="Left">
              <Icon />
            </ToolbarButton>
            <ToolbarButton value="right" aria-label="Right">
              <Icon />
            </ToolbarButton>
          </ToolbarGroup>
        </Toolbar>
      );
    }
    render(<Align />);
    await settle();
    expect(
      screen.getByRole("radio", { name: "Left" }).getAttribute("aria-checked"),
    ).toBe("true");
    await layout.resize(70);
    const group = document.querySelector("[data-slot=toolbar-group]");
    expect(group?.hasAttribute("data-overflowed")).toBe(true);
    expect(overflowed("Bold")).toBe(false);
    await openMore();
    const right = screen.getByRole("menuitemradio", { name: "Right" });
    expect(
      screen
        .getByRole("menuitemradio", { name: "Left" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click(right);
    await settle();
    expect(onValueChange).toHaveBeenCalledWith("right");
    expect(byName("radio", "Right").getAttribute("aria-checked")).toBe("true");
  });

  it("makes no toolbar of a group in the bar, whatever may be chosen in it", async () => {
    render(
      <>
        <Toolbar aria-label="Issues">
          <ToolbarGroup>
            <ToolbarButton aria-label="Refresh">
              <Icon />
            </ToolbarButton>
          </ToolbarGroup>
          <ToolbarGroup selection="multiple">
            <ToolbarButton value="grouped" aria-label="Grouped">
              <Icon />
            </ToolbarButton>
          </ToolbarGroup>
          <ToolbarGroup label="Text style" selection="multiple">
            <ToolbarButton value="bold" aria-label="Bold">
              <Icon />
            </ToolbarButton>
          </ToolbarGroup>
          <ToolbarGroup label="Alignment" selection="single">
            <ToolbarButton value="left" aria-label="Left">
              <Icon />
            </ToolbarButton>
          </ToolbarGroup>
          <ToolbarGroup label="Marks" selection="multiple" role="toolbar">
            <ToolbarButton value="code" aria-label="Code">
              <Icon />
            </ToolbarButton>
          </ToolbarGroup>
        </Toolbar>
        <ToolbarGroup label="Alone" selection="multiple">
          <ToolbarButton value="italic" aria-label="Italic">
            <Icon />
          </ToolbarButton>
        </ToolbarGroup>
      </>,
    );
    await settle();
    const groups = [
      ...document.querySelectorAll("[data-slot=toolbar-group]"),
    ].map((el) => [el.getAttribute("role"), el.getAttribute("aria-label")]);
    expect(groups).toEqual([
      ["group", null],
      ["group", null],
      ["group", "Text style"],
      ["radiogroup", "Alignment"],
      // The caller's own role stands.
      ["toolbar", "Marks"],
      // Alone it moves its own focus, as a toolbar does.
      ["toolbar", "Alone"],
    ]);
  });

  it("follows a pressed toggle into the menu as a check item, and a link as a link", async () => {
    const onStar = vi.fn();
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Back" asChild>
          <a href="/inbox">
            <Icon />
          </a>
        </ToolbarButton>
        <ToolbarButton aria-label="Star" aria-pressed onClick={onStar}>
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(20);
    await openMore();
    const link = screen.getByRole("menuitem", { name: "Back" });
    expect(link.tagName).toBe("A");
    expect(link.getAttribute("href")).toBe("/inbox");
    expect(link.hasAttribute("type")).toBe(false);
    const star = screen.getByRole("menuitemcheckbox", { name: "Star" });
    expect(star.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(star);
    expect(onStar).toHaveBeenCalled();
  });

  it("keeps a button that opens its own surface on the bar, and warns", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <ToolbarButton aria-label="Labels">
              <Icon />
            </ToolbarButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>design</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Toolbar>,
    );
    await settle();
    await layout.resize(40);
    expect(overflowed("Labels")).toBe(false);
    expect(overflowed("Archive")).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("lists a ToolbarMenu as a submenu with its value", async () => {
    render(
      <Toolbar aria-label="Issues">
        <ToolbarMenu icon={<Icon />} label="Status" value="Open">
          <DropdownMenuItem>Closed</DropdownMenuItem>
        </ToolbarMenu>
      </Toolbar>,
    );
    await settle();
    expect(screen.getByRole("button", { name: "Status Open" })).toBeTruthy();
    await layout.resize(10);
    const items = await openMore();
    expect(items).toEqual(["StatusOpen"]);
    expect(
      screen
        .getByRole("menuitem", { name: "Status Open" })
        .getAttribute("aria-haspopup"),
    ).toBe("menu");
  });

  it("shows a permanent ToolbarOverflow always, below what overflowed, with one separator", async () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
        <ToolbarOverflow>
          <DropdownMenuItem>Forward</DropdownMenuItem>
        </ToolbarOverflow>
      </Toolbar>,
    );
    await settle();
    expect(trigger()).not.toBeNull();
    expect(await openMore()).toEqual(["Forward"]);
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });
    await settle();
    await layout.resize(60);
    expect(await openMore()).toEqual(["Delete", "Forward"]);
    expect(
      document.querySelectorAll("[role=menu] [role=separator]"),
    ).toHaveLength(1);
  });

  it("leaves a part the caller's CSS undisplays out of the count and the menu", async () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Back" style={{ display: "none" }}>
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Unread">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(84);
    expect(trigger()).toBeNull();
    await layout.resize(60);
    expect(await openMore()).toEqual(["Delete", "Unread"]);
  });

  it("hands the focus to the ⋯ when the part holding it goes into the menu", async () => {
    render(<Commands />);
    await settle();
    screen.getByRole("button", { name: "Snooze" }).focus();
    await layout.resize(90);
    expect(document.activeElement).toBe(trigger());
  });

  it("hands the focus the ⋯ held to the last part back from the menu once the ⋯ goes", async () => {
    render(<Commands />);
    await settle();
    await layout.resize(90);
    act(() => trigger()?.focus());
    await layout.resize(1000);
    expect(trigger()).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Snooze" }),
    );
  });

  it("keeps the focus on the ⋯ as it moves from before the spacer to the end", async () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
        <ToolbarSpacer />
        <ToolbarButton aria-label="Star" priority={-1} data-test-width="40">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    // Star goes first, then Delete: Archive, the ⋯ and the spacer fit 60.
    await layout.resize(60);
    const before = trigger();
    expect(before?.nextElementSibling?.getAttribute("data-slot")).toBe(
      "toolbar-spacer",
    );
    act(() => before?.focus());
    // Star alone gone, the ⋯ stands at the end: Archive, Delete and it fit 90.
    await layout.resize(90);
    expect(overflowed("Delete")).toBe(false);
    expect(trigger()).not.toBe(before);
    expect(document.activeElement).toBe(trigger());
  });

  it("hands the focus to the last part back from the menu once an item chosen in it has made room for every part", async () => {
    render(
      <Toolbar aria-label="Commands">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Unread">
          <Icon />
        </ToolbarButton>
        <ToolbarButton
          aria-label="Snooze"
          // A panel beside it closes: the row is solved as the menu closes.
          onClick={() => layout.setWidth(1000)}
        >
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(90);
    expect(await openMore()).toEqual(["Unread", "Snooze"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Snooze" }));
    // Radix hands the focus back a task after the menu has gone.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger()).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Snooze" }),
    );
  });

  it("hides separators that would part nothing", async () => {
    render(
      <Toolbar aria-label="Format">
        <ToolbarButton aria-label="Bold">
          <Icon />
        </ToolbarButton>
        <ToolbarSeparator data-testid="separator" />
        <ToolbarButton aria-label="Link">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const separator = screen.getByTestId("separator");
    expect(separator.hasAttribute("data-out-of-flow")).toBe(false);
    expect(separator.style.visibility).toBe("");
    await layout.resize(60);
    expect(separator.hasAttribute("data-out-of-flow")).toBe(true);
    expect(separator.style.visibility).toBe("hidden");
  });

  it("stays as tall as a part it holds for the ⋯ menu", async () => {
    render(
      <Toolbar aria-label="Editor">
        <ToolbarButton aria-label="Bold">
          <Icon />
        </ToolbarButton>
        <ToolbarItem
          overflow={<DropdownMenuItem>Zoom</DropdownMenuItem>}
          data-test-width="120"
          data-test-height="40"
        >
          Zoom
        </ToolbarItem>
      </Toolbar>,
    );
    await settle();
    expect(row()?.style.minHeight).toBe("40px");
    await layout.resize(80);
    expect(await openMore()).toEqual(["Zoom"]);
    expect(row()?.style.minHeight).toBe("40px");
    // Drawn taller, it is followed on the next frame.
    const zoom = document.querySelector<HTMLElement>("[data-test-height]");
    if (zoom) zoom.dataset.testHeight = "44";
    await layout.resize(90);
    await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(row()?.style.minHeight).toBe("44px");
  });

  it("tells a ToolbarItem where it stands, and draws its overflow form", async () => {
    const seen: string[] = [];
    function Probe() {
      const item = useToolbarItem();
      seen.push(`${item?.surface}:${item?.overflowed}`);
      return <span data-test-width="50">Saved</span>;
    }
    render(
      <Toolbar aria-label="Editor">
        <ToolbarItem overflow={<DropdownMenuItem>Saved</DropdownMenuItem>}>
          <Probe />
        </ToolbarItem>
      </Toolbar>,
    );
    await settle();
    expect(seen.at(-1)).toBe("bar:false");
    await layout.resize(30);
    expect(seen.at(-1)).toBe("bar:true");
    expect(await openMore()).toEqual(["Saved"]);
  });

  it("draws in full before it is measured, wrapping rather than cutting a part in half", () => {
    const html = renderToString(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarOverflow>
          <DropdownMenuItem>Forward</DropdownMenuItem>
        </ToolbarOverflow>
      </Toolbar>,
    );
    const served = prerendered(html).querySelector(
      "[data-slot=toolbar-row]",
    ) as Element;
    expect(served.hasAttribute("data-measured")).toBe(false);
    expect(partCascaded(served, "flex-wrap")).toBe("wrap");
    expect(partCascaded(served, "overflow")).toBe("hidden");
    // Cut off at a control's height, a field's on touch, or at what the bar
    // sets instead.
    for (const touch of [false, true])
      expect(partCascaded(served, "max-height", { touch })).toMatch(
        /^var\(--orz-toolbar-row-cap, /,
      );
    expect(partLength(served, "max-height")).toBe(token("spacing-control"));
    expect(partLength(served, "max-height", { touch: true })).toBe(FIELD_TOUCH);
    expect(html).not.toContain("data-overflowed");
    // A permanent ⋯ is drawn from the start; one that only holds overflow is
    // not. By its slot: the rulers' counted ⋯ carry its part's class.
    expect(html).toContain('data-slot="toolbar-overflow-trigger"');
    const bare = renderToString(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    expect(bare).not.toContain('data-slot="toolbar-overflow-trigger"');
  });

  it("lays its row on one line, uncapped, once it is measured", async () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const measured = row() as Element;
    expect(measured.hasAttribute("data-measured")).toBe(true);
    expect(partCascaded(measured, "flex-wrap")).toBe("nowrap");
    for (const touch of [false, true])
      expect(partCascaded(measured, "max-height", { touch })).toBeUndefined();
    expect(partCascaded(measured, "overflow")).toBeUndefined();
  });
});

describe("ToolbarSearch", () => {
  // Read by what is typed, not by the page; empty, as the page is, or its placeholder and its
  // caret would stand away from the icon on a page read from the right (UI-709).
  it("takes the direction of what is typed in it, and the page's while it is empty", () => {
    render(
      <Toolbar>
        <ToolbarSearch label="Search" defaultValue="" />
      </Toolbar>,
    );
    const box = screen.getByRole("searchbox");
    expect(box.hasAttribute("dir")).toBe(false);
    fireEvent.change(box, { target: { value: "مرحبا!" } });
    expect(box.getAttribute("dir")).toBe("auto");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(box.hasAttribute("dir")).toBe(false);
  });

  function Search({ initial = "" }: { initial?: string }) {
    const [value, setValue] = useState(initial);
    return (
      <Toolbar aria-label="Issues">
        <ToolbarSearch
          label="Search issues"
          value={value}
          onValueChange={setValue}
        />
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
      </Toolbar>
    );
  }

  // The well's lit middle sits below the box's: the glass moves down to it,
  // and the clear button, which fills the well's inside, moves its icon.
  it("draws its glass and its clear button's icon on the well's lit middle", async () => {
    render(<Search initial="bug" />);
    await settle();
    const input = screen.getByRole("searchbox", { name: "Search issues" });
    const glass = input.parentElement?.querySelector(":scope > svg") as Element;
    expect(readPart(glass, "toolbar-search-glass")).not.toBeNull();
    // `top-sunken-centre`, read in the base with the token's fallback; not `top-1/2`.
    const top = partCascaded(glass, "top");
    expect(top).toMatch(/^calc\(50% \+ var\(--orz-sunken-centre[,)]/);
    expect(top).not.toBe(drawn("toolbar-search-glass", "top-1/2", "top"));
    const clear = screen.getByRole("button", { name: "Clear" });
    expect(readPart(clear, "toolbar-search-clear")).not.toBeNull();
    const icon = clear.querySelector("svg") as Element;
    expect(partCascaded(icon, "--tw-translate-y")).toBe(
      "var(--orz-sunken-centre)",
    );
  });

  it("gives way to its icon while empty, and opens again on the same field", async () => {
    render(<Search />);
    await settle();
    const input = screen.getByRole("searchbox", { name: "Search issues" });
    // 160 + 56 = 216 does not fit 120; the icon (28) and both buttons do.
    await layout.resize(120);
    const icon = screen.getByRole("button", { name: "Search issues" });
    expect(overflowed("Archive")).toBe(false);
    fireEvent.click(icon);
    await settle();
    await settle();
    const again = screen.getByRole("searchbox", {
      name: "Search issues",
      hidden: true,
    });
    expect(again).toBe(input);
    expect(document.activeElement).toBe(input);
    // Open, it makes room by moving the buttons, and then takes the bar.
    expect(
      document
        .querySelector("[data-slot=toolbar]")
        ?.hasAttribute("data-search-takeover"),
    ).toBe(true);
  });

  // FilterMenu's own item on the bar is the bar's part, positioned by the bar's own rule, which
  // the hide outweighs, as it does any part's.
  it("hides an item in the row while it holds the bar, by the bar's own rule", async () => {
    render(<Search />);
    await settle();
    const item = document.createElement("span");
    item.className = partClass("toolbar-item");
    row()?.prepend(item);
    expect(partCascaded(item, "display")).toBe("flex");
    await layout.resize(120);
    fireEvent.click(screen.getByRole("button", { name: "Search issues" }));
    await settle();
    await settle();
    expect(
      document
        .querySelector("[data-slot=toolbar]")
        ?.hasAttribute("data-search-takeover"),
    ).toBe(true);
    expect(putAway(item)).toBe(true);
    item.remove();
  });

  // A tab strip is positioned by its own base, which the bar's hide outweighs, as over the bar's
  // own item.
  it("hides a tab strip in the row while it holds the bar, by the bar's own rule", async () => {
    render(<Search />);
    await settle();
    // A line's strip, as TabsList draws one on a bar: the line is its list's.
    const strip = document.createElement("div");
    strip.className = partClass("tabs-strip");
    strip.setAttribute("data-in-toolbar", "");
    strip.setAttribute("data-measured", "");
    const list = document.createElement("div");
    list.className = partClass("tabs-list", { variant: "line" });
    strip.append(list);
    row()?.prepend(strip);
    expect(partCascaded(strip, "display")).toBe("flex");
    await layout.resize(120);
    fireEvent.click(screen.getByRole("button", { name: "Search issues" }));
    await settle();
    await settle();
    expect(
      document
        .querySelector("[data-slot=toolbar]")
        ?.hasAttribute("data-search-takeover"),
    ).toBe(true);
    expect(putAway(strip)).toBe(true);
    strip.remove();
  });

  it("is a Tab stop where it stands, before the commands' one", async () => {
    render(<Search />);
    await settle();
    const bar = screen.getByRole("toolbar", { name: "Issues" });
    expect(tabStops(bar)).toEqual(["Search issues", "Archive"]);
    act(() => screen.getByRole("button", { name: "Delete" }).focus());
    act(() => screen.getByRole("searchbox").focus());
    await settle();
    expect(tabStops(bar)).toEqual(["Search issues", "Delete"]);
  });

  it("gives the commands' stop to its button back while it holds the bar", async () => {
    render(<Search />);
    await settle();
    const bar = screen.getByRole("toolbar", { name: "Issues" });
    await layout.resize(120);
    fireEvent.click(screen.getByRole("button", { name: "Search issues" }));
    await settle();
    await settle();
    expect(tabStops(bar)).toEqual(["Back", "Search issues"]);
  });

  it("keeps the bar as tall as its field while the icon stands in for it", async () => {
    render(<Search />);
    await settle();
    expect(row()?.style.minHeight).toBe("32px");
    await layout.resize(120);
    expect(
      document
        .querySelector("[data-slot=toolbar-search]")
        ?.hasAttribute("data-collapsed"),
    ).toBe(true);
    expect(row()?.style.minHeight).toBe("32px");
  });

  it("hands the focus from its empty field to its icon and back as the bar narrows and widens", async () => {
    render(<Search />);
    await settle();
    const input = screen.getByRole("searchbox", { name: "Search issues" });
    act(() => input.focus());
    await layout.resize(120);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Search issues" }),
    );
    await layout.resize(1000);
    expect(
      document
        .querySelector("[data-slot=toolbar-search]")
        ?.hasAttribute("data-collapsed"),
    ).toBe(false);
    expect(document.activeElement).toBe(input);
  });

  it("closed where it has room, takes no focus as the bar narrows later", async () => {
    render(
      <>
        <Search />
        <input aria-label="Elsewhere" />
      </>,
    );
    await settle();
    await layout.resize(120);
    fireEvent.click(screen.getByRole("button", { name: "Search issues" }));
    await settle();
    await settle();
    await layout.resize(1000);
    const input = screen.getByRole("searchbox", { name: "Search issues" });
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: "Escape" });
    await settle();
    expect(document.activeElement).toBe(input);
    const elsewhere = screen.getByRole("textbox", { name: "Elsewhere" });
    act(() => elsewhere.focus());
    await layout.resize(120);
    expect(
      document
        .querySelector("[data-slot=toolbar-search]")
        ?.hasAttribute("data-collapsed"),
    ).toBe(true);
    expect(document.activeElement).toBe(elsewhere);
  });

  it("never turns into its icon with a query", async () => {
    render(<Search initial="bug" />);
    await settle();
    await layout.resize(200);
    expect(
      document
        .querySelector("[data-slot=toolbar-search]")
        ?.hasAttribute("data-collapsed"),
    ).toBe(false);
    expect(overflowed("Delete")).toBe(true);
  });

  it("opens onto a field of the caller's own, as a QueryBox is", async () => {
    render(
      <Toolbar aria-label="Mail">
        <ToolbarSearch label="Search mail" value="">
          <input aria-label="Query" />
        </ToolbarSearch>
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(60);
    fireEvent.click(screen.getByRole("button", { name: "Search mail" }));
    await settle();
    await settle();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Query", hidden: true }),
    );
  });

  it("keeps the arrow keys for the caret", async () => {
    const outer = vi.fn();
    render(
      // biome-ignore lint/a11y/noStaticElementInteractions: listens for what escapes the field
      <div onKeyDown={outer}>
        <Search />
      </div>,
    );
    await settle();
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "ArrowLeft" });
    expect(outer).not.toHaveBeenCalled();
  });

  describe("handle", () => {
    function Handled({
      handle,
      initial = "",
      children,
    }: {
      handle: RefObject<ToolbarSearchHandle | null>;
      initial?: string;
      children?: ReactNode;
    }) {
      const [value, setValue] = useState(initial);
      return (
        <Toolbar aria-label="Issues">
          <ToolbarSearch
            ref={handle}
            label="Search issues"
            value={value}
            onValueChange={setValue}
          >
            {children}
          </ToolbarSearch>
          <ToolbarButton aria-label="Archive">
            <Icon />
          </ToolbarButton>
        </Toolbar>
      );
    }

    it("opens the field from its icon and focuses it", async () => {
      const handle = createRef<ToolbarSearchHandle>();
      render(<Handled handle={handle} />);
      await settle();
      await layout.resize(80);
      expect(
        document
          .querySelector("[data-slot=toolbar-search]")
          ?.hasAttribute("data-collapsed"),
      ).toBe(true);
      act(() => handle.current?.focus());
      await settle();
      await settle();
      expect(document.activeElement).toBe(
        screen.getByRole("searchbox", { name: "Search issues", hidden: true }),
      );
    });

    it("focuses an open field and selects its text", async () => {
      const handle = createRef<ToolbarSearchHandle>();
      render(<Handled handle={handle} initial="bug" />);
      await settle();
      act(() => handle.current?.focus());
      const input = screen.getByRole("searchbox") as HTMLInputElement;
      expect(document.activeElement).toBe(input);
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
    });

    it("reaches a field of the caller's own", async () => {
      const handle = createRef<ToolbarSearchHandle>();
      render(
        <Handled handle={handle}>
          <input aria-label="Query" defaultValue="" />
        </Handled>,
      );
      await settle();
      await layout.resize(60);
      act(() => handle.current?.focus());
      await settle();
      await settle();
      expect(document.activeElement).toBe(
        screen.getByRole("textbox", { name: "Query", hidden: true }),
      );
    });
  });
});

describe("SegmentedControl in a Toolbar", () => {
  function Words({ value, children }: { value: string; children: string }) {
    return (
      <SegmentedControlItem value={value}>{children}</SegmentedControlItem>
    );
  }

  it("goes from segments to a dropdown of its value to radio items in the menu", async () => {
    render(
      <Toolbar aria-label="Layout">
        <SegmentedControl aria-label="View" defaultValue="board">
          <Words value="list">List</Words>
          <Words value="board">Board</Words>
          <Words value="calendar">Calendar</Words>
        </SegmentedControl>
      </Toolbar>,
    );
    await settle();
    const control = document.querySelector("[data-slot=segmented-control]");
    expect(control?.hasAttribute("data-collapsed")).toBe(false);
    // Segments: 28 + 35 + 56 = 119; the dropdown: 20 + 35 + 6 + 16 = 77.
    await layout.resize(90);
    expect(control?.hasAttribute("data-collapsed")).toBe(true);
    expect(screen.getByRole("button", { name: "View: Board" })).toBeTruthy();
    await layout.resize(40);
    await openMore();
    expect(
      screen
        .getAllByRole("menuitemradio")
        .map((item) => [item.textContent, item.getAttribute("aria-checked")]),
    ).toEqual([
      ["List", "false"],
      ["Board", "true"],
      ["Calendar", "false"],
    ]);
  });

  it("hands the focus from a segment to the dropdown and back to the current segment", async () => {
    render(
      <Toolbar aria-label="Layout">
        <SegmentedControl aria-label="View" defaultValue="board">
          <Words value="list">List</Words>
          <Words value="board">Board</Words>
          <Words value="calendar">Calendar</Words>
        </SegmentedControl>
      </Toolbar>,
    );
    await settle();
    act(() => screen.getByRole("button", { name: "List" }).focus());
    await layout.resize(90);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "View: Board" }),
    );
    await layout.resize(1000);
    expect(screen.queryByRole("button", { name: "View: Board" })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Board" }),
    );
  });

  it("keeps the bar as tall as its segments while the dropdown stands in for them", async () => {
    render(
      <Toolbar aria-label="Layout">
        <SegmentedControl aria-label="View" defaultValue="board">
          <SegmentedControlItem value="list" data-test-height="30">
            List
          </SegmentedControlItem>
          <SegmentedControlItem value="board" data-test-height="30">
            Board
          </SegmentedControlItem>
          <SegmentedControlItem value="calendar" data-test-height="30">
            Calendar
          </SegmentedControlItem>
        </SegmentedControl>
      </Toolbar>,
    );
    await settle();
    expect(row()?.style.minHeight).toBe("30px");
    await layout.resize(90);
    expect(
      document
        .querySelector("[data-slot=segmented-control]")
        ?.hasAttribute("data-collapsed"),
    ).toBe(true);
    expect(row()?.style.minHeight).toBe("30px");
  });
});

describe("FilterMenu in a Toolbar", () => {
  function Filters() {
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState("open");
    return (
      <Toolbar aria-label="Issues">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <FilterMenu
          query={query}
          onQueryChange={setQuery}
          sections={[
            {
              id: "all",
              rows: [
                { id: "open", label: "Open" },
                { id: "closed", label: "Closed" },
              ],
            },
          ]}
          renderRow={(row) => row.label}
          selectedId={status}
          onSelect={(row) => setStatus(row.id)}
          listLabel="Status"
          toolbarValue={status === "open" ? "Open" : "Closed"}
          toolbarActive={status !== "open"}
        >
          <button type="button" data-test-width="90">
            Status
          </button>
        </FilterMenu>
      </Toolbar>
    );
  }

  // Drawn as any item of the bar's: its look's flex line, which an item standing in a row or
  // a group, or held out of the flow, takes whether it is written inline or not.
  it("stands on the bar as one of its items", async () => {
    render(<Filters />);
    await settle();
    const item = screen
      .getByRole("button", { name: "Status" })
      .closest("[data-slot=toolbar-item]") as HTMLElement;
    expect(readPart(item, "toolbar-item")).toEqual({});
    expect(partCascaded(item, "display")).toBe("flex");
    expect(partCascaded(item, "align-items")).toBe("center");
    expect(partCascaded(item, "flex-shrink")).toBe("0");
  });

  it("opens from its row in the ⋯ menu, and hands the focus back to the ⋯", async () => {
    render(<Filters />);
    await settle();
    await layout.resize(60);
    expect(await openMore()).toEqual(["StatusOpen"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Status Open" }));
    await settle();
    await settle();
    const box = screen.getByRole("combobox", { name: "Filter" });
    expect(document.activeElement).toBe(box);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.keyDown(box, { key: "Enter" });
    await settle();
    await settle();
    expect(document.activeElement).toBe(trigger());
    expect(trigger()?.getAttribute("aria-label")).toBe(
      "More actions (1 active)",
    );
  });

  it("stays open, chosen with the mouse, as the pointer leaves its row in the ⋯ menu fading out", async () => {
    // Radix keeps the closed ⋯ menu mounted through its exit motion, which
    // happy-dom never ends.
    const motion = document.createElement("style");
    motion.textContent =
      "[data-radix-menu-content][data-state=open] { animation-name: enter } [data-radix-menu-content][data-state=closed] { animation-name: exit }";
    document.head.append(motion);
    try {
      render(<Filters />);
      await settle();
      await layout.resize(60);
      expect(await openMore()).toEqual(["StatusOpen"]);
      const item = screen.getByRole("menuitem", { name: "Status Open" });
      fireEvent.pointerMove(item, { pointerType: "mouse" });
      fireEvent.click(item);
      await settle();
      await settle();
      const box = screen.getByRole("combobox", { name: "Filter" });
      expect(document.activeElement).toBe(box);
      expect(
        item.closest("[data-radix-menu-content]")?.getAttribute("data-state"),
      ).toBe("closed");
      // The surface opens under the pointer, which so leaves the row without
      // moving; a hand on the mouse then moves it over the row.
      fireEvent.pointerLeave(item, { pointerType: "mouse" });
      fireEvent.pointerMove(item, { pointerType: "mouse" });
      await settle();
      expect(document.activeElement).toBe(box);
      expect(screen.getByRole("listbox", { name: "Status" })).toBeTruthy();
    } finally {
      motion.remove();
    }
  });

  it("opens from the ⋯ menu on the list, without a fine pointer", async () => {
    render(
      <div data-pointer="coarse">
        <Filters />
      </div>,
    );
    await settle();
    await layout.resize(60);
    expect(await openMore()).toEqual(["StatusOpen"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Status Open" }));
    await settle();
    await settle();
    expect(document.activeElement).toBe(
      within(screen.getByRole("dialog", { name: "Status" })).getByRole(
        "listbox",
      ),
    );
  });
});

describe("FilterMenu held where it stands in a Toolbar while open", () => {
  const LABELS = ["bug", "docs", "ui"].map((id) => ({ id }));

  /** A multiple-selection filter whose trigger is as wide as the test says. */
  function Labels({ width }: { width: number }) {
    const [query, setQuery] = useState("");
    const [picked, setPicked] = useState<string[]>([]);
    return (
      <Toolbar aria-label="Issues">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <FilterMenu
          selection="multiple"
          selectedIds={picked}
          query={query}
          onQueryChange={setQuery}
          sections={[{ id: "all", rows: LABELS }]}
          renderRow={(row) => row.id}
          onSelect={(row, event) =>
            setPicked((ids) =>
              event.selected
                ? [...ids, row.id]
                : ids.filter((id) => id !== row.id),
            )
          }
          listLabel="Labels"
          toolbarActive={picked.length > 0}
        >
          <button type="button" data-test-width={width}>
            Labels
          </button>
        </FilterMenu>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
      </Toolbar>
    );
  }

  const labels = () => byName("button", "Labels");
  const inMore = (name: string) =>
    byName("button", name).closest("[data-overflowed]") !== null;

  /** Opens Labels from its row in the ⋯ menu. */
  async function openFromMore() {
    expect(await openMore()).toContain("Labels");
    fireEvent.click(screen.getByRole("menuitem", { name: "Labels" }));
    await settle();
    await settle();
    return screen.getByRole("combobox", { name: "Filter" });
  }

  it("stays in the ⋯ while picks change its width and set it away, and hands the focus back to the ⋯", async () => {
    const { rerender } = render(<Labels width={90} />);
    await settle();
    // Archive and the ⋯ fit in 100; Labels does not beside them.
    await layout.resize(100);
    expect(inMore("Labels")).toBe(true);
    const box = await openFromMore();
    fireEvent.click(screen.getByRole("option", { name: "bug" }));
    fireEvent.click(screen.getByRole("option", { name: "ui" }));
    await settle();
    expect(screen.getByRole("listbox", { name: "Labels" })).toBeTruthy();
    expect(
      screen
        .getAllByRole("option")
        .map((el) => el.getAttribute("aria-checked")),
    ).toEqual(["true", "false", "true"]);
    // Narrow enough to stand on the bar, and set away from its default.
    rerender(<Labels width={30} />);
    await layout.resize(100);
    expect(inMore("Labels")).toBe(true);
    expect(trigger()).toBeTruthy();
    expect(trigger()?.getAttribute("aria-label")).toBe(
      "More actions (1 active)",
    );
    rerender(<Labels width={90} />);
    await layout.resize(100);
    fireEvent.keyDown(box, { key: "Escape" });
    await settle();
    await settle();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(inMore("Labels")).toBe(true);
    expect(document.activeElement).toBe(trigger());
  });

  it("goes back to the bar once closed if it fits there, the focus on its trigger once the ⋯ has gone", async () => {
    const { rerender } = render(<Labels width={90} />);
    await settle();
    await layout.resize(100);
    const box = await openFromMore();
    fireEvent.click(screen.getByRole("option", { name: "docs" }));
    rerender(<Labels width={30} />);
    await layout.resize(100);
    expect(inMore("Labels")).toBe(true);
    fireEvent.keyDown(box, { key: "Escape" });
    await settle();
    await settle();
    expect(inMore("Labels")).toBe(false);
    expect(trigger()).toBeNull();
    expect(document.activeElement).toBe(labels());
  });

  it("stays on the bar while open, the others going to the ⋯, and is laid out as ever once closed", async () => {
    const { rerender, unmount } = render(<Labels width={90} />);
    await settle();
    await layout.resize(200);
    expect(trigger()).toBeNull();
    fireEvent.click(labels());
    await settle();
    expect(screen.getByRole("listbox", { name: "Labels" })).toBeTruthy();
    // Too wide for all three: Delete goes, then Labels would, but Archive does.
    rerender(<Labels width={160} />);
    await layout.resize(200);
    expect(inMore("Labels")).toBe(false);
    expect(inMore("Archive")).toBe(true);
    expect(inMore("Delete")).toBe(true);
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    await settle();
    await settle();
    const closed = ["Archive", "Labels", "Delete"].map(inMore);
    expect(closed).toEqual([false, true, true]);
    expect(document.activeElement).toBe(trigger());

    unmount();
    render(<Labels width={160} />);
    await settle();
    await layout.resize(200);
    expect(["Archive", "Labels", "Delete"].map(inMore)).toEqual(closed);
  });
});

describe("FilterMenu with a ToolbarButton for its trigger", () => {
  it("is one stop for the arrow keys", async () => {
    render(
      <Toolbar aria-label="Issues">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <FilterMenu
          query=""
          onQueryChange={() => {}}
          sections={[{ id: "all", rows: [{ id: "open" }] }]}
          renderRow={(row) => row.id}
          onSelect={() => {}}
          listLabel="Status"
        >
          <ToolbarButton>Status</ToolbarButton>
        </FilterMenu>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const arrow = async () => {
      fireEvent.keyDown(document.activeElement ?? document.body, {
        key: "ArrowRight",
      });
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
      return (
        document.activeElement?.textContent ||
        document.activeElement?.getAttribute("aria-label")
      );
    };
    screen.getByRole("button", { name: "Archive" }).focus();
    expect(await arrow()).toBe("Status");
    expect(await arrow()).toBe("Delete");
  });

  function Labelled() {
    const [query, setQuery] = useState("");
    const [picked, setPicked] = useState<string[]>([]);
    return (
      <Toolbar aria-label="Issues">
        <ToolbarButton>
          <Icon />
          <ToolbarLabel>Reply</ToolbarLabel>
        </ToolbarButton>
        <FilterMenu
          selection="multiple"
          selectedIds={picked}
          query={query}
          onQueryChange={setQuery}
          sections={[{ id: "all", rows: [{ id: "bug" }, { id: "docs" }] }]}
          renderRow={(row) => row.id}
          onSelect={(row, event) =>
            setPicked((ids) =>
              event.selected
                ? [...ids, row.id]
                : ids.filter((id) => id !== row.id),
            )
          }
          listLabel="Labels"
        >
          <ToolbarButton>
            <Icon />
            <ToolbarLabel>Labels</ToolbarLabel>
          </ToolbarButton>
        </FilterMenu>
      </Toolbar>
    );
  }

  const button = (name: string) => byName("button", name);
  const wordsHidden = (name: string) =>
    button(name)
      .querySelector("[data-slot=toolbar-label]")
      ?.getAttribute("aria-hidden") === "true";

  it("hides the trigger's words with the other commands' on a fine pointer", async () => {
    render(<Labelled />);
    await settle();
    // Full: 77 and 84; with the words hidden, 28 each.
    await layout.resize(100);
    expect(wordsHidden("Labels")).toBe(true);
    expect(wordsHidden("Reply")).toBe(true);
    expect(button("Labels").getAttribute("aria-label")).toBe("Labels");
    expect(sizeOf(button("Labels"))).toBe("icon");
    expect(button("Labels").closest("[data-overflowed]")).toBeNull();
    expect(trigger()).toBeNull();
    fireEvent.pointerMove(button("Labels"), { pointerType: "mouse" });
    // The provider opens its first tooltip after its delay.
    await act(
      () => new Promise((resolve) => setTimeout(resolve, TOOLTIP_DELAY_MS)),
    );
    expect(
      [...document.querySelectorAll("[data-slot=tooltip-content]")].map(
        (tooltip) => tooltip.firstChild?.textContent,
      ),
    ).toEqual(["Labels"]);
  });

  it("moves the trigger whole on a coarse pointer", async () => {
    render(
      <div data-pointer="coarse">
        <Labelled />
      </div>,
    );
    await settle();
    // Reply and the ⋯ fit in 120; Labels does not beside them.
    await layout.resize(120);
    expect(wordsHidden("Labels")).toBe(false);
    expect(button("Labels").closest("[data-overflowed]")).not.toBeNull();
  });

  it("keeps the trigger's words while it is open", async () => {
    render(<Labelled />);
    await settle();
    fireEvent.click(button("Labels"));
    await settle();
    expect(screen.getByRole("listbox", { name: "Labels" })).toBeTruthy();
    // Open, Labels takes no step: Reply's words go, and Labels' stay.
    await layout.resize(130);
    expect(wordsHidden("Reply")).toBe(true);
    expect(wordsHidden("Labels")).toBe(false);
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Escape" });
    await settle();
    await settle();
    expect(wordsHidden("Labels")).toBe(true);
  });
});

describe("FilterMenu with a ToolbarMenuButton for its trigger", () => {
  function Assignee({ value }: { value?: string }) {
    return (
      <Toolbar aria-label="Issues">
        <ToolbarButton>
          <Icon />
          <ToolbarLabel>Reply</ToolbarLabel>
        </ToolbarButton>
        <FilterMenu
          query=""
          onQueryChange={() => {}}
          sections={[{ id: "all", rows: [{ id: "alice" }] }]}
          renderRow={(row) => row.id}
          onSelect={() => {}}
          listLabel="Assignee"
        >
          <ToolbarMenuButton icon={<Icon />} label="Assignee" value={value} />
        </FilterMenu>
        <ToolbarMenu icon={<Icon />} label="Status" value="Open">
          <DropdownMenuItem>Open</DropdownMenuItem>
        </ToolbarMenu>
      </Toolbar>
    );
  }

  const named = (name: string) =>
    screen.getByRole("button", { name, hidden: true });
  const label = (button: HTMLElement) =>
    button.querySelector("[data-slot=toolbar-label]");

  it("is drawn as ToolbarMenu's button: its words, its value and a ▾", async () => {
    render(<Assignee value="Alice" />);
    await settle();
    const assignee = named("Assignee Alice");
    const status = named("Status Open");
    expect(assignee.dataset.slot).toBe(status.dataset.slot);
    expect(sizeOf(assignee)).toBe(sizeOf(status));
    expect(assignee.className).toBe(status.className);
    expect(assignee.lastElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(label(assignee)?.className).toBe(label(status)?.className);
  });

  it("hides its words to fit and keeps its size, its value and its ▾", async () => {
    render(<Assignee value="Alice" />);
    await settle();
    // Full: Reply 77, Assignee and Status 161 and 147; their words hidden,
    // 28, 99 and 99.
    await layout.resize(240);
    const assignee = named("Assignee Alice");
    expect(label(assignee)?.getAttribute("aria-hidden")).toBe("true");
    expect(label(named("Reply"))?.getAttribute("aria-hidden")).toBe("true");
    expect(sizeOf(assignee)).toBe("default");
    expect(assignee.lastElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(assignee.closest("[data-overflowed]")).toBeNull();
    fireEvent.pointerMove(assignee, { pointerType: "mouse" });
    await act(
      () => new Promise((resolve) => setTimeout(resolve, TOOLTIP_DELAY_MS)),
    );
    expect(
      [...document.querySelectorAll("[data-slot=tooltip-content]")].map(
        (tooltip) => tooltip.firstChild?.textContent,
      ),
    ).toEqual(["Assignee"]);
  });

  it("is named by its words once they hide, with no value", async () => {
    render(<Assignee />);
    await settle();
    await layout.resize(200);
    const assignee = named("Assignee");
    expect(label(assignee)?.getAttribute("aria-hidden")).toBe("true");
    expect(assignee.getAttribute("aria-label")).toBe("Assignee");
    expect(sizeOf(assignee)).toBe("default");
  });

  it("opens the filter, one stop for the arrow keys", async () => {
    render(<Assignee value="Alice" />);
    await settle();
    named("Reply").focus();
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "ArrowRight",
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(document.activeElement).toBe(named("Assignee Alice"));
    fireEvent.click(named("Assignee Alice"));
    await settle();
    expect(screen.getByRole("listbox", { name: "Assignee" })).toBeTruthy();
  });
});

describe("SplitButton in a Toolbar", () => {
  it("is flat, hides its command's words, and goes to the menu as an item and a submenu", async () => {
    const onMerge = vi.fn();
    render(
      <Toolbar aria-label="Pull request">
        <SplitButton>
          <SplitButtonAction onClick={onMerge}>
            <Icon />
            <ToolbarLabel>Merge</ToolbarLabel>
          </SplitButtonAction>
          <SplitButtonMenu triggerLabel="Merge options">
            <DropdownMenuItem>Squash and merge</DropdownMenuItem>
          </SplitButtonMenu>
        </SplitButton>
      </Toolbar>,
    );
    await settle();
    const action = screen.getByRole("button", { name: "Merge" });
    expect(readPart(action, "button")?.variant).toBe("ghost");
    // 20 + 16 + 6 + 35 = 77, and the arrow 28: hiding the words leaves 56.
    await layout.resize(80);
    expect(sizeOf(action)).toBe("icon");
    await layout.resize(20);
    expect(await openMore()).toEqual(["Merge", "Merge options"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Merge" }));
    expect(onMerge).toHaveBeenCalled();
  });
});

describe("Toolbar as it lays itself out again", () => {
  /** Frames the test runs by hand, so it can look between them. */
  function stubFrames() {
    const frames = new Map<number, FrameRequestCallback>();
    let next = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      frames.set(++next, callback);
      return next;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
    return {
      frames,
      run() {
        const due = [...frames.values()];
        frames.clear();
        for (const callback of due) callback(0);
      },
    };
  }

  it("lets nothing in the row transition in the frame a new layout is first drawn in", async () => {
    const clock = stubFrames();
    const { unmount } = render(<Commands />);
    await settle();
    clock.run();
    expect(row()?.hasAttribute("data-relayout")).toBe(false);
    await layout.resize(90);
    expect(overflowed("Snooze")).toBe(true);
    expect(row()?.hasAttribute("data-relayout")).toBe(true);
    clock.run();
    expect(row()?.hasAttribute("data-relayout")).toBe(false);
    // The same layout again is no new one.
    await layout.resize(90);
    expect(row()?.hasAttribute("data-relayout")).toBe(false);
    expect(clock.frames.size).toBe(0);
    await layout.resize(1000);
    const el = row();
    expect(el?.hasAttribute("data-relayout")).toBe(true);
    unmount();
    expect(el?.hasAttribute("data-relayout")).toBe(false);
    expect(clock.frames.size).toBe(0);
  });

  it("draws nothing it holds for the ⋯ menu with a transition", async () => {
    const clock = stubFrames();
    render(<Commands />);
    await settle();
    await layout.resize(90);
    // Past the frame a new layout is drawn in, whose own freeze would answer.
    clock.run();
    expect(row()?.hasAttribute("data-relayout")).toBe(false);
    const snooze = byName("button", "Snooze");
    // On the element, over the Button's own transition from its CSS.
    expect(snooze.hasAttribute("data-out-of-flow")).toBe(true);
    expect(snooze.style.transitionProperty).toBe("none");
    // Under it, the row's rule, over any look's own: the rulers, held out of
    // the flow for good, hold Buttons, whose CSS draws a transition.
    const rulers = row()?.querySelector("[data-slot=toolbar-rulers]");
    expect(rulers?.hasAttribute("data-out-of-flow")).toBe(true);
    const ruler = rulers?.querySelector("button") as Element;
    const frozen = buttonDeclaration(ruler, "transition-property");
    expect(frozen?.value).toBe("none");
    expect(frozen?.layer).toBe("orz.context");
    await layout.resize(1000);
    expect(snooze.hasAttribute("data-out-of-flow")).toBe(false);
    expect(snooze.style.transitionProperty).toBe("");
  });
});

describe("Toolbar parts set away from their defaults", () => {
  const count = () =>
    trigger()?.querySelector<HTMLElement>("[data-slot=toolbar-overflow-count]");

  function Format({ active }: { active?: boolean }) {
    return (
      <Toolbar aria-label="Format">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Bold" aria-pressed active={active}>
          <Icon />
        </ToolbarButton>
      </Toolbar>
    );
  }

  it("counts a pressed ToolbarButton as set away, unless told otherwise", async () => {
    const { unmount } = render(<Format />);
    await settle();
    await layout.resize(60);
    expect(overflowed("Bold")).toBe(false);
    expect(overflowed("Archive")).toBe(true);
    unmount();
    await layout.resize(1000);
    render(<Format active={false} />);
    await settle();
    await layout.resize(60);
    expect(overflowed("Bold")).toBe(true);
    expect(overflowed("Archive")).toBe(false);
    expect(count()).toBeNull();
    expect(byName("button", "Bold").hasAttribute("active")).toBe(false);
  });

  it("counts a single-choice ToolbarGroup given active, and marks its heading in the menu", async () => {
    render(
      <Toolbar aria-label="Layout">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarGroup
          label="Alignment"
          selection="single"
          defaultValue="right"
          active
        >
          <ToolbarButton value="left" aria-label="Left">
            <Icon />
          </ToolbarButton>
          <ToolbarButton value="right" aria-label="Right">
            <Icon />
          </ToolbarButton>
        </ToolbarGroup>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const group = document.querySelector("[data-slot=toolbar-group]");
    // 28 + 56 + 28 = 112: Delete and Archive go before the group.
    await layout.resize(100);
    expect(group?.hasAttribute("data-overflowed")).toBe(false);
    expect(group?.hasAttribute("active")).toBe(false);
    // All three: the ⋯ with its count, 28 + 3 + 16.
    await layout.resize(50);
    expect(group?.hasAttribute("data-overflowed")).toBe(true);
    expect(count()?.textContent).toBe("1");
    await openMore();
    expect(
      screen
        .getByText("Alignment")
        .querySelector("[data-slot=toolbar-active-mark]"),
    ).not.toBeNull();
  });

  it("counts a SegmentedControl given toolbarActive", async () => {
    render(
      <Toolbar aria-label="Layout">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <SegmentedControl
          aria-label="View"
          defaultValue="board"
          collapse="overflow"
          toolbarActive
        >
          <SegmentedControlItem value="list">List</SegmentedControlItem>
          <SegmentedControlItem value="board">Board</SegmentedControlItem>
        </SegmentedControl>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const control = document.querySelector("[data-slot=segmented-control]");
    // 28 + 63 + 28 = 119: Delete and Archive go first.
    await layout.resize(100);
    expect(control?.hasAttribute("data-overflowed")).toBe(false);
    expect(trigger()?.getAttribute("aria-label")).toBe("More actions");
    await layout.resize(50);
    expect(control?.hasAttribute("data-overflowed")).toBe(true);
    expect(trigger()?.getAttribute("aria-label")).toBe(
      "More actions (1 active)",
    );
    await openMore();
    expect(
      screen.getByText("View").querySelector("[data-slot=toolbar-active-mark]"),
    ).not.toBeNull();
  });

  function Menus({ active }: { active: boolean[] }) {
    return (
      <Toolbar aria-label="Issues">
        {active.map((on, i) => (
          <ToolbarMenu
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
            key={i}
            icon={<Icon />}
            label={`F${i}`}
            active={on}
          >
            <DropdownMenuItem>Any</DropdownMenuItem>
          </ToolbarMenu>
        ))}
      </Toolbar>
    );
  }

  it("counts on the ⋯ the parts in it set away, in a marker badge hidden from a screen reader", async () => {
    render(<Menus active={[true, false, true]} />);
    await settle();
    await layout.resize(60);
    const badge = count();
    expect(badge?.textContent).toBe("2");
    expect(badge?.getAttribute("aria-hidden")).toBe("true");
    expect(badge && readPart(badge, "badge")?.variant).toBe("marker");
    expect(trigger()?.getAttribute("aria-label")).toBe(
      "More actions (2 active)",
    );
  });

  it("counts ten or more as 9+", async () => {
    render(<Menus active={Array.from({ length: 10 }, () => true)} />);
    await settle();
    // The ⋯ with `9+`: 28 + 3 + 22.
    await layout.resize(60);
    expect(count()?.textContent).toBe("9+");
    expect(trigger()?.getAttribute("aria-label")).toBe(
      "More actions (10 active)",
    );
  });

  it("counts nothing while only parts at their defaults are in the ⋯", async () => {
    render(<Menus active={[false, false]} />);
    await settle();
    await layout.resize(30);
    expect(trigger()).not.toBeNull();
    expect(count()).toBeNull();
    expect(trigger()?.getAttribute("aria-label")).toBe("More actions");
  });

  it("lays a permanent ⋯ out once with its count, not again for it", async () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Star" aria-pressed priority={-1}>
          <Icon />
        </ToolbarButton>
        <ToolbarOverflow>
          <DropdownMenuItem>Forward</DropdownMenuItem>
        </ToolbarOverflow>
      </Toolbar>,
    );
    await settle();
    // Star in the ⋯: 28 and the ⋯ with its count, 47.
    await layout.resize(76);
    expect(overflowed("Star")).toBe(true);
    expect(overflowed("Archive")).toBe(false);
    expect(count()?.textContent).toBe("1");
    // Measured in place with its count, which is not added twice.
    await layout.resize(76);
    await layout.resize(76);
    expect(overflowed("Archive")).toBe(false);
    expect(count()?.textContent).toBe("1");
  });

  it("marks the rows in the ⋯ menu of the parts set away, and leaves the others quiet", async () => {
    render(
      <Toolbar aria-label="Issues">
        <ToolbarMenu icon={<Icon />} label="Status" value="Closed" active>
          <DropdownMenuItem>Open</DropdownMenuItem>
        </ToolbarMenu>
        <ToolbarMenu icon={<Icon />} label="Owner" value="Anyone">
          <DropdownMenuItem>Me</DropdownMenuItem>
        </ToolbarMenu>
        <ToolbarMenu icon={<Icon />} label="Labels" active>
          <DropdownMenuItem>design</DropdownMenuItem>
        </ToolbarMenu>
        <FilterMenu
          query=""
          onQueryChange={() => {}}
          sections={[{ id: "all", rows: [{ id: "alice" }] }]}
          renderRow={(r) => r.id}
          onSelect={() => {}}
          listLabel="Author"
          toolbarValue="Alice"
          toolbarActive
        >
          <button type="button" data-test-width="90">
            Author
          </button>
        </FilterMenu>
      </Toolbar>,
    );
    await settle();
    await layout.resize(60);
    await openMore();
    const mark = (name: string) =>
      screen
        .getByRole("menuitem", { name })
        .querySelector("[data-slot=toolbar-active-mark]");
    expect(mark("Status Closed")).not.toBeNull();
    expect(mark("Owner Anyone")).toBeNull();
    expect(mark("Labels")).not.toBeNull();
    expect(mark("Author Alice")).not.toBeNull();
    const muted = drawn(
      "toolbar-overflow-value",
      "text-muted-foreground",
      "color",
    );
    const quiet = (name: string) => {
      const value = screen
        .getByRole("menuitem", { name })
        .querySelector("[data-slot=toolbar-overflow-value]");
      return value && partCascaded(value, "color") === muted
        ? value.textContent
        : undefined;
    };
    expect(quiet("Status Closed")).toBeUndefined();
    expect(quiet("Owner Anyone")).toBe("Anyone");
  });
});

describe("Toolbar warnings", () => {
  let warn: MockInstance<typeof console.warn>;
  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());
  const warned = (text: string) =>
    warn.mock.calls.some(([message]) => String(message).includes(text));
  const NESTED = "another toolbar's row";
  const SIZED = "the width the browser gave it";

  it("warns of a toolbar in another's row", async () => {
    render(
      <Toolbar aria-label="Outer">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <Toolbar aria-label="Inner">
          <ToolbarButton aria-label="Bold">
            <Icon />
          </ToolbarButton>
        </Toolbar>
      </Toolbar>,
    );
    await settle();
    expect(warned(NESTED)).toBe(true);
  });

  it("lets a toolbar stand in a surface a part opens", async () => {
    render(
      <Toolbar aria-label="Outer">
        <ToolbarItem>
          <Popover defaultOpen>
            <PopoverTrigger asChild>
              <button type="button">Format</button>
            </PopoverTrigger>
            <PopoverContent>
              <Toolbar aria-label="Inner">
                <ToolbarButton aria-label="Bold">
                  <Icon />
                </ToolbarButton>
              </Toolbar>
            </PopoverContent>
          </Popover>
        </ToolbarItem>
      </Toolbar>,
    );
    await settle();
    expect(screen.getByRole("toolbar", { name: "Inner" })).toBeTruthy();
    expect(warned(NESTED)).toBe(false);
  });

  it.each([
    ["grows", { flexGrow: 1 }],
    ["may shrink below its content", { minWidth: 0 }],
    ["clips what it shrinks over", { overflowX: "hidden" }],
  ] as const)("warns of a child it does not know that %s", async (_, style) => {
    render(
      <Toolbar aria-label="Inbox">
        <span style={style}>Inbox</span>
        <ToolbarButton aria-label="Refresh">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    expect(warned(SIZED)).toBe(true);
    expect(
      warn.mock.calls.filter(([m]) => String(m).includes(SIZED)),
    ).toHaveLength(1);
  });

  it("counts plain text, a child that keeps its width, a spacer and a flex ToolbarItem without a word", async () => {
    render(
      <Toolbar aria-label="Inbox">
        <span>Inbox</span>
        <span style={{ flexShrink: 0, minWidth: 0 }}>12</span>
        <ToolbarSpacer />
        <ToolbarItem flex minWidth={80}>
          <span className="truncate">Search results</span>
        </ToolbarItem>
        <ToolbarButton aria-label="Refresh">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    await layout.resize(100);
    expect(warned(SIZED)).toBe(false);
  });
});

describe("Toolbar remembering where the focus was", () => {
  let store: ToolbarStore | null = null;
  /** Reads the bar's store, drawing nothing. */
  function Probe() {
    store = useContext(ToolbarInternalContext)?.store ?? null;
    return null;
  }
  const last = () => store?.lastFocused ?? null;
  const tick = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  function Bar({
    snooze = true,
    onSnooze,
  }: {
    snooze?: boolean;
    onSnooze?: () => void;
  }) {
    return (
      <>
        <Toolbar aria-label="Thread">
          <Probe />
          <ToolbarButton aria-label="Archive">
            <Icon />
          </ToolbarButton>
          <ToolbarMenu icon={<Icon />} label="Status">
            <DropdownMenuItem>Open</DropdownMenuItem>
          </ToolbarMenu>
          {snooze && (
            <ToolbarButton aria-label="Snooze" onClick={onSnooze}>
              <Icon />
            </ToolbarButton>
          )}
        </Toolbar>
        <button type="button">Outside</button>
      </>
    );
  }

  it("follows the focus in the bar, and forgets it once the focus leaves for another element", async () => {
    render(<Bar />);
    await settle();
    const archive = screen.getByRole("button", { name: "Archive" });
    archive.focus();
    expect(last()).toBe(archive);
    screen.getByRole("button", { name: "Outside" }).focus();
    expect(last()).toBeNull();
  });

  it("counts a part's own menu, though it is elsewhere in the document", async () => {
    render(<Bar />);
    await settle();
    fireEvent.keyDown(screen.getByRole("button", { name: "Status" }), {
      key: "Enter",
    });
    await settle();
    const menu = screen.getByRole("menu");
    expect(menu.closest("[data-slot=toolbar]")).toBeNull();
    const active = document.activeElement;
    expect(active !== null && menu.contains(active)).toBe(true);
    expect(last()).toBe(active);
  });

  it("counts the ⋯ menu", async () => {
    render(<Bar />);
    await settle();
    await layout.resize(60);
    expect(await openMore()).toContain("Snooze");
    const snooze = screen.getByRole("menuitem", { name: "Snooze" });
    snooze.focus();
    expect(last()).toBe(snooze);
  });

  it("keeps the element that held the focus as it is removed", async () => {
    const { rerender } = render(<Bar />);
    await settle();
    const snooze = screen.getByRole("button", { name: "Snooze" });
    snooze.focus();
    rerender(<Bar snooze={false} />);
    await settle();
    expect(snooze.isConnected).toBe(false);
    expect(last()).toBe(snooze);
  });

  it("forgets an element that lets go of the focus while still there", async () => {
    render(<Bar />);
    await settle();
    const archive = screen.getByRole("button", { name: "Archive" });
    archive.focus();
    archive.blur();
    expect(last()).toBe(archive);
    await settle();
    expect(last()).toBeNull();
  });

  it("gives the caller's ref the bar, and calls the caller's focus handlers too", async () => {
    const ref = { current: null as HTMLDivElement | null };
    const onFocus = vi.fn();
    render(
      <Toolbar aria-label="Thread" ref={ref} onFocus={onFocus}>
        <Probe />
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const bar = screen.getByRole("toolbar", { name: "Thread" });
    expect(ref.current).toBe(bar);
    // The store measures through the same element.
    expect(store?.pane).toBe(bar);
    const archive = screen.getByRole("button", { name: "Archive" });
    archive.focus();
    expect(onFocus).toHaveBeenCalled();
    expect(last()).toBe(archive);
  });

  it("leaves the focus where it was put once the ⋯ menu has closed, and takes it back otherwise", async () => {
    let outside: HTMLElement | null = null;
    render(<Bar onSnooze={() => setTimeout(() => outside?.focus(), 0)} />);
    await settle();
    outside = screen.getByRole("button", { name: "Outside" });
    await layout.resize(60);
    await openMore();
    fireEvent.click(screen.getByRole("menuitem", { name: "Snooze" }));
    await tick();
    await tick();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(outside);

    await openMore();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await tick();
    await tick();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });
});

describe("Toolbar size xs, pane and ToolbarFocusable", () => {
  const arrowRight = async () => {
    fireEvent.keyDown(document.activeElement as HTMLElement, {
      key: "ArrowRight",
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    return document.activeElement;
  };

  it("gives its commands and its ⋯ the xs size under size=xs", async () => {
    render(
      <Toolbar aria-label="Header" size="xs">
        <ToolbarButton>Archive</ToolbarButton>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Snooze">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    expect(sizeOf(screen.getByRole("button", { name: "Archive" }))).toBe("xs");
    await layout.resize(100);
    expect(overflowed("Snooze")).toBe(true);
    expect(sizeOf(trigger())).toBe("icon-xs");
  });

  it("caps a prerendered bar's row at its own controls' height, unless the caller sets the cap", () => {
    const bar = (
      className?: string,
      size: "xs" | "sm" | "default" = "xs",
      control = (
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
      ),
    ) =>
      prerendered(
        renderToString(
          <Toolbar aria-label="Header" size={size} className={className}>
            {control}
          </Toolbar>,
        ),
      ).querySelector("[data-slot=toolbar]") as Element;
    const xs = bar();
    expect(readPart(xs, "toolbar")?.size).toBe("xs");
    expect(partCascaded(xs, "--orz-toolbar-row-cap")).toMatch(
      /^var\(--orz-spacing-control-xs\b/,
    );
    // On touch, where every control is a field's height, one gap past that.
    expect(partCascaded(xs, "--orz-toolbar-row-cap", { touch: true })).toMatch(
      /^var\(--orz-spacing-field-touch\b/,
    );
    // An `sm` bar, and an `xs` one with an `sm` button in it, as a form's foot has.
    const foot = bar(
      undefined,
      "xs",
      <ToolbarItem>
        <Button size="sm">Save</Button>
      </ToolbarItem>,
    );
    for (const sm of [bar(undefined, "sm"), foot]) {
      expect(partCascaded(sm, "--orz-toolbar-row-cap")).toMatch(
        /^var\(--orz-spacing-control-sm\b/,
      );
      expect(
        partCascaded(sm, "--orz-toolbar-row-cap", { touch: true }),
      ).toMatch(/^var\(--orz-spacing-field-touch\b/);
    }
    // The default size leaves the row at a control's height.
    expect(
      partCascaded(bar(undefined, "default"), "--orz-toolbar-row-cap"),
    ).toBeUndefined();
    // The caller's own cap, a class, wins over the bar's on any pointer.
    const own = bar("[--orz-toolbar-row-cap:2rem]");
    for (const touch of [false, true])
      expect(partCascaded(own, "--orz-toolbar-row-cap", { touch })).toBe(
        "2rem",
      );
  });

  it("draws no toolbar pane of its own with pane={false}, its arrows working as ever", async () => {
    render(
      <>
        <Toolbar aria-label="Framed">
          <ToolbarButton aria-label="One">
            <Icon />
          </ToolbarButton>
        </Toolbar>
        <Toolbar aria-label="Strip" pane={false}>
          <ToolbarButton aria-label="Archive">
            <Icon />
          </ToolbarButton>
          <ToolbarButton aria-label="Delete">
            <Icon />
          </ToolbarButton>
        </Toolbar>
      </>,
    );
    await settle();
    expect(
      readPart(screen.getByRole("toolbar", { name: "Framed" }), "pane")
        ?.variant,
    ).toBe("toolbar");
    const strip = screen.getByRole("toolbar", { name: "Strip" });
    expect(readPart(strip, "pane")).toBeNull();
    act(() => screen.getByRole("button", { name: "Archive" }).focus());
    expect((await arrowRight())?.getAttribute("aria-label")).toBe("Delete");
  });

  it("puts a button an item draws in the arrow-key order and the one Tab stop", async () => {
    render(
      <Toolbar aria-label="Header">
        <ToolbarItem flex>
          <ToolbarFocusable>
            <button type="button">series.patch</button>
          </ToolbarFocusable>
        </ToolbarItem>
        <ToolbarButton aria-label="Download">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const bar = screen.getByRole("toolbar", { name: "Header" });
    expect(tabStops(bar)).toEqual(["series.patch"]);
    act(() => screen.getByRole("button", { name: "series.patch" }).focus());
    expect((await arrowRight())?.getAttribute("aria-label")).toBe("Download");
    act(() => (document.activeElement as HTMLElement).blur());
    await settle();
    expect(tabStops(bar)).toEqual(["Download"]);
  });

  it("names a link drawn through asChild by the name its child carries, on the bar and in the ⋯", async () => {
    render(
      <Toolbar aria-label="Header">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarButton asChild>
          <a href="#notes.md" download="notes.md" aria-label="Download">
            <Icon />
          </a>
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    expect(
      screen.getByRole("link", { name: "Download" }).getAttribute("aria-label"),
    ).toBe("Download");
    await layout.resize(40);
    expect(await openMore()).toEqual(["Archive", "Download"]);
    expect(
      screen.getByRole("menuitem", { name: "Download" }).getAttribute("href"),
    ).toBe("#notes.md");
  });

  it("renders what it wraps as it is in the ⋯ menu", async () => {
    render(
      <Toolbar aria-label="Header">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarItem
          overflow={
            <ToolbarFocusable>
              <DropdownMenuItem>Pages</DropdownMenuItem>
            </ToolbarFocusable>
          }
        >
          <ToolbarFocusable>
            <button type="button">Pages</button>
          </ToolbarFocusable>
        </ToolbarItem>
      </Toolbar>,
    );
    await settle();
    await layout.resize(60);
    expect(await openMore()).toEqual(["Pages"]);
  });
});

describe("ToolbarItem keepChars", () => {
  function Header({ name, minWidth }: { name: string; minWidth?: number }) {
    return (
      <Toolbar aria-label="Header">
        <ToolbarItem flex keepChars={20} minWidth={minWidth}>
          <ToolbarItemText>{name}</ToolbarItemText>
        </ToolbarItem>
        <ToolbarButton aria-label="Raw">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Download">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Expand">
          <Icon />
        </ToolbarButton>
      </Toolbar>
    );
  }
  // 12 characters, 84px.
  const SHORT = "series.patch";
  // 40 characters: without a canvas, 21 of them are kept, 147px.
  const LONG = "2026-11-27-retry-rollout-for-fetch.patch";
  const item = () =>
    document.querySelector<HTMLElement>("[data-slot=toolbar-item]");

  it("keeps a name shorter than keepChars whole, the commands going first", async () => {
    render(<Header name={SHORT} />);
    await layout.resize(84 + 3 * 28);
    expect(trigger()).toBeNull();
    await layout.resize(84 + 3 * 28 - 1);
    expect(overflowed("Expand")).toBe(true);
    expect(overflowed("Raw")).toBe(false);
    expect(item()?.hasAttribute("data-overflowed")).toBe(false);
  });

  it("keeps the first keepChars characters of a longer name and an ellipsis", async () => {
    render(<Header name={LONG} />);
    await layout.resize(147 + 3 * 28);
    expect(trigger()).toBeNull();
    await layout.resize(147 + 3 * 28 - 1);
    expect(overflowed("Expand")).toBe(true);
    expect(overflowed("Raw")).toBe(false);
    await layout.resize(147 + 28);
    expect(overflowed("Raw")).toBe(true);
    expect(item()?.hasAttribute("data-overflowed")).toBe(false);
  });

  it("reads a name a button in the text cuts short as whole, not as the part it shows", async () => {
    render(
      <Toolbar aria-label="Header">
        <ToolbarItem flex keepChars={20}>
          <ToolbarItemText data-test-width="40">
            <ToolbarFocusable>
              <button type="button" data-test-width="40">
                {SHORT}
              </button>
            </ToolbarFocusable>
          </ToolbarItemText>
        </ToolbarItem>
        <ToolbarButton aria-label="Raw">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Download">
          <Icon />
        </ToolbarButton>
        <ToolbarButton aria-label="Expand">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    // Drawn 40px wide, the button holds the name's 84.
    Object.defineProperty(
      screen.getByRole("button", { name: SHORT }),
      "scrollWidth",
      { value: 84 },
    );
    await layout.resize(84 + 3 * 28);
    expect(trigger()).toBeNull();
    await layout.resize(84 + 3 * 28 - 1);
    expect(overflowed("Expand")).toBe(true);
  });

  it("reads a name cut by under a pixel as wide as it is whole", async () => {
    // 84.5px whole, which a Range over it reports cut or not. Cut to 83.8px,
    // by less than a scroll width's whole pixel, its box holds nothing back.
    const range = vi
      .spyOn(Range.prototype, "getBoundingClientRect")
      .mockReturnValue(DOMRect.fromRect({ width: 84.5 }));
    onTestFinished(() => range.mockRestore());
    function Cut({ shown }: { shown: number }) {
      return (
        <Toolbar aria-label="Header">
          <ToolbarItem flex keepChars={20}>
            <ToolbarItemText data-test-width={shown}>{SHORT}</ToolbarItemText>
          </ToolbarItem>
          <ToolbarButton aria-label="Raw">
            <Icon />
          </ToolbarButton>
          <ToolbarButton aria-label="Download">
            <Icon />
          </ToolbarButton>
          <ToolbarButton aria-label="Expand">
            <Icon />
          </ToolbarButton>
        </Toolbar>
      );
    }
    for (const shown of [84.5, 83.8]) {
      const { unmount } = render(<Cut shown={shown} />);
      await layout.resize(85 + 3 * 28);
      expect(trigger()).toBeNull();
      await layout.resize(85 + 3 * 28 - 1);
      expect(overflowed("Expand")).toBe(true);
      unmount();
      await layout.resize(1000);
    }
  });

  it("takes minWidth when it is the larger", async () => {
    render(<Header name={SHORT} minWidth={200} />);
    await layout.resize(200 + 3 * 28);
    expect(trigger()).toBeNull();
    await layout.resize(200 + 3 * 28 - 1);
    expect(overflowed("Expand")).toBe(true);
  });

  it("lays the bar out again when the text changes", async () => {
    const { rerender } = render(<Header name={SHORT} />);
    await layout.resize(84 + 3 * 28);
    expect(trigger()).toBeNull();
    rerender(<Header name={LONG} />);
    await settle();
    expect(overflowed("Expand")).toBe(true);
    rerender(<Header name={SHORT} />);
    await settle();
    expect(trigger()).toBeNull();
  });

  function Titled({ query = "" }: { query?: string }) {
    return (
      <Toolbar aria-label="Header">
        <ToolbarItem flex keepChars={20}>
          <ToolbarItemText>{SHORT}</ToolbarItemText>
        </ToolbarItem>
        <ToolbarSearch label="Search" value={query} onValueChange={() => {}} />
        <ToolbarButton aria-label="Raw">
          <Icon />
        </ToolbarButton>
      </Toolbar>
    );
  }
  // The item its 84px of words and nothing around them, the search counted
  // at its 160px minWidth, the command and the ⋯ 28px each.
  const minWidth = () => Number.parseFloat(item()?.style.minWidth ?? "");

  it("holds the item to the width it keeps, so a search at its widest narrows first", async () => {
    // Laid out from a basis of nothing beside a search at `flex: 0 1 280px`,
    // the item would be handed what the search's 280px leave: at 300px wide,
    // 300 - 280 - 28 = 0 of the 84 the bar counted it at.
    render(<Titled />);
    await layout.resize(84 + 160 + 28);
    expect(trigger()).toBeNull();
    expect(minWidth()).toBe(84);
    await layout.resize(1000);
    expect(minWidth()).toBe(84);
  });

  it("cuts the item past keepChars only when the bar is short with everything moved, then scrolls", async () => {
    // With a query, the search keeps its field: the command goes into the ⋯,
    // then the item gives up its words, and only then does the bar scroll.
    render(<Titled query="retry" />);
    await layout.resize(84 + 160 + 28 - 10);
    expect(overflowed("Raw")).toBe(true);
    expect(minWidth()).toBe(74);
    const bar = row()?.closest("[data-slot=toolbar]") as Element;
    expect(bar.hasAttribute("data-scrollable")).toBe(false);
    expect(partCascaded(bar, "overflow-x")).toBe("clip");
    await layout.resize(160 + 28 - 1);
    expect(minWidth()).toBe(0);
    expect(bar.hasAttribute("data-scrollable")).toBe(true);
    expect(partCascaded(bar, "overflow-x")).toBe("auto");
  });
});
