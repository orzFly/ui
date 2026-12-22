import { act, fireEvent, render, screen } from "@testing-library/react";
import type * as React from "react";
import { describe, expect, it, vi } from "vitest";
import {
  FileStatusMark,
  FileTree,
  FileTreeItem,
} from "../src/components/file-tree.tsx";
import type { FileRowStatus, FileStatus } from "../src/lib/file-tree.ts";
import { readPart } from "../src/names/index.ts";
import { FakeDataTransfer, fireDrag } from "./fake-data-transfer.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";
import { stubLayout } from "./stub-tree-layout.ts";

// What FileTree's look draws, read from its CSS (part-css.ts) and held to the classes it was
// written in: a row's name by its status, current or not, cut, dragged and in the drag image; the
// mark and where it stands; what a rename leaves in sight. Each case draws a tree of its own:
// happy-dom keeps what a selector matched when only an ancestor changes.

const PATHS = [
  ".github/workflows/ci.yml",
  "dist/bundle.zip",
  "src/added.ts",
  "src/deleted.ts",
  "src/modified.ts",
  "src/renamed.ts",
  "src/untracked.ts",
  "README.md",
];

const STATUS: Record<string, FileStatus> = {
  "dist/": "ignored",
  "src/added.ts": "added",
  "src/deleted.ts": "deleted",
  "src/modified.ts": "modified",
  "src/renamed.ts": "renamed",
  "src/untracked.ts": "untracked",
};

type Props = Partial<React.ComponentProps<typeof FileTree>>;

function files(props: Props = {}) {
  return render(
    <FileTree
      aria-label="Files"
      paths={PATHS}
      status={STATUS}
      defaultExpanded={["dist/", "src/"]}
      {...props}
    >
      {(file) => <FileTreeItem href={`#${file.path}`} />}
    </FileTree>,
  );
}

// happy-dom computes the name as if every span were a block, a space after each.
const item = (name: string) =>
  screen.getByRole("treeitem", {
    name: (accessible) => accessible.replace(/ (?=[.,])/g, "") === name,
  });
const labelOf = (el: Element) =>
  el.querySelector("[data-slot=tree-label]") as Element;
const iconOf = (el: Element) =>
  el.querySelector("[data-slot=file-tree-icon]") as Element;
const markOf = (el: Element) =>
  el.querySelector("[data-slot=file-status-mark]") as Element;
const key = (el: Element, k: string, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(el, { key: k, ...init });

/** A colour as the class it was written in draws it on `part`. */
const colour = (
  part: "file-tree-label" | "file-tree-icon" | "file-status-mark",
  classes: string,
) => drawn(part, classes, "color");

/** Each row with a status, as its path, its name and the colour its name takes. */
const NAMES: [path: string, name: string, colour: string][] = [
  ["src/added.ts", "added.ts, Added", "text-success"],
  ["src/modified.ts", "modified.ts, Modified", "text-warning"],
  ["src/deleted.ts", "deleted.ts, Deleted", "text-destructive"],
  ["src/renamed.ts", "renamed.ts, Renamed", "text-success"],
  ["src/untracked.ts", "untracked.ts, Untracked", "text-success"],
  ["dist/", "dist, Ignored", "text-muted-foreground"],
  ["dist/bundle.zip", "bundle.zip, Ignored", "text-muted-foreground"],
];

describe("FileTree's look", () => {
  it("colours a row's name by its status", () => {
    files();
    for (const [, name, classes] of NAMES) {
      const row = item(name);
      expect(readPart(row, "file-tree-item"), name).not.toBeNull();
      expect(readPart(labelOf(row), "file-tree-label"), name).not.toBeNull();
      expect(partCascaded(labelOf(row), "color"), name).toBe(
        colour("file-tree-label", classes),
      );
    }
    // A folder holding a change takes a dot, not a colour; a file without a status neither.
    expect(partCascaded(labelOf(item("src, Contains changes")), "color")).toBe(
      undefined,
    );
    expect(partCascaded(labelOf(item("README.md")), "color")).toBeUndefined();
  });

  it.each(NAMES)(
    "draws the current row's name in the tree's own colour, its mark keeping the status's (%s)",
    (path, name, classes) => {
      files({ current: path });
      const row = item(name);
      expect(row.hasAttribute("data-current")).toBe(true);
      expect(partCascaded(labelOf(row), "color")).toBeUndefined();
      expect(partCascaded(labelOf(row), "opacity")).toBeUndefined();
      // An ignored row's mark draws nothing.
      expect(partCascaded(markOf(row), "color")).toBe(
        name.endsWith("Ignored")
          ? undefined
          : colour("file-status-mark", classes),
      );
    },
  );

  it("strikes a deleted name through", () => {
    const struck = drawn(
      "file-tree-label",
      "line-through",
      "text-decoration-line",
    );
    files();
    expect(
      partCascaded(
        labelOf(item("deleted.ts, Deleted")),
        "text-decoration-line",
      ),
    ).toBe(struck);
    expect(
      partCascaded(
        labelOf(item("modified.ts, Modified")),
        "text-decoration-line",
      ),
    ).toBeUndefined();
  });

  it("strikes a deleted name through on the current row too", () => {
    files({ current: "src/deleted.ts" });
    const label = labelOf(item("deleted.ts, Deleted"));
    expect(partCascaded(label, "color")).toBeUndefined();
    expect(partCascaded(label, "text-decoration-line")).toBe(
      drawn("file-tree-label", "line-through", "text-decoration-line"),
    );
  });

  // A router's link drawn as the item writes attributes of its own after the item's: TanStack
  // Router's sets `data-status="active"` on an active link, a file's and each folder's above it.
  it("keeps each row's status look under a link that writes a data-status of its own", () => {
    function ActiveLink(props: React.ComponentProps<"a">) {
      return <a {...props} data-status="active" />;
    }
    render(
      <FileTree
        aria-label="Files"
        paths={PATHS}
        status={STATUS}
        defaultExpanded={["dist/", "src/"]}
        current="src/deleted.ts"
      >
        {(file) => (
          <FileTreeItem asChild>
            <ActiveLink href={`#${file.path}`} />
          </FileTreeItem>
        )}
      </FileTree>,
    );
    const deleted = item("deleted.ts, Deleted");
    expect(deleted.getAttribute("data-status")).toBe("active");
    expect(partCascaded(labelOf(deleted), "text-decoration-line")).toBe(
      drawn("file-tree-label", "line-through", "text-decoration-line"),
    );
    expect(partCascaded(labelOf(item("modified.ts, Modified")), "color")).toBe(
      colour("file-tree-label", "text-warning"),
    );
    const ignored = item("dist, Ignored");
    expect(partCascaded(labelOf(ignored), "opacity")).toBe(
      drawn("file-tree-label", "opacity-60", "opacity"),
    );
    expect(partCascaded(iconOf(ignored), "opacity")).toBe(
      drawn("file-tree-icon", "opacity-60", "opacity"),
    );
  });

  it("fades an ignored row's icon and name further than the muted rows", () => {
    files();
    for (const name of ["dist, Ignored", "bundle.zip, Ignored"]) {
      const row = item(name);
      expect(partCascaded(iconOf(row), "color"), name).toBe(
        colour("file-tree-icon", "text-muted-foreground"),
      );
      expect(partCascaded(iconOf(row), "opacity"), name).toBe(
        drawn("file-tree-icon", "opacity-60", "opacity"),
      );
      expect(partCascaded(labelOf(row), "opacity"), name).toBe(
        drawn("file-tree-label", "opacity-60", "opacity"),
      );
    }
    // The icon's fade is the look's own, under the tree's fade of a cut or dragged row's icons
    // (orz.context): written a layer up, it would hold a cut ignored icon at 60%.
    expect(
      partDeclaration(iconOf(item("bundle.zip, Ignored")), "opacity")?.layer,
    ).toBe("orz.default");
    const plain = iconOf(item("modified.ts, Modified"));
    expect(partCascaded(plain, "opacity")).toBeUndefined();
    expect(partCascaded(plain, "color")).toBeUndefined();
  });

  it("leaves the current ignored row's icon and name unfaded", () => {
    files({ current: "dist/bundle.zip" });
    const row = item("bundle.zip, Ignored");
    for (const el of [iconOf(row), labelOf(row)]) {
      expect(partCascaded(el, "opacity")).toBeUndefined();
      expect(partCascaded(el, "color")).toBeUndefined();
    }
  });

  it("fades a cut ignored name and icon to the tree's half", () => {
    files({ onMove: vi.fn() });
    key(item("bundle.zip, Ignored"), "x", { ctrlKey: true });
    const row = item("bundle.zip, Ignored");
    expect(row.closest("[data-slot=tree-row]")?.hasAttribute("data-cut")).toBe(
      true,
    );
    const half = drawn("file-tree-label", "opacity-50", "opacity");
    const name = partDeclaration(labelOf(row), "opacity");
    expect(name?.value).toBe(half);
    // Written again over the ignored fade, which a layer up beats the tree's.
    expect(name?.layer).toBe("orz.context");
    expect(partCascaded(iconOf(row), "opacity")).toBe(half);
  });

  it("fades a dragged ignored name to the tree's half, not its copy in the drag image", () => {
    files({ onMove: vi.fn() });
    const data = new FakeDataTransfer();
    fireDrag("dragStart", item("bundle.zip, Ignored"), data);
    try {
      const row = item("bundle.zip, Ignored");
      expect(
        row.closest("[data-slot=tree-row]")?.hasAttribute("data-dragging"),
      ).toBe(true);
      expect(partCascaded(labelOf(row), "opacity")).toBe(
        drawn("file-tree-label", "opacity-50", "opacity"),
      );
      // The drag image holds a copy of the item alone, faded as ignored.
      const copy = labelOf(data.image as Element);
      expect(partCascaded(copy, "opacity")).toBe(
        drawn("file-tree-label", "opacity-60", "opacity"),
      );
      expect(partCascaded(copy, "color")).toBe(
        colour("file-tree-label", "text-muted-foreground"),
      );
    } finally {
      fireDrag("dragEnd", item("bundle.zip, Ignored"), data);
    }
  });

  it("keeps a dragged row's status colour in the drag image", () => {
    files({ onMove: vi.fn() });
    const data = new FakeDataTransfer();
    fireDrag("dragStart", item("modified.ts, Modified"), data);
    try {
      const copy = labelOf(data.image as Element);
      expect(copy.textContent).toBe("modified.ts");
      expect(partCascaded(copy, "color")).toBe(
        colour("file-tree-label", "text-warning"),
      );
    } finally {
      fireDrag("dragEnd", item("modified.ts, Modified"), data);
    }
  });

  it("keeps the current row's own colour in the drag image", () => {
    files({ onMove: vi.fn(), current: "src/deleted.ts" });
    const data = new FakeDataTransfer();
    fireDrag("dragStart", item("deleted.ts, Deleted"), data);
    try {
      const copy = labelOf(data.image as Element);
      expect(copy.textContent).toBe("deleted.ts");
      expect(partCascaded(copy, "color")).toBeUndefined();
      expect(partCascaded(copy, "text-decoration-line")).toBe(
        drawn("file-tree-label", "line-through", "text-decoration-line"),
      );
    } finally {
      fireDrag("dragEnd", item("deleted.ts, Deleted"), data);
    }
  });

  it("parts a merged row's folders with a fainter slash", () => {
    files();
    const separator = item(".github / workflows").querySelector(
      "[data-slot=file-tree-separator]",
    ) as Element;
    expect(readPart(separator, "file-tree-separator")).not.toBeNull();
    expect(partCascaded(separator, "color")).toBe(
      drawn("file-tree-separator", "text-muted-foreground/70", "color"),
    );
  });

  it("leaves a merged row's folders in sight while a rename covers the deepest", () => {
    files({ onRename: vi.fn() });
    const folder = () =>
      item(".github / workflows").querySelector(
        "[data-slot=file-tree-folder]",
      ) as Element;
    expect(readPart(folder(), "file-tree-folder")).not.toBeNull();
    key(item(".github / workflows"), "F2");
    const row = document.querySelector(
      "[data-slot=tree-row][data-renaming]",
    ) as Element;
    const shown = partDeclaration(
      row.querySelector("[data-slot=file-tree-folder]") as Element,
      "visibility",
    );
    expect(shown?.value).toBe("visible");
    // The tree's look hides the label under the field; with this look off the folders stay.
    expect(shown?.layer).toBe("orz.base");
    expect(
      partCascaded(
        row.querySelector("[data-slot=tree-label]") as Element,
        "visibility",
      ),
    ).toBe("hidden");
  });

  it("shows a merged row's folders at rest by the label's own visibility", () => {
    files();
    const folder = item(".github / workflows").querySelector(
      "[data-slot=file-tree-folder]",
    ) as Element;
    expect(partCascaded(folder, "visibility")).toBeUndefined();
  });

  it("says a row's status out of sight, out of the rename field's way", () => {
    files();
    const words = item("modified.ts, Modified").querySelector(
      "[data-slot=file-tree-status-text]",
    ) as Element;
    expect(readPart(words, "file-tree-status-text")).not.toBeNull();
    // The rename field passes over what is absolutely placed, with this look off too.
    const position = partDeclaration(words, "position");
    expect(position?.value).toBe("absolute");
    expect(position?.layer).toBe("orz.base");
    for (const [classes, property] of [
      ["sr-only", "width"],
      ["sr-only", "height"],
      ["sr-only", "clip-path"],
      ["sr-only", "overflow"],
    ])
      expect(partCascaded(words, property), property).toBe(
        drawn("file-tree-status-text", classes, property),
      );
  });

  it("stands the mark at the row's end, with this look off too", () => {
    files();
    const end = partDeclaration(
      markOf(item("modified.ts, Modified")),
      "margin-left",
    );
    expect(end?.value).toBe("auto");
    expect(end?.layer).toBe("orz.base");
  });

  it("draws a pinned current folder's name in the tree's own colour", () => {
    const layout = stubLayout();
    try {
      const many = Array.from(
        { length: 40 },
        (_, i) => `dist/file-${String(i).padStart(2, "0")}.js`,
      );
      for (const current of [undefined, "dist/"]) {
        const { unmount } = render(
          <div data-scroller="" style={{ overflowY: "auto" }}>
            <FileTree
              aria-label="Files"
              paths={many}
              status={{ "dist/": "ignored" }}
              defaultExpanded={["dist"]}
              current={current}
              stickyBranches
            >
              {(file) => <FileTreeItem href={`#${file.path}`} />}
            </FileTree>
          </div>,
        );
        act(() => {
          layout.state.scrollTop = 25;
          fireEvent.scroll(
            document.querySelector("[data-scroller]") as Element,
          );
        });
        const pin = document.querySelector(
          "[data-slot=tree-pin] [data-slot=tree-item]",
        ) as Element;
        expect(labelOf(pin).textContent).toBe("dist");
        expect(partCascaded(labelOf(pin), "color"), current).toBe(
          current === undefined
            ? colour("file-tree-label", "text-muted-foreground")
            : undefined,
        );
        unmount();
      }
    } finally {
      layout.restore();
    }
  });
});

describe("FileStatusMark's look", () => {
  const STATUSES: [FileRowStatus, string | undefined][] = [
    ["added", "text-success"],
    ["modified", "text-warning"],
    ["deleted", "text-destructive"],
    ["renamed", "text-success"],
    ["untracked", "text-success"],
    ["ignored", undefined],
    ["changes", undefined],
  ];

  it.each(STATUSES)("draws %s in its colour", (status, classes) => {
    const { container } = render(<FileStatusMark status={status} />);
    const mark = markOf(container);
    expect(readPart(mark, "file-status-mark")?.status).toBe(status);
    expect(partCascaded(mark, "color")).toBe(
      classes && colour("file-status-mark", classes),
    );
  });

  it("keeps its lane's width, wherever it stands, and no place of a row's", () => {
    const { container } = render(<FileStatusMark status="added" />);
    const mark = markOf(container);
    const width = partDeclaration(mark, "width");
    expect(width?.value).toBe(drawn("file-status-mark", "w-3", "width"));
    expect(width?.layer).toBe("orz.base");
    expect(partCascaded(mark, "flex-shrink")).toBe("0");
    // Outside a file tree's row nothing pushes it to an end.
    expect(partCascaded(mark, "margin-left")).toBeUndefined();
    for (const [classes, property] of [
      ["text-ui-xs", "font-size"],
      ["font-semibold", "font-weight"],
      ["tabular-nums", "font-variant-numeric"],
    ])
      expect(partCascaded(mark, property), property).toBe(
        drawn("file-status-mark", classes, property),
      );
  });

  it("draws a folder holding changes as a muted dot", () => {
    const { container } = render(<FileStatusMark status="changes" />);
    const dot = container.querySelector(
      "[data-slot=file-tree-status-dot]",
    ) as Element;
    expect(readPart(dot, "file-tree-status-dot")).not.toBeNull();
    for (const property of ["width", "height"]) {
      const size = partDeclaration(dot, property);
      expect(size?.value, property).toBe(
        drawn("file-tree-status-dot", "size-1.5", property),
      );
      expect(size?.layer, property).toBe("orz.base");
    }
    expect(partCascaded(dot, "background-color")).toBe(
      drawn("file-tree-status-dot", "bg-muted-foreground", "background-color"),
    );
  });
});
