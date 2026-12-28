import { act, fireEvent, render, screen } from "@testing-library/react";
import { Direction } from "radix-ui";
import { Profiler, type ReactElement, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ColorPicker } from "../src/components/color-picker.tsx";
import {
  Dialog,
  DialogContent,
  DialogTitle,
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
import { MediaControls } from "../src/components/media-controls.tsx";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import { RadioGroup, RadioGroupItem } from "../src/components/radio-group.tsx";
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
  SheetTitle,
  SheetTrigger,
} from "../src/components/sheet.tsx";
import { Slider } from "../src/components/slider.tsx";
import { Switch } from "../src/components/switch.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
} from "../src/components/toolbar.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/tooltip.tsx";
import { readsDirections } from "./directions.ts";
import { closeWindows, openWindow, renderThere } from "./other-window.tsx";
import { partCascaded } from "./part-css.ts";

// The parts Radix draws take the page's direction, and its keys, with nothing said to them. Radix
// takes one it is given none for to be read from the left, and wrote that on it (UI-710).

type Dir = "ltr" | "rtl";

const asked = readsDirections();
const page = document.documentElement;

afterEach(async () => {
  page.removeAttribute("dir");
  await closeWindows();
});

const NAMES = ["One", "Two", "Three"];

const tabs = (props: { dir?: Dir } = {}) => (
  <Tabs data-testid="part" defaultValue="Two" {...props}>
    <TabsList aria-label="Set">
      {NAMES.map((name) => (
        <TabsTrigger key={name} value={name}>
          {name}
        </TabsTrigger>
      ))}
    </TabsList>
    <TabsContent value="Two">Panel</TabsContent>
  </Tabs>
);
const radios = (props: { dir?: Dir } = {}) => (
  <RadioGroup data-testid="part" defaultValue="Two" {...props}>
    {NAMES.map((name) => (
      <RadioGroupItem key={name} value={name} aria-label={name} />
    ))}
  </RadioGroup>
);
const bar = (props: { dir?: Dir } = {}) => (
  <Toolbar data-testid="part" {...props}>
    {NAMES.map((name) => (
      <ToolbarButton key={name} aria-label={name} />
    ))}
  </Toolbar>
);
const group = (props: { dir?: Dir } = {}) => (
  <ToolbarGroup
    data-testid="part"
    label="Set"
    selection="single"
    defaultValue="Two"
    {...props}
  >
    {NAMES.map((name) => (
      <ToolbarButton key={name} value={name} aria-label={name} />
    ))}
  </ToolbarGroup>
);

const GROUPS = [
  ["Tabs", tabs, "tab"],
  ["a RadioGroup", radios, "radio"],
  ["a Toolbar", bar, "button"],
  ["a ToolbarGroup of its own", group, "radio"],
] as const;

const item = (doc: Document, name: string) => {
  const found = [
    ...doc.querySelectorAll<HTMLElement>("[data-radix-collection-item]"),
  ].find((el) => (el.getAttribute("aria-label") ?? el.textContent) === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
const focused = (doc: Document) => {
  const at = doc.activeElement;
  return at?.getAttribute("aria-label") ?? at?.textContent;
};

/** Presses `key` where the focus is, in `doc`. Radix moves the focus a task later. */
async function press(key: string, doc: Document = document) {
  const at = doc.activeElement as HTMLElement;
  await act(async () => {
    fireEvent.keyDown(at, { key });
    await new Promise((done) => setTimeout(done, 5));
    fireEvent.keyUp(doc.activeElement ?? at, { key });
  });
}

const block = (dir: Dir, children: ReactNode) => (
  <div dir={dir}>{children}</div>
);

describe.each(GROUPS)("%s", (_, part, role) => {
  it("is left to the page's direction, given none of its own", () => {
    render(part());
    expect(screen.getByTestId("part").hasAttribute("dir")).toBe(false);
  });

  it("goes the way ← and → point where it stands, and round its ends", async () => {
    render(block("rtl", part()));
    act(() => item(document, "Two").focus());
    await press("ArrowLeft");
    expect(focused(document)).toBe("Three");
    await press("ArrowLeft");
    expect(focused(document)).toBe("One");
    await press("ArrowRight");
    expect(focused(document)).toBe("Three");
    await press("ArrowRight");
    expect(focused(document)).toBe("Two");
    await press("Home");
    expect(focused(document)).toBe("One");
  });

  it("goes by its own part of the page, and by a change of it from the next key on", async () => {
    page.dir = "rtl";
    render(block("ltr", part()));
    act(() => item(document, "Two").focus());
    await press("ArrowRight");
    expect(focused(document)).toBe("Three");
    const around = screen.getByTestId("part").closest("[dir]") as HTMLElement;
    around.dir = "rtl";
    await press("ArrowRight");
    expect(focused(document)).toBe("Two");
  });

  it("chooses what an arrow comes to as it does from the left", async () => {
    if (role === "button") return;
    const chosen = () =>
      document
        .querySelector('[aria-selected="true"], [aria-checked="true"]')
        ?.getAttribute("aria-label") ??
      document.querySelector('[aria-selected="true"]')?.textContent;
    const walk = async (dir: Dir, key: string) => {
      const { unmount } = render(block(dir, part()));
      act(() => item(document, "Two").focus());
      await press(key);
      const found = chosen();
      unmount();
      return found;
    };
    expect(await walk("rtl", "ArrowLeft")).toBe(
      await walk("ltr", "ArrowRight"),
    );
  });

  it.each(["dir", "a DirectionProvider"])(
    "keeps to the direction the app gives it by %s",
    async (by) => {
      page.dir = "rtl";
      render(
        by === "dir" ? (
          part({ dir: "ltr" })
        ) : (
          <Direction.Provider dir="ltr">{part()}</Direction.Provider>
        ),
      );
      expect(screen.getByTestId("part").getAttribute("dir")).toBe("ltr");
      act(() => item(document, "Two").focus());
      await press("ArrowRight");
      expect(focused(document)).toBe("Three");
    },
  );

  it("goes the way ← and → point in another window", async () => {
    const other = openWindow();
    asked.in(other);
    other.documentElement.dir = "rtl";
    renderThere(other, part());
    act(() => item(other, "Two").focus());
    await press("ArrowLeft", other);
    expect(focused(other)).toBe("Three");
    await press("ArrowRight", other);
    expect(focused(other)).toBe("Two");
  });

  it("asks nothing about directions on a page read from the left until a key needs it", () => {
    render(part());
    expect(asked.dir).toBe(0);
  });
});

describe("a Slider", () => {
  const slider = (props: object = {}) => (
    <Slider aria-label="Level" defaultValue={[20]} step={10} {...props} />
  );
  const thumb = () => screen.getByRole("slider");
  /** How far in its range starts and ends, from the left and from the right. */
  const place = () => {
    const { left, right } = (
      document.querySelector("[data-slot=slider-range]") as HTMLElement
    ).style;
    return `${left} to ${right}`;
  };
  const from = {
    left: "0% to 80%",
    right: "80% to 0%",
  };

  it("runs from the right on a page read from there, and its keys with it", () => {
    render(block("rtl", slider()));
    expect(place()).toBe(from.right);
    fireEvent.keyDown(thumb(), { key: "ArrowLeft" });
    expect(thumb().getAttribute("aria-valuenow")).toBe("30");
    fireEvent.keyDown(thumb(), { key: "ArrowRight" });
    expect(thumb().getAttribute("aria-valuenow")).toBe("20");
  });

  it("follows the page as its direction changes, and stops once it is gone", async () => {
    const { unmount } = render(slider());
    expect(place()).toBe(from.left);
    await act(async () => {
      page.dir = "rtl";
    });
    expect(place()).toBe(from.right);
    await act(async () => {
      page.dir = "ltr";
    });
    expect(place()).toBe(from.left);
    unmount();
    asked.dir = 0;
    await act(async () => {
      page.dir = "rtl";
    });
    expect(asked.dir).toBe(0);
  });

  it("keeps to the direction it is given", () => {
    page.dir = "rtl";
    const { unmount } = render(slider({ dir: "ltr" }));
    expect(place()).toBe(from.left);
    unmount();
    render(<Direction.Provider dir="ltr">{slider()}</Direction.Provider>);
    expect(place()).toBe(from.left);
  });

  it("renders no more for it on a page read from the left", () => {
    const commits = (ui: ReactElement) => {
      let count = 0;
      const { unmount } = render(
        <Profiler id="slider" onRender={() => count++}>
          {ui}
        </Profiler>,
      );
      unmount();
      return count;
    };
    // Given its direction it asks for none.
    expect(commits(slider())).toBe(commits(slider({ dir: "ltr" })));
    asked.style = 0;
    render(slider());
    expect(asked.style).toBe(0);
  });

  it("asks nothing where it runs up and down", () => {
    render(slider({ orientation: "vertical" }));
    expect(asked.dir).toBe(0);
  });
});

/** Every overlay, by what opens it; `surface` finds what it opens. */
const OVERLAYS: [string, ReactElement, () => HTMLElement][] = [
  [
    "a Popover",
    <Popover key="p" defaultOpen>
      <PopoverTrigger>Open</PopoverTrigger>
      <PopoverContent data-testid="surface">Words</PopoverContent>
    </Popover>,
    () => screen.getByTestId("surface"),
  ],
  [
    "a Popover by its anchor",
    <Popover key="a" open>
      <PopoverAnchor>
        <span>Field</span>
      </PopoverAnchor>
      <PopoverContent data-testid="surface">Words</PopoverContent>
    </Popover>,
    () => screen.getByTestId("surface"),
  ],
  [
    "a HoverCard",
    <HoverCard key="h" open>
      <HoverCardTrigger href="#a">Open</HoverCardTrigger>
      <HoverCardContent data-testid="surface">Words</HoverCardContent>
    </HoverCard>,
    () => screen.getByTestId("surface"),
  ],
  [
    "a Tooltip",
    <TooltipProvider key="t">
      <Tooltip open>
        <TooltipTrigger>Open</TooltipTrigger>
        <TooltipContent data-testid="surface">Words</TooltipContent>
      </Tooltip>
    </TooltipProvider>,
    () => screen.getByTestId("surface"),
  ],
  [
    "a Dialog",
    <Dialog key="d" defaultOpen>
      <DialogTrigger>Open</DialogTrigger>
      <DialogContent data-testid="surface" aria-describedby={undefined}>
        <DialogTitle>Title</DialogTitle>
      </DialogContent>
    </Dialog>,
    () => screen.getByTestId("surface"),
  ],
  [
    "a Sheet",
    <Sheet key="s" defaultOpen>
      <SheetTrigger>Open</SheetTrigger>
      <SheetContent data-testid="surface" aria-describedby={undefined}>
        <SheetTitle>Title</SheetTitle>
      </SheetContent>
    </Sheet>,
    () => screen.getByTestId("surface"),
  ],
];

describe.each(OVERLAYS)("%s", (_, ui, surface) => {
  it("is read as what opened it is, drawn at the end of a page read the other way", () => {
    render(block("rtl", ui));
    expect(surface().getAttribute("dir")).toBe("rtl");
  });

  it("is read from the left out of such a part of a page read from the right", () => {
    page.dir = "rtl";
    render(block("ltr", ui));
    expect(surface().getAttribute("dir")).toBe("ltr");
  });

  it.each(["ltr", "rtl"] as const)(
    "is left to the page where all of it is %s",
    (dir) => {
      page.dir = dir;
      render(ui);
      expect(surface().hasAttribute("dir")).toBe(false);
    },
  );

  it("is read as its trigger is in another window", () => {
    const other = openWindow();
    renderThere(other, block("rtl", ui));
    expect(
      other.querySelector('[data-testid="surface"]')?.getAttribute("dir"),
    ).toBe("rtl");
  });
});

describe("a DropdownMenu", () => {
  const menu = (props: { dir?: Dir; defaultOpen?: boolean } = {}) => (
    <DropdownMenu {...props}>
      <DropdownMenuTrigger>Open</DropdownMenuTrigger>
      <DropdownMenuContent data-testid="surface">
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
          <DropdownMenuSubContent data-testid="sub">
            <DropdownMenuItem>Deep</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const open = () =>
    fireEvent.keyDown(screen.getByText("Open"), { key: "Enter" });
  const dir = () => screen.getByTestId("surface").getAttribute("dir");

  it("opens as its trigger stands, its submenu entered with ← and left with →", async () => {
    render(block("rtl", menu()));
    open();
    expect(dir()).toBe("rtl");
    const more = screen.getByText("More");
    act(() => more.focus());
    await press("ArrowRight");
    expect(screen.queryByTestId("sub")).toBeNull();
    await press("ArrowLeft");
    expect(screen.getByTestId("sub").getAttribute("dir")).toBe("rtl");
    expect(document.activeElement).toBe(screen.getByText("Deep"));
    await press("ArrowRight");
    expect(screen.queryByTestId("sub")).toBeNull();
  });

  it("reads where it stands afresh at each opening, and follows a change while it is open", async () => {
    render(menu());
    open();
    expect(dir()).toBe("ltr");
    await act(async () => {
      page.dir = "rtl";
    });
    expect(dir()).toBe("rtl");
    await press("Escape");
    page.dir = "ltr";
    open();
    expect(dir()).toBe("ltr");
  });

  it("reads it once it has a trigger, open from the start", () => {
    render(block("rtl", menu({ defaultOpen: true })));
    expect(dir()).toBe("rtl");
  });

  it("keeps to the direction it is given", () => {
    page.dir = "rtl";
    render(menu({ dir: "ltr" }));
    open();
    expect(dir()).toBe("ltr");
  });
});

describe("a Select", () => {
  const select = (props: { dir?: Dir } = {}) => (
    <Select defaultValue="b" {...props}>
      <SelectTrigger aria-label="Pick">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="a">A</SelectItem>
        <SelectItem value="b">B</SelectItem>
      </SelectContent>
    </Select>
  );
  const trigger = () => screen.getByRole("combobox", { hidden: true });

  it("leaves its field to the page, and opens its list as the field stands", () => {
    render(block("rtl", select()));
    expect(trigger().hasAttribute("dir")).toBe(false);
    fireEvent.keyDown(trigger(), { key: "Enter" });
    expect(screen.getByRole("listbox").getAttribute("dir")).toBe("rtl");
  });

  it("keeps to the direction it is given, field and list", () => {
    page.dir = "rtl";
    render(select({ dir: "ltr" }));
    expect(trigger().getAttribute("dir")).toBe("ltr");
    fireEvent.keyDown(trigger(), { key: "Enter" });
    expect(screen.getByRole("listbox").getAttribute("dir")).toBe("ltr");
  });
});

describe("what reads from the left on any page", () => {
  it("is a player's bar, its sliders with it", () => {
    page.dir = "rtl";
    render(
      <MediaControls
        time={30}
        duration={120}
        playing={false}
        onToggle={() => {}}
        onSeek={() => {}}
        speed={1}
        onSpeed={() => {}}
      />,
    );
    const range = document.querySelector<HTMLElement>(
      "[data-slot=slider-range]",
    );
    expect(range?.closest("[dir]")?.getAttribute("dir")).toBe("ltr");
    expect(range?.style.left).toBe("0%");
  });

  it("is a map of colours, its tracks and a colour written out", () => {
    page.dir = "rtl";
    render(
      // Around a slider of the picker's own a provider must not turn it either.
      <Direction.Provider dir="rtl">
        <ColorPicker value="oklch(0.7 0.15 250)" onValueChange={() => {}} />
      </Direction.Provider>,
    );
    for (const el of [
      screen.getByRole("slider", { name: "Colour" }),
      screen.getByRole("slider", { name: "Hue" }).closest("[dir]"),
      screen.getByRole("textbox", { name: "Colour value" }),
    ])
      expect(el?.getAttribute("dir")).toBe("ltr");
  });
});

describe("a Switch", () => {
  // The knob ran out of its groove, moved to the right from its right end.
  it("moves its knob from the end it starts at", () => {
    const knob = (dir: Dir, checked: boolean) => {
      const { unmount } = render(
        block(dir, <Switch aria-label="On" checked={checked} />),
      );
      const found = partCascaded(
        screen.getByRole("switch").firstElementChild as Element,
        "translate",
      );
      unmount();
      return found;
    };
    expect(knob("ltr", false)).toBe("1px");
    expect(knob("rtl", false)).toBe("-1px");
    expect(knob("ltr", true)).toBe("calc(100% + 1px)");
    expect(knob("rtl", true)).toBe("calc(-100% - 1px)");
  });
});

describe("a page from the server, read from the right", () => {
  it("is taken over with no mismatch, and says no direction the page did not", async () => {
    const tree = (
      <>
        {tabs()}
        {radios()}
        {bar()}
        {group()}
        <Slider aria-label="Level" defaultValue={[20]} />
        <Select defaultValue="a">
          <SelectTrigger aria-label="Pick">
            <SelectValue />
          </SelectTrigger>
        </Select>
      </>
    );
    page.dir = "rtl";
    const root = document.createElement("div");
    root.innerHTML = renderToString(tree);
    // A name reads by itself (`auto`), whichever way the page does.
    expect(root.querySelector('[dir]:not([dir="auto"])')).toBeNull();
    document.body.append(root);
    // The range is written from the left until the slider has read the page, and turned over.
    const track = root.querySelector("[data-slot=slider-track]") as Element;
    expect(partCascaded(track, "scale")).toBe("-1 1");
    const recoverable = vi.fn();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    let app: { unmount: () => void } | undefined;
    await act(async () => {
      app = hydrateRoot(root, tree, { onRecoverableError: recoverable });
    });
    expect(recoverable).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(partCascaded(track, "scale")).toBeUndefined();
    expect(
      root.querySelector<HTMLElement>("[data-slot=slider-range]")?.style.right,
    ).toBe("0%");
    expect(root.querySelector("[data-slot=slider]")?.getAttribute("dir")).toBe(
      "rtl",
    );
    await act(async () => app?.unmount());
    root.remove();
  });
});
