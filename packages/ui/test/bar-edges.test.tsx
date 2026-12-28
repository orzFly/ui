import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { useState } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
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
import { FilterMenu } from "../src/components/filter-menu.tsx";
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
  type SheetOverlayKind,
  type SheetSide,
  SheetTitle,
  SheetTrigger,
} from "../src/components/sheet.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { closeWindows, openWindow, there } from "./other-window.tsx";

// Safari on a phone colours its status bar and its toolbar by what is fixed at the window's edges. What
// it makes of the strips an overlay lays there was measured on a phone (UI-728); here is that they are
// there, in the shape it takes them in, where it finds them before what they stand for, and gone after.

const device = { fine: false, wide: false };
const SCRIM = "rgba(20, 20, 20, 0.3)";
const SURFACE = "rgb(255, 255, 255)";
const WINDOW = { width: 390, height: 700 };
/** How large the dialog or the sheet is drawn, as happy-dom lays nothing out. */
const drawn = { width: 0, height: 0 };
const watching = new Set<() => void>();
let sheet: HTMLStyleElement;

beforeEach(() => {
  device.fine = false;
  device.wide = false;
  drawn.width = 300;
  drawn.height = 200;
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches:
      query === POINTER_FINE
        ? device.fine
        : query === MD_UP
          ? device.wide
          : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal("innerWidth", WINDOW.width);
  vi.stubGlobal("innerHeight", WINDOW.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      look: () => void;
      constructor(look: () => void) {
        this.look = look;
      }
      observe() {
        watching.add(this.look);
      }
      unobserve() {}
      disconnect() {
        watching.delete(this.look);
      }
    },
  );
  for (const [name, of] of [
    ["offsetWidth", "width"],
    ["offsetHeight", "height"],
  ] as const)
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(
      () => drawn[of],
    );
  // The looks' own colours, and a phone's menu's scrim, which its wrapper draws (menu-sheet.css).
  sheet = document.createElement("style");
  sheet.textContent = `
    :root { --orz-popover: ${SURFACE}; --orz-color-scrim: ${SCRIM} }
    .orz-dialog-overlay, .orz-sheet-overlay--overlay-dim { background-color: ${SCRIM} }
    .orz-dialog-content, .orz-sheet-content { background-color: ${SURFACE} }
  `;
  document.head.append(sheet);
  const { getComputedStyle: computed } = window;
  vi.stubGlobal("getComputedStyle", (element: Element, pseudo?: string) =>
    pseudo === "::before" &&
    element.hasAttribute("data-radix-popper-content-wrapper")
      ? { content: '""', backgroundColor: SCRIM }
      : computed.call(window, element, pseudo),
  );
});
afterEach(() => {
  sheet.remove();
  watching.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const settle = () => act(async () => {});
/** The dialog or the sheet comes to another size. */
const resize = (width: number, height: number) =>
  act(async () => {
    Object.assign(drawn, { width, height });
    for (const look of watching) look();
  });
async function press(name: string) {
  const target = screen.getByRole("button", { name, hidden: true });
  fireEvent.pointerDown(target, { button: 0, pointerType: "touch" });
  fireEvent.click(target);
  await settle();
}
async function pressEscape() {
  fireEvent.keyDown(
    document.querySelector('[role="option"]') ??
      document.activeElement ??
      document.body,
    { key: "Escape" },
  );
  await settle();
}

const strips = () => [
  ...document.querySelectorAll<HTMLElement>('[data-slot="bar-edge"]'),
];
const edgeOf = ({ style }: HTMLElement) =>
  style.top === "0px" ? "top" : "bottom";
/** Where a strip stands beside `element`: in it, over it (after it on the page) or under it. */
function placeOf(strip: Element, element: Element) {
  const at = element.compareDocumentPosition(strip);
  if (at & Node.DOCUMENT_POSITION_CONTAINED_BY) return "in";
  return at & Node.DOCUMENT_POSITION_FOLLOWING ? "over" : "under";
}
/** Each strip's edge, its place beside the overlay's surface and its colour, in the page's order. */
const laid = (surface = screen.getByRole("dialog")) =>
  strips().map(
    (strip) =>
      `${edgeOf(strip)} ${placeOf(strip, surface)} ${strip.style.backgroundColor}`,
  );
/** What Safari comes to at an edge: the last on the page of the strips there. */
const found = (edge: string) =>
  strips()
    .filter((strip) => edgeOf(strip) === edge)
    .at(-1)?.style.backgroundColor;

const Box = ({ children }: { children?: ReactNode }) => (
  <Dialog>
    <DialogTrigger>Open a dialog</DialogTrigger>
    <DialogContent>
      <DialogTitle>Rename</DialogTitle>
      <DialogDescription>Old links keep working.</DialogDescription>
      {children}
    </DialogContent>
  </Dialog>
);
const Panel = ({
  side,
  overlay,
  modal,
  children,
}: {
  side: SheetSide;
  overlay?: SheetOverlayKind;
  modal?: boolean;
  children?: ReactNode;
}) => (
  <Sheet modal={modal}>
    <SheetTrigger>Open a sheet</SheetTrigger>
    <SheetContent side={side} overlay={overlay}>
      <SheetTitle>Panel</SheetTitle>
      <SheetDescription>Of the page.</SheetDescription>
      {children}
    </SheetContent>
  </Sheet>
);
const Menu = ({ children }: { children?: ReactNode }) => (
  <DropdownMenu>
    <DropdownMenuTrigger>Open a menu</DropdownMenuTrigger>
    <DropdownMenuContent>
      <DropdownMenuItem>One</DropdownMenuItem>
      {children}
    </DropdownMenuContent>
  </DropdownMenu>
);

it("is a strip Safari takes for a bar of the page's, which draws nothing and takes no press", async () => {
  render(<Box />);
  await press("Open a dialog");
  expect(strips()).toHaveLength(2);
  for (const { style, childNodes } of strips()) {
    expect(style.position).toBe("fixed");
    expect(style.insetInline).toBe("0");
    // 10px and less is passed over.
    expect(Number.parseFloat(style.height)).toBeGreaterThan(10);
    expect(style.pointerEvents).toBe("none");
    expect(style.backgroundClip).toBe("text");
    expect(childNodes).toHaveLength(0);
  }
});

describe("with a mouse", () => {
  it.each<[string, string, ReactNode]>([
    ["a dialog", "Open a dialog", <Box key="d" />],
    ["a sheet", "Open a sheet", <Panel key="s" side="left" />],
    ["a menu", "Open a menu", <Menu key="m" />],
  ])("%s lays none", async (_, name, drawnIn) => {
    device.fine = true;
    Object.assign(drawn, WINDOW);
    render(drawnIn);
    await press(name);
    expect(
      document.querySelector('[role="dialog"], [role="menu"]'),
    ).not.toBeNull();
    expect(strips()).toEqual([]);
  });
});

describe("on a touch screen", () => {
  it("a dialog lays both under it, in its scrim and the scrim's colour, and they go with it", async () => {
    render(<Box />);
    await press("Open a dialog");
    expect(laid()).toEqual(["top under inherit", "bottom under inherit"]);
    const scrim = document.querySelector('[data-slot="dialog-overlay"]');
    for (const strip of strips()) expect(strip.parentElement).toBe(scrim);
    await pressEscape();
    expect(strips()).toEqual([]);
  });

  it.each<[SheetSide, string]>([
    ["bottom", "top"],
    ["top", "bottom"],
  ])(
    "a sheet from the %s lays one over it at its own edge, and the scrim's at the other",
    async (side, edge) => {
      drawn.width = WINDOW.width;
      render(<Panel side={side} />);
      await press("Open a sheet");
      expect(laid()).toEqual([
        `${edge} under inherit`,
        `${side} over var(--orz-popover)`,
      ]);
      await pressEscape();
      expect(strips()).toEqual([]);
    },
  );

  // A sheet is away before its scrim has faded: a bar that took the scrim's colour then, or none, was
  // seen to blink on a phone.
  it.each<SheetSide>(["left", "bottom"])(
    "a sheet from the %s leaves its own there until its scrim has gone",
    async (side) => {
      Object.assign(drawn, {
        width: 292,
        height: side === "left" ? WINDOW.height : 300,
      });
      sheet.textContent += '[data-state="closed"] { animation-name: exit }';
      render(<Panel side={side} />);
      await press("Open a sheet");
      const open = [found("top"), found("bottom")];
      expect(open).toContain("var(--orz-popover)");
      const over = (slot: string) =>
        act(async () => {
          fireEvent.animationEnd(
            document.querySelector(`[data-slot="${slot}"]`) as Element,
            { animationName: "exit" },
          );
        });
      await pressEscape();
      expect([found("top"), found("bottom")]).toEqual(open);
      Object.assign(drawn, { width: 0, height: 0 });
      await over("sheet-content");
      await resize(0, 0);
      expect(screen.queryByRole("dialog")).toBeNull();
      expect([found("top"), found("bottom")]).toEqual(open);
      await over("sheet-overlay");
      expect(strips()).toEqual([]);
    },
  );

  it("a sheet with no scrim, which leaves the page in use, lays them all the same", async () => {
    Object.assign(drawn, { width: 292, height: WINDOW.height });
    render(<Panel side="left" modal={false} />);
    await press("Open a sheet");
    expect(laid()).toEqual([
      "top over var(--orz-popover)",
      "bottom over var(--orz-popover)",
    ]);
    await pressEscape();
    expect(strips()).toEqual([]);
  });

  it.each<SheetSide>(["left", "right"])(
    "a sheet from the %s lays both over it as well, in its own colour, where it is under the window's middle",
    async (side) => {
      Object.assign(drawn, { width: 292, height: WINDOW.height });
      render(<Panel side={side} />);
      await press("Open a sheet");
      expect(laid()).toEqual([
        "top under inherit",
        "bottom under inherit",
        "top over var(--orz-popover)",
        "bottom over var(--orz-popover)",
      ]);
      await pressEscape();
      expect(strips()).toEqual([]);
    },
  );

  it("one narrower than half the window lays none over it, as a tablet's is", async () => {
    Object.assign(drawn, { width: 180, height: WINDOW.height });
    render(<Panel side="left" />);
    await press("Open a sheet");
    expect(laid()).toEqual(["top under inherit", "bottom under inherit"]);
  });

  it("a sheet that dims nothing lays none in a scrim's colour", async () => {
    Object.assign(drawn, { width: 292, height: WINDOW.height });
    render(<Panel side="left" overlay="clear" />);
    await press("Open a sheet");
    expect(laid()).toEqual([
      "top over var(--orz-popover)",
      "bottom over var(--orz-popover)",
    ]);
  });

  it("a dialog that comes to fill the window lays them over it, and takes them back", async () => {
    render(<Box />);
    await press("Open a dialog");
    await resize(WINDOW.width, WINDOW.height);
    expect(found("top")).toBe("var(--orz-popover)");
    expect(found("bottom")).toBe("var(--orz-popover)");
    await resize(300, 200);
    expect(laid()).toEqual(["top under inherit", "bottom under inherit"]);
  });

  it("takes a colour an app gave the surface", async () => {
    Object.assign(drawn, { width: 292, height: WINDOW.height });
    sheet.textContent +=
      ".orz-sheet-content { background-color: rgb(1, 2, 3) }";
    render(<Panel side="left" />);
    await press("Open a sheet");
    expect(found("top")).toBe("rgb(1, 2, 3)");
  });
});

describe("a phone's sheet of a menu lays one at the top, over the scrim its wrapper draws", () => {
  const Lists = {
    DropdownMenu: () => <Menu />,
    Select: () => (
      <Select>
        <SelectTrigger aria-label="Open a menu">
          <SelectValue placeholder="Pick" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="one">One</SelectItem>
        </SelectContent>
      </Select>
    ),
    FilterMenu: () => (
      <FilterMenu
        query=""
        onQueryChange={() => {}}
        sections={[{ id: "all", rows: [{ id: "one" }] }]}
        renderRow={(row) => row.id}
        onSelect={() => {}}
      >
        <button type="button">Open a menu</button>
      </FilterMenu>
    ),
  };
  it.each(Object.entries(Lists))("%s", async (_, List) => {
    render(<List />);
    const trigger =
      screen.queryByRole("combobox") ??
      screen.getByRole("button", { name: "Open a menu" });
    fireEvent.pointerDown(trigger, { button: 0, pointerType: "touch" });
    fireEvent.click(trigger);
    await settle();
    const wrapper = document.querySelector(
      "[data-radix-popper-content-wrapper]",
    ) as HTMLElement;
    expect(laid(wrapper)).toEqual(["top over var(--orz-color-scrim)"]);
    await pressEscape();
    expect(strips()).toEqual([]);
  });

  it("and none in another window, which has no bar of Safari's", async () => {
    const other = openWindow();
    onTestFinished(closeWindows);
    Object.assign(other.defaultView as Window, { matchMedia });
    render(there(other, <Menu />));
    const trigger = within(other.body).getByRole("button", {
      name: "Open a menu",
    });
    fireEvent.pointerDown(trigger, { button: 0, pointerType: "touch" });
    fireEvent.click(trigger);
    await settle();
    expect(other.querySelector('[data-form="sheet"]')).not.toBeNull();
    expect(other.querySelector('[data-slot="bar-edge"]')).toBeNull();
    expect(strips()).toEqual([]);
  });

  it("and none where it floats, on a tablet", async () => {
    device.wide = true;
    render(<Menu />);
    await press("Open a menu");
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(strips()).toEqual([]);
  });
});

// Safari lays a scrim's colour over the page's own, whatever lies between.
describe("one over another", () => {
  const twice =
    /^rgb\(from .*r g b \/ min\(0\.74, 1 - pow\(1 - alpha, 2\)\)\)$/;

  it("is as dense as both, until the one over it has gone", async () => {
    render(
      <Box>
        <Menu />
      </Box>,
    );
    await press("Open a dialog");
    await press("Open a menu");
    expect(found("top")).toMatch(twice);
    await pressEscape();
    expect(found("top")).toBe("inherit");
  });

  it("is of its own scrim alone at an edge a sheet stands on", async () => {
    drawn.width = WINDOW.width;
    render(
      <Panel side="bottom">
        <Box />
      </Panel>,
    );
    await press("Open a sheet");
    await press("Open a dialog");
    expect(found("top")).toMatch(twice);
    expect(found("bottom")).toBe("inherit");
  });

  it("is so over a sheet that stands on both", async () => {
    Object.assign(drawn, { width: 292, height: WINDOW.height });
    render(
      <Panel side="left">
        <Box />
      </Panel>,
    );
    await press("Open a sheet");
    drawn.height = 200;
    await press("Open a dialog");
    expect(found("top")).toBe("inherit");
    expect(found("bottom")).toBe("inherit");
  });

  // The dialog is on the page before the menu is told to close.
  it("is of its own alone once the menu that opened it has gone", async () => {
    function FromMenu() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger>Open a menu</DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => setOpen(true)}>
                Rename…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogTitle>Rename</DialogTitle>
              <DialogDescription>Old links keep working.</DialogDescription>
            </DialogContent>
          </Dialog>
        </>
      );
    }
    render(<FromMenu />);
    await press("Open a menu");
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename…" }));
    await settle();
    expect(screen.getByRole("dialog", { name: "Rename" })).toBeTruthy();
    expect(found("top")).toBe("inherit");
    expect(found("bottom")).toBe("inherit");
  });
});
