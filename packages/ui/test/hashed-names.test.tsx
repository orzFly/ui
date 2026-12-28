import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { todouSchema } from "../../query/test/fixtures/todou-schema.ts";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardColumn,
  BoardColumnHeader,
  type BoardColumnPlaces,
  BoardColumnTitle,
  moveCards,
} from "../src/components/board.tsx";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from "../src/components/breadcrumb.tsx";
import { Button } from "../src/components/button.tsx";
import { FileDrop } from "../src/components/file-drop.tsx";
import { LinkChip, LinkChipAction } from "../src/components/link-chip.tsx";
import { QueryBox } from "../src/components/query-box.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import { Tabs, TabsList, TabsTrigger } from "../src/components/tabs.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarItem,
  ToolbarItemText,
  ToolbarOverflow,
  ToolbarSpacer,
} from "../src/components/toolbar.tsx";
import {
  Tree,
  TreeCount,
  TreeItem,
  TreeLabel,
} from "../src/components/tree.tsx";
import { cls, sel } from "../src/names/index.ts";
import { FakeDataTransfer, fireDrag } from "./fake-data-transfer.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

// What a production build runs: the short class names, and no `data-slot`. A component that finds
// its own parts by the attribute works in `dev` and in every other test here, and does nothing in
// an app's build; so each one that looks for a part is worked here on the names a build has. Its
// elements are found by role and by `sel()`, as an app finds them.
vi.mock("#names", () => import("../src/names/hashed.ts"));

const settle = () => act(async () => {});
const key = (el: Element, k: string, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(el, { key: k, ...init });
const slots = () => document.querySelectorAll("[data-slot]").length;

let layout: ReturnType<typeof stubToolbarLayout> | undefined;
afterEach(() => {
  cleanup();
  layout?.restore();
  layout = undefined;
  vi.restoreAllMocks();
});

it("stands on the build's names", () => {
  expect(cls("orz-button")).toMatch(/^[A-Z][0-9a-zA-Z]{4}$/);
  render(<Button>Save</Button>);
  const button = screen.getByRole("button");
  expect(button.classList).toContain(cls("orz-button"));
  expect(button.outerHTML).not.toMatch(/orz-|data-slot/);
});

describe("Tree", () => {
  interface Node {
    id: string;
    children?: Node[];
  }
  const ITEMS: Node[] = [
    { id: "alpha", children: [{ id: "one" }, { id: "two" }] },
    { id: "beta" },
    { id: "gamma" },
  ];
  const item = (id: string) =>
    document.querySelector<HTMLElement>(
      `${sel("orz-tree-item")}[href="#${id}"]`,
    ) as HTMLElement;
  /** Each row leads with a count, so its text is not its name. */
  const tree = (props: Partial<React.ComponentProps<typeof Tree<Node>>> = {}) =>
    render(
      <Tree
        aria-label="Files"
        items={ITEMS}
        defaultExpanded={["alpha"]}
        {...props}
      >
        {(node) => (
          <TreeItem href={`#${node.id}`}>
            <TreeCount>7</TreeCount>
            <TreeLabel>{node.id}</TreeLabel>
          </TreeItem>
        )}
      </Tree>,
    );

  it("goes to a row by the first letters of its name", () => {
    tree();
    act(() => item("alpha").focus());
    key(item("alpha"), "g");
    expect(document.activeElement).toBe(item("gamma"));
    expect(slots()).toBe(0);
  });

  it("opens the rename field over the name, not over the row", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const at = (left: number, right: number) =>
          DOMRect.fromRect({ x: left, y: 0, width: right - left, height: 10 });
        if (this.matches(sel("orz-tree-label"))) return at(44, 150);
        if (this.matches(sel("orz-tree-item"))) return at(20, 190);
        return at(0, 200);
      },
    );
    tree({ onRename: vi.fn() });
    act(() => item("beta").focus());
    key(item("beta"), "F2");
    const field = screen.getByRole("textbox", { name: "Rename beta" });
    expect((field as HTMLInputElement).value).toBe("beta");
    const box = field.closest<HTMLElement>(sel("orz-tree-rename-box"));
    const start = box?.style.getPropertyValue("inset-inline-start") ?? "";
    expect(Number.parseFloat(start)).toBeGreaterThan(30);
    expect(slots()).toBe(0);
  });

  it("selects a row pressed on its icon, and none pressed on its toggle", () => {
    // What leads a row stands from 20 to 36, its toggle there too.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const leads = this.matches(`${sel("orz-tree-item")} > :first-child`);
        return DOMRect.fromRect({
          x: leads ? 20 : 0,
          y: 0,
          width: leads ? 16 : 200,
          height: 10,
        });
      },
    );
    const onSelectedChange = vi.fn();
    tree({ selectable: true, onSelectedChange });
    const pressed = { clientX: 25, clientY: 5, detail: 1 };
    const row = item("alpha").closest(sel("orz-tree-row"));
    const toggle = row?.querySelector(sel("orz-tree-toggle"));
    fireEvent.click(toggle as Element, pressed);
    expect(onSelectedChange).not.toHaveBeenCalled();
    fireEvent.click(item("beta"), pressed);
    expect(onSelectedChange.mock.calls).toEqual([[["beta"]]]);
    expect(slots()).toBe(0);
  });

  it("drops a row into the one under the pointer", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 0, width: 200, height: 30 }),
    );
    const onMove = vi.fn();
    tree({ onMove });
    const data = new FakeDataTransfer();
    fireDrag("dragStart", item("gamma"), data);
    fireDrag("dragOver", item("alpha"), data, { clientY: 15 });
    fireDrag("drop", item("alpha"), data, { clientY: 15 });
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onMove.mock.calls[0]?.[1]).toMatchObject({ parentId: "alpha" });
    expect(slots()).toBe(0);
  });
});

describe("Board", () => {
  const NAMES: Record<string, string> = { todo: "To do", doing: "Doing" };
  function Cards() {
    const [columns, setColumns] = useState<BoardColumnPlaces[]>([
      { id: "todo", items: ["a", "b"] },
      { id: "doing", items: ["c"] },
    ]);
    return (
      <Board
        aria-label="Board"
        columns={columns}
        selected={[]}
        onSelectedChange={() => {}}
        onMove={(move) =>
          setColumns((now) => moveCards(now, move.ids, move.to))
        }
      >
        {columns.map((column) => (
          <BoardColumn key={column.id} id={column.id}>
            <BoardColumnHeader>
              <BoardColumnTitle>{NAMES[column.id]}</BoardColumnTitle> 12
            </BoardColumnHeader>
            <BoardCards>
              {column.items.map((id) => (
                <BoardCard key={id} id={id}>
                  due today
                  <BoardCardLink href={`#${id}`}>Card {id}</BoardCardLink>
                  <BoardCardSelect id={id} />
                </BoardCard>
              ))}
            </BoardCards>
          </BoardColumn>
        ))}
      </Board>
    );
  }

  it("names a card by its link and a column by its title, and keeps the focus on a card moved by key", () => {
    render(<Cards />);
    const link = () => screen.getByRole("link", { name: "Card a" });
    expect(
      screen.getByRole("checkbox", { name: "Select Card a" }),
    ).toBeTruthy();
    act(() => link().focus());
    key(link(), "ArrowRight", { altKey: true });
    expect(screen.getByRole("status").textContent).toBe(
      "Card a moved to Doing, 1 of 2",
    );
    expect(document.activeElement).toBe(link());
    expect(slots()).toBe(0);
  });
});

describe("A row that folds what does not fit", () => {
  it("cuts a Breadcrumb's last level short once the others have gone into its …", async () => {
    layout = stubToolbarLayout(1000, "breadcrumb-list");
    render(
      <Breadcrumb>
        <BreadcrumbItem>
          <BreadcrumbLink href="/guidelines/">Guidelines</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbItem>
          <BreadcrumbPage>Navigation</BreadcrumbPage>
        </BreadcrumbItem>
      </Breadcrumb>,
    );
    await settle();
    const words = () =>
      screen
        .getByText("Navigation")
        .closest(sel("orz-breadcrumb-words"))
        ?.hasAttribute("data-cut");
    expect(words()).toBe(false);
    // The … and its separator, and less than the page's words.
    await layout.resize(80);
    expect(words()).toBe(true);
    expect(
      document.querySelector(sel("orz-breadcrumb-overflow")),
    ).not.toBeNull();
    expect(slots()).toBe(0);
  });

  it.each([
    [
      "TabNav",
      "tab-nav",
      sel("orz-tab-nav-link-text"),
      <TabNav key="nav" aria-label="Sections">
        {["List", "Board", "Insights"].map((name) => (
          <TabNavLink
            key={name}
            href={`/${name}`}
            current={name === "Insights"}
          >
            {name}
          </TabNavLink>
        ))}
      </TabNav>,
    ],
    [
      "Tabs",
      "tabs-strip",
      sel("orz-tabs-trigger-text"),
      <Tabs key="tabs" value="Insights">
        <TabsList aria-label="Sections">
          {["List", "Board", "Insights"].map((name) => (
            <TabsTrigger key={name} value={name}>
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>,
    ],
  ] as const)(
    "cuts %s's current one short beside the ⋯",
    async (_, row, words, strip) => {
      layout = stubToolbarLayout(1000, row);
      render(strip);
      await settle();
      const current = () =>
        [...document.querySelectorAll(words)].find(
          (el) => el.textContent === "Insights",
        );
      expect(current()?.hasAttribute("data-cut")).toBe(false);
      await layout.resize(60);
      expect(current()?.hasAttribute("data-cut")).toBe(true);
      expect(slots()).toBe(0);
    },
  );

  it("keeps a Toolbar's flexible title its first letters, and counts one ⋯ of the app's own", async () => {
    layout = stubToolbarLayout(1000);
    render(
      <Toolbar aria-label="File">
        <ToolbarItem flex keepChars={4}>
          <ToolbarItemText>quarterly-report.pdf</ToolbarItemText>
        </ToolbarItem>
        <ToolbarSpacer />
        <ToolbarButton aria-label="Copy">
          <svg aria-hidden />
        </ToolbarButton>
        <ToolbarButton aria-label="Download">
          <svg aria-hidden />
        </ToolbarButton>
        <ToolbarOverflow />
      </Toolbar>,
    );
    await settle();
    const shown = () =>
      ["Copy", "Download"].filter(
        (name) => screen.queryByRole("button", { name }) !== null,
      );
    expect(shown()).toEqual(["Copy", "Download"]);
    // The name's four letters (28px) and one ⋯ leave no room for both commands.
    await layout.resize(80);
    expect(shown().length).toBeLessThan(2);
    expect(
      screen.getAllByRole("button", { name: "More actions" }),
    ).toHaveLength(1);
    expect(slots()).toBe(0);
  });
});

it("QueryBox brings a group's heading into view with its first row", () => {
  const scroll = vi.fn();
  vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
    this: Element,
  ) {
    scroll(this);
  });
  function Box() {
    const [value, setValue] = useState("");
    return (
      <QueryBox<string>
        schema={todouSchema}
        providers={{}}
        value={value}
        onValueChange={setValue}
        onSubmit={() => {}}
        sources={[
          {
            id: "pages",
            label: "Pages",
            matched: true,
            rows: value === "" ? [] : ["Styles", "Surfaces"],
            key: (row) => row,
            render: (row, option) => <div {...option}>{row}</div>,
          },
        ]}
      />
    );
  }
  render(<Box />);
  const input = screen.getByRole("combobox");
  act(() => input.focus());
  fireEvent.change(input, { target: { value: "s" } });
  key(input, "ArrowDown");
  const heading = document.querySelector(sel("orz-query-group-heading"));
  expect(heading).not.toBeNull();
  expect(scroll.mock.calls.map(([el]) => el)).toContain(heading);
  expect(slots()).toBe(0);
});

it("FileDrop gives a drop on a nested zone to the inner one alone", () => {
  const outer = vi.fn();
  const inner = vi.fn();
  render(
    <FileDrop aria-label="Outer" onFile={outer}>
      <FileDrop aria-label="Inner" onFile={inner}>
        Picture
      </FileDrop>
    </FileDrop>,
  );
  const zone = (name: string) => screen.getByRole("group", { name });
  const data = new FakeDataTransfer();
  data.addFile(new File(["png"], "a.png", { type: "image/png" }));
  fireDrag("dragEnter", zone("Inner"), data);
  fireDrag("dragOver", zone("Inner"), data);
  expect(zone("Inner").getAttribute("data-drag")).toBe("over");
  expect(zone("Outer").getAttribute("data-drag")).toBe("ready");
  fireDrag("drop", zone("Inner"), data);
  expect(inner).toHaveBeenCalledTimes(1);
  expect(outer).not.toHaveBeenCalled();
  expect(slots()).toBe(0);
});

describe("LinkChip", () => {
  it("finds its action, and has it stand at the chip's end", () => {
    render(
      <LinkChip
        href="#a"
        action={<LinkChipAction aria-label="More">m</LinkChipAction>}
      >
        a
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    vi.spyOn(link, "getClientRects").mockReturnValue([
      new DOMRect(0, 0, 50, 20),
    ] as never);
    const group = link.parentElement as HTMLElement;
    expect(group.hasAttribute("data-placed")).toBe(false);
    fireEvent.pointerEnter(group);
    expect(group.hasAttribute("data-placed")).toBe(true);
    expect(slots()).toBe(0);
  });
});
