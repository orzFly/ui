import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DropdownMenuItem } from "../src/components/dropdown-menu.tsx";
import {
  Tree,
  TreeCount,
  type TreeHandle,
  TreeItem,
  TreeLabel,
  type TreeMenuActions,
} from "../src/components/tree.tsx";
import {
  moveNodes,
  type TreeMoveTarget,
  type TreeNode,
} from "../src/lib/tree-rows.ts";
import { TREE_VIRTUALIZE_ABOVE } from "../src/lib/tree-window.ts";
import { FakeDataTransfer, fireDrag } from "./fake-data-transfer.ts";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";
import { partCascaded, partPx } from "./part-css.ts";
import {
  H,
  type Layout,
  stubIcons,
  stubLayout,
  VIEWPORT,
} from "./stub-tree-layout.ts";

interface Node extends TreeNode<Node> {
  name: string;
  /** A grouping node, with no place of its own. */
  group?: boolean;
}

const n = (id: string, children?: Node[], extra: Partial<Node> = {}): Node => ({
  id,
  name: id,
  children,
  ...extra,
});

// src
//   components
//     button
//     dialog
//   lib
//     utils
// archive (grouping)
//   old
// lazy (not loaded)
// readme
const ITEMS: Node[] = [
  n("src", [
    n("components", [n("button"), n("dialog")]),
    n("lib", [n("utils")]),
  ]),
  n("archive", [n("old")], { group: true }),
  n("lazy", undefined, { hasChildren: true }),
  n("readme"),
];

type Props = Partial<React.ComponentProps<typeof Tree<Node>>> & {
  onItemClick?: (event: React.MouseEvent) => void;
  target?: string;
  /** Leads each place with an icon. */
  icons?: boolean;
};

function renderTree({ onItemClick, target, icons, ...props }: Props = {}) {
  return (
    <Tree aria-label="Files" items={ITEMS} {...props}>
      {(item) =>
        item.group ? (
          <TreeItem>
            <TreeLabel>{item.name}</TreeLabel>
          </TreeItem>
        ) : (
          <TreeItem href={`#${item.id}`} onClick={onItemClick} target={target}>
            {icons && <svg aria-hidden data-icon="" />}
            <TreeLabel>{item.name}</TreeLabel>
            {item.children && <TreeCount>{item.children.length}</TreeCount>}
          </TreeItem>
        )
      }
    </Tree>
  );
}

const item = (name: string) => screen.getByRole("treeitem", { name });
const items = () =>
  screen
    .queryAllByRole("treeitem")
    .map((el) => el.querySelector("[data-slot=tree-label]")?.textContent);
const toggleOf = (name: string) =>
  item(name)
    .closest("[data-slot=tree-row]")
    ?.querySelector("[data-slot=tree-toggle]") as HTMLElement;
const key = (el: Element, k: string) => fireEvent.keyDown(el, { key: k });

describe("Tree", () => {
  describe("ARIA", () => {
    it("is a named tree of placed treeitems", () => {
      render(renderTree({ defaultExpanded: ["src"] }));
      const tree = screen.getByRole("tree");
      expect(tree.getAttribute("aria-label")).toBe("Files");
      const lib = item("lib 1");
      expect(lib.getAttribute("aria-level")).toBe("2");
      expect(lib.getAttribute("aria-posinset")).toBe("2");
      expect(lib.getAttribute("aria-setsize")).toBe("2");
      expect(item("src 2").getAttribute("aria-level")).toBe("1");
      expect(item("src 2").getAttribute("aria-setsize")).toBe("4");
    });

    it("says whether a branch is open, and nothing for a leaf", () => {
      render(renderTree({ defaultExpanded: ["src"] }));
      expect(item("src 2").getAttribute("aria-expanded")).toBe("true");
      expect(item("lib 1").getAttribute("aria-expanded")).toBe("false");
      expect(item("lazy").getAttribute("aria-expanded")).toBe("false");
      expect(item("readme").hasAttribute("aria-expanded")).toBe(false);
    });

    it("marks the current place with its token, page by default", () => {
      const { rerender } = render(renderTree({ current: "readme" }));
      expect(item("readme").getAttribute("aria-current")).toBe("page");
      expect(item("lazy").hasAttribute("aria-current")).toBe(false);
      rerender(renderTree({ current: "readme", currentToken: "location" }));
      expect(item("readme").getAttribute("aria-current")).toBe("location");
    });

    it("renders a link for a place and a div for a grouping node", () => {
      render(renderTree());
      expect(item("readme").tagName).toBe("A");
      expect(item("readme").getAttribute("href")).toBe("#readme");
      expect(item("archive").tagName).toBe("DIV");
    });

    it("renders the element given with asChild", () => {
      render(
        <Tree aria-label="Files" items={ITEMS}>
          {(node) => (
            <TreeItem asChild>
              <button type="button">{node.name}</button>
            </TreeItem>
          )}
        </Tree>,
      );
      expect(item("readme").tagName).toBe("BUTTON");
    });

    it("throws outside a Tree's row", () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      expect(() => render(<TreeItem href="#">x</TreeItem>)).toThrow(
        "TreeItem renders inside a Tree's row",
      );
      vi.restoreAllMocks();
    });
  });

  describe("the tab stop", () => {
    const stops = () =>
      screen.getAllByRole("treeitem").filter((el) => el.tabIndex === 0);

    it("is one, on the current place", () => {
      render(renderTree({ current: "dialog" }));
      expect(stops()).toEqual([item("dialog")]);
    });

    it("falls to the first row when the current place is filtered out", () => {
      render(
        renderTree({
          current: "dialog",
          filter: (node) => node.name === "readme",
        }),
      );
      expect(items()).toEqual(["readme"]);
      expect(stops()).toEqual([item("readme")]);
    });
  });

  describe("keyboard", () => {
    it("moves down and up, and to the ends", () => {
      render(renderTree({ defaultExpanded: ["src"] }));
      item("src 2").focus();
      key(item("src 2"), "ArrowDown");
      expect(document.activeElement).toBe(item("components 2"));
      key(item("components 2"), "ArrowUp");
      expect(document.activeElement).toBe(item("src 2"));
      key(item("src 2"), "End");
      expect(document.activeElement).toBe(item("readme"));
      key(item("readme"), "Home");
      expect(document.activeElement).toBe(item("src 2"));
    });

    it("opens with →, then goes into the first child", () => {
      render(renderTree());
      item("src 2").focus();
      key(item("src 2"), "ArrowRight");
      expect(item("src 2").getAttribute("aria-expanded")).toBe("true");
      expect(document.activeElement).toBe(item("src 2"));
      key(item("src 2"), "ArrowRight");
      expect(document.activeElement).toBe(item("components 2"));
      // A leaf does nothing.
      key(item("readme"), "ArrowRight");
      expect(item("readme").hasAttribute("aria-expanded")).toBe(false);
    });

    it("closes with ←, then goes to the parent", () => {
      render(renderTree({ defaultExpanded: ["src", "components"] }));
      item("components 2").focus();
      key(item("components 2"), "ArrowLeft");
      expect(item("components 2").getAttribute("aria-expanded")).toBe("false");
      key(item("components 2"), "ArrowLeft");
      expect(document.activeElement).toBe(item("src 2"));
    });

    // The rows start at the right there: a closed toggle points left, into its row.
    it("opens with ← and closes with → where the tree is read from the right (UI-709)", () => {
      render(renderTree());
      screen.getByRole("tree").style.direction = "rtl";
      item("src 2").focus();
      key(item("src 2"), "ArrowRight");
      expect(item("src 2").getAttribute("aria-expanded")).toBe("false");
      key(item("src 2"), "ArrowLeft");
      expect(item("src 2").getAttribute("aria-expanded")).toBe("true");
      key(item("src 2"), "ArrowLeft");
      expect(document.activeElement).toBe(item("components 2"));
      key(item("components 2"), "ArrowRight");
      expect(document.activeElement).toBe(item("src 2"));
      key(item("src 2"), "ArrowRight");
      expect(item("src 2").getAttribute("aria-expanded")).toBe("false");
    });

    it("opens every sibling with *", () => {
      render(renderTree({ defaultExpanded: ["src"] }));
      key(item("components 2"), "*");
      expect(item("components 2").getAttribute("aria-expanded")).toBe("true");
      expect(item("lib 1").getAttribute("aria-expanded")).toBe("true");
      // The roots are not its siblings.
      expect(item("lazy").getAttribute("aria-expanded")).toBe("false");
    });

    it("jumps to the next row starting with what is typed", () => {
      render(renderTree({ defaultExpanded: ["src"] }));
      item("src 2").focus();
      key(item("src 2"), "l");
      expect(document.activeElement).toBe(item("lib 1"));
      key(item("lib 1"), "a");
      expect(document.activeElement).toBe(item("lazy"));
    });

    it("wraps round to the top", () => {
      render(renderTree({ defaultExpanded: ["src"] }));
      item("readme").focus();
      key(item("readme"), "c");
      expect(document.activeElement).toBe(item("components 2"));
    });
  });

  describe("moved to the row that has the focus", () => {
    const focused = () => document.activeElement as HTMLElement;
    const type = (...keys: string[]) => {
      for (const k of keys) key(focused(), k);
    };
    const ctrl = (k: string) =>
      fireEvent.keyDown(focused(), { key: k, ctrlKey: true });
    const moves: Array<[string, string, () => void]> = [
      ["by a second letter of its name", "readme", () => type("r", "e")],
      ["by End on the last row", "readme", () => type("End", "End")],
      ["by Home on the first", "src 2", () => type("Home")],
      [
        "by a paste onto it",
        "lazy",
        () => {
          type("End");
          ctrl("x");
          type("ArrowUp");
          ctrl("v");
        },
      ],
    ];

    it.each(moves)("%s, takes it back from nothing later", (_, name, move) => {
      render(
        <>
          {renderTree({ onRename: vi.fn(), onMove: vi.fn() })}
          <input aria-label="Elsewhere" />
        </>,
      );
      act(() => item("src 2").focus());
      move();
      expect(focused()).toBe(item(name));
      type("F2");
      const field = screen.getByRole("textbox", { name: /^Rename/ });
      expect(focused()).toBe(field);
      key(field, "Escape");
      move();
      const elsewhere = screen.getByRole("textbox", { name: "Elsewhere" });
      act(() => elsewhere.focus());
      expect(focused()).toBe(elsewhere);
    });
  });

  it("opens and closes a grouping node on a click and on Enter", () => {
    render(renderTree());
    fireEvent.click(item("archive"));
    expect(item("archive").getAttribute("aria-expanded")).toBe("true");
    expect(items()).toContain("old");
    fireEvent.click(item("archive"));
    expect(item("archive").getAttribute("aria-expanded")).toBe("false");
    key(item("archive"), "Enter");
    expect(item("archive").getAttribute("aria-expanded")).toBe("true");
  });

  describe("a branch that is a place", () => {
    it("opens on a plain click and never closes on one", () => {
      render(renderTree());
      fireEvent.click(item("src 2"));
      expect(item("src 2").getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(item("src 2"));
      expect(item("src 2").getAttribute("aria-expanded")).toBe("true");
    });

    it("opens when the caller's own click handler took the click", () => {
      render(renderTree({ onItemClick: (event) => event.preventDefault() }));
      fireEvent.click(item("src 2"));
      expect(item("src 2").getAttribute("aria-expanded")).toBe("true");
    });

    it.each([
      ["a ctrl click", { ctrlKey: true }],
      ["a meta click", { metaKey: true }],
      ["a middle click", { button: 1 }],
    ])("stays closed on %s", (_, init) => {
      render(renderTree());
      fireEvent.click(item("src 2"), init);
      expect(item("src 2").getAttribute("aria-expanded")).toBe("false");
    });

    it("stays closed when the link opens elsewhere", () => {
      // Taken by the test, or happy-dom would open the new tab.
      render(
        renderTree({
          target: "_blank",
          onItemClick: (event) => event.preventDefault(),
        }),
      );
      fireEvent.click(item("src 2"));
      expect(item("src 2").getAttribute("aria-expanded")).toBe("false");
    });
  });

  describe("the toggle", () => {
    it("opens and closes without clicking the item", () => {
      const onItemClick = vi.fn();
      render(renderTree({ onItemClick }));
      fireEvent.click(toggleOf("src 2"));
      expect(item("src 2").getAttribute("aria-expanded")).toBe("true");
      fireEvent.click(toggleOf("src 2"));
      expect(item("src 2").getAttribute("aria-expanded")).toBe("false");
      expect(onItemClick).not.toHaveBeenCalled();
    });

    it("moves the focus out of a branch it closes onto the branch", () => {
      render(renderTree({ defaultExpanded: ["src", "components"] }));
      item("dialog").focus();
      fireEvent.click(toggleOf("src 2"));
      expect(items()).not.toContain("dialog");
      expect(document.activeElement).toBe(item("src 2"));
    });
  });

  describe("opening to the current place", () => {
    it("is open in the first render when uncontrolled", () => {
      const html = renderToString(renderTree({ current: "dialog" }));
      expect(html).toContain("#dialog");
      render(renderTree({ current: "dialog" }));
      expect(items()).toContain("dialog");
    });

    it("opens the way to a new current place", () => {
      const { rerender } = render(renderTree({ current: "readme" }));
      expect(items()).not.toContain("utils");
      rerender(renderTree({ current: "utils" }));
      expect(items()).toContain("utils");
    });

    it("leaves a branch the reader closed until the current place moves", () => {
      const { rerender } = render(renderTree({ current: "dialog" }));
      fireEvent.click(toggleOf("src 2"));
      rerender(renderTree({ current: "dialog", currentToken: "location" }));
      expect(items()).not.toContain("dialog");
    });

    it("hands a controlled tree the set with the ancestors added", () => {
      const onExpandedChange = vi.fn();
      const { rerender } = render(
        renderTree({ expanded: ["lazy"], onExpandedChange }),
      );
      rerender(
        renderTree({ expanded: ["lazy"], onExpandedChange, current: "button" }),
      );
      expect(onExpandedChange).toHaveBeenLastCalledWith([
        "lazy",
        "src",
        "components",
      ]);
    });
  });

  describe("a branch loading its children", () => {
    it("asks for them, and shows a loading row meanwhile", () => {
      const onExpandedChange = vi.fn();
      render(renderTree({ onExpandedChange, loadingLabel: "Fetching" }));
      fireEvent.click(toggleOf("lazy"));
      expect(onExpandedChange).toHaveBeenLastCalledWith(["lazy"]);
      expect(item("lazy").getAttribute("aria-busy")).toBe("true");
      const loading = screen.getByRole("treeitem", { name: "Fetching" });
      expect(loading.getAttribute("aria-disabled")).toBe("true");
      expect(loading.getAttribute("aria-level")).toBe("2");
    });

    it("skips the loading row with ↓", () => {
      render(renderTree({ defaultExpanded: ["lazy"] }));
      item("lazy").focus();
      key(item("lazy"), "ArrowDown");
      expect(document.activeElement).toBe(item("readme"));
    });
  });

  describe("a filter", () => {
    const filter = (node: Node) => node.name === "dialog";

    it("shows the matches and their ancestors alone", () => {
      render(renderTree({ filter }));
      expect(items()).toEqual(["src", "components", "dialog"]);
    });

    it("leaves the toggles alone, and the reader's branches for after", () => {
      const { rerender } = render(
        renderTree({ filter, defaultExpanded: ["lib"] }),
      );
      fireEvent.click(toggleOf("src 2"));
      expect(items()).toEqual(["src", "components", "dialog"]);
      rerender(renderTree({ defaultExpanded: ["lib"] }));
      expect(items()).toEqual(["src", "archive", "lazy", "readme"]);
      act(() => fireEvent.click(toggleOf("src 2")));
      expect(items()).toContain("utils");
    });

    it("marks the matching rows", () => {
      render(renderTree({ filter }));
      const matched = document.querySelectorAll(
        "[data-slot=tree-row][data-match]",
      );
      expect([...matched].map((el) => el.textContent)).toEqual(["dialog"]);
    });
  });

  describe("a filter that keeps every row", () => {
    const filter = (node: Node) => node.name === "dialog";

    it("opens the matches' ancestors on top of the reader's branches with expand", () => {
      render(
        renderTree({
          filter,
          filterMode: "expand",
          defaultExpanded: ["archive"],
        }),
      );
      expect(items()).toEqual([
        "src",
        "components",
        "button",
        "dialog",
        "lib",
        "archive",
        "old",
        "lazy",
        "readme",
      ]);
    });

    it("opens only the matches' ancestors with collapse", () => {
      render(
        renderTree({
          filter,
          filterMode: "collapse",
          defaultExpanded: ["archive"],
        }),
      );
      expect(items()).toEqual([
        "src",
        "components",
        "button",
        "dialog",
        "lib",
        "archive",
        "lazy",
        "readme",
      ]);
    });

    it.each(["expand", "collapse"] as const)(
      "lets the reader open and close branches in %s mode, for the search alone",
      (filterMode) => {
        const onExpandedChange = vi.fn();
        const { rerender } = render(
          renderTree({ filter, filterMode, onExpandedChange }),
        );
        fireEvent.click(toggleOf("components 2"));
        expect(items()).not.toContain("button");
        item("lib 1").focus();
        act(() => key(item("lib 1"), "ArrowRight"));
        expect(items()).toContain("utils");
        act(() => key(item("lib 1"), "ArrowLeft"));
        expect(items()).not.toContain("utils");
        act(() => key(item("lib 1"), "*"));
        expect(items()).toContain("utils");
        expect(items()).toContain("button");
        expect(onExpandedChange).not.toHaveBeenCalled();
        rerender(renderTree({ filterMode, onExpandedChange }));
        expect(items()).toEqual(["src", "archive", "lazy", "readme"]);
        expect(onExpandedChange).not.toHaveBeenCalled();
      },
    );

    it("does the same for a controlled tree", () => {
      const onExpandedChange = vi.fn();
      const { rerender } = render(
        renderTree({
          filter,
          filterMode: "expand",
          expanded: ["archive"],
          onExpandedChange,
        }),
      );
      fireEvent.click(toggleOf("archive"));
      expect(items()).not.toContain("old");
      fireEvent.click(toggleOf("lib 1"));
      expect(items()).toContain("utils");
      expect(onExpandedChange).not.toHaveBeenCalled();
      rerender(
        renderTree({
          expanded: ["archive"],
          onExpandedChange,
          filterMode: "expand",
        }),
      );
      expect(items()).toEqual(["src", "archive", "old", "lazy", "readme"]);
    });

    it("tells the app to load a branch the reader opens while searching", () => {
      const onExpandedChange = vi.fn();
      render(renderTree({ filter, filterMode: "collapse", onExpandedChange }));
      fireEvent.click(toggleOf("lazy"));
      expect(onExpandedChange).toHaveBeenCalledTimes(1);
      expect(onExpandedChange).toHaveBeenLastCalledWith(["lazy"]);
      expect(screen.getByRole("treeitem", { name: "Loading…" })).toBeTruthy();
    });

    it("starts each new filter function from the matches again", () => {
      const { rerender } = render(
        renderTree({ filter, filterMode: "collapse" }),
      );
      fireEvent.click(toggleOf("lib 1"));
      expect(items()).toContain("utils");
      rerender(
        renderTree({
          filter: (node) => node.name === "dialog",
          filterMode: "collapse",
        }),
      );
      expect(items()).not.toContain("utils");
      expect(items()).toContain("dialog");
    });

    it("puts the tab stop on the first match when the current place is no match", () => {
      render(renderTree({ filter, filterMode: "collapse", current: "readme" }));
      const stops = screen
        .getAllByRole("treeitem")
        .filter((el) => el.tabIndex === 0);
      expect(stops).toEqual([item("readme")]);
    });

    it("puts the tab stop on the first match with no current place", () => {
      render(renderTree({ filter, filterMode: "collapse" }));
      const stops = screen
        .getAllByRole("treeitem")
        .filter((el) => el.tabIndex === 0);
      expect(stops).toEqual([item("dialog")]);
    });

    it("tells the render function which rows match", () => {
      const seen: string[] = [];
      render(
        <Tree
          aria-label="Files"
          items={ITEMS}
          filter={filter}
          filterMode="expand"
        >
          {(node, row) => {
            if (row.match) seen.push(node.id);
            return (
              <TreeItem href={`#${node.id}`}>
                <TreeLabel>{node.name}</TreeLabel>
              </TreeItem>
            );
          }}
        </Tree>,
      );
      expect([...new Set(seen)]).toEqual(["dialog"]);
    });
  });

  it("renders on the server, opened to the current place", () => {
    const html = renderToString(renderTree({ current: "utils" }));
    for (const id of ["src", "lib", "utils"]) {
      expect(html).toContain(`href="#${id}"`);
    }
    expect(html).not.toContain(`href="#button"`);
    expect(html).toContain('aria-current="page"');
  });
});

// Twenty folders of 49 files each, all open, then a lone "zebra": 1001 rows.
const BIG: Node[] = [
  ...Array.from({ length: 20 }, (_, f) =>
    n(
      `f${f}`,
      Array.from({ length: 49 }, (_, i) => n(`f${f}.${i}`)),
      { name: `folder ${f}` },
    ),
  ),
  n("zebra"),
];
const BIG_OPEN = BIG.flatMap((node) => (node.children ? [node.id] : []));
/** The row index of `f<f>.<i>`. */
const at = (f: number, i: number) => f * 50 + 1 + i;

// Five roots, three branches under each, three under each of those, ten
// files under each of those: 103 rows a root.
const deepIds: string[] = [];
const deepNode = (id: string, depth: number): Node => {
  if (depth === 3) return n(id);
  deepIds.push(id);
  const count = depth === 2 ? 10 : 3;
  return n(
    id,
    Array.from({ length: count }, (_, i) => deepNode(`${id}.${i}`, depth + 1)),
  );
};
const DEEP = Array.from({ length: 5 }, (_, i) => deepNode(`d${i}`, 0));

describe("Tree, scrolled", () => {
  let layout: Layout;
  beforeEach(() => {
    layout = stubLayout();
  });
  afterEach(() => layout.restore());

  const scroller = () =>
    document.querySelector("[data-scroller]") as HTMLElement;
  const scrollTo = (top: number) => {
    act(() => {
      layout.state.scrollTop = top;
      fireEvent.scroll(scroller());
    });
  };
  const mounted = () =>
    [
      ...document.querySelectorAll<HTMLElement>(
        "[data-slot=tree-row]:not([data-pinned])",
      ),
    ].map((el) => Number(el.dataset.index));
  const gaps = () =>
    [...document.querySelectorAll<HTMLElement>("[data-slot=tree-gap]")].map(
      (el) => Number(/\*\s*(\d+)/.exec(el.style.height)?.[1]),
    );
  const rowItem = (index: number) =>
    document.querySelector(
      `[data-slot=tree-row][data-index="${index}"] [data-slot=tree-item]`,
    ) as HTMLElement;
  const range = (start: number, end: number) =>
    Array.from({ length: end - start }, (_, i) => start + i);

  it("draws the rows a scroll brings in, and leaves those that stay", () => {
    const drawn: string[] = [];
    render(
      <div data-scroller="" style={{ overflowY: "auto" }}>
        <Tree
          aria-label="Files"
          items={BIG}
          defaultExpanded={BIG_OPEN}
          selectable
          menu={() => null}
        >
          {(node) => {
            drawn.push(node.id);
            return (
              <TreeItem href={`#${node.id}`}>
                <TreeLabel>{node.name}</TreeLabel>
              </TreeItem>
            );
          }}
        </Tree>
      </div>,
    );
    scrollTo(200 * H);
    const before = new Set(mounted());
    drawn.length = 0;
    scrollTo(203 * H);
    const came = mounted().filter((index) => !before.has(index));
    expect(came).toHaveLength(3);
    expect(drawn).toHaveLength(3);
    // A part of a row's height away the window is the same, and nothing is drawn.
    drawn.length = 0;
    scrollTo(203 * H + 1);
    expect(drawn.length).toBeLessThanOrEqual(1);
  });

  function big(props: Props = {}, inScroller = true) {
    const tree = (
      <Tree
        aria-label="Files"
        items={BIG}
        defaultExpanded={BIG_OPEN}
        {...props}
      >
        {(node) => (
          <TreeItem href={`#${node.id}`}>
            <TreeLabel>{node.name}</TreeLabel>
          </TreeItem>
        )}
      </Tree>
    );
    return inScroller ? (
      <div data-scroller="" style={{ overflowY: "auto" }}>
        {tree}
      </div>
    ) : (
      tree
    );
  }

  // Firefox tells of a drag at rest only every few hundred milliseconds, and the scroll near an
  // edge carries a row past the pointer every other frame.
  describe("scrolling under a drag at rest (UI-698)", () => {
    let data: FakeDataTransfer;
    const row = (index: number) =>
      document.querySelector(
        `[data-slot=tree-row][data-index="${index}"]`,
      ) as HTMLElement;
    const under = (y: number) =>
      row(Math.floor((y + layout.state.scrollTop) / H));
    beforeEach(() => {
      vi.useFakeTimers();
      data = new FakeDataTransfer();
      Object.defineProperty(document, "elementFromPoint", {
        configurable: true,
        value: (_x: number, y: number) => under(y),
      });
    });
    afterEach(() => {
      fireDrag("dragEnd", screen.getByRole("tree"), data);
      Reflect.deleteProperty(document, "elementFromPoint");
      vi.useRealTimers();
    });
    /** Every row's drop marks, by its index. */
    const marks = () =>
      [...document.querySelectorAll<HTMLElement>("[data-slot=tree-row]")]
        .map((el) => [
          Number(el.dataset.index),
          el
            .getAttributeNames()
            .filter((name) => name.startsWith("data-drop-"))
            .join(" "),
        ])
        .filter(([, marked]) => marked);
    const frame = () => act(() => vi.advanceTimersByTime(16));
    /** The id of the item `el` draws: `f<f>` leads the fifty rows of its folder. */
    const idAt = (el: HTMLElement) => {
      const index = Number(el.dataset.index);
      const f = Math.floor(index / 50);
      return index % 50 === 0 ? `f${f}` : `f${f}.${(index % 50) - 1}`;
    };

    it("marks where a drop would go as each step brings the rows past, and drops there", () => {
      const onMove = vi.fn();
      render(big({ onMove }));
      fireDrag("dragStart", rowItem(3), data);
      const y = VIEWPORT - 4;
      fireDrag("dragOver", under(y), data, { clientY: y });
      const seen = new Set<string>();
      for (let i = 0; i < 24; i++) {
        frame();
        const shown = marks();
        expect(shown).not.toEqual([]);
        seen.add(JSON.stringify(shown));
        // A drag that moved there would say the same.
        fireDrag("dragOver", under(y), data, { clientY: y });
        expect(marks()).toEqual(shown);
      }
      expect(layout.state.scrollTop).toBeGreaterThan(20 * H);
      expect(seen.size).toBeGreaterThan(12);
      fireDrag("drop", under(y), data, { clientY: y });
      expect(onMove).toHaveBeenCalledOnce();
      expect(onMove.mock.calls[0]?.[1].over).toBe(idAt(under(y)));
    });

    // Chromium asks only `dragenter` as a drag comes onto another row, which every step here has
    // it do, and hands the drop to the row it last asked.
    it("takes a drag as it comes onto a row, and drops where the pointer is", () => {
      const onMove = vi.fn();
      const onDragEnter = vi.fn();
      render(big({ onMove, onDragEnter }));
      fireDrag("dragStart", rowItem(3), data);
      const y = VIEWPORT - 4;
      const last = under(y);
      expect(fireDrag("dragEnter", last, data, { clientY: y })).toBe(false);
      expect(onDragEnter).toHaveBeenCalledOnce();
      expect(data.dropEffect).toBe("move");
      for (let i = 0; i < 5; i++) frame();
      expect(under(y)).not.toBe(last);
      const shown = marks();
      const over = idAt(under(y));
      fireDrag("drop", last, data, { clientY: y });
      expect(onMove.mock.lastCall?.[1].over).toBe(over);
      expect(shown).toEqual([[expect.any(Number), expect.any(String)]]);
    });

    // Firefox asks nothing more once the pointer rests, and goes by the answer it had.
    it("takes a drag near an edge on its own row too, as other rows come under it", () => {
      const onMove = vi.fn();
      render(big({ onMove }));
      Object.defineProperty(scroller(), "scrollHeight", { value: 1001 * H });
      const y = VIEWPORT - 4;
      fireDrag("dragStart", rowItem(9), data);
      expect(fireDrag("dragOver", row(9), data, { clientY: y })).toBe(false);
      expect(marks()).toEqual([]);
      // Let go there, it moves nothing.
      fireDrag("drop", row(9), data, { clientY: y });
      expect(onMove).not.toHaveBeenCalled();
      // Away from the edge its own row takes none, nor where there is no more to scroll.
      fireDrag("dragEnd", rowItem(9), data);
      fireDrag("dragStart", rowItem(5), data);
      expect(fireDrag("dragOver", row(5), data, { clientY: 5 * H + 5 })).toBe(
        true,
      );
      expect(data.dropEffect).toBe("none");
      fireDrag("dragEnd", rowItem(5), data);
      fireDrag("dragStart", rowItem(1), data);
      expect(fireDrag("dragOver", row(1), data, { clientY: H + 5 })).toBe(true);
    });

    it("draws no row's contents again, whichever rows it marks", () => {
      const drawn: string[] = [];
      render(
        <div data-scroller="" style={{ overflowY: "auto" }}>
          <Tree
            aria-label="Files"
            items={BIG}
            defaultExpanded={BIG_OPEN}
            onMove={() => {}}
          >
            {(node) => {
              drawn.push(node.id);
              return (
                <TreeItem href={`#${node.id}`}>
                  <TreeLabel>{node.name}</TreeLabel>
                </TreeItem>
              );
            }}
          </Tree>
        </div>,
      );
      scrollTo(200 * H);
      fireDrag("dragStart", rowItem(203), data);
      drawn.length = 0;
      for (const y of [52, 58, 64, VIEWPORT - 4])
        fireDrag("dragOver", under(y), data, { clientY: y });
      expect(drawn).toEqual([]);
      const before = new Set(mounted());
      for (let i = 0; i < 5; i++) frame();
      expect(marks()).not.toEqual([]);
      const came = mounted().filter((index) => !before.has(index));
      expect(came.length).toBeGreaterThan(0);
      expect(drawn).toHaveLength(came.length);
    });
  });

  describe("virtualized", () => {
    it("mounts the rows on screen and the overscan, a gap standing for the rest", () => {
      render(big());
      expect(screen.getByRole("tree").hasAttribute("data-virtual")).toBe(true);
      expect(mounted()).toEqual(range(0, 20));
      expect(gaps()).toEqual([1001 - 20]);
    });

    it("follows the scroll", () => {
      render(big());
      scrollTo(5000);
      // The tab stop stays mounted, at the top.
      expect(mounted()).toEqual([0, ...range(490, 520)]);
      expect(gaps()).toEqual([489, 1001 - 520]);
    });

    it("keeps the current place mounted wherever it is, in its order", () => {
      render(big({ current: "f14.0", revealCurrent: false }));
      expect(mounted()).toEqual([...range(0, 20), at(14, 0)]);
      const rows = [
        ...document.querySelectorAll<HTMLElement>("[data-slot=tree-row]"),
      ];
      expect(rows.at(-1)?.dataset.index).toBe(String(at(14, 0)));
    });

    // Just past the length a tree splits at by itself: each row mounted is
    // about 1 ms of CPU here, and a busy machine makes several of that.
    it("mounts every row with virtualize off, of a tree that splits by itself", () => {
      const open = BIG_OPEN.slice(0, 4);
      const rows = BIG.length + open.length * 49;
      expect(rows).toBeGreaterThan(TREE_VIRTUALIZE_ABOVE);
      const { rerender } = render(big({ expanded: open }));
      expect(mounted()).toEqual(range(0, 20));
      expect(gaps()).toEqual([rows - 20]);
      rerender(big({ expanded: open, virtualize: false }));
      expect(mounted()).toEqual(range(0, rows));
      expect(gaps()).toEqual([]);
      expect(screen.getByRole("tree").hasAttribute("data-virtual")).toBe(false);
    });

    it("splits a small tree with virtualize on", () => {
      render(big({ virtualize: true, defaultExpanded: [] }));
      expect(mounted()).toEqual(range(0, 20));
      expect(gaps()).toEqual([1]);
      expect(screen.getByRole("tree").hasAttribute("data-virtual")).toBe(true);
    });

    it("renders the first rows and the current place on the server, with no pins", () => {
      const html = renderToString(
        big({ current: "f14.0", stickyBranches: true }),
      );
      const indexes = [...html.matchAll(/data-index="(\d+)"/g)].map((m) =>
        Number(m[1]),
      );
      expect(indexes).toEqual([...range(0, 40), at(14, 0)]);
      expect(html).not.toContain("tree-pins");
    });
  });

  describe("the keyboard", () => {
    it("goes to the last row with End, mounting it and scrolling to it", () => {
      render(big());
      rowItem(0).focus();
      key(rowItem(0), "End");
      expect(document.activeElement).toBe(item("zebra"));
      expect(layout.state.scrollTop).toBe(1000 * H + H - VIEWPORT);
    });

    it("scrolls a row on with ↓ as it passes the bottom", () => {
      render(big());
      rowItem(9).focus();
      key(rowItem(9), "ArrowDown");
      expect(document.activeElement).toBe(rowItem(10));
      expect(layout.state.scrollTop).toBe(H);
    });

    it("keeps the focused row mounted and focused when scrolled away", () => {
      render(big());
      rowItem(3).focus();
      const focused = document.activeElement;
      scrollTo(5000);
      expect(mounted()).toContain(3);
      expect(document.activeElement).toBe(focused);
    });

    it("jumps to an unmounted row by its textValue", () => {
      render(big({ textValue: (node) => node.name }));
      rowItem(0).focus();
      key(rowItem(0), "z");
      expect(document.activeElement).toBe(item("zebra"));
    });

    it("keeps a row it moves to clear of the pins", () => {
      render(
        <div data-scroller="" style={{ overflowY: "auto" }}>
          <Tree
            aria-label="Deep"
            items={DEEP}
            defaultExpanded={deepIds}
            stickyBranches
          >
            {(node) => (
              <TreeItem href={`#${node.id}`}>
                <TreeLabel>{node.name}</TreeLabel>
              </TreeItem>
            )}
          </Tree>
        </div>,
      );
      scrollTo(25);
      rowItem(6).focus();
      key(rowItem(6), "ArrowUp");
      expect(document.activeElement).toBe(rowItem(5));
      // Row 5 has three ancestors pinned above it.
      expect(layout.state.scrollTop).toBe(5 * H - 3 * H);
    });
  });

  describe("the current place", () => {
    it("scrolls into sight on mount, and stays put when in sight", () => {
      const { unmount } = render(big({ current: "f10.0" }));
      expect(layout.state.scrollTop).toBe(at(10, 0) * H + H - VIEWPORT);
      unmount();
      layout.state.scrollTop = 0;
      render(big({ current: "f0.3" }));
      expect(layout.state.scrollTop).toBe(0);
    });

    it("scrolls to a new current place, unless revealCurrent is off", () => {
      const { rerender } = render(big({ current: "f0.0" }));
      rerender(big({ current: "f2.0" }));
      expect(layout.state.scrollTop).toBe(at(2, 0) * H + H - VIEWPORT);
      rerender(big({ current: "f5.0", revealCurrent: false }));
      expect(layout.state.scrollTop).toBe(at(2, 0) * H + H - VIEWPORT);
    });

    it("never scrolls the page itself, which scrollToItem does", () => {
      const handle = React.createRef<TreeHandle>();
      const { rerender } = render(big({ current: "f0.0", handle }, false));
      rerender(big({ current: "f12.0", handle }, false));
      expect(layout.scrollBy).not.toHaveBeenCalled();
      act(() => handle.current?.scrollToItem("f12.0"));
      expect(layout.scrollBy).toHaveBeenCalledTimes(1);
    });
  });

  describe("scrollToItem", () => {
    it("opens the way to the row, then scrolls to it", () => {
      const handle = React.createRef<TreeHandle>();
      const onExpandedChange = vi.fn();
      const { rerender } = render(
        big({ expanded: [], onExpandedChange, handle }),
      );
      act(() => handle.current?.scrollToItem("f5.20"));
      expect(onExpandedChange).toHaveBeenLastCalledWith(["f5"]);
      expect(layout.state.scrollTop).toBe(0);
      rerender(big({ expanded: ["f5"], onExpandedChange, handle }));
      // f5 is the sixth root; f5.20 the 21st row below it.
      expect(layout.state.scrollTop).toBe((5 + 1 + 20) * H + H - VIEWPORT);
    });

    it("puts the row at the top or the middle", () => {
      const handle = React.createRef<TreeHandle>();
      render(big({ handle }));
      act(() => handle.current?.scrollToItem("f3.0", "start"));
      expect(layout.state.scrollTop).toBe(at(3, 0) * H);
      act(() => handle.current?.scrollToItem("f6.0", "center"));
      expect(layout.state.scrollTop).toBe(at(6, 0) * H - (VIEWPORT - H) / 2);
    });

    it("does nothing for an unknown id, and never moves the focus", () => {
      const handle = React.createRef<TreeHandle>();
      render(big({ handle }));
      rowItem(2).focus();
      act(() => handle.current?.scrollToItem("nowhere"));
      expect(layout.state.scrollTop).toBe(0);
      act(() => handle.current?.scrollToItem("f8.8"));
      expect(layout.state.scrollTop).toBeGreaterThan(0);
      expect(document.activeElement).toBe(rowItem(2));
    });
  });

  describe("sticky branches", () => {
    function deep(
      props: Partial<React.ComponentProps<typeof Tree<Node>>> = {},
    ) {
      return (
        <div data-scroller="" style={{ overflowY: "auto" }}>
          <Tree
            aria-label="Deep"
            items={DEEP}
            defaultExpanded={deepIds}
            stickyBranches
            {...props}
          >
            {(node, row) => (
              <TreeItem
                href={`#${node.id}`}
                data-pinned-state={row.pinned ? "" : undefined}
              >
                <TreeLabel>{node.name}</TreeLabel>
              </TreeItem>
            )}
          </Tree>
        </div>
      );
    }
    const pins = () =>
      [...document.querySelectorAll<HTMLElement>("[data-slot=tree-pin]")].map(
        (el) => ({
          name: el.querySelector("[data-slot=tree-label]")?.textContent,
          top: Number.parseFloat(el.style.top),
        }),
      );
    const pinToggle = (name: string) =>
      [...document.querySelectorAll("[data-slot=tree-pin]")]
        .find((el) => el.textContent === name)
        ?.querySelector("[data-slot=tree-toggle]") as HTMLElement;

    it("leaves a sweep to cross the rows under the pins rather than the copies", () => {
      render(deep({ selectable: true }));
      scrollTo(25);
      const copies = document.querySelectorAll(
        "[data-slot=tree-row][data-pinned]",
      );
      expect(copies.length).toBeGreaterThan(0);
      for (const copy of copies)
        expect(copy.hasAttribute("data-sweep-key")).toBe(false);
      const real = document.querySelector(
        "[data-slot=tree-row]:not([data-pinned])",
      );
      expect(real?.getAttribute("data-sweep-key")).toBe("d0");
    });

    it("pins each open branch above the rows on screen, out of the tree's semantics", () => {
      render(deep());
      scrollTo(25);
      expect(pins()).toEqual([
        { name: "d0", top: 0 },
        { name: "d0.0", top: 10 },
        { name: "d0.0.0", top: 20 },
      ]);
      const layer = document.querySelector("[data-slot=tree-pins]");
      expect(layer?.getAttribute("aria-hidden")).toBe("true");
      const copies = layer?.querySelectorAll<HTMLElement>(
        "[data-slot=tree-item]",
      );
      expect(copies).toHaveLength(3);
      for (const copy of copies ?? []) {
        expect(copy.hasAttribute("role")).toBe(false);
        expect(copy.tabIndex).toBe(-1);
        expect(copy.hasAttribute("data-pinned-state")).toBe(true);
      }
      expect(screen.getAllByRole("treeitem")).toHaveLength(mounted().length);
    });

    it("lets the next branch push the deepest pin up", () => {
      render(deep());
      scrollTo(105);
      expect(pins().at(-1)).toEqual({ name: "d0.0.0", top: 15 });
    });

    it("closes from a pin's toggle, leaving the branch's row where the pin was", () => {
      const onExpandedChange = vi.fn();
      render(deep({ onExpandedChange }));
      // d1 is row 103, d1.0 104, d1.0.0 105.
      scrollTo(1065);
      expect(pins().at(-1)).toEqual({ name: "d1.0.0", top: 20 });
      fireEvent.click(pinToggle("d1.0.0"));
      const last = onExpandedChange.mock.lastCall?.[0] as string[];
      expect(last).not.toContain("d1.0.0");
      expect(last).toContain("d1.0");
      expect(layout.state.scrollTop).toBe(105 * H - 20);
    });

    it("clicks through a pin's link as through the row's own", () => {
      const onClick = vi.fn((event: React.MouseEvent) =>
        event.preventDefault(),
      );
      render(
        <div data-scroller="" style={{ overflowY: "auto" }}>
          <Tree
            aria-label="Deep"
            items={DEEP}
            defaultExpanded={deepIds}
            stickyBranches
          >
            {(node) => (
              <TreeItem href={`#${node.id}`} onClick={onClick}>
                <TreeLabel>{node.name}</TreeLabel>
              </TreeItem>
            )}
          </Tree>
        </div>,
      );
      scrollTo(25);
      const copy = document.querySelector(
        "[data-slot=tree-pin] [data-slot=tree-item]",
      ) as HTMLElement;
      expect(copy.getAttribute("href")).toBe("#d0");
      fireEvent.click(copy);
      expect(onClick).toHaveBeenCalledTimes(1);
      // A place's click opens and never closes, so the branch stays.
      expect(pins()[0]).toEqual({ name: "d0", top: 0 });
    });

    describe("the focus under a pin", () => {
      const copyOf = (name: string) =>
        [...document.querySelectorAll("[data-slot=tree-pin]")]
          .find((el) => el.textContent === name)
          ?.querySelector("[data-slot=tree-row]");
      const marked = () =>
        [...document.querySelectorAll("[data-focus-visible]")].map(
          (el) => el.textContent,
        );

      it("shows on the copy covering the branch the keyboard goes to", () => {
        render(deep());
        // d0.0.1, row 13 at level 3, stands in the third pin's slot.
        scrollTo(11 * H);
        act(() => rowItem(14).focus());
        key(rowItem(14), "ArrowLeft");
        expect(document.activeElement).toBe(rowItem(13));
        expect(layout.state.scrollTop).toBe(11 * H);
        expect(pins().at(-1)).toEqual({ name: "d0.0.1", top: 20 });
        expect(copyOf("d0.0.1")?.hasAttribute("data-focus-visible")).toBe(true);
        expect(marked()).toEqual(["d0.0.1"]);
        act(() => rowItem(13).blur());
        expect(marked()).toEqual([]);
      });

      it("shows on the copy of a branch the keyboard opens in its slot", () => {
        render(
          deep({ defaultExpanded: deepIds.filter((id) => id !== "d0.0.1") }),
        );
        scrollTo(11 * H);
        act(() => rowItem(13).focus());
        expect(pins().map((pin) => pin.name)).toEqual(["d0", "d0.0"]);
        key(rowItem(13), "ArrowRight");
        expect(pins().at(-1)).toEqual({ name: "d0.0.1", top: 20 });
        expect(marked()).toEqual(["d0.0.1"]);
      });

      it("waits for a key after a press, as the row's own ring does", () => {
        const matches = Element.prototype.matches;
        vi.spyOn(Element.prototype, "matches").mockImplementation(function (
          this: Element,
          selector: string,
        ) {
          return selector === ":focus-visible"
            ? false
            : matches.call(this, selector);
        });
        render(deep());
        scrollTo(11 * H);
        act(() => rowItem(13).focus());
        expect(marked()).toEqual([]);
        key(rowItem(13), "Shift");
        expect(marked()).toEqual(["d0.0.1"]);
      });

      it("leaves a copy whose row has no focus unmarked", () => {
        render(deep());
        scrollTo(11 * H);
        act(() => rowItem(14).focus());
        expect(pins()).toHaveLength(3);
        expect(marked()).toEqual([]);
      });
    });

    it("pins nothing without stickyBranches", () => {
      render(deep({ stickyBranches: false }));
      scrollTo(25);
      expect(document.querySelector("[data-slot=tree-pins]")).toBeNull();
    });
  });
});

/** The tree with `id` named `name`, under its old id or `next`. */
function renamed(
  nodes: readonly Node[],
  id: string,
  name: string,
  next = id,
): Node[] {
  return nodes.map((node) =>
    node.id === id
      ? { ...node, id: next, name }
      : node.children
        ? { ...node, children: renamed(node.children, id, name, next) }
        : node,
  );
}

const rowOf = (name: string) =>
  item(name).closest("[data-slot=tree-row]") as HTMLElement;
const field = () =>
  document.querySelector("[data-slot=tree-rename]") as HTMLInputElement | null;

describe("Tree, renamed", () => {
  it("opens a field on F2 holding the name, all of it selected, focused", () => {
    render(renderTree({ onRename: vi.fn() }));
    key(item("readme"), "F2");
    const input = field() as HTMLInputElement;
    expect(input.value).toBe("readme");
    expect(document.activeElement).toBe(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 6]);
    expect(input.getAttribute("aria-label")).toBe("Rename readme");
    expect(rowOf("readme").hasAttribute("data-renaming")).toBe(true);
    expect(item("readme").tabIndex).toBe(-1);
  });

  // A row 200 wide, its name 60 of it after a 40 indent, its count 20 before the end.
  it.each([
    ["ltr", 40],
    ["rtl", 100],
  ] as const)(
    "lays the field from the name's start to its count, %s (UI-709)",
    (direction, x) => {
      const boxes: Record<string, DOMRect> = {
        "tree-row": new DOMRect(0, 0, 200, 30),
        "tree-item": new DOMRect(0, 0, 200, 30),
        "tree-label": new DOMRect(x, 0, 60, 30),
        "tree-count": new DOMRect(direction === "ltr" ? 170 : 20, 0, 10, 30),
      };
      vi.spyOn(
        HTMLElement.prototype,
        "getBoundingClientRect",
      ).mockImplementation(function (this: HTMLElement) {
        return boxes[this.dataset.slot ?? ""] ?? new DOMRect();
      });
      render(renderTree({ onRename: vi.fn() }));
      screen.getByRole("tree").style.direction = direction;
      key(item("src 2"), "F2");
      const { style: place } = rowOf("src 2").querySelector(
        "[data-slot=tree-rename-box]",
      ) as HTMLElement;
      expect(place.getPropertyValue("inset-inline-start")).toBe("35px");
      expect(place.getPropertyValue("inset-inline-end")).toBe("34px");
    },
  );

  it("starts from renameValue and selects what renameSelection says", () => {
    render(
      renderTree({
        onRename: vi.fn(),
        renameValue: (node) => `${node.name}.md`,
        renameSelection: () => [0, 6],
      }),
    );
    key(item("readme"), "F2");
    const input = field() as HTMLInputElement;
    expect(input.value).toBe("readme.md");
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 6]);
  });

  it("commits the trimmed name on Enter and gives the focus back to the row", () => {
    const onRename = vi.fn();
    render(renderTree({ onRename }));
    key(item("readme"), "F2");
    fireEvent.change(field() as HTMLInputElement, {
      target: { value: "  notes " },
    });
    key(field() as HTMLInputElement, "Enter");
    expect(onRename).toHaveBeenCalledWith(
      expect.objectContaining({ id: "readme" }),
      "notes",
    );
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(item("readme"));
  });

  it.each([
    ["Enter", "readme"],
    ["Escape", "readme"],
    ["Enter", "notes"],
  ])(
    "gives the focus back on %s to the row that had it, named %s",
    (end, name) => {
      render(renderTree({ onRename: vi.fn() }));
      act(() => item("readme").focus());
      key(item("readme"), "F2");
      fireEvent.change(field() as HTMLInputElement, {
        target: { value: name },
      });
      key(field() as HTMLInputElement, end);
      expect(field()).toBeNull();
      expect(document.activeElement).toBe(item("readme"));
    },
  );

  it("gives the focus to a row whose new id comes later, unless the reader has moved on", () => {
    for (const moved of [false, true]) {
      const tree = (items: Node[]) => (
        <>
          {renderTree({ items, onRename: () => "notes" })}
          <input aria-label="Elsewhere" />
        </>
      );
      const { rerender, unmount } = render(tree(ITEMS));
      act(() => item("readme").focus());
      key(item("readme"), "F2");
      fireEvent.change(field() as HTMLInputElement, {
        target: { value: "notes" },
      });
      key(field() as HTMLInputElement, "Enter");
      const elsewhere = screen.getByRole("textbox", { name: "Elsewhere" });
      if (moved) act(() => elsewhere.focus());
      rerender(tree([...ITEMS.slice(0, -1), n("notes")]));
      expect(document.activeElement).toBe(moved ? elsewhere : item("notes"));
      unmount();
    }
  });

  it("puts the name back on Escape, which goes no further", () => {
    const onRename = vi.fn();
    const outside = vi.fn();
    render(renderTree({ onRename }));
    key(item("readme"), "F2");
    fireEvent.change(field() as HTMLInputElement, { target: { value: "x" } });
    document.addEventListener("keydown", outside);
    key(field() as HTMLInputElement, "Escape");
    document.removeEventListener("keydown", outside);
    expect(onRename).not.toHaveBeenCalled();
    expect(outside).not.toHaveBeenCalled();
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(item("readme"));
  });

  it("commits on blur, but not while the window is away", () => {
    const onRename = vi.fn();
    render(renderTree({ onRename }));
    key(item("readme"), "F2");
    fireEvent.change(field() as HTMLInputElement, { target: { value: "x" } });
    const away = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    fireEvent.blur(field() as HTMLInputElement);
    expect(field()).not.toBeNull();
    away.mockReturnValue(true);
    fireEvent.blur(field() as HTMLInputElement);
    away.mockRestore();
    expect(onRename).toHaveBeenCalledWith(expect.anything(), "x");
    expect(field()).toBeNull();
  });

  it("says why a name is refused, keeps it on Enter, and puts the old one back on blur", () => {
    const onRename = vi.fn();
    render(
      renderTree({
        onRename,
        validateName: (_, name) => (name === "src" ? "Taken" : undefined),
      }),
    );
    key(item("readme"), "F2");
    const input = field() as HTMLInputElement;
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    fireEvent.change(input, { target: { value: "src" } });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const message = document.getElementById(
      input.getAttribute("aria-describedby") as string,
    );
    expect(message?.textContent).toBe("Taken");
    key(input, "Enter");
    expect(field()).not.toBeNull();
    fireEvent.blur(input);
    expect(onRename).not.toHaveBeenCalled();
    expect(field()).toBeNull();
  });

  it("puts an empty or unchanged name back without a word", () => {
    const onRename = vi.fn();
    const validateName = vi.fn(() => "never");
    render(renderTree({ onRename, validateName }));
    for (const value of ["   ", "readme"]) {
      key(item("readme"), "F2");
      fireEvent.change(field() as HTMLInputElement, { target: { value } });
      expect(field()?.hasAttribute("aria-invalid")).toBe(false);
      key(field() as HTMLInputElement, "Enter");
      expect(field()).toBeNull();
    }
    expect(onRename).not.toHaveBeenCalled();
    expect(validateName).not.toHaveBeenCalled();
  });

  it("does nothing on F2 without onRename, or where canRename says no", () => {
    const { rerender } = render(renderTree());
    key(item("readme"), "F2");
    expect(field()).toBeNull();
    rerender(
      renderTree({
        onRename: vi.fn(),
        canRename: (node) => node.id !== "readme",
      }),
    );
    key(item("readme"), "F2");
    expect(field()).toBeNull();
    key(item("lazy"), "F2");
    expect(field()).not.toBeNull();
  });

  it("puts the name back when the row leaves the screen", () => {
    const onRename = vi.fn();
    const { rerender } = render(renderTree({ onRename }));
    key(item("readme"), "F2");
    rerender(renderTree({ onRename, filter: (node) => node.id === "lazy" }));
    expect(field()).toBeNull();
    rerender(renderTree({ onRename }));
    expect(field()).toBeNull();
    expect(onRename).not.toHaveBeenCalled();
  });

  it("moves the focus to the row's new id", () => {
    function Renaming() {
      const [items, setItems] = React.useState(ITEMS);
      return renderTree({
        items,
        onRename: (node, name) => {
          setItems((list) => renamed(list, node.id, name, name));
          return name;
        },
      });
    }
    render(<Renaming />);
    key(item("readme"), "F2");
    fireEvent.change(field() as HTMLInputElement, {
      target: { value: "notes" },
    });
    key(field() as HTMLInputElement, "Enter");
    expect(document.activeElement).toBe(item("notes"));
    expect(item("notes").getAttribute("href")).toBe("#notes");
    expect(item("notes").tabIndex).toBe(0);
  });

  it("opens the way on handle.rename, then the field", () => {
    const handle = React.createRef<TreeHandle>();
    render(renderTree({ onRename: vi.fn(), handle }));
    act(() => handle.current?.rename("utils"));
    expect(field()?.value).toBe("utils");
    expect(document.activeElement).toBe(field());
    act(() => handle.current?.rename("nowhere"));
    expect(field()?.value).toBe("utils");
  });
});

const MENU = (node: Node, actions: TreeMenuActions<Node>) => (
  <>
    {actions.rename && (
      <DropdownMenuItem onSelect={actions.rename}>
        Rename {node.name}
      </DropdownMenuItem>
    )}
    {actions.cut && (
      <DropdownMenuItem onSelect={actions.cut}>Cut</DropdownMenuItem>
    )}
    {actions.paste && (
      <DropdownMenuItem onSelect={actions.paste}>Paste</DropdownMenuItem>
    )}
    <DropdownMenuItem>Delete</DropdownMenuItem>
  </>
);

const menuButton = (name: string) =>
  rowOf(name).querySelector("[data-slot=tree-row-menu]") as HTMLElement | null;

describe("Tree, a row's menu", () => {
  it("draws ⋯ only with menu, and marks the items as opening one", () => {
    const { rerender } = render(renderTree());
    expect(menuButton("readme")).toBeNull();
    expect(item("readme").hasAttribute("aria-haspopup")).toBe(false);
    rerender(renderTree({ menu: MENU }));
    expect(menuButton("readme")?.getAttribute("aria-label")).toBe(
      "Actions for readme",
    );
    expect(menuButton("readme")?.tabIndex).toBe(-1);
    expect(item("readme").getAttribute("aria-haspopup")).toBe("menu");
  });

  it("opens from ⋯, asking for the items of that row alone", () => {
    const menu = vi.fn(MENU);
    render(renderTree({ menu }));
    expect(menu).not.toHaveBeenCalled();
    fireEvent.pointerDown(menuButton("readme") as HTMLElement, {
      button: 0,
      pointerType: "mouse",
    });
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(new Set(menu.mock.calls.map(([node]) => node.id))).toEqual(
      new Set(["readme"]),
    );
  });

  it("opens on Shift+F10 and on the keyboard's contextmenu, never on a right click", () => {
    render(renderTree({ menu: MENU }));
    fireEvent.keyDown(item("readme"), { key: "F10", shiftKey: true });
    expect(screen.getByRole("menu")).toBeTruthy();
    key(screen.getByRole("menu"), "Escape");
    expect(screen.queryByRole("menu")).toBeNull();
    // A right click keeps the browser's menu: the link's.
    expect(fireEvent.contextMenu(item("lazy"), { button: 2 })).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(fireEvent.contextMenu(item("lazy"), { button: 0 })).toBe(false);
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("gives the focus back to the row on closing", async () => {
    render(renderTree({ menu: MENU }));
    item("readme").focus();
    key(item("readme"), "ContextMenu");
    expect(screen.getByRole("menu")).toBeTruthy();
    key(screen.getByRole("menu"), "Escape");
    await waitFor(() => expect(document.activeElement).toBe(item("readme")));
  });

  it("opens the rename field from the menu's rename", async () => {
    render(renderTree({ menu: MENU, onRename: vi.fn() }));
    key(item("readme"), "ContextMenu");
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename readme" }));
    await waitFor(() => expect(document.activeElement).toBe(field()));
    expect(field()?.value).toBe("readme");
  });

  it("offers an action only where the tree can take it", () => {
    const seen: TreeMenuActions<Node>[] = [];
    const menu = (node: Node, actions: TreeMenuActions<Node>) => {
      seen.push(actions);
      return MENU(node, actions);
    };
    const { rerender } = render(renderTree({ menu }));
    key(item("readme"), "ContextMenu");
    expect(seen.at(-1)).toEqual({
      items: [expect.objectContaining({ id: "readme" })],
      select: undefined,
      deselect: undefined,
      clearSelection: undefined,
      rename: undefined,
      cut: undefined,
      paste: undefined,
    });
    key(screen.getByRole("menu"), "Escape");
    rerender(renderTree({ menu, onRename: vi.fn(), onMove: vi.fn() }));
    key(item("readme"), "ContextMenu");
    expect(seen.at(-1)?.rename).toBeTypeOf("function");
    expect(seen.at(-1)?.cut).toBeTypeOf("function");
    // Nothing is cut yet.
    expect(seen.at(-1)?.paste).toBeUndefined();
  });
});

describe("Tree, cut and pasted", () => {
  it("marks the row on Ctrl+X and on ⌘+X, one row at a time", () => {
    render(renderTree({ onMove: vi.fn() }));
    fireEvent.keyDown(item("readme"), { key: "x", ctrlKey: true });
    expect(rowOf("readme").hasAttribute("data-cut")).toBe(true);
    fireEvent.keyDown(item("lazy"), { key: "x", metaKey: true });
    expect(rowOf("readme").hasAttribute("data-cut")).toBe(false);
    expect(rowOf("lazy").hasAttribute("data-cut")).toBe(true);
  });

  it("moves the cut row into a branch it is pasted on, last", () => {
    const onMove = vi.fn();
    render(renderTree({ onMove, defaultExpanded: ["src"] }));
    fireEvent.keyDown(item("readme"), { key: "x", ctrlKey: true });
    fireEvent.keyDown(item("lib 1"), { key: "v", ctrlKey: true });
    expect(onMove).toHaveBeenCalledWith(
      [expect.objectContaining({ id: "readme" })],
      { parentId: "lib", index: 1, over: "lib", position: "into" },
    );
    expect(rowOf("readme").hasAttribute("data-cut")).toBe(false);
  });

  it("moves the cut row after a leaf it is pasted on", () => {
    const onMove = vi.fn();
    render(renderTree({ onMove, defaultExpanded: ["src", "components"] }));
    fireEvent.keyDown(item("readme"), { key: "x", metaKey: true });
    fireEvent.keyDown(item("button"), { key: "v", metaKey: true });
    expect(onMove).toHaveBeenCalledWith(expect.anything(), {
      parentId: "components",
      index: 1,
      over: "button",
      position: "after",
    });
  });

  it("keeps the cut when canDrop takes no place there, and drops it on Escape", () => {
    const onMove = vi.fn();
    render(renderTree({ onMove, canDrop: () => false }));
    fireEvent.keyDown(item("readme"), { key: "x", ctrlKey: true });
    fireEvent.keyDown(item("lazy"), { key: "v", ctrlKey: true });
    expect(onMove).not.toHaveBeenCalled();
    expect(rowOf("readme").hasAttribute("data-cut")).toBe(true);
    key(item("lazy"), "Escape");
    expect(rowOf("readme").hasAttribute("data-cut")).toBe(false);
  });

  it("leaves Ctrl+X to the browser where canDrag says no, and Ctrl+V with nothing cut", () => {
    render(renderTree({ onMove: vi.fn(), canDrag: () => false }));
    expect(fireEvent.keyDown(item("readme"), { key: "x", ctrlKey: true })).toBe(
      true,
    );
    expect(fireEvent.keyDown(item("readme"), { key: "v", ctrlKey: true })).toBe(
      true,
    );
  });
});

describe("Tree, dragged", () => {
  let layout: Layout;
  let data: FakeDataTransfer;
  beforeEach(() => {
    layout = stubLayout();
    data = new FakeDataTransfer();
  });
  afterEach(() => {
    const tree = document.querySelector("[data-slot=tree]");
    if (tree) fireDrag("dragEnd", tree, data);
    layout.restore();
  });

  // All open: src 0, components 1, button 2, dialog 3, lib 4, utils 5,
  // archive 6, old 7, lazy 8, loading 9, readme 10.
  const OPEN = ["src", "components", "lib", "archive", "lazy"];
  const rowAt = (index: number) =>
    document.querySelector(
      `[data-slot=tree-row][data-index="${index}"]`,
    ) as HTMLElement;
  /** A point `part` of the way down row `index`. */
  const y = (index: number, part: number) => index * H + part * H;
  const marked = (mark: string) =>
    [...document.querySelectorAll(`[data-slot=tree-row][${mark}]`)].map((el) =>
      Number(el.getAttribute("data-index")),
    );

  it("carries the row's link, and the tree's own mark", () => {
    render(renderTree({ onMove: vi.fn(), expanded: OPEN }));
    fireDrag("dragStart", item("readme"), data);
    expect(data.getData("text/uri-list")).toMatch(/#readme$/);
    expect(data.getData("text/plain")).toMatch(/#readme$/);
    expect(data.types).toContain("application/x-orz-tree");
    expect(data.effectAllowed).toBe("all");
    expect(data.image?.textContent).toBe("readme");
    expect(data.image?.hasAttribute("dir")).toBe(false);
    expect(rowOf("readme").hasAttribute("data-dragging")).toBe(true);
  });

  it("draws the dragged row from the right where the tree alone is read so (UI-709)", () => {
    render(renderTree({ onMove: vi.fn(), expanded: OPEN }));
    screen.getByRole("tree").style.direction = "rtl";
    fireDrag("dragStart", item("readme"), data);
    expect(data.image?.getAttribute("dir")).toBe("rtl");
  });

  it("makes a grouping node draggable, and nothing without onMove", () => {
    const { rerender } = render(renderTree({ expanded: OPEN }));
    expect(item("archive").hasAttribute("draggable")).toBe(false);
    fireDrag("dragStart", item("readme"), data);
    expect(data.types).toEqual([]);
    rerender(renderTree({ onMove: vi.fn(), expanded: OPEN }));
    expect(item("archive").getAttribute("draggable")).toBe("true");
    // A link drags as it is.
    expect(item("readme").hasAttribute("draggable")).toBe(false);
  });

  it("drops before, into or after a branch by the pointer's height", () => {
    render(renderTree({ onMove: vi.fn(), expanded: OPEN }));
    fireDrag("dragStart", item("readme"), data);
    expect(fireDrag("dragOver", rowAt(6), data, { clientY: y(6, 0.1) })).toBe(
      false,
    );
    expect(data.dropEffect).toBe("move");
    expect(marked("data-drop-before")).toEqual([6]);
    fireDrag("dragOver", rowAt(6), data, { clientY: y(6, 0.5) });
    expect(marked("data-drop-before")).toEqual([]);
    expect(marked("data-drop-target")).toEqual([6]);
    expect(marked("data-drop-inside")).toEqual([7]);
    // archive is open: below it is first among its children.
    fireDrag("dragOver", rowAt(6), data, { clientY: y(6, 0.9) });
    expect(marked("data-drop-target")).toEqual([6]);
    expect(marked("data-drop-before")).toEqual([7]);
  });

  it("drops before or after a leaf by its half", () => {
    render(renderTree({ onMove: vi.fn(), expanded: OPEN }));
    fireDrag("dragStart", item("readme"), data);
    fireDrag("dragOver", rowAt(2), data, { clientY: y(2, 0.4) });
    expect(marked("data-drop-before")).toEqual([2]);
    fireDrag("dragOver", rowAt(2), data, { clientY: y(2, 0.6) });
    expect(marked("data-drop-after")).toEqual([2]);
  });

  // A line straddles the edge between two rows; one hanging past the tree's first or last row
  // made the scroller of a tree that fits scroll by its half.
  it("draws a line only while a drop has one, and inside the row at the tree's top and bottom", () => {
    render(renderTree({ onMove: vi.fn(), expanded: OPEN }));
    /** A row's line, on its upper edge or its lower one: whether it has any, and how far off it lies. */
    const line = (index: number, edge: "top" | "bottom") => ({
      drawn:
        partCascaded(rowAt(index), "content", { pseudo: "::before" }) !==
        undefined,
      edge: partCascaded(rowAt(index), edge, { pseudo: "::before" }),
    });
    for (const index of [0, 10])
      expect(line(index, "top").drawn, `${index}`).toBe(false);
    fireDrag("dragStart", item("utils"), data);
    fireDrag("dragOver", rowAt(10), data, { clientY: y(10, 0.9) });
    expect(marked("data-drop-after")).toEqual([10]);
    expect(marked("data-drop-edge")).toEqual([10]);
    expect(line(10, "bottom")).toEqual({ drawn: true, edge: "0" });
    expect(line(10, "top").edge).toBeUndefined();
    fireDrag("dragOver", rowAt(0), data, { clientY: y(0, 0.1) });
    expect(marked("data-drop-before")).toEqual([0]);
    expect(marked("data-drop-edge")).toEqual([0]);
    expect(line(0, "top")).toEqual({ drawn: true, edge: "0" });
    expect(line(10, "bottom").drawn).toBe(false);
    fireDrag("dragOver", rowAt(2), data, { clientY: y(2, 0.6) });
    expect(marked("data-drop-after")).toEqual([2]);
    expect(marked("data-drop-edge")).toEqual([]);
    // Between two rows the line straddles their edge.
    expect(line(2, "bottom")).toEqual({
      drawn: true,
      edge: "-.25rem",
    });
  });

  it("falls back to into when canDrop takes nothing else", () => {
    const onMove = vi.fn();
    render(
      renderTree({
        onMove,
        canDrop: (_, t: TreeMoveTarget) => t.position === "into",
        expanded: OPEN,
      }),
    );
    fireDrag("dragStart", item("readme"), data);
    fireDrag("dragOver", rowAt(2), data, { clientY: y(2, 0.1) });
    expect(marked("data-drop-target")).toEqual([1]);
    expect(marked("data-drop-inside")).toEqual([2, 3]);
    fireDrag("drop", rowAt(2), data, { clientY: y(2, 0.1) });
    expect(onMove).toHaveBeenCalledWith(
      [expect.objectContaining({ id: "readme" })],
      { parentId: "components", index: 1, over: "button", position: "into" },
    );
    expect(marked("data-drop-target")).toEqual([]);
  });

  it("takes no drop into the dragged row itself", () => {
    render(renderTree({ onMove: vi.fn(), expanded: OPEN }));
    fireDrag("dragStart", item("src 2"), data);
    expect(fireDrag("dragOver", rowAt(1), data, { clientY: y(1, 0.5) })).toBe(
      true,
    );
    expect(data.dropEffect).toBe("none");
    expect(marked("data-drop-target")).toEqual([]);
  });

  it("opens a closed branch the drag rests on", () => {
    vi.useFakeTimers();
    const onExpandedChange = vi.fn();
    render(
      renderTree({ onMove: vi.fn(), expanded: ["src"], onExpandedChange }),
    );
    fireDrag("dragStart", item("readme"), data);
    // src 0, components 1, lib 2, archive 3.
    fireDrag("dragOver", rowAt(1), data, { clientY: y(1, 0.5) });
    act(() => vi.advanceTimersByTime(699));
    expect(onExpandedChange).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onExpandedChange).toHaveBeenCalledWith(["src", "components"]);
    vi.useRealTimers();
  });

  it("leaves another drag alone", () => {
    render(renderTree({ onMove: vi.fn(), expanded: OPEN }));
    const foreign = new FakeDataTransfer();
    foreign.setData("text/plain", "hello");
    expect(
      fireDrag("dragOver", rowAt(6), foreign, { clientY: y(6, 0.5) }),
    ).toBe(true);
    expect(marked("data-drop-target")).toEqual([]);
  });

  it("scrolls near the scroller's edge", () => {
    vi.useFakeTimers();
    render(
      <div data-scroller="" style={{ overflowY: "auto" }}>
        {renderTree({ onMove: vi.fn(), expanded: OPEN })}
      </div>,
    );
    fireDrag("dragStart", item("readme"), data);
    fireDrag("dragOver", rowAt(9), data, { clientY: VIEWPORT - 4 });
    act(() => vi.advanceTimersByTime(20));
    expect(layout.state.scrollTop).toBe(Math.ceil((36 / 40) * 18));
    fireDrag("dragEnd", item("readme"), data);
    const top = layout.state.scrollTop;
    act(() => vi.advanceTimersByTime(100));
    expect(layout.state.scrollTop).toBe(top);
    vi.useRealTimers();
  });
});

describe("Tree, selected", () => {
  let layout: Layout;
  let data: FakeDataTransfer;
  beforeEach(() => {
    layout = stubLayout();
    stubIcons();
    data = new FakeDataTransfer();
  });
  afterEach(() => {
    const tree = document.querySelector("[data-slot=tree]");
    if (tree) fireDrag("dragEnd", tree, data);
    layout.restore();
  });

  // Open src: src 0, components 1, lib 2, archive 3, lazy 4, readme 5.
  const OPEN = ["src"];
  const NAMES: Record<string, string> = {
    src: "src 2",
    components: "components 2",
    lib: "lib 1",
  };
  const row = (id: string) => item(NAMES[id] ?? id);
  // Hidden too: an open menu hides the tree from the accessibility tree.
  const selected = () =>
    screen
      .queryAllByRole("treeitem", { hidden: true })
      .filter((el) => el.getAttribute("aria-selected") === "true")
      .map((el) =>
        Number(el.closest("[data-slot=tree-row]")?.getAttribute("data-index")),
      );
  const focused = () => document.activeElement as HTMLElement;
  const press = (k: string, init: Partial<KeyboardEventInit> = {}) =>
    fireEvent.keyDown(focused(), { key: k, ...init });
  /** A click at `x` across row `id`, after a press from `pointerType`. */
  const clickAt = (
    id: string,
    x: number,
    init: Partial<MouseEventInit> = {},
    pointerType = "mouse",
  ) => {
    const el = row(id);
    const index = Number(
      el.closest("[data-slot=tree-row]")?.getAttribute("data-index"),
    );
    fireEvent.pointerDown(el, { pointerType });
    return fireEvent.click(el, {
      clientX: x,
      clientY: index * H + 5,
      detail: 1,
      ...init,
    });
  };

  describe("ARIA", () => {
    it("says the tree takes several and which rows are selected", () => {
      render(
        renderTree({
          selectable: true,
          defaultExpanded: OPEN,
          defaultSelected: ["lib"],
        }),
      );
      expect(
        screen.getByRole("tree").getAttribute("aria-multiselectable"),
      ).toBe("true");
      expect(row("lib").getAttribute("aria-selected")).toBe("true");
      expect(row("readme").getAttribute("aria-selected")).toBe("false");
      expect(rowOf("lib 1").hasAttribute("data-selected")).toBe(true);
    });

    it("says nothing, and selects nothing, unless selectable", () => {
      render(renderTree({ defaultExpanded: OPEN, defaultSelected: ["lib"] }));
      expect(
        screen.getByRole("tree").hasAttribute("aria-multiselectable"),
      ).toBe(false);
      expect(row("lib").hasAttribute("aria-selected")).toBe(false);
      expect(document.querySelector("[data-slot=tree-select]")).toBeNull();
      act(() => row("readme").focus());
      // Space is the page's, as before.
      expect(press(" ")).toBe(true);
      expect(press("ArrowUp", { shiftKey: true })).toBe(false);
      expect(focused()).toBe(row("lazy"));
    });
  });

  describe("held", () => {
    it("by the tree from defaultSelected, handed out in the order rows show", () => {
      const onSelectedChange = vi.fn();
      render(
        renderTree({
          selectable: true,
          defaultExpanded: OPEN,
          defaultSelected: ["readme"],
          onSelectedChange,
        }),
      );
      act(() => row("lib").focus());
      press(" ");
      expect(onSelectedChange).toHaveBeenLastCalledWith(["lib", "readme"]);
      expect(selected()).toEqual([2, 5]);
    });

    it("by the app with selected", () => {
      const onSelectedChange = vi.fn();
      const { rerender } = render(
        renderTree({
          selectable: true,
          defaultExpanded: OPEN,
          selected: [],
          onSelectedChange,
        }),
      );
      act(() => row("lib").focus());
      press(" ");
      expect(onSelectedChange).toHaveBeenLastCalledWith(["lib"]);
      expect(selected()).toEqual([]);
      rerender(
        renderTree({
          selectable: true,
          defaultExpanded: OPEN,
          selected: ["lib"],
          onSelectedChange,
        }),
      );
      expect(selected()).toEqual([2]);
    });

    it("hands back the rows that leave the screen, closed, filtered or gone", () => {
      const onSelectedChange = vi.fn();
      const props = {
        selectable: true,
        defaultExpanded: OPEN,
        defaultSelected: ["lib", "components", "readme"],
        onSelectedChange,
      };
      const { rerender } = render(renderTree(props));
      expect(onSelectedChange).not.toHaveBeenCalled();
      act(() => row("components").focus());
      // Closing src takes components and lib out of sight.
      key(row("src"), "ArrowLeft");
      expect(onSelectedChange).toHaveBeenLastCalledWith(["readme"]);
      key(row("src"), "ArrowRight");
      expect(selected()).toEqual([5]);
      act(() => row("lib").focus());
      press(" ");
      rerender(
        renderTree({ ...props, filter: (node: Node) => node.id !== "readme" }),
      );
      expect(onSelectedChange).toHaveBeenLastCalledWith(["lib"]);
      rerender(
        renderTree({
          ...props,
          items: ITEMS.filter((node) => node.id !== "src"),
        }),
      );
      expect(onSelectedChange).toHaveBeenLastCalledWith([]);
    });
  });

  it("hands over the rows on screen as they change, once each time", () => {
    const onShownChange = vi.fn();
    render(renderTree({ defaultExpanded: OPEN, onShownChange }));
    expect(onShownChange).toHaveBeenCalledTimes(1);
    expect(onShownChange).toHaveBeenLastCalledWith([
      "src",
      "components",
      "lib",
      "archive",
      "lazy",
      "readme",
    ]);
    act(() => row("readme").focus());
    expect(onShownChange).toHaveBeenCalledTimes(1);
    key(row("src"), "ArrowLeft");
    expect(onShownChange).toHaveBeenLastCalledWith([
      "src",
      "archive",
      "lazy",
      "readme",
    ]);
  });

  describe("by the keyboard", () => {
    const tree = (extra: Props = {}) =>
      render(renderTree({ selectable: true, defaultExpanded: OPEN, ...extra }));

    it("toggles the focused row on Space, Ctrl+Space and ⌘+Space", () => {
      tree();
      act(() => row("lib").focus());
      expect(press(" ")).toBe(false);
      expect(selected()).toEqual([2]);
      press(" ", { ctrlKey: true });
      expect(selected()).toEqual([]);
      press(" ", { metaKey: true });
      expect(selected()).toEqual([2]);
    });

    it("leaves a Space typed into a search to the search", () => {
      tree();
      act(() => row("src").focus());
      press("l");
      expect(focused()).toBe(row("lib"));
      press(" ");
      expect(selected()).toEqual([]);
    });

    it("extends and draws back from the anchor with Shift and the arrows", () => {
      tree();
      act(() => row("components").focus());
      press(" ");
      press("ArrowDown", { shiftKey: true });
      press("ArrowDown", { shiftKey: true });
      press("ArrowDown", { shiftKey: true });
      expect(selected()).toEqual([1, 2, 3, 4]);
      press("ArrowUp", { shiftKey: true });
      expect(selected()).toEqual([1, 2, 3]);
      expect(focused()).toBe(row("archive"));
      press("ArrowUp", { shiftKey: true });
      press("ArrowUp", { shiftKey: true });
      press("ArrowUp", { shiftKey: true });
      expect(selected()).toEqual([0, 1]);
    });

    it("keeps what was selected before the anchor, and runs to the ends with Home and End", () => {
      tree({ defaultSelected: ["readme"] });
      act(() => row("lib").focus());
      press("Home", { shiftKey: true });
      expect(selected()).toEqual([0, 1, 2, 5]);
      press("End", { shiftKey: true });
      expect(selected()).toEqual([2, 3, 4, 5]);
    });

    it("selects every row on Ctrl+A", () => {
      tree();
      act(() => row("lib").focus());
      expect(press("a", { ctrlKey: true })).toBe(false);
      expect(selected()).toEqual([0, 1, 2, 3, 4, 5]);
    });

    it("clears the cut, then the selection, on Escape", () => {
      tree({ onMove: vi.fn(), defaultSelected: ["lib"] });
      act(() => row("readme").focus());
      press("x", { ctrlKey: true });
      expect(rowOf("readme").hasAttribute("data-cut")).toBe(true);
      press("Escape");
      expect(rowOf("readme").hasAttribute("data-cut")).toBe(false);
      expect(selected()).toEqual([2]);
      press("Escape");
      expect(selected()).toEqual([]);
      expect(press("Escape")).toBe(true);
    });
  });

  describe("by the pointer", () => {
    const tree = (extra: Props = {}) =>
      render(
        renderTree({
          selectable: true,
          defaultExpanded: OPEN,
          icons: true,
          ...extra,
        }),
      );

    it("selects a row clicked on its icon, which goes nowhere", () => {
      const onItemClick = vi.fn();
      tree({ onItemClick });
      expect(clickAt("lib", 28)).toBe(false);
      expect(selected()).toEqual([2]);
      expect(onItemClick).not.toHaveBeenCalled();
      expect(clickAt("lib", 20)).toBe(false);
      expect(selected()).toEqual([]);
    });

    it("goes to the place on a click on the name", () => {
      const onItemClick = vi.fn();
      tree({ onItemClick, defaultSelected: ["readme"] });
      expect(clickAt("readme", 100)).toBe(true);
      expect(onItemClick).toHaveBeenCalledTimes(1);
      expect(selected()).toEqual([5]);
    });

    it("leaves a middle click and a modified click on the icon to the link", () => {
      const onItemClick = vi.fn();
      tree({ onItemClick });
      clickAt("lib", 28, { button: 1 });
      clickAt("lib", 28, { ctrlKey: true });
      clickAt("lib", 28, { metaKey: true });
      expect(selected()).toEqual([]);
      expect(onItemClick).toHaveBeenCalledTimes(3);
    });

    it("sets the rows from the anchor on Shift and a click on the icon", () => {
      tree();
      clickAt("components", 28);
      expect(clickAt("lazy", 28, { shiftKey: true })).toBe(false);
      expect(selected()).toEqual([1, 2, 3, 4]);
      // Each row of the range takes the clicked row's new state.
      clickAt("archive", 28, { shiftKey: true });
      expect(selected()).toEqual([]);
    });

    it("finds the icon's room on a row that leads with its label", () => {
      tree({ icons: false });
      expect(clickAt("lib", 30)).toBe(false);
      expect(selected()).toEqual([2]);
      // An icon's 16px and the item's 8px gap, which the clicks above are measured against.
      expect(partPx(row("lib"), "padding-left")).toBe(24);
    });

    it("toggles on a tap only once a selection is under way", () => {
      const onItemClick = vi.fn();
      tree({ onItemClick });
      expect(clickAt("readme", 100, {}, "touch")).toBe(true);
      expect(onItemClick).toHaveBeenCalledTimes(1);
      act(() => row("lib").focus());
      press(" ");
      expect(clickAt("readme", 100, {}, "touch")).toBe(false);
      expect(selected()).toEqual([2, 5]);
      expect(onItemClick).toHaveBeenCalledTimes(1);
      // Enter's click, with no pointer behind it, still goes.
      expect(fireEvent.click(row("lazy"))).toBe(true);
      expect(onItemClick).toHaveBeenCalledTimes(2);
      // The toggle still opens and closes.
      fireEvent.pointerDown(toggleOf("lib 1"), { pointerType: "touch" });
      fireEvent.click(toggleOf("lib 1"));
      expect(item("utils")).toBeTruthy();
    });

    it("marks the row whose icon a mouse is on, never on touch", () => {
      tree();
      const at = (x: number, pointerType = "mouse") =>
        fireEvent.pointerMove(row("lib"), {
          pointerType,
          clientX: x,
          clientY: 2 * H + 5,
        });
      at(30);
      expect(rowOf("lib 1").hasAttribute("data-icon-hover")).toBe(true);
      at(100);
      expect(rowOf("lib 1").hasAttribute("data-icon-hover")).toBe(false);
      at(30, "touch");
      expect(rowOf("lib 1").hasAttribute("data-icon-hover")).toBe(false);
    });

    it("draws the checkbox beside the item, out of what a cut fades", () => {
      tree({ defaultSelected: ["lib"] });
      const box = rowOf("lib 1").querySelector("[data-slot=tree-select]");
      expect(box?.getAttribute("aria-hidden")).toBe("true");
      expect(box?.querySelector("[data-slot=checkbox]")).toBeTruthy();
      expect(row("lib").contains(box ?? null)).toBe(false);
      expect(screen.getByRole("tree").hasAttribute("data-selecting")).toBe(
        true,
      );
    });
  });

  describe("by a sweep", () => {
    const tree = (extra: Props = {}) =>
      render(
        renderTree({
          selectable: true,
          defaultExpanded: OPEN,
          icons: true,
          ...extra,
        }),
      );
    const rowEl = (index: number) =>
      document.querySelector(
        `[data-slot=tree-row][data-index="${index}"]:not([data-pinned])`,
      ) as HTMLElement | null;
    // A row runs across from 0 to 200, its link over all of it.
    beforeEach(() => {
      Object.defineProperty(document, "elementsFromPoint", {
        configurable: true,
        value: (x: number, y: number) => {
          const out = [
            screen.getByRole("tree"),
            document.body,
            document.documentElement,
          ];
          const el = rowEl(Math.floor(y / H));
          if (x < 0 || x >= 200 || !el) return out;
          return [el.querySelector("[data-slot=tree-item]"), el, ...out];
        },
      });
    });
    afterEach(() => {
      Reflect.deleteProperty(document, "elementsFromPoint");
    });

    const down = (index: number, x: number, pointerType = "mouse") => {
      const el = rowEl(index)?.querySelector("[data-slot=tree-item]");
      if (!el) throw new Error(`No row ${index}`);
      fireEvent.pointerDown(el, {
        pointerId: 1,
        pointerType,
        button: 0,
        clientX: x,
        clientY: index * H + 5,
      });
    };
    const to = (index: number) =>
      act(() => {
        window.dispatchEvent(
          new PointerEvent("pointermove", {
            pointerId: 1,
            clientX: 100,
            clientY: index * H + 5,
          }),
        );
      });
    const up = () =>
      act(() => {
        document.body.dispatchEvent(
          new PointerEvent("pointerup", { pointerId: 1, bubbles: true }),
        );
      });

    it("selects the rows a press on an icon crosses, and tells them in the order they show", () => {
      const onSelectedChange = vi.fn();
      tree({ onSelectedChange });
      down(4, 28);
      to(1);
      up();
      expect(selected()).toEqual([1, 2, 3, 4]);
      expect(onSelectedChange).toHaveBeenLastCalledWith([
        "components",
        "lib",
        "archive",
        "lazy",
      ]);
    });

    it("deselects the rows crossed from a selected row's icon", () => {
      tree({ defaultSelected: ["components", "lib", "readme"] });
      down(1, 28);
      to(3);
      up();
      expect(selected()).toEqual([5]);
    });

    it("does not start on a row's name", () => {
      tree();
      down(1, 100);
      to(4);
      up();
      expect(selected()).toEqual([]);
    });

    it("leaves a finger to scroll", () => {
      tree();
      down(1, 28, "touch");
      to(4);
      up();
      expect(selected()).toEqual([]);
    });

    it("runs a later Shift-click from the last row crossed", () => {
      tree();
      down(1, 28);
      to(2);
      up();
      expect(selected()).toEqual([1, 2]);
      // From lib, the last crossed, to components: both deselect, as
      // components was selected.
      clickAt("components", 28, { shiftKey: true });
      expect(selected()).toEqual([]);
    });

    it("holds off the browser's drag of the row it starts on, so nothing moves", () => {
      const onMove = vi.fn();
      tree({ onMove });
      down(1, 28);
      to(2);
      expect(fireDrag("dragStart", row("components"), data)).toBe(false);
      expect(data.types).toEqual([]);
      fireDrag("dragOver", rowEl(5) as HTMLElement, data, {
        clientY: 5 * H + 5,
      });
      fireDrag("drop", rowEl(5) as HTMLElement, data, { clientY: 5 * H + 5 });
      up();
      expect(onMove).not.toHaveBeenCalled();
      expect(selected()).toEqual([1, 2]);
    });
  });

  describe("acted on", () => {
    // Every moved id gets a "2" when a move returns new ones.
    const renamed = (nodes: readonly Node[], ids: Set<string>): Node[] =>
      nodes.map((node) => ({
        ...node,
        id: ids.has(node.id) ? `${node.id}2` : node.id,
        children: node.children && renamed(node.children, ids),
      }));

    function Moving({
      rename = false,
      onMove,
      ...props
    }: Props & { rename?: boolean }) {
      const [items, setItems] = React.useState(ITEMS);
      return renderTree({
        ...props,
        items,
        onMove: (moved, target) => {
          onMove?.(moved, target);
          const next = moveNodes(items, moved, target);
          if (!rename) {
            setItems(next);
            return;
          }
          setItems(renamed(next, new Set(moved.map((m) => m.id))));
          return moved.map((m) => `${m.id}2`);
        },
      });
    }

    it("drags the selection along with a selected row, less what a branch holds", () => {
      const onMove = vi.fn();
      render(
        renderTree({
          selectable: true,
          onMove,
          expanded: ["src", "lib"],
          defaultSelected: ["readme", "utils", "lib"],
        }),
      );
      // src 0, components 1, lib 2, utils 3, archive 4, lazy 5, readme 6.
      fireDrag("dragStart", row("readme"), data);
      expect(
        data.image?.querySelector("[data-slot=tree-drag-count]")?.textContent,
      ).toBe("2");
      expect(
        [...document.querySelectorAll("[data-dragging]")].map((el) =>
          el.getAttribute("data-index"),
        ),
      ).toEqual(["2", "6"]);
      const archive = document.querySelector(
        '[data-slot=tree-row][data-index="4"]',
      ) as HTMLElement;
      fireDrag("dragOver", archive, data, { clientY: 4 * H + 5 });
      fireDrag("drop", archive, data, { clientY: 4 * H + 5 });
      expect(onMove).toHaveBeenCalledWith(
        [
          expect.objectContaining({ id: "lib" }),
          expect.objectContaining({ id: "readme" }),
        ],
        expect.objectContaining({ parentId: "archive" }),
      );
    });

    it("drags a row outside the selection alone", () => {
      render(
        renderTree({
          selectable: true,
          onMove: vi.fn(),
          expanded: OPEN,
          defaultSelected: ["readme"],
        }),
      );
      fireDrag("dragStart", row("lib"), data);
      expect(data.image?.textContent).toBe("lib1");
      expect(rowOf("readme").hasAttribute("data-dragging")).toBe(false);
      expect(selected()).toEqual([5]);
    });

    it("drags nothing when any row of the selection cannot move", () => {
      render(
        renderTree({
          selectable: true,
          onMove: vi.fn(),
          canDrag: (node) => node.id !== "lazy",
          expanded: OPEN,
          defaultSelected: ["readme", "lazy"],
        }),
      );
      fireDrag("dragStart", row("readme"), data);
      expect(data.types).toEqual([]);
    });

    it("cuts the selection, pastes it whole, and keeps it selected", () => {
      const onMove = vi.fn();
      render(
        <Moving
          selectable
          onMove={onMove}
          defaultExpanded={["src", "lib"]}
          defaultSelected={["readme", "lazy"]}
        />,
      );
      act(() => row("readme").focus());
      press("x", { ctrlKey: true });
      expect(rowOf("readme").hasAttribute("data-cut")).toBe(true);
      expect(rowOf("lazy").hasAttribute("data-cut")).toBe(true);
      act(() => row("lib").focus());
      press("v", { ctrlKey: true });
      expect(onMove).toHaveBeenCalledWith(
        [
          expect.objectContaining({ id: "lazy" }),
          expect.objectContaining({ id: "readme" }),
        ],
        expect.objectContaining({ parentId: "lib", index: 1 }),
      );
      // src 0, components 1, lib 2, utils 3, lazy 4, readme 5, archive 6.
      expect(selected()).toEqual([4, 5]);
    });

    it("selects the moved rows under the ids the move gave them", () => {
      const onSelectedChange = vi.fn();
      render(
        <Moving
          rename
          selectable
          onSelectedChange={onSelectedChange}
          defaultExpanded={["src", "lib"]}
          defaultSelected={["readme"]}
        />,
      );
      act(() => row("readme").focus());
      press("x", { ctrlKey: true });
      act(() => row("lib").focus());
      press("v", { ctrlKey: true });
      expect(onSelectedChange).toHaveBeenLastCalledWith(["readme2"]);
      expect(selected()).toEqual([4]);
    });

    describe("with the new items coming later", () => {
      const LIST = () => ["a", "b", "c", "d"].map((id) => n(id));
      /** LIST with each id of `ids` given its new one. */
      const withIds = (ids: Record<string, string>) =>
        LIST().map((node) => n(ids[node.id] ?? node.id));
      const ids = () =>
        screen
          .getAllByRole("treeitem")
          .filter((el) => el.getAttribute("aria-selected") === "true")
          .map((el) => el.textContent);

      /** A tree whose app answers a rename or a move at once and shows it when `arrive` is called. */
      function later({ controlled = false }: { controlled?: boolean } = {}) {
        const calls: string[][] = [];
        let arrive: (items: Node[], selected?: string[]) => void = () => {};
        function App() {
          const [items, setItems] = React.useState(LIST);
          const [selected, setSelected] = React.useState<string[]>([]);
          arrive = (next, own) =>
            act(() => {
              setItems(next);
              if (own) setSelected(own);
            });
          return renderTree({
            items,
            selectable: true,
            selected: controlled ? selected : undefined,
            onSelectedChange: (next) => {
              calls.push(next);
              setSelected(next);
            },
            onRename: (_, name) => name,
            onMove: (moved) => moved.map((node) => `${node.id}2`),
          });
        }
        render(<App />);
        return {
          /** Shows the items, and returns what the app heard of the selection meanwhile. */
          arrive(items: Node[], selected?: string[]) {
            calls.length = 0;
            arrive(items, selected);
            return [...calls];
          },
        };
      }
      const toggle = (id: string) => {
        act(() => item(id).focus());
        press(" ");
      };
      const rename = (id: string, to: string) => {
        act(() => item(id).focus());
        press("F2");
        const field = screen.getByRole("textbox", { name: `Rename ${id}` });
        fireEvent.change(field, { target: { value: to } });
        key(field, "Enter");
      };
      const paste = (id: string, on: string) => {
        act(() => item(id).focus());
        press("x", { ctrlKey: true });
        act(() => item(on).focus());
        press("v", { ctrlKey: true });
      };

      for (const controlled of [false, true]) {
        const by = controlled ? "held by the app" : "its own";

        it(`follows the row to its new id, ${by}`, () => {
          const app = later({ controlled });
          toggle("a");
          rename("a", "z");
          expect(ids()).toEqual(["a"]);
          expect(app.arrive(withIds({ a: "z" }))).toEqual([["z"]]);
          expect(ids()).toEqual(["z"]);
        });

        it(`leaves alone what the reader selected instead, ${by}`, () => {
          const app = later({ controlled });
          toggle("a");
          rename("a", "z");
          toggle("a");
          toggle("c");
          expect(app.arrive(withIds({ a: "z" }))).toEqual([]);
          expect(ids()).toEqual(["c"]);
        });

        it(`changes only the row's own id among several, ${by}`, () => {
          const app = later({ controlled });
          toggle("a");
          toggle("b");
          rename("a", "z");
          toggle("b");
          toggle("d");
          expect(app.arrive(withIds({ a: "z" }))).toEqual([["z", "d"]]);
          expect(ids()).toEqual(["z", "d"]);
        });

        it(`brings back nothing the reader cleared, ${by}`, () => {
          const app = later({ controlled });
          toggle("a");
          rename("a", "z");
          act(() => item("b").focus());
          press("Escape");
          expect(app.arrive(withIds({ a: "z" }))).toEqual([]);
          expect(ids()).toEqual([]);
        });

        it(`does the same for a paste, ${by}`, () => {
          const app = later({ controlled });
          toggle("a");
          paste("a", "d");
          expect(app.arrive(withIds({ a: "a2" }))).toEqual([["a2"]]);
          expect(ids()).toEqual(["a2"]);
          paste("a2", "d");
          toggle("a2");
          toggle("c");
          expect(app.arrive(withIds({ a: "a22" }))).toEqual([]);
          expect(ids()).toEqual(["c"]);
        });

        it(`waits through items that still have the old id, ${by}`, () => {
          const app = later({ controlled });
          toggle("a");
          toggle("b");
          rename("a", "z");
          rename("b", "y");
          expect(app.arrive(LIST())).toEqual([]);
          expect(ids()).toEqual(["a", "b"]);
          expect(app.arrive(withIds({ a: "z" }))).toEqual([["z", "b"]]);
          expect(app.arrive(withIds({ a: "z", b: "y" }))).toEqual([["z", "y"]]);
          expect(ids()).toEqual(["z", "y"]);
        });
      }

      it("follows a row selected only after its rename", () => {
        const app = later();
        rename("a", "z");
        toggle("a");
        expect(app.arrive(withIds({ a: "z" }))).toEqual([["z"]]);
      });

      it("keeps to the row when the app turns it down, whoever takes the id later", () => {
        const app = later();
        toggle("a");
        rename("a", "z");
        for (let i = 0; i < 2; i++)
          expect(app.arrive([...LIST(), n("z")])).toEqual([]);
        expect(ids()).toEqual(["a"]);
      });

      it("goes back with the row when the app shows it, then takes it back", () => {
        const app = later({ controlled: true });
        toggle("a");
        rename("a", "z");
        expect(app.arrive(withIds({ a: "z" }))).toEqual([["z"]]);
        expect(app.arrive(LIST())).toEqual([["a"]]);
        expect(app.arrive(LIST())).toEqual([]);
        expect(ids()).toEqual(["a"]);
      });

      it("follows a row to an id another leaves at the same time", () => {
        const app = later();
        toggle("a");
        rename("b", "y");
        rename("a", "b");
        expect(app.arrive(withIds({ a: "b", b: "y" }))).toEqual([["b"]]);
        toggle("y");
        rename("y", "x");
        rename("b", "y");
        toggle("b");
        expect(app.arrive(withIds({ a: "y", b: "x" }))).toEqual([["x"]]);
      });

      it("asks nothing of an app that changes its own selection, with the items or before", () => {
        const app = later({ controlled: true });
        toggle("a");
        rename("a", "z");
        expect(app.arrive(withIds({ a: "z" }), ["z"])).toEqual([]);
        expect(ids()).toEqual(["z"]);
        rename("z", "y");
        expect(app.arrive(withIds({ a: "z" }), ["y"])).toEqual([]);
        expect(app.arrive(withIds({ a: "y" }))).toEqual([]);
        expect(ids()).toEqual(["y"]);
      });

      it("says nothing of a selection the tree does not offer", () => {
        const onSelectedChange = vi.fn();
        const tree = (items: Node[]) =>
          renderTree({
            items,
            selected: ["a"],
            onSelectedChange,
            onRename: (_, name) => name,
          });
        const { rerender } = render(tree(LIST()));
        rename("a", "z");
        rerender(tree(withIds({ a: "z" })));
        expect(document.activeElement).toBe(item("z"));
        expect(onSelectedChange).not.toHaveBeenCalled();
      });

      it("hands back a row that went rather than took its new id", () => {
        const app = later({ controlled: true });
        toggle("a");
        toggle("b");
        rename("a", "z");
        expect(app.arrive(LIST().slice(1))).toEqual([["b"]]);
        expect(ids()).toEqual(["b"]);
      });

      it("keeps the row in a range Shift takes from an anchor set before", () => {
        const app = later();
        toggle("a");
        toggle("c");
        rename("a", "z");
        app.arrive(withIds({ a: "z" }));
        act(() => item("c").focus());
        press("ArrowDown", { shiftKey: true });
        expect(ids()).toEqual(["z", "c", "d"]);
      });

      it("follows it where the app shows the items inside onRename", () => {
        function App() {
          const [items, setItems] = React.useState(LIST);
          return renderTree({
            items,
            selectable: true,
            onRename: (node, name) => {
              flushSync(() => setItems(withIds({ [node.id]: name })));
              return name;
            },
          });
        }
        render(<App />);
        toggle("a");
        rename("a", "z");
        expect(ids()).toEqual(["z"]);
        expect(document.activeElement).toBe(item("z"));
      });
    });

    it("offers the menu what it acts on, and select, deselect and clear where they apply", () => {
      const seen: TreeMenuActions<Node>[] = [];
      const menu = (node: Node, actions: TreeMenuActions<Node>) => {
        seen.push(actions);
        return MENU(node, actions);
      };
      render(
        renderTree({
          selectable: true,
          menu,
          onRename: vi.fn(),
          onMove: vi.fn(),
          defaultExpanded: OPEN,
          defaultSelected: ["readme", "lib"],
        }),
      );
      key(row("lazy"), "ContextMenu");
      let actions = seen.at(-1);
      expect(actions?.items.map((n) => n.id)).toEqual(["lazy"]);
      expect(actions?.select).toBeTypeOf("function");
      expect(actions?.deselect).toBeUndefined();
      expect(actions?.clearSelection).toBeTypeOf("function");
      expect(actions?.rename).toBeTypeOf("function");
      key(screen.getByRole("menu"), "Escape");
      key(row("readme"), "ContextMenu");
      actions = seen.at(-1);
      expect(actions?.items.map((n) => n.id)).toEqual(["lib", "readme"]);
      expect(actions?.select).toBeUndefined();
      expect(actions?.rename).toBeUndefined();
      expect(actions?.cut).toBeTypeOf("function");
      act(() => actions?.deselect?.());
      expect(selected()).toEqual([2]);
      act(() => actions?.clearSelection?.());
      expect(selected()).toEqual([]);
      key(screen.getByRole("menu"), "Escape");
      key(row("readme"), "ContextMenu");
      expect(seen.at(-1)?.clearSelection).toBeUndefined();
      act(() => seen.at(-1)?.select?.());
      expect(selected()).toEqual([5]);
    });
  });
});

describe("Tree, its focus while the new items are on their way", () => {
  let layout: Layout;
  let data: FakeDataTransfer;
  beforeEach(() => {
    layout = stubLayout();
    data = new FakeDataTransfer();
  });
  afterEach(() => layout.restore());

  const LIST = () => [
    ...["a", "b", "c", "d"].map((id) => n(id)),
    n("folder", [n("inside")]),
  ];
  /** `nodes` with each id of `ids` given its new one, for its name too unless that is `name`. */
  const withIds = (
    nodes: readonly Node[],
    ids: Record<string, string>,
    name?: string,
  ) =>
    nodes.map((node): Node => {
      const id = ids[node.id];
      return {
        ...node,
        id: id ?? node.id,
        name: id === undefined ? node.name : (name ?? id),
        children: node.children && withIds(node.children, ids, name),
      };
    });

  /**
   * A tree whose app answers a rename or a move at once, and shows it when `arrive` is called,
   * or at once as well, or even before it answers (`"before"`). A renamed row's id is its new
   * name and a moved row's gets a "2", or either stays with `sameIds`.
   */
  function later({
    list = LIST(),
    atOnce = false,
    sameIds = false,
    ...props
  }: Props & {
    list?: Node[];
    atOnce?: boolean | "before";
    sameIds?: boolean;
  } = {}) {
    let show: (items: Node[]) => void = () => {};
    let coming: Node[] = list;
    function App() {
      const [items, setItems] = React.useState(list);
      show = setItems;
      const answer = (next: Node[]) => {
        coming = next;
        if (atOnce === "before") flushSync(() => setItems(next));
        else if (atOnce) setItems(next);
      };
      return (
        <>
          <div data-scroller="" style={{ overflowY: "auto" }}>
            {renderTree({
              items,
              defaultExpanded: ["folder"],
              onRename: (node, name) => {
                const id = sameIds ? node.id : name;
                answer(withIds(items, { [node.id]: id }, name));
                return sameIds ? undefined : id;
              },
              onMove: (moved, target) => {
                const next = moveNodes(items, moved, target);
                if (sameIds) {
                  answer(next);
                  return;
                }
                const ids = moved.map((node) => [node.id, `${node.id}2`]);
                answer(withIds(next, Object.fromEntries(ids)));
                return moved.map((node) => `${node.id}2`);
              },
              ...props,
            })}
          </div>
          <input aria-label="Elsewhere" />
        </>
      );
    }
    render(<App />);
    return {
      /** Shows what the app answered, or `items`. */
      arrive: (items: Node[] = coming) => act(() => show(items)),
      /** Items from before the answer, as a refresh brings them. */
      refresh: () => act(() => show(list.map((node) => ({ ...node })))),
    };
  }

  const focused = () => {
    const at = document.activeElement;
    return at === document.body ? "nothing" : at?.textContent;
  };
  const row = (name: string) => item(name === "folder" ? "folder 1" : name);
  const go = (name: string) => act(() => row(name).focus());
  const elsewhere = () => screen.getByRole("textbox", { name: "Elsewhere" });
  const press = (k: string, init: Partial<KeyboardEventInit> = {}) =>
    fireEvent.keyDown(document.activeElement as Element, { key: k, ...init });

  const rename = (id: string, to: string) => {
    go(id);
    press("F2");
    fireEvent.change(field() as HTMLInputElement, { target: { value: to } });
    key(field() as HTMLInputElement, "Enter");
  };
  const drag = (id: string, to: string) => {
    const index = (el: Element) =>
      Number(
        el.closest("[data-slot=tree-row]")?.getAttribute("data-index") ?? 0,
      );
    go(id);
    fireDrag("dragStart", row(id), data);
    const clientY = index(row(to)) * H + H / 2 - layout.state.scrollTop;
    fireDrag("dragOver", row(to), data, { clientY });
    fireDrag("drop", row(to), data, { clientY });
    fireDrag("dragEnd", screen.getByRole("tree"), data);
  };

  const ways: [string, () => void, string][] = [
    ["a rename", () => rename("a", "z"), "z"],
    ["a drag", () => drag("a", "folder"), "a2"],
  ];

  describe.each(ways)("after %s", (_, change, now) => {
    it("stays on the row, where the arrows work, and follows it to its new id", () => {
      const app = later();
      change();
      expect(focused()).toBe("a");
      press("ArrowDown");
      expect(focused()).toBe("b");
      press("ArrowUp");
      app.arrive();
      expect(focused()).toBe(now);
      expect(item(now).tabIndex).toBe(0);
    });

    it("leaves a reader who went to another row there", () => {
      const app = later();
      change();
      go("c");
      app.arrive();
      expect(focused()).toBe("c");
      expect(item("c").tabIndex).toBe(0);
    });

    it("leaves a reader who left the tree there, its tab stop on the row", () => {
      for (const to of ["the input", "nothing"]) {
        const app = later();
        change();
        act(() => {
          if (to === "nothing") item("a").blur();
          else elsewhere().focus();
        });
        app.arrive();
        expect(document.activeElement).toBe(
          to === "nothing" ? document.body : elsewhere(),
        );
        expect(item(now).tabIndex).toBe(0);
        cleanup();
      }
    });

    it("waits through items that still have the old id", () => {
      const app = later();
      change();
      app.refresh();
      expect(focused()).toBe("a");
      app.arrive();
      expect(focused()).toBe(now);
    });

    it("keeps to the row when the app turns it down, whoever takes the id later", () => {
      const app = later();
      change();
      app.refresh();
      app.arrive([...LIST(), n(now)]);
      expect(focused()).toBe("a");
      app.arrive([...LIST(), n(now)]);
      expect(focused()).toBe("a");
    });

    it("goes back with the row when the app shows it, then takes it back", () => {
      const app = later({ atOnce: true });
      change();
      expect(focused()).toBe(now);
      app.arrive(LIST());
      expect(focused()).toBe("a");
    });
  });

  it("stays where a paste was made, or where the reader goes from there", () => {
    const app = later();
    go("a");
    press("x", { ctrlKey: true });
    go("folder");
    press("v", { ctrlKey: true });
    expect(focused()).toBe("folder1");
    app.refresh();
    expect(focused()).toBe("folder1");
    go("c");
    app.arrive();
    expect(items()).toEqual(["b", "c", "d", "folder", "inside", "a2"]);
    expect(focused()).toBe("c");
  });

  it("follows each of two rows renamed in turn", () => {
    const app = later();
    rename("a", "z");
    rename("b", "y");
    app.arrive(withIds(LIST(), { a: "z" }));
    expect(focused()).toBe("b");
    app.arrive(withIds(LIST(), { a: "z", b: "y" }));
    expect(focused()).toBe("y");
  });

  it("leaves the field open on another row", () => {
    const app = later();
    rename("a", "z");
    go("c");
    press("F2");
    app.arrive();
    expect(document.activeElement).toBe(field());
    expect(field()?.value).toBe("c");
  });

  it("goes to the folder renamed when the reader is on a row inside it", () => {
    const app = later();
    rename("folder", "box");
    press("ArrowDown");
    expect(focused()).toBe("inside");
    app.arrive([
      ...LIST().slice(0, -1),
      { ...n("box", [n("box/inside")]), name: "box" },
    ]);
    expect(focused()).toBe("box1");
  });

  it("goes to the row from a menu the reader has open on it", async () => {
    const app = later({ menu: MENU });
    rename("a", "z");
    press("F10", { shiftKey: true });
    await screen.findByRole("menu");
    app.arrive();
    await waitFor(() => expect(focused()).toBe("z"));
  });

  describe.each([
    ["at once", true],
    ["later", false],
  ])("on a row dragged out of sight, the items there %s", (_, atOnce) => {
    it.each([
      ["a new id", false],
      ["its own id", true],
    ])("goes to the closed folder it is in now, under %s", (_, sameIds) => {
      const app = later({ atOnce, sameIds, defaultExpanded: [] });
      drag("a", "folder");
      if (!atOnce) {
        expect(focused()).toBe("a");
        app.arrive();
      }
      expect(items()).toEqual(["b", "c", "d", "folder"]);
      expect(focused()).toBe("folder2");
    });

    it("goes to the row in another section, under its own id", () => {
      const app = later({
        atOnce,
        sameIds: true,
        list: [
          n("one", [n("a"), n("b")], { section: "One" }),
          n("two", [n("folder", [n("inside")])], { section: "Two" }),
        ],
      });
      drag("a", "folder");
      if (!atOnce) app.arrive();
      expect(items()).toEqual(["b", "folder", "inside", "a"]);
      expect(focused()).toBe("a");
    });

    it.each([
      ["a new id", false],
      ["its own id", true],
    ])("scrolls to no place it is leaving, under %s", (_, sameIds) => {
      const app = later({
        atOnce,
        sameIds,
        list: [
          n("a"),
          ...Array.from({ length: 30 }, (_, i) => n(`row ${i}`)),
          n("folder", [n("inside")]),
        ],
      });
      go("a");
      fireDrag("dragStart", item("a"), data);
      layout.state.scrollTop = 230;
      const to = { clientY: 31 * H + H / 2 - 230 };
      fireDrag("dragOver", row("folder"), data, to);
      fireDrag("drop", row("folder"), data, to);
      expect(layout.state.scrollTop).toBe(230);
      if (!atOnce) app.arrive();
      expect(items().slice(-2)).toEqual(["inside", sameIds ? "a" : "a2"]);
      expect(focused()).toBe(sameIds ? "a" : "a2");
      expect(layout.state.scrollTop).toBe(230);
    });
  });

  it("keeps the focus, scrolling nothing, as someone else's change puts its row out of sight", () => {
    const rows = Array.from({ length: 30 }, (_, i) => n(`row ${i}`));
    const app = later({
      list: [n("folder", [n("inside")]), n("a"), ...rows],
      defaultExpanded: [],
    });
    go("a");
    layout.state.scrollTop = 150;
    app.arrive([n("folder", [n("inside"), n("a")]), ...rows]);
    expect(focused()).toBe("folder2");
    expect(layout.state.scrollTop).toBe(150);
  });

  it("leaves the focus to the app when its row is deleted", () => {
    const app = later();
    go("inside");
    app.arrive([...LIST().slice(0, -1), n("folder", [])]);
    expect(focused()).toBe("nothing");
  });

  describe("on a row that leaves the screen, still in the items", () => {
    const label = () =>
      document.activeElement?.querySelector("[data-slot=tree-label]")
        ?.textContent;
    const filter = (node: Node) => !/z|2/.test(node.name);
    const FILES = () => [
      ...["a", "b"].map((id) => n(id)),
      n("folder", [n("c"), n("d")]),
      n("box", [n("e")]),
    ];

    describe.each<[string, boolean | "before"]>([
      ["later", false],
      ["at once", true],
      ["before the answer", "before"],
    ])("the items there %s", (_, atOnce) => {
      describe.each([
        ["a new id", false],
        ["its own id", true],
      ])("filtered out under %s", (_, sameIds) => {
        const renamed = (list: Node[], id: string, props: Props = {}) => {
          const app = later({ list, atOnce, sameIds, filter, ...props });
          rename(id, `${id}z`);
          if (!atOnce) {
            expect(label()).toBe(id);
            app.arrive();
          }
          return app;
        };

        it.each([
          ["the row below", "a", "b", "folder"],
          ["the row below, a folder", "b", "folder", "c"],
          ["the row below in its folder", "c", "d", "box"],
          ["the row below its folder", "d", "box", "e"],
          ["its folder, left with no other row", "e", "box", "box"],
        ])("goes to %s", (_, id, to, down) => {
          renamed(FILES(), id);
          expect(items()).not.toContain(id);
          expect(label()).toBe(to);
          expect((document.activeElement as HTMLElement).tabIndex).toBe(0);
          press("ArrowDown");
          expect(label()).toBe(down);
        });

        it("goes to the row above when it was the last", () => {
          renamed([n("a"), n("b")], "b");
          expect(label()).toBe("a");
        });

        it("goes to the row below in a virtual tree, scrolling nothing", () => {
          const list = Array.from({ length: 60 }, (_, i) => n(`row${i}`));
          list[31] = n("last");
          layout.state.scrollTop = 30 * H;
          renamed(list, "row30", {
            virtualize: true,
            filter: (node) => !node.name.includes("z"),
          });
          expect(label()).toBe("last");
          expect(layout.state.scrollTop).toBe(30 * H);
        });

        it("goes to the tree when no row is left, and back to the row when it comes back", () => {
          const onKeyDown = vi.fn();
          const app = renamed([n("a")], "a", { onKeyDown });
          const tree = screen.getByRole("tree");
          expect(document.activeElement).toBe(tree);
          press("n");
          expect(onKeyDown.mock.lastCall?.[0].key).toBe("n");
          app.arrive([n("b"), n("a")]);
          expect(label()).toBe("a");
          expect(tree.hasAttribute("tabindex")).toBe(false);
        });

        it("goes from the tree to the first row when other rows come instead", () => {
          const app = renamed([n("a")], "a");
          app.arrive([]);
          expect(document.activeElement).toBe(screen.getByRole("tree"));
          app.arrive([n("b"), n("c")]);
          expect(label()).toBe("b");
        });
      });

      it("goes to the folder it is moved into", () => {
        const app = later({ list: FILES(), atOnce, filter });
        go("a");
        fireDrag("dragStart", item("a"), data);
        const to = { clientY: 2 * H + H / 2 };
        fireDrag("dragOver", item("folder 2"), data, to);
        fireDrag("drop", item("folder 2"), data, to);
        fireDrag("dragEnd", screen.getByRole("tree"), data);
        if (!atOnce) app.arrive();
        expect(items()).toEqual(["b", "folder", "c", "d", "box", "e"]);
        expect(label()).toBe("folder");
      });
    });

    it.each(["expand", "collapse"] as const)(
      "stays on the row where the filter leaves every row, %s",
      (filterMode) => {
        later({ atOnce: true, filter, filterMode });
        rename("a", "z");
        expect(label()).toBe("z");
      },
    );

    it("goes to the row below when the filter alone changes, unless the reader is elsewhere", () => {
      const view = (filter?: Props["filter"]) => (
        <>
          {renderTree({ items: FILES(), filter })}
          <input aria-label="Elsewhere" />
        </>
      );
      const { rerender } = render(view());
      go("a");
      rerender(view((node) => node.name !== "a"));
      expect(label()).toBe("b");
      act(() => elsewhere().focus());
      rerender(view((node) => node.name === "d"));
      expect(document.activeElement).toBe(elsewhere());
    });

    it("goes to the branch the app closes over it", () => {
      const { rerender } = render(renderTree({ expanded: ["src", "lib"] }));
      act(() => item("utils").focus());
      rerender(renderTree({ expanded: ["src"] }));
      expect(label()).toBe("lib");
    });
  });
});

describe("Tree, in sections", () => {
  const section = (id: string, title: string, children: Node[]): Node => ({
    id,
    name: id,
    section: title,
    children,
  });
  // inbox (in no section)
  // [My files] docs > guide, notes
  // [Shared] team, news
  // [Empty]
  const SECTIONED: Node[] = [
    section("mine", "My files", [n("docs", [n("guide")]), n("notes")]),
    n("inbox"),
    section("shared", "Shared", [n("team"), n("news")]),
    section("empty", "Empty", []),
  ];
  const headings = () =>
    [
      ...document.querySelectorAll<HTMLElement>(
        "[data-slot=tree-heading]:not([data-pinned])",
      ),
    ].map((el) => el.textContent);
  const focused = () => document.activeElement as HTMLElement;
  const press = (k: string, init: Partial<KeyboardEventInit> = {}) =>
    fireEvent.keyDown(focused(), { key: k, ...init });

  it("draws each section as a group its heading names, the roots in none first", () => {
    render(renderTree({ items: SECTIONED }));
    expect(headings()).toEqual(["My files", "Shared"]);
    const groups = screen.getAllByRole("group");
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual([
      "My files",
      "Shared",
    ]);
    expect(
      [...(groups[1]?.querySelectorAll("[role=treeitem]") ?? [])].map(
        (el) => el.textContent,
      ),
    ).toEqual(["team", "news"]);
    expect(item("inbox").closest("[role=group]")).toBeNull();
    expect(items()).toEqual(["inbox", "docs", "notes", "team", "news"]);
    for (const heading of document.querySelectorAll("[data-slot=tree-heading]"))
      expect(heading.getAttribute("aria-hidden")).toBe("true");
  });

  it("places a section's roots at level 1 among their own", () => {
    render(renderTree({ items: SECTIONED }));
    expect(item("notes").getAttribute("aria-level")).toBe("1");
    expect(item("notes").getAttribute("aria-posinset")).toBe("2");
    expect(item("notes").getAttribute("aria-setsize")).toBe("2");
    expect(item("inbox").getAttribute("aria-setsize")).toBe("1");
    expect(rowOf("team").hasAttribute("data-first")).toBe(true);
    expect(rowOf("notes").hasAttribute("data-last")).toBe(true);
  });

  it("runs the keyboard across sections, past the headings", () => {
    render(renderTree({ items: SECTIONED, defaultExpanded: ["mine"] }));
    act(() => item("notes").focus());
    press("ArrowDown");
    expect(focused()).toBe(item("team"));
    press("ArrowUp");
    expect(focused()).toBe(item("notes"));
    press("End");
    expect(focused()).toBe(item("news"));
    press("Home");
    expect(focused()).toBe(item("inbox"));
    // A section's root has no parent to go to.
    act(() => item("team").focus());
    press("ArrowLeft");
    expect(focused()).toBe(item("team"));
    // Its siblings are the section's own.
    act(() => item("notes").focus());
    press("*");
    expect(item("docs 1").getAttribute("aria-expanded")).toBe("true");
  });

  it("types ahead across sections", () => {
    render(renderTree({ items: SECTIONED }));
    act(() => item("inbox").focus());
    press("n");
    expect(focused()).toBe(item("notes"));
    press("e");
    expect(focused()).toBe(item("news"));
  });

  it("never types ahead to a heading", () => {
    render(renderTree({ items: SECTIONED }));
    act(() => item("inbox").focus());
    press("s");
    expect(focused()).toBe(item("inbox"));
  });

  it("selects across sections, never a heading", () => {
    const onSelectedChange = vi.fn();
    render(
      renderTree({ items: SECTIONED, selectable: true, onSelectedChange }),
    );
    act(() => item("notes").focus());
    press(" ");
    press("ArrowDown", { shiftKey: true });
    expect(onSelectedChange).toHaveBeenLastCalledWith(["notes", "team"]);
    press("a", { ctrlKey: true });
    expect(onSelectedChange).toHaveBeenLastCalledWith([
      "inbox",
      "docs",
      "notes",
      "team",
      "news",
    ]);
  });

  it("draws a heading only while its section shows a row", () => {
    const filter = (node: Node) => node.id === "guide";
    render(renderTree({ items: SECTIONED, filter }));
    expect(headings()).toEqual(["My files"]);
    expect(screen.getAllByRole("group")).toHaveLength(1);
  });

  it("hands over no section among the open branches", () => {
    const onExpandedChange = vi.fn();
    const { rerender } = render(
      renderTree({ items: SECTIONED, onExpandedChange }),
    );
    rerender(
      renderTree({ items: SECTIONED, onExpandedChange, current: "guide" }),
    );
    expect(onExpandedChange).toHaveBeenLastCalledWith(["docs"]);
  });

  it("renders its groups and headings on the server", () => {
    const html = renderToString(renderTree({ items: SECTIONED }));
    expect(html).toContain('role="group" aria-label="My files"');
    expect(html).toContain(">Shared</span>");
    expect(html).not.toContain("Empty");
  });

  describe("scrolled", () => {
    let layout: Layout;
    let data: FakeDataTransfer;
    beforeEach(() => {
      layout = stubLayout();
      data = new FakeDataTransfer();
    });
    afterEach(() => {
      const tree = document.querySelector("[data-slot=tree]");
      if (tree) fireDrag("dragEnd", tree, data);
      layout.restore();
    });

    // Three sections of a branch holding 99 files, all open: 101 rows each,
    // a heading at 0, 101 and 202.
    const LONG: Node[] = ["a", "b", "c"].map((s) =>
      section(s, `Section ${s}`, [
        n(
          `${s}.f`,
          Array.from({ length: 99 }, (_, i) => n(`${s}.f.${i}`)),
          { name: `folder ${s}` },
        ),
      ]),
    );
    const LONG_OPEN = ["a.f", "b.f", "c.f"];
    const long = (props: Props = {}) => (
      <div data-scroller="" style={{ overflowY: "auto" }}>
        <Tree
          aria-label="Files"
          items={LONG}
          defaultExpanded={LONG_OPEN}
          {...props}
        >
          {(node) => (
            <TreeItem href={`#${node.id}`}>
              <TreeLabel>{node.name}</TreeLabel>
            </TreeItem>
          )}
        </Tree>
      </div>
    );
    const scrollTo = (top: number) => {
      act(() => {
        layout.state.scrollTop = top;
        fireEvent.scroll(
          document.querySelector("[data-scroller]") as HTMLElement,
        );
      });
    };
    const groupGaps = () =>
      screen
        .getAllByRole("group")
        .map((g) =>
          [...g.querySelectorAll<HTMLElement>("[data-slot=tree-gap]")].map(
            (el) => Number(/\*\s*(\d+)/.exec(el.style.height)?.[1]),
          ),
        );

    it("keeps a group for every section, each gap inside the one it stands for", () => {
      render(long({ virtualize: true }));
      scrollTo(1500);
      // Rows 140–169 on screen with the overscan, and the tab stop at 1.
      expect(groupGaps()).toEqual([[1, 99], [39, 32], [101]]);
      expect(
        screen
          .getAllByRole("group")
          .map((g) => g.querySelectorAll("[data-slot=tree-row]").length),
      ).toEqual([1, 30, 0]);
    });

    it("pins a section's heading over its branches", () => {
      render(long({ stickyBranches: true }));
      scrollTo(1505);
      const pins = [
        ...document.querySelectorAll<HTMLElement>("[data-slot=tree-pin]"),
      ].map((el) => el.textContent);
      expect(pins).toEqual(["Section b", "folder b"]);
      const pinned = document.querySelector(
        "[data-slot=tree-pin] [data-slot=tree-heading]",
      );
      expect(pinned?.hasAttribute("data-pinned")).toBe(true);
    });

    describe("with no pins, keeps a section's heading in sight over its first row", () => {
      it("on Home", () => {
        render(long());
        act(() => item("folder a").focus());
        press("End");
        expect(layout.state.scrollTop).toBe(303 * H - VIEWPORT);
        press("Home");
        expect(focused()).toBe(item("folder a"));
        expect(layout.state.scrollTop).toBe(0);
      });

      it("on ↑", () => {
        render(long());
        scrollTo(103 * H);
        act(() => item("b.f.0").focus());
        press("ArrowUp");
        expect(focused()).toBe(item("folder b"));
        expect(layout.state.scrollTop).toBe(101 * H);
      });

      it("on scrollToItem", () => {
        const handle = React.createRef<TreeHandle>();
        render(long({ handle }));
        act(() => handle.current?.scrollToItem("b.f", "start"));
        expect(layout.state.scrollTop).toBe(101 * H);
        act(() => handle.current?.scrollToItem("b.f.0", "start"));
        expect(layout.state.scrollTop).toBe(103 * H);
      });
    });

    it("takes a drag over a heading into its section", () => {
      const onMove = vi.fn();
      render(renderTree({ items: SECTIONED, onMove }));
      fireDrag("dragStart", item("inbox"), data);
      const heading = [
        ...document.querySelectorAll<HTMLElement>("[data-slot=tree-heading]"),
      ].find((el) => el.textContent === "Shared") as HTMLElement;
      expect(fireDrag("dragOver", heading, data, { clientY: 45 })).toBe(false);
      expect(heading.hasAttribute("data-drop-target")).toBe(true);
      expect(rowOf("team").hasAttribute("data-drop-inside")).toBe(true);
      fireDrag("drop", heading, data, { clientY: 45 });
      expect(onMove).toHaveBeenCalledWith(
        [expect.objectContaining({ id: "inbox" })],
        {
          parentId: "shared",
          index: 2,
          over: "shared",
          position: "into",
        },
      );
    });
  });
});

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("Tree in another window$where (UI-466)", ({ realm }) => {
  afterEach(closeWindows);
  if (realm) ownRealm();

  const there = (other: Document, name: string) =>
    [...other.querySelectorAll<HTMLElement>("[role=treeitem]")].find(
      (el) => el.querySelector("[data-slot=tree-label]")?.textContent === name,
    ) as HTMLElement;

  it("leaves Enter on a place's link to the link", () => {
    const other = openWindow();
    renderThere(other, renderTree());
    key(there(other, "src"), "Enter");
    expect(there(other, "src").getAttribute("aria-expanded")).toBe("false");
  });

  it("opens a row's menu on a long press there", () => {
    const other = openWindow();
    renderThere(other, renderTree({ menu: MENU }));
    expect(fireEvent.contextMenu(there(other, "lazy"), { button: 0 })).toBe(
      false,
    );
    expect(other.querySelector("[role=menu]")).not.toBeNull();
  });
});
