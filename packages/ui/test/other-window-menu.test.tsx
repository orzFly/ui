import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import { Window } from "happy-dom";
import { type ReactNode, useState } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbPage,
  BreadcrumbText,
} from "../src/components/breadcrumb.tsx";
import { ConfirmDialog } from "../src/components/confirm-dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarOverflow,
} from "../src/components/toolbar.tsx";
import { PortalContainerContext } from "../src/lib/portal-container.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

/**
 * Menus rendered into another window's document, as an app renders a part of
 * its page into a Document Picture-in-Picture window: every overlay there
 * portals into that window's body. happy-dom's second window has a document
 * of its own, with its own focus and ids, but shares this realm's classes,
 * where a real window's nodes are of its own realm. `ownRealm` stands in for
 * that: it swaps this realm's `Node`, `Element` and `HTMLElement` for classes
 * no node is of, so an `instanceof` against them fails as it does for a real
 * other window's node.
 */
function ownRealm() {
  beforeEach(() => {
    const constants = Object.fromEntries(
      Object.entries(Object.getOwnPropertyDescriptors(Node))
        .filter(([key]) => /^[A-Z_]+$/.test(key))
        .map(([key, { value }]) => [key, value]),
    );
    vi.stubGlobal("Node", Object.assign(class {}, constants));
    vi.stubGlobal("Element", class {});
    vi.stubGlobal("HTMLElement", class {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
}
const windows: Window[] = [];
// What last had the focus in this window: the button that opened the other.
const left = document.createElement("button");
left.textContent = "Open in a window";

afterEach(async () => {
  cleanup();
  left.remove();
  for (const view of windows.splice(0)) await view.happyDOM.close();
});

function otherWindow() {
  const view = new Window();
  windows.push(view);
  const other = view.document as unknown as Document;
  document.body.append(left);
  left.focus();
  return other;
}

/** Renders `children` into the other window's body, its overlays with them. */
function renderThere(other: Document, children: ReactNode) {
  render(
    createPortal(
      <PortalContainerContext.Provider value={other.body}>
        {children}
      </PortalContainerContext.Provider>,
      other.body,
    ),
  );
}

const byRole = (other: Document, role: string, name: string) =>
  [...other.querySelectorAll<HTMLElement>(`[role=${role}]`)].find(
    (el) => (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
  );
const button = (other: Document, name: string) =>
  [...other.querySelectorAll<HTMLElement>("button")].find(
    (el) => (el.getAttribute("aria-label") ?? el.textContent?.trim()) === name,
  ) ?? null;

/** A menu whose item asks before it acts, as a ⋯'s "Delete forever…" does. */
function AsksFromMenu({
  inToolbar,
  container,
}: {
  inToolbar: boolean;
  /** Given as an app gives it; without, the dialog takes the context's. */
  container?: HTMLElement;
}) {
  const [asking, setAsking] = useState(false);
  const items = (
    <>
      <DropdownMenuItem>Forward</DropdownMenuItem>
      <DropdownMenuItem onSelect={() => setAsking(true)}>
        Delete forever…
      </DropdownMenuItem>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>Move to</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuItem>Archive</DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </>
  );
  return (
    <>
      {inToolbar ? (
        <Toolbar aria-label="Thread actions">
          <ToolbarButton aria-label="Archive">A</ToolbarButton>
          <ToolbarOverflow>{items}</ToolbarOverflow>
        </Toolbar>
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger>More actions</DropdownMenuTrigger>
          <DropdownMenuContent>{items}</DropdownMenuContent>
        </DropdownMenu>
      )}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Delete this conversation forever?"
        confirmLabel="Delete forever"
        destructive
        onConfirm={() => setAsking(false)}
        container={container}
      />
    </>
  );
}

async function openMenu(other: Document, trigger: HTMLElement) {
  trigger.focus();
  fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
  await waitFor(() =>
    expect(other.querySelector("[role=menu]")).not.toBeNull(),
  );
  // Radix focuses the menu, then its first item under the keys.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
}

describe.each([
  { name: "a DropdownMenu", inToolbar: false, realm: false, where: "" },
  { name: "a Toolbar's ⋯", inToolbar: true, realm: false, where: "" },
  {
    name: "a DropdownMenu",
    inToolbar: false,
    realm: true,
    where: ", of its own realm",
  },
  {
    name: "a Toolbar's ⋯",
    inToolbar: true,
    realm: true,
    where: ", of its own realm",
  },
])("$name in another window$where (UI-463)", ({ inToolbar, realm }) => {
  if (realm) ownRealm();
  it.each([
    ["given the window's body", true],
    ["from the context", false],
  ])(
    "hands the focus back to its trigger there after a dialog an item opened, its container %s",
    async (_, given) => {
      const other = otherWindow();
      renderThere(
        other,
        <AsksFromMenu
          inToolbar={inToolbar}
          container={given ? other.body : undefined}
        />,
      );
      const trigger = button(other, "More actions") as HTMLElement;
      await openMenu(other, trigger);
      const item = byRole(other, "menuitem", "Delete forever…") as HTMLElement;
      item.focus();
      fireEvent.keyDown(item, { key: "Enter" });
      await waitFor(() =>
        expect(other.querySelector("[role=dialog]")).not.toBeNull(),
      );
      await waitFor(() =>
        expect(other.querySelector("[role=menu]")).toBeNull(),
      );
      // The menu's own restore, a task after it went: the dialog keeps the focus.
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
      const dialog = other.querySelector("[role=dialog]") as HTMLElement;
      expect(dialog.contains(other.activeElement)).toBe(true);

      act(() => button(other, "Cancel")?.click());

      await waitFor(() =>
        expect(other.querySelector("[role=dialog]")).toBeNull(),
      );
      await waitFor(() => expect(other.activeElement).toBe(trigger));
      expect(document.activeElement).toBe(left);
    },
  );

  it("hands the focus back to its trigger there when Escape closes it", async () => {
    const other = otherWindow();
    renderThere(other, <AsksFromMenu inToolbar={inToolbar} />);
    const trigger = button(other, "More actions") as HTMLElement;
    await openMenu(other, trigger);
    const item = byRole(other, "menuitem", "Forward") as HTMLElement;
    item.focus();

    fireEvent.keyDown(item, { key: "Escape" });

    await waitFor(() => expect(other.querySelector("[role=menu]")).toBeNull());
    await waitFor(() => expect(other.activeElement).toBe(trigger));
    expect(document.activeElement).toBe(left);
  });

  it("hands the focus back to a submenu's trigger there as the submenu closes", async () => {
    const other = otherWindow();
    renderThere(other, <AsksFromMenu inToolbar={inToolbar} />);
    await openMenu(other, button(other, "More actions") as HTMLElement);
    const sub = byRole(other, "menuitem", "Move to") as HTMLElement;
    sub.focus();
    fireEvent.keyDown(sub, { key: "ArrowRight" });
    const archive = await waitFor(() => {
      const found = byRole(other, "menuitem", "Archive");
      expect(found).toBeDefined();
      return found as HTMLElement;
    });
    archive.focus();

    fireEvent.keyDown(archive, { key: "ArrowLeft" });

    await waitFor(() =>
      expect(byRole(other, "menuitem", "Archive")).toBeUndefined(),
    );
    await waitFor(() => expect(other.activeElement).toBe(sub));
  });
});

/** What `focus` was last asked of `el` with: Radix's own restore asks a bare one, which scrolls. */
function focusCalls(el: HTMLElement) {
  return vi.spyOn(el, "focus");
}

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("overlays in another window$where (UI-463)", ({ realm }) => {
  // Set up before the realm is swapped: it stubs this realm's prototypes.
  let layout: ReturnType<typeof stubToolbarLayout>;
  beforeEach(() => {
    layout = stubToolbarLayout(1000, "breadcrumb-list");
  });
  afterEach(() => layout.restore());
  if (realm) ownRealm();

  it("closes a DropdownMenu back to its trigger there without scrolling it into view", async () => {
    const other = otherWindow();
    renderThere(other, <AsksFromMenu inToolbar={false} />);
    const trigger = button(other, "More actions") as HTMLElement;
    await openMenu(other, trigger);
    const focus = focusCalls(trigger);
    const item = byRole(other, "menuitem", "Forward") as HTMLElement;
    item.focus();

    fireEvent.keyDown(item, { key: "Escape" });

    await waitFor(() => expect(other.activeElement).toBe(trigger));
    expect(focus.mock.calls.at(-1)).toEqual([{ preventScroll: true }]);
  });

  it("closes a Popover back to its trigger there without scrolling it into view", async () => {
    const other = otherWindow();
    renderThere(
      other,
      <Popover>
        <PopoverTrigger>Rename</PopoverTrigger>
        <PopoverContent>
          <input aria-label="Name" />
        </PopoverContent>
      </Popover>,
    );
    const trigger = button(other, "Rename") as HTMLElement;
    trigger.focus();
    act(() => trigger.click());
    const field = await waitFor(() => {
      const found = other.querySelector<HTMLElement>("input");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    const focus = focusCalls(trigger);
    field.focus();

    fireEvent.keyDown(field, { key: "Escape" });

    await waitFor(() => expect(other.querySelector("input")).toBeNull());
    await waitFor(() => expect(other.activeElement).toBe(trigger));
    expect(focus.mock.calls.at(-1)).toEqual([{ preventScroll: true }]);
  });

  it("closes a FilterMenu back to its trigger there, this window's focus left where it is", async () => {
    const other = otherWindow();
    renderThere(other, <Fruit />);
    const trigger = button(other, "Pick") as HTMLElement;
    trigger.focus();
    act(() => trigger.click());
    const box = await waitFor(() => {
      const found = other.querySelector<HTMLElement>("[role=combobox]");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });

    fireEvent.keyDown(box, { key: "Escape" });

    await waitFor(() =>
      expect(other.querySelector("[role=listbox]")).toBeNull(),
    );
    await waitFor(() => expect(other.activeElement).toBe(trigger));
    expect(document.activeElement).toBe(left);
  });

  it("closes a FilterMenu on Tab there, the focus past its trigger", async () => {
    const other = otherWindow();
    renderThere(
      other,
      <>
        <Fruit />
        <button type="button">After</button>
      </>,
    );
    const trigger = button(other, "Pick") as HTMLElement;
    trigger.focus();
    act(() => trigger.click());
    const box = await waitFor(() => {
      const found = other.querySelector<HTMLElement>("[role=combobox]");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });

    fireEvent.keyDown(box, { key: "Tab" });

    await waitFor(() =>
      expect(other.querySelector("[role=listbox]")).toBeNull(),
    );
    await waitFor(() =>
      expect(other.activeElement).toBe(button(other, "After")),
    );
  });

  it("scrolls a FilterMenu's highlighted row into view there", async () => {
    const other = otherWindow();
    renderThere(other, <Fruit />);
    const trigger = button(other, "Pick") as HTMLElement;
    trigger.focus();
    act(() => trigger.click());
    const box = await waitFor(() => {
      const found = other.querySelector<HTMLElement>("[role=combobox]");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    const last = [...other.querySelectorAll<HTMLElement>("[role=option]")].at(
      -1,
    ) as HTMLElement;
    const scroll = vi.fn();
    last.scrollIntoView = scroll;

    fireEvent.keyDown(box, { key: "End" });

    expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
  });

  it("follows a FilterMenu row's link there on Enter", async () => {
    const other = otherWindow();
    const followed = vi.fn((event: Event) => event.preventDefault());
    renderThere(other, <Fruit links />);
    const trigger = button(other, "Pick") as HTMLElement;
    trigger.focus();
    act(() => trigger.click());
    const box = await waitFor(() => {
      const found = other.querySelector<HTMLElement>("[role=combobox]");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    fireEvent.keyDown(box, { key: "ArrowDown" });
    other.addEventListener("click", followed);

    fireEvent.keyDown(box, { key: "Enter" });

    expect(followed).toHaveBeenCalledTimes(1);
    const target = followed.mock.calls[0]?.[0].target as HTMLElement | null;
    expect(target?.getAttribute("href")).toBe("#apple");
  });

  it("picks a filtering submenu's highlighted row there on Enter", async () => {
    const other = otherWindow();
    const picked = vi.fn();
    renderThere(other, <Projects onSelect={picked} />);
    await openMenu(other, button(other, "Actions") as HTMLElement);
    const sub = byRole(other, "menuitem", "Move to project") as HTMLElement;
    sub.focus();
    fireEvent.keyDown(sub, { key: "ArrowRight" });
    const box = await waitFor(() => {
      const found = other.querySelector<HTMLElement>("[role=combobox]");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    // Opened from the keys, the box has the focus and the first row the
    // highlight (UI-465).
    await waitFor(() => expect(other.activeElement).toBe(box));

    fireEvent.keyDown(box, { key: "Enter" });

    expect(picked.mock.calls.map(([name]) => name)).toEqual(["Atlas"]);
  });

  it("opens a Breadcrumb's menu there at its current row", async () => {
    {
      const other = otherWindow();
      renderThere(
        other,
        <Breadcrumb>
          <BreadcrumbItem>
            <BreadcrumbText>Patterns</BreadcrumbText>
            <BreadcrumbMenu label="Pages in Patterns">
              <BreadcrumbMenuLink href="#forms">Forms</BreadcrumbMenuLink>
              <BreadcrumbMenuLink href="#navigation" current>
                Navigation
              </BreadcrumbMenuLink>
            </BreadcrumbMenu>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbPage>Navigation</BreadcrumbPage>
          </BreadcrumbItem>
        </Breadcrumb>,
      );
      await act(async () => {});
      const separator = button(other, "Pages in Patterns") as HTMLElement;
      act(() => separator.focus());

      fireEvent.keyDown(separator, { key: "Enter" });
      await act(async () => {});

      expect(other.activeElement?.textContent).toBe("Navigation");
      expect(other.activeElement?.getAttribute("aria-current")).toBe("page");
    }
  });
});

const FRUIT = ["apple", "banana", "cherry"];

/** A FilterMenu of a few fruit; with `links`, each row a link. */
function Fruit({ links = false }: { links?: boolean }) {
  const [query, setQuery] = useState("");
  return (
    <FilterMenu
      query={query}
      onQueryChange={setQuery}
      sections={[{ id: "fruit", rows: FRUIT.map((id) => ({ id })) }]}
      renderRow={(row) => row.id}
      rowLink={links ? (row) => `#${row.id}` : undefined}
      onSelect={() => {}}
      inputLabel="Filter fruit"
      listLabel="Fruit"
    >
      <button type="button">Pick</button>
    </FilterMenu>
  );
}

/** A menu whose submenu filters its projects. */
function Projects({ onSelect }: { onSelect: (name: string) => void }) {
  const [query, setQuery] = useState("");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>Copy</DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Move to project</DropdownMenuSubTrigger>
          <DropdownMenuSubContent query={query} onQueryChange={setQuery}>
            {["Atlas", "Beacon"]
              .filter((name) => name.toLowerCase().includes(query))
              .map((name) => (
                <DropdownMenuItem key={name} onSelect={() => onSelect(name)}>
                  {name}
                </DropdownMenuItem>
              ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A menu with a submenu, a filtering submenu and items around them. */
function Actions() {
  const [query, setQuery] = useState("");
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Copy</DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Move to</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>Archive</DropdownMenuItem>
              <DropdownMenuItem>Trash</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Move to project</DropdownMenuSubTrigger>
            <DropdownMenuSubContent query={query} onQueryChange={setQuery}>
              {["Atlas", "Beacon"]
                .filter((name) => name.toLowerCase().includes(query))
                .map((name) => (
                  <DropdownMenuItem key={name}>{name}</DropdownMenuItem>
                ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem>Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <button type="button">Other</button>
    </>
  );
}

const tick = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])(
  "a DropdownMenu in another window$where, from the keys and outside it (UI-465)",
  ({ realm }) => {
    if (realm) ownRealm();

    /** Opens the menu from Enter on its trigger, as a keyboard does. */
    async function openFromKeys(other: Document) {
      const trigger = button(other, "Actions") as HTMLElement;
      act(() => trigger.focus());
      fireEvent.keyDown(trigger, { key: "Enter" });
      await waitFor(() =>
        expect(other.querySelector("[role=menu]")).not.toBeNull(),
      );
      await tick();
      return trigger;
    }
    const focused = (other: Document) =>
      other.activeElement?.textContent?.trim();
    const press = async (other: Document, key: string) => {
      fireEvent.keyDown(other.activeElement as HTMLElement, { key });
      await tick();
    };

    it("opens from the keys on its first item", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      await openFromKeys(other);
      expect(focused(other)).toBe("Copy");
    });

    it("walks its items with the arrow keys, Home and End", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      await openFromKeys(other);
      const walked: (string | undefined)[] = [];
      for (const key of ["ArrowDown", "ArrowDown", "End", "ArrowUp", "Home"]) {
        await press(other, key);
        walked.push(focused(other));
      }
      expect(walked).toEqual([
        "Move to",
        "Move to project",
        "Delete",
        "Move to project",
        "Copy",
      ]);
    });

    it("goes from itself to its first item on ↓ and its last on ↑", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      await openFromKeys(other);
      const menu = other.querySelector("[role=menu]") as HTMLElement;
      // As the pointer leaves an item, Radix gives the menu itself the focus.
      const leave = () => {
        fireEvent.pointerMove(other.body, { pointerType: "mouse" });
        act(() => menu.focus());
      };
      leave();
      expect(other.activeElement).toBe(menu);
      await press(other, "ArrowDown");
      expect(focused(other)).toBe("Copy");
      leave();
      await press(other, "ArrowUp");
      expect(focused(other)).toBe("Delete");
    });

    it("jumps to an item by its first letter, the next one on the same letter again", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      await openFromKeys(other);
      await press(other, "m");
      const first = focused(other);
      await press(other, "m");
      expect([first, focused(other)]).toEqual(["Move to", "Move to project"]);
    });

    it("goes into a submenu → opens, on its first item", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      await openFromKeys(other);
      await press(other, "ArrowDown");
      await press(other, "ArrowRight");
      await waitFor(() => expect(focused(other)).toBe("Archive"));
    });

    it("goes into a filtering submenu's box → opens, its first row highlighted", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      await openFromKeys(other);
      await press(other, "End");
      await press(other, "ArrowUp");
      await press(other, "ArrowRight");
      const box = await waitFor(() => {
        const found = other.querySelector<HTMLElement>("[role=combobox]");
        expect(found).not.toBeNull();
        return found as HTMLElement;
      });
      await waitFor(() => expect(other.activeElement).toBe(box));
      const id = box.getAttribute("aria-activedescendant");
      expect(id && other.getElementById(id)?.textContent).toBe("Atlas");
    });

    it("closes on a press outside it there, the focus back on its trigger", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      const trigger = await openFromKeys(other);
      const outside = button(other, "Other") as HTMLElement;

      fireEvent.pointerDown(outside, { button: 0, pointerType: "mouse" });
      fireEvent.pointerUp(outside, { button: 0, pointerType: "mouse" });
      fireEvent.click(outside);

      await waitFor(() =>
        expect(other.querySelector("[role=menu]")).toBeNull(),
      );
      await waitFor(() => expect(other.activeElement).toBe(trigger));
    });

    it("holds that window while it is open: no scrolling there, and no pointer but the menu's", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      await openFromKeys(other);
      expect(other.documentElement.style.overflow).toBe("hidden");
      expect(other.body.style.pointerEvents).toBe("none");
      const menu = other.querySelector(
        "[data-slot=dropdown-menu-content]",
      ) as HTMLElement;
      expect(menu.className.split(/\s+/)).toContain("pointer-events-auto");

      fireEvent.keyDown(other.activeElement as HTMLElement, { key: "Escape" });

      await waitFor(() =>
        expect(other.querySelector("[role=menu]")).toBeNull(),
      );
      expect(other.documentElement.style.overflow).toBe("");
      expect(other.body.style.pointerEvents).toBe("");
    });

    it("leaves this window's scrolling alone", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      await openFromKeys(other);
      expect(document.body.hasAttribute("data-scroll-locked")).toBe(false);
      expect(document.body.style.pointerEvents).toBe("");
    });

    it("stays open as this window loses the focus to that one, and closes as that one loses it", async () => {
      const other = otherWindow();
      renderThere(other, <Actions />);
      await openFromKeys(other);

      act(() => {
        window.dispatchEvent(new Event("blur"));
      });
      await tick();
      expect(other.querySelector("[role=menu]")).not.toBeNull();

      act(() => {
        other.defaultView?.dispatchEvent(new Event("blur"));
      });
      await waitFor(() =>
        expect(other.querySelector("[role=menu]")).toBeNull(),
      );
    });
  },
);

/** A ⋯ whose item asks before it acts, with an Archive command beside it. */
function AsksFromMore({ there }: { there: Document }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Toolbar aria-label="Thread actions">
        <ToolbarButton aria-label="Archive">A</ToolbarButton>
        <ToolbarOverflow>
          <DropdownMenuItem onSelect={() => setAsking(true)}>
            Delete forever…
          </DropdownMenuItem>
        </ToolbarOverflow>
      </Toolbar>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Delete this conversation forever?"
        confirmLabel="Delete forever"
        onConfirm={() => setAsking(false)}
        container={there.body}
      />
    </>
  );
}

const tooltips = (doc: Document) =>
  [...doc.querySelectorAll("[data-slot=tooltip-content]")].map((el) =>
    el.textContent?.trim(),
  );

describe.each([
  { win: "this window", other: false, realm: false, where: "" },
  { win: "another window", other: true, realm: false, where: "" },
  {
    win: "another window",
    other: true,
    realm: true,
    where: ", of its own realm",
  },
])("a ⋯'s tooltip in $win$where (UI-467)", ({ other: elsewhere, realm }) => {
  if (realm) ownRealm();

  async function asking() {
    const there = elsewhere ? otherWindow() : document;
    if (elsewhere) renderThere(there, <AsksFromMore there={there} />);
    else render(<AsksFromMore there={document} />);
    const more = button(there, "More actions") as HTMLElement;
    await openMenu(there, more);
    const item = byRole(there, "menuitem", "Delete forever…") as HTMLElement;
    item.focus();
    fireEvent.keyDown(item, { key: "Enter" });
    await waitFor(() =>
      expect(there.querySelector("[role=dialog]")).not.toBeNull(),
    );
    await waitFor(() => expect(there.querySelector("[role=menu]")).toBeNull());
    await tick();
    return { there, more };
  }

  it("shows no tooltip over the dialog its item opened", async () => {
    const { there } = await asking();
    expect(tooltips(there)).toEqual([]);
  });

  it("shows none once the focus passes through the ⋯ and back into the dialog", async () => {
    const { there, more } = await asking();
    const dialog = there.querySelector("[role=dialog]") as HTMLElement;
    // A focus that lands behind the dialog and is sent straight back, in
    // one go, as a late restore and the dialog's trap do.
    act(() => more.focus());
    await tick();
    expect(dialog.contains(there.activeElement)).toBe(true);
    expect(tooltips(there)).toEqual([]);
  });

  it("shows it with the focus back on the ⋯ once the dialog closes, and not without", async () => {
    const { there, more } = await asking();
    act(() => button(there, "Cancel")?.click());
    await waitFor(() =>
      expect(there.querySelector("[role=dialog]")).toBeNull(),
    );
    await waitFor(() => expect(there.activeElement).toBe(more));
    await tick();
    expect(tooltips(there)).toEqual(["More actions"]);
    act(() => more.blur());
    await tick();
    expect(tooltips(there)).toEqual([]);
  });
});
