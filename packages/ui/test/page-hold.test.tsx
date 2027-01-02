import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import postcss from "postcss";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "../src/components/sheet.tsx";
import { PortalContainerContext } from "../src/lib/portal-container.ts";
import { answerAs } from "./select-rules.ts";

// A modal overlay takes the page off the pointer without `<body>` changing in anything the page
// inherits, which would restyle every element of it, twice (UI-616). What it cost, and that a press,
// a hover, a selection and the focus go where they went, was measured in the browsers; here is what
// a change could quietly undo.

const TAILWIND = postcss.parse(
  readFileSync(
    join(fileURLToPath(import.meta.url), "../../tailwind.css"),
    "utf8",
  ),
);
const HELD = "data-orz-held";
const cover = () => document.documentElement.getAttribute("data-orz-cover");

/** The page's own rules for it, out of their layer, which happy-dom does not read. */
function pageRules(): string {
  const rules: string[] = [];
  TAILWIND.walkRules((rule) => {
    if (/data-orz-held|data-orz-cover/.test(rule.selector))
      rules.push(rule.toString());
    if (rule.toString().includes("--orz-page-hold"))
      rules.push(rule.toString());
  });
  // happy-dom inherits no `pointer-events`, which a browser does.
  rules.push(`[${HELD}]:not(body) * { pointer-events: none }`);
  // Nor has it a `z-index` where none is set, "auto" in a browser.
  rules.push("* { z-index: auto }");
  // The overlays' own place, from their base stylesheets.
  rules.push('[data-side], [role="listbox"] { z-index: 50 }');
  return rules.join("\n");
}

let sheet: HTMLStyleElement;
beforeEach(() => {
  sheet = document.createElement("style");
  sheet.textContent = pageRules();
  document.head.append(sheet);
});
afterEach(() => {
  sheet.remove();
  document.documentElement.removeAttribute("data-orz-cover");
  vi.restoreAllMocks();
});

const onBody = () => getComputedStyle(document.body).pointerEvents;

function press(el: Element) {
  fireEvent.pointerDown(el, { button: 0, pointerType: "mouse" });
  fireEvent.mouseDown(el, { button: 0 });
  fireEvent.pointerUp(el, { button: 0, pointerType: "mouse" });
  fireEvent.mouseUp(el, { button: 0 });
  fireEvent.click(el, { button: 0 });
}
/** The overlay's own effects, and the microtask that lets go of the page. */
const settle = () => act(async () => {});
const pressEscape = async () => {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  await settle();
};

interface Overlay {
  name: string;
  /** Whether it draws no scrim, and the page is covered instead. */
  covers: boolean;
  draw: (container?: HTMLElement) => ReactNode;
}
const MENU: Overlay = {
  name: "DropdownMenu",
  covers: true,
  draw: (container) => (
    <DropdownMenu>
      <DropdownMenuTrigger>Open</DropdownMenuTrigger>
      <DropdownMenuContent container={container}>
        <DropdownMenuItem>One</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};
const OVERLAYS: Overlay[] = [
  MENU,
  {
    name: "Select",
    covers: true,
    draw: (container) => (
      <Select defaultValue="one">
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent container={container}>
          <SelectItem value="one">One</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
  {
    name: "Popover, modal",
    covers: true,
    draw: (container) => (
      <Popover modal>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent container={container}>
          <button type="button">One</button>
        </PopoverContent>
      </Popover>
    ),
  },
  {
    name: "Dialog",
    covers: false,
    draw: (container) => (
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent container={container}>
          <DialogTitle>One</DialogTitle>
          <DialogDescription>Two</DialogDescription>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "Sheet",
    covers: false,
    draw: () => (
      <Sheet>
        <SheetTrigger>Open</SheetTrigger>
        <SheetContent>
          <SheetTitle>One</SheetTitle>
          <SheetDescription>Two</SheetDescription>
        </SheetContent>
      </Sheet>
    ),
  },
];
/** What an open overlay's own words are in. */
const OPEN = '[data-state="open"], [data-state="open"] *';
const trigger = () =>
  screen.queryByRole("combobox") ??
  screen.getByRole("button", { name: "Open", hidden: true });

describe.each(OVERLAYS)("$name", ({ covers, draw }) => {
  // Firefox narrows a new stylesheet down by the class, the id or the tag each of its selectors names,
  // and works the whole page out anew for one that names none, and again as it goes (UI-731).
  it("brings the page no stylesheet with a selector that could be any element's", async () => {
    render(draw());
    await settle();
    const before = new Set(document.querySelectorAll("style"));
    press(trigger());
    await settle();
    const loose: string[] = [];
    for (const style of document.querySelectorAll("style")) {
      if (before.has(style)) continue;
      postcss.parse(style.textContent).walkRules(({ selectors }) => {
        for (const selector of selectors) {
          const named = selector.replace(/\[[^\]]*\]|::?[\w-]+/g, "");
          if (!/\w/.test(named)) loose.push(selector);
        }
      });
    }
    expect(loose).toEqual([]);
  });

  it("leaves the page the style it has, from the moment it opens to the moment it is gone", async () => {
    render(draw());
    // The focus moves into the overlay straight after Radix writes on <body>, and lays the page out.
    const seen: string[] = [];
    const look = () => {
      if (document.body.style.pointerEvents === "none") seen.push(onBody());
    };
    document.addEventListener("focusin", look);
    press(trigger());
    await settle();
    document.removeEventListener("focusin", look);
    expect(document.body.style.pointerEvents).toBe("none");
    expect([...seen, onBody()]).not.toContain("none");
    expect(cover() === "on").toBe(covers);

    await pressEscape();
    expect(document.body.style.pointerEvents).toBe("");
    expect(document.body.hasAttribute(HELD)).toBe(false);
    expect(cover()).not.toBe("on");

    // And at every opening after the first (UI-677).
    press(trigger());
    await settle();
    expect(document.body.style.pointerEvents).toBe("none");
    expect(onBody()).not.toBe("none");
    expect(cover() === "on").toBe(covers);
    await pressEscape();
    expect(document.body.hasAttribute(HELD)).toBe(false);
  });

  // A dialog or a menu gives the page the pointer back as it is told to close, a select or a modal
  // popover once it has left, a phone's sheet slid away (UI-677, UI-684): on `<body>`, neither shows.
  it("leaves it so while it goes away", async () => {
    const moves = document.createElement("style");
    moves.textContent =
      '[data-state="open"] { animation-name: enter } [data-state="closed"] { animation-name: exit }';
    document.head.append(moves);
    onTestFinished(() => moves.remove());
    render(draw());
    const surface = () =>
      document.querySelector(
        '[role="dialog"], [role="menu"], [role="listbox"]',
      );
    // Once more after the first: each opening is held afresh.
    for (let time = 0; time < 2; time++) {
      press(trigger());
      await settle();
      expect(onBody()).not.toBe("none");
      await pressEscape();
      const leaving = surface();
      expect(leaving?.getAttribute("data-state")).toBe("closed");
      expect(onBody()).not.toBe("none");
      if (covers)
        expect(cover() === "on").toBe(
          document.body.style.pointerEvents === "none",
        );

      for (const each of document.querySelectorAll('[data-state="closed"]'))
        fireEvent.animationEnd(each, { animationName: "exit" });
      await settle();
      expect(surface()).toBeNull();
      expect(document.body.style.pointerEvents).toBe("");
      expect(document.body.hasAttribute(HELD)).toBe(false);
      expect(cover()).not.toBe("on");
    }
  });

  it("does nothing of it on a page without the library's rules for one", async () => {
    sheet.remove();
    render(draw());
    press(trigger());
    await settle();
    expect(onBody()).toBe("none");
    expect(document.body.hasAttribute(HELD)).toBe(false);
    expect(cover()).not.toBe("on");
  });
});

// An app's own way to the browser's file chooser, or to a download: no pointer is in it.
describe("what an app presses by script while an overlay is open", () => {
  it.each(OVERLAYS)("is pressed, under a $name", async ({ draw }) => {
    const chosen = vi.fn((event: Event) => !event.defaultPrevented);
    render(
      <>
        <input type="file" aria-label="Files" />
        {draw()}
      </>,
    );
    const field = screen.getByLabelText("Files");
    field.addEventListener("click", chosen);
    press(trigger());
    await settle();
    field.click();
    expect(chosen).toHaveReturnedWith(true);
  });

  it("is pressed from the row of a menu, which closes", async () => {
    const chosen = vi.fn();
    render(
      <>
        <input type="file" aria-label="Files" />
        <DropdownMenu>
          <DropdownMenuTrigger>Open</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onSelect={() => screen.getByLabelText("Files").click()}
            >
              Upload
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </>,
    );
    screen.getByLabelText("Files").addEventListener("click", chosen);
    press(trigger());
    await settle();
    fireEvent.click(screen.getByRole("menuitem"));
    await settle();
    expect(chosen).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("the page under a menu", () => {
  let placed: HTMLElement | undefined;
  /** Opens it in a container that `place` puts on the page. */
  const openIn = async (
    draw: Overlay["draw"],
    place: (container: HTMLElement) => void,
  ) => {
    const container = document.createElement("div");
    placed = container;
    place(container);
    render(
      <PortalContainerContext.Provider value={container}>
        {draw(container)}
      </PortalContainerContext.Provider>,
    );
    press(trigger());
    await settle();
  };
  const page = document.createElement("main");
  afterEach(() => {
    // Unmounted first: React takes the overlay out of its container itself.
    cleanup();
    placed?.remove();
    page.remove();
  });

  // A theme root of its own gives its overlays one, on a page that is the app's all the same (UI-659).
  it.each(OVERLAYS)(
    "keeps the style it has for a $name in a container at the end of it",
    async ({ covers, draw }) => {
      await openIn(draw, (container) => document.body.append(container));
      expect(onBody()).not.toBe("none");
      expect(cover() === "on").toBe(covers);
      await pressEscape();
      expect(document.body.hasAttribute(HELD)).toBe(false);
      expect(cover()).not.toBe("on");
    },
  );

  // The cover, as high as the overlays, would lie over what is stacked by itself lower down.
  describe.each<[string, (container: HTMLElement) => void]>([
    [
      "deeper in the page",
      (container) => {
        document.body.append(page);
        page.append(container);
      },
    ],
    ...["isolation: isolate", "opacity: 0.9", "transform: scale(1)"].map(
      (style): [string, (container: HTMLElement) => void] => [
        `at the end of it, with \`${style}\``,
        (container) => {
          container.style.cssText = style;
          document.body.append(container);
        },
      ],
    ),
  ])("in a container %s", (_, place) => {
    it.each(OVERLAYS)(
      "is held as Radix holds it for a $name",
      async ({ draw }) => {
        await openIn(draw, place);
        expect(onBody()).toBe("none");
        expect(cover()).not.toBe("on");
      },
    );
  });

  it("is held as Radix holds it when the app stacks the menu lower than the cover", async () => {
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Open</DropdownMenuTrigger>
        <DropdownMenuContent style={{ zIndex: 20 }}>
          <DropdownMenuItem>One</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    press(trigger());
    await settle();
    expect(onBody()).toBe("none");
    expect(cover()).not.toBe("on");
  });

  it("stays held by a dialog whose menu has closed", async () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>One</DialogTitle>
          <DialogDescription>Two</DialogDescription>
          {MENU.draw()}
        </DialogContent>
      </Dialog>,
    );
    await settle();
    press(trigger());
    await settle();
    expect(cover()).toBe("on");
    await pressEscape();
    expect(cover()).not.toBe("on");
    expect(document.body.style.pointerEvents).toBe("none");
    expect(onBody()).not.toBe("none");
  });

  it("is not held by a menu or a dialog that is not modal", async () => {
    render(
      <>
        <DropdownMenu defaultOpen modal={false}>
          <DropdownMenuTrigger>Open</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>One</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Dialog defaultOpen modal={false}>
          <DialogContent>
            <DialogTitle>One</DialogTitle>
            <DialogDescription>Two</DialogDescription>
          </DialogContent>
        </Dialog>
      </>,
    );
    await settle();
    expect(document.body.hasAttribute(HELD)).toBe(false);
    expect(cover()).not.toBe("on");
  });
});

// Stacked over the overlays' 50, a header stands in front of the cover, and the pointer comes to it.
describe("what the app stacks in front of a menu", () => {
  const heard: string[] = [];
  /** As an app listens on an element of its own. */
  const hear = (el: Element) => {
    for (const type of [
      "pointerdown",
      "mousedown",
      "pointerover",
      "mousemove",
      "click",
    ])
      el.addEventListener(type, (event) => {
        event.preventDefault();
        heard.push(type);
      });
  };
  const Header = ({ children }: { children?: ReactNode }) => (
    <>
      <header style={{ position: "fixed", zIndex: 60 }}>
        <a href="/away">Away</a>
        {children}
      </header>
      {MENU.draw()}
    </>
  );
  const link = () => screen.getByText("Away");
  beforeEach(() => {
    heard.length = 0;
  });

  it("is taken off the pointer as the pointer comes to it, and given back", async () => {
    render(<Header />);
    hear(link());
    press(trigger());
    await settle();
    for (const move of [
      fireEvent.pointerOver,
      fireEvent.pointerMove,
      fireEvent.mouseOver,
      fireEvent.mouseMove,
    ])
      move(link());
    expect(heard).toEqual([]);
    expect(getComputedStyle(link()).pointerEvents).toBe("none");
    expect(onBody()).not.toBe("none");
    await pressEscape();
    expect(getComputedStyle(link()).pointerEvents).not.toBe("none");
    press(link());
    expect(heard).toEqual(["pointerdown", "mousedown", "click"]);
  });

  it("hears nothing of a press that comes with no move before it, which closes the menu", async () => {
    render(<Header />);
    hear(link());
    press(trigger());
    await settle();
    fireEvent.pointerDown(link(), { button: 0, pointerType: "mouse" });
    fireEvent.mouseDown(link(), { button: 0 });
    await settle();
    expect(screen.queryByRole("menu")).toBeNull();
    // The release and its click come once the page has the pointer back.
    fireEvent.pointerUp(link(), { button: 0, pointerType: "mouse" });
    fireEvent.mouseUp(link(), { button: 0 });
    expect(fireEvent.click(link(), { button: 0 })).toBe(false);
    expect(heard).toEqual([]);
    press(link());
    expect(heard).toEqual(["pointerdown", "mousedown", "click"]);
  });
});

// `pointer-events: none` on `<body>` never reached what sets its own (UI-641): a bar that lets the
// pointer past between its buttons, whose buttons were pressed by the press that closed a menu.
describe("what sets the pointer for itself", () => {
  const heard: string[] = [];
  const hear = (button: HTMLButtonElement | null) => {
    for (const type of [
      "pointerover",
      "pointermove",
      "pointerdown",
      "touchstart",
      "mousedown",
      "click",
      "auxclick",
    ])
      button?.addEventListener(type, () => heard.push(type));
  };
  const Bar = ({ name = "Mine" }: { name?: string }) => (
    <div style={{ position: "fixed", zIndex: 60, pointerEvents: "none" }}>
      <button type="button" style={{ pointerEvents: "auto" }} ref={hear}>
        {name}
      </button>
    </div>
  );
  const mine = (name = "Mine") => screen.getByText(name);
  const point = (el: Element) => {
    fireEvent.pointerOver(el);
    fireEvent.pointerMove(el);
  };
  beforeEach(() => {
    heard.length = 0;
  });
  // happy-dom has none.
  afterEach(() => {
    Reflect.deleteProperty(document, "elementsFromPoint");
  });

  describe.each([
    ["on the page", true, false],
    ["on someone else's page", false, false],
    ["with its overlays in a container of their own", true, true],
  ])("%s", (_, ours, contained) => {
    it.each(OVERLAYS)(
      "hears nothing under a $name, which a press on it closes",
      async ({ draw }) => {
        if (!ours) sheet.remove();
        const container = document.createElement("div");
        document.body.append(container);
        render(
          <PortalContainerContext.Provider value={contained ? container : null}>
            <Bar />
            {draw()}
          </PortalContainerContext.Provider>,
        );
        press(trigger());
        await settle();
        point(mine());
        expect(getComputedStyle(mine()).pointerEvents).toBe("none");
        // The overlay is gone by the end of the press, and the browser finds it there again.
        document.elementsFromPoint = () => [mine(), document.documentElement];
        press(mine());
        await settle();
        expect(heard).toEqual([]);
        expect(screen.queryByText("One", { selector: OPEN })).toBeNull();

        expect(mine().getAttribute("style")).toBe("pointer-events: auto;");
        point(mine());
        press(mine());
        expect(heard).toEqual([
          "pointerover",
          "pointermove",
          "pointerdown",
          "mousedown",
          "click",
        ]);
        container.remove();
      },
    );
  });

  it("hears nothing of a finger, nor of the middle button", async () => {
    render(
      <>
        <Bar />
        {MENU.draw()}
      </>,
    );
    for (const pointerType of ["touch", "mouse"]) {
      press(trigger());
      await settle();
      const button = pointerType === "mouse" ? 1 : 0;
      fireEvent.pointerDown(mine(), { button, pointerType });
      if (pointerType === "touch") fireEvent.touchStart(mine());
      fireEvent.mouseDown(mine(), { button });
      fireEvent.pointerUp(mine(), { button, pointerType });
      fireEvent.mouseUp(mine(), { button });
      if (pointerType === "touch") fireEvent.click(mine());
      else
        expect(
          mine().dispatchEvent(
            new MouseEvent("auxclick", { bubbles: true, cancelable: true }),
          ),
        ).toBe(false);
      await settle();
      expect(screen.queryByRole("menu")).toBeNull();
    }
    expect(heard).toEqual([]);
  });

  it("lies under the cover as the rest of the page does, and a toast does not", async () => {
    render(
      <>
        <Bar />
        <ol data-sonner-toaster="">
          <li style={{ pointerEvents: "auto" }}>Saved</li>
        </ol>
        {MENU.draw()}
      </>,
    );
    press(trigger());
    await settle();
    const root = document.documentElement;
    const moveOver = (under: Element) => {
      document.elementsFromPoint = () => [root, under, document.body];
      fireEvent.pointerMove(root);
    };
    moveOver(mine());
    expect(cover()).toBe("on");
    moveOver(screen.getByText("Saved"));
    expect(cover()).toBe("aside");
    point(screen.getByText("Saved"));
    expect(getComputedStyle(screen.getByText("Saved")).pointerEvents).toBe(
      "auto",
    );
  });

  it("is under a menu a dialog opens, and not under the dialog, inside it", async () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>One</DialogTitle>
          <DialogDescription>Two</DialogDescription>
          <Bar />
          {MENU.draw()}
        </DialogContent>
      </Dialog>,
    );
    await settle();
    point(mine());
    expect(heard.splice(0)).toEqual(["pointerover", "pointermove"]);
    press(trigger());
    await settle();
    point(mine());
    press(mine());
    await settle();
    expect(heard).toEqual([]);
    expect(screen.queryByRole("menu")).toBeNull();
    // The dialog still holds the page, and has the pointer back.
    expect(screen.getByRole("dialog")).toBeTruthy();
    press(mine());
    expect(heard).toEqual(["pointerdown", "mousedown", "click"]);
  });

  it("keeps the pointer where it comes over the overlay, as another library's list does", async () => {
    const { rerender } = render(OVERLAYS[3].draw());
    press(trigger());
    await settle();
    rerender(
      <>
        {OVERLAYS[3].draw()}
        {createPortal(<Bar name="Theirs" />, document.body)}
      </>,
    );
    press(mine("Theirs"));
    expect(heard).toEqual(["pointerdown", "mousedown", "click"]);
  });

  describe("keeps the pointer in another library's panel", () => {
    /** As such a library makes one, by hand, and waits with it. */
    const panel = (into: Element, style = "") => {
      const box = document.createElement("div");
      box.style.cssText = `pointer-events: auto; ${style}`;
      box.append(document.createElement("button"));
      hear(box.querySelector("button"));
      into.append(box);
      return box;
    };
    let place: HTMLElement;
    beforeEach(() => {
      place = document.createElement("div");
      document.body.append(place);
    });
    afterEach(() => place.remove());
    const reaches = async (box: HTMLElement) => {
      await settle();
      press(box.querySelector("button") as Element);
      return heard.splice(0).length > 0;
    };

    it.each(OVERLAYS)("over a $name", async ({ draw }) => {
      const { container } = render(draw());
      const waiting = [
        panel(place, "display: none"),
        panel(place, "visibility: hidden"),
        panel(place, "opacity: 0"),
      ];
      const shown = panel(container);
      press(trigger());
      await settle();
      // What was in sight as it opened is the page's, whoever made it.
      point(shown.querySelector("button") as Element);
      expect(heard.splice(0)).toEqual([]);
      for (const box of waiting) {
        box.style.cssText = "pointer-events: auto";
        expect(await reaches(box)).toBe(true);
      }
      expect(await reaches(panel(place))).toBe(true);
      expect(await reaches(panel(container))).toBe(true);
    });
  });

  it("does not take a dialog that opens again before it has closed to be under itself", async () => {
    // Its closing motion keeps it on the page.
    const moves = document.createElement("style");
    moves.textContent =
      '[data-state="open"] { animation-name: enter } [data-state="closed"] { animation-name: exit }';
    document.head.append(moves);
    const Again = ({ open }: { open: boolean }) => (
      <Dialog open={open}>
        <DialogContent>
          <DialogTitle>One</DialogTitle>
          <DialogDescription>Two</DialogDescription>
          <Bar name="Inside" />
        </DialogContent>
      </Dialog>
    );
    const { rerender } = render(<Again open />);
    await settle();
    rerender(<Again open={false} />);
    await settle();
    expect(mine("Inside").closest('[data-state="closed"]')).not.toBeNull();
    rerender(<Again open />);
    await settle();
    moves.remove();
    press(mine("Inside"));
    expect(heard).toEqual(["pointerdown", "mousedown", "click"]);
  });
});

// `<body>` off the pointer never took it from what was being pressed or dragged already (UI-650).
describe("a press under way as an overlay opens", () => {
  /** An overlay that opens by itself, as one a timer or a drag opens does. */
  const Opens = ({ open, dialog }: { open: boolean; dialog: boolean }) => (
    <>
      <button type="button">Card</button>
      {dialog ? (
        <Dialog open={open}>
          <DialogContent>
            <DialogTitle>One</DialogTitle>
            <DialogDescription>Two</DialogDescription>
          </DialogContent>
        </Dialog>
      ) : (
        <DropdownMenu open={open}>
          <DropdownMenuTrigger>Open</DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>One</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
  const start = async (dialog: boolean) => {
    const heard: string[] = [];
    const { rerender } = render(<Opens open={false} dialog={dialog} />);
    const card = screen.getByText("Card");
    for (const type of ["pointermove", "mousemove", "pointerup", "touchend"])
      card.addEventListener(type, () => heard.push(type));
    fireEvent.pointerDown(card, { pointerType: "touch", pointerId: 7 });
    fireEvent.touchStart(card);
    rerender(<Opens open dialog={dialog} />);
    await settle();
    return { card, heard };
  };

  it.each([
    ["menu", false],
    ["dialog", true],
  ])(
    "is heard to its end where it began, over a %s it opened",
    async (_, dialog) => {
      const { card, heard } = await start(dialog);
      fireEvent.pointerUp(card, { pointerType: "touch", pointerId: 7 });
      fireEvent.touchEnd(card);
      expect(heard).toEqual(["pointerup", "touchend"]);
      expect(getComputedStyle(card).pointerEvents).not.toBe("none");
    },
  );

  it("is not cut off by another finger's, which the page does not hear", async () => {
    const { card } = await start(false);
    const all: string[] = [];
    for (const type of ["pointerdown", "pointerup", "pointercancel"])
      card.addEventListener(type, () => all.push(type));
    // The second finger comes down on the card too, beside the first.
    fireEvent.pointerDown(card, {
      pointerType: "touch",
      pointerId: 8,
      isPrimary: false,
    });
    expect(all).toEqual([]);
    fireEvent.pointerUp(card, { pointerType: "touch", pointerId: 7 });
    fireEvent.pointerCancel(card, { pointerType: "touch", pointerId: 8 });
    expect(all).toEqual(["pointerup"]);
  });

  it.each([
    ["menu", false],
    ["dialog", true],
  ])(
    "goes on as a drag that captured the pointer, over a %s",
    async (_, dialog) => {
      const { card, heard } = await start(dialog);
      card.hasPointerCapture = (id) => id === 7;
      fireEvent.pointerMove(card, { pointerId: 7 });
      fireEvent.mouseMove(card);
      expect(heard).toEqual(["pointermove", "mousemove"]);
      // Let go of, the card is the page's again.
      card.hasPointerCapture = () => false;
      fireEvent.pointerMove(card, { pointerId: 7 });
      fireEvent.mouseMove(card);
      expect(heard).toHaveLength(2);
    },
  );
});

// Firefox lays the whole page out again when the root gains or loses its `::before`.
it("a menu's cover stands on the page before the menu ever opens, and after", async () => {
  vi.useFakeTimers();
  render(MENU.draw());
  vi.runAllTimers();
  vi.useRealTimers();
  expect(cover()).toBe("");
  press(trigger());
  await settle();
  expect(cover()).toBe("on");
  await pressEscape();
  expect(cover()).toBe("");
});

// Safari on a phone takes the colour of its status bar from what is fixed at the window's edge, one
// that takes no pointer among them: a cover left standing there hid the header from it for good, once
// a menu or a dialog had been open (UI-727).
it("a menu's cover is out of sight while no menu is open", () => {
  const drawn = (value: string) => {
    const root = document.createElement("html");
    root.setAttribute("data-orz-cover", value);
    const set: Record<string, string> = {};
    TAILWIND.walkRules(/data-orz-cover/, (rule) => {
      const [of, pseudo] = rule.selector.split("::");
      expect(pseudo).toBe("before");
      if (root.matches(of.replace(":root", "html")))
        rule.walkDecls((decl) => {
          set[decl.prop] = decl.value;
        });
    });
    return set;
  };
  // Standing all the same, as Firefox needs it to be.
  expect(drawn("")).toMatchObject({
    content: '""',
    position: "fixed",
    visibility: "hidden",
  });
  for (const value of ["on", "aside"])
    expect(drawn(value)).not.toHaveProperty("visibility");
});

it("a press on the cover that is dragged selects the words it crosses, where the browser would not", async () => {
  // Firefox, which begins no selection on the root's `::before`.
  vi.spyOn(CSS, "supports").mockReturnValue(true);
  render(
    <>
      <p>Some words of the page</p>
      {MENU.draw()}
    </>,
  );
  const words = screen.getByText(/^Some words/).firstChild as Text;
  document.caretPositionFromPoint = (x) =>
    ({ offsetNode: words, offset: x }) as unknown as CaretPosition;
  document.elementFromPoint = () => words.parentElement;
  document.elementsFromPoint = () => [document.documentElement, document.body];
  press(trigger());
  await settle();
  const root = document.documentElement;
  fireEvent.pointerDown(root, { button: 0, pointerType: "mouse", clientX: 5 });
  fireEvent.mouseDown(root, { button: 0, clientX: 5 });
  await settle();
  expect(screen.queryByRole("menu")).toBeNull();
  fireEvent.mouseMove(words.parentElement as Element, { clientX: 10 });
  expect(String(getSelection())).toBe("words");
  fireEvent.pointerUp(root, { button: 0, pointerType: "mouse", clientX: 10 });
  fireEvent.mouseMove(words.parentElement as Element, { clientX: 15 });
  expect(String(getSelection())).toBe("words");
});

// Drags from each kind of place to each other were measured in Firefox beside the same with nothing open. What it
// names at a point is here as it names it: the whole for what goes as one, a box where no words can be picked (UI-806).
describe("a press on the cover that is dragged, in Firefox", () => {
  const NONE = { userSelect: "none" } as const;
  const text = (words: string) =>
    screen.getByText(words, { exact: false }).firstChild as Text;
  /** The page under a menu, and a drag over it by way of places: what is pointed at there, and where its words are. */
  async function dragOver(...way: [on: Element, node: Node, offset: number][]) {
    document.elementFromPoint = (x) => way[x]?.[0] ?? null;
    document.caretPositionFromPoint = (x) =>
      ({
        offsetNode: way[x]?.[1],
        offset: way[x]?.[2],
      }) as unknown as CaretPosition;
    document.elementsFromPoint = () => [
      document.documentElement,
      document.body,
    ];
    press(trigger());
    await settle();
    const root = document.documentElement;
    const mouse = { button: 0, pointerType: "mouse", clientX: 0 };
    fireEvent.pointerDown(root, mouse);
    fireEvent.mouseDown(root, mouse);
    await settle();
    expect(screen.queryByRole("menu")).toBeNull();
    const picked = [String(getSelection())];
    for (const [x, [on]] of [...way.entries()].slice(1)) {
      fireEvent.mouseMove(on, { clientX: x });
      picked.push(String(getSelection()));
    }
    fireEvent.pointerUp(root, { ...mouse, clientX: way.length - 1 });
    return picked;
  }
  const on = (node: Node) => node.parentElement as Element;

  beforeEach(() => {
    answerAs("Firefox");
    getSelection()?.removeAllRanges();
  });

  it.each([
    [
      "straight in what cannot be selected",
      <span key="1" style={NONE}>
        A label
      </span>,
    ],
    [
      "in an element of its own there",
      <span key="2" style={NONE}>
        <i>
          <b>A label</b>
        </i>
      </span>,
    ],
  ])("picks nothing from a label %s", async (_, label) => {
    render(
      <>
        <p>{label} then some words</p>
        <p>Kept words</p>
        {MENU.draw()}
      </>,
    );
    const from = text("A label");
    const words = from.parentElement?.closest("p")?.lastChild as Text;
    getSelection()?.selectAllChildren(on(text("Kept")));
    const picked = await dragOver([on(from), from, 3], [on(words), words, 5]);
    expect(picked).toEqual(["Kept words", "Kept words"]);
  });

  it("stays where it was over a label, and goes on past it", async () => {
    render(
      <>
        <p>First words</p>
        <p>
          <span style={NONE}>
            <b>A label</b>
          </span>
        </p>
        <p>Last words</p>
        {MENU.draw()}
      </>,
    );
    const [first, label, last] = [text("First"), text("A label"), text("Last")];
    const picked = await dragOver(
      [on(first), first, 2],
      [on(first), first, 5],
      [on(label), label, 4],
      [on(last), last, 4],
    );
    expect(picked.slice(0, 3)).toEqual(["", "rst", "rst"]);
    expect(picked[3]).toMatch(/^rst words.*Last$/s);
  });

  it("picks the words of a name that can be, in a label that cannot", async () => {
    render(
      <>
        <p style={NONE}>
          Made by{" "}
          <b style={{ userSelect: "text" }}>
            <i>somebody else</i>
          </b>
        </p>
        {MENU.draw()}
      </>,
    );
    const [label, name] = [text("Made by"), text("somebody")];
    const picked = await dragOver(
      [on(name), name, 4],
      [on(name), name, 8],
      [on(label), label, 2],
    );
    expect(picked).toEqual(["", "body", "body"]);
  });

  it.each([0, 2])(
    "picks the whole of what goes as one by the press alone, and goes on from its start (%i)",
    async (half) => {
      render(
        <>
          <p>First words</p>
          <p style={NONE}>
            Code{" "}
            <code style={{ userSelect: "all" }}>
              abc <i>def</i>
            </code>
          </p>
          <p>Last words</p>
          {MENU.draw()}
        </>,
      );
      const [first, last] = [text("First"), text("Last")];
      // Firefox names the whole for a point in it, by the side that is nearer.
      const code = screen.getByText("abc", { exact: false });
      const inside = code.lastChild as Element;
      const picked = await dragOver(
        [inside, code, half],
        [on(last), last, 4],
        [on(first), first, 6],
        [inside, code, 2],
      );
      expect(picked[0]).toBe("abc def");
      expect(picked[1]).toMatch(/^abc def.*Last$/s);
      expect(picked[2]).toMatch(/^words.*Code $/s);
      expect(picked[3]).toBe("abc def");
    },
  );

  it("begins in the blank beside a label", async () => {
    render(
      <>
        <p data-testid="row">
          <span style={NONE}>A label</span>
        </p>
        <p>Last words</p>
        {MENU.draw()}
      </>,
    );
    const row = screen.getByTestId("row");
    const last = text("Last");
    expect(await dragOver([row, row, 1], [on(last), last, 4])).toEqual([
      "",
      "Last",
    ]);
  });

  it("begins nowhere but in words: a cover that stays, a field, what is in a shadow root", async () => {
    render(
      <>
        <p>
          First words <input defaultValue="a value" />
          <textarea defaultValue="an area" />
          <span data-testid="host" />
        </p>
        {MENU.draw()}
      </>,
    );
    const first = text("First");
    const host = screen.getByTestId("host");
    host.attachShadow({ mode: "open" }).innerHTML = "<b>Shadow words</b>";
    const [field, area] = screen.getAllByRole("textbox", { hidden: true });
    const html = document.documentElement;
    const places: [Element, Node, number][] = [
      [html, html, 2],
      [field as Element, field as Element, 0],
      [area as Element, area as Element, 1],
      [host, on(host), 3],
    ];
    const words = [on(first), first, 5] as [Element, Node, number];
    for (const place of places) {
      expect(await dragOver(place, words)).toEqual(["", ""]);
      expect(getSelection()?.rangeCount).toBe(0);
      const over = await dragOver([on(first), first, 0], words, place);
      expect(over).toEqual(["", "First", "First"]);
      getSelection()?.removeAllRanges();
    }
  });
});

it("the width of the scroll bar an overlay takes away is not handed down the page", () => {
  const registered: Record<string, Record<string, string>> = {};
  TAILWIND.walkAtRules("property", (rule) => {
    const set: Record<string, string> = {};
    rule.walkDecls((decl) => {
      set[decl.prop] = decl.value;
    });
    registered[rule.params] = set;
  });
  expect(registered["--removed-body-scroll-bar-size"]).toEqual({
    syntax: '"*"',
    inherits: "false",
  });
});
