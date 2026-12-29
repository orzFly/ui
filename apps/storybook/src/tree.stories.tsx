import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@orz/ui/components/dropdown-menu";
import { Input } from "@orz/ui/components/input";
import { MatchedText } from "@orz/ui/components/matched-text";
import {
  Tree,
  TreeCount,
  TreeItem,
  TreeLabel,
  type TreeRowState,
} from "@orz/ui/components/tree";
import { moveNodes, type TreeNode } from "@orz/ui/lib/tree-rows";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileIcon, FolderIcon, FolderOpenIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { expect, fireEvent, fn, waitFor, within } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withRtl, withScroller, withWidth } from "./decorators.tsx";

interface FileNode extends TreeNode<FileNode> {
  name: string;
  /** Drawn with no icon, its label leading (the matrices). */
  bare?: boolean;
}

/** A directory: its id is its path, which the hrefs below use. */
const dir = (path: string, children?: FileNode[]): FileNode => ({
  id: path,
  name: path.split("/").at(-1) ?? path,
  children: children?.map((c) => rebase(c, path)),
});
const file = (name: string): FileNode => ({ id: name, name });

/** Prefixes a subtree's ids with its parent's path. */
function rebase(node: FileNode, parent: string): FileNode {
  const id = `${parent}/${node.name}`;
  return {
    ...node,
    id,
    children: node.children?.map((c) => rebase(c, id)),
  };
}

const FILES: FileNode[] = [
  dir("src", [
    dir("components", [
      file("button.tsx"),
      file("dialog.tsx"),
      file("tree.tsx"),
    ]),
    dir("hooks", [file("use-media-query.ts")]),
    dir("lib", [file("link.ts"), file("utils.ts")]),
    dir("vendor", []),
  ]),
  dir("test", [file("tree.test.tsx")]),
  file("package.json"),
  file("README.md"),
];

const fileRow = (item: FileNode, row: TreeRowState) => (
  <TreeItem href={`#${item.id}`}>
    {!row.branch ? (
      <FileIcon />
    ) : row.expanded ? (
      <FolderOpenIcon />
    ) : (
      <FolderIcon />
    )}
    <TreeLabel>{item.name}</TreeLabel>
    {item.children && item.children.length > 0 && (
      <TreeCount>{item.children.length}</TreeCount>
    )}
  </TreeItem>
);

const FILE_ROW = `{(item, row) => (
    <TreeItem href={\`#\${item.id}\`}>
      {!row.branch ? <FileIcon /> : row.expanded ? <FolderOpenIcon /> : <FolderIcon />}
      <TreeLabel>{item.name}</TreeLabel>
      {item.children?.length > 0 && <TreeCount>{item.children.length}</TreeCount>}
    </TreeItem>
  )}`;

// Annotated rather than `satisfies`: a generic component's meta would lose
// its node type, and every render's item with it.
const meta: Meta<typeof Tree<FileNode>> = {
  title: "ui/Primitives/Tree",
  component: Tree,
  parameters: { guidelines: "/guidelines/patterns/navigation/" },
  args: {
    "aria-label": "Files",
    items: FILES,
    current: "src/components/button.tsx",
    defaultExpanded: ["src/lib"],
    currentToken: "page",
    children: fileRow,
  },
  argTypes: {
    currentToken: { control: "inline-radio", options: ["page", "location"] },
    virtualize: { control: "inline-radio", options: ["auto", true, false] },
  },
  decorators: [withWidth("max-w-64")],
};

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Each row is a link. `current` opens the way to the place on screen; a click on a closed
 * folder's name opens it too, and only the toggle or ← closes one.
 */
export const Playground: Story = {
  parameters: {
    docs: {
      source: {
        code: `<Tree
  aria-label="Files"
  items={files}
  current="src/components/button.tsx"
  defaultExpanded={["src/lib"]}
>
  ${FILE_ROW}
</Tree>`,
      },
    },
  },
};

/**
 * Places held in app state rather than in a URL: each row a `button` through `asChild`, the
 * current one marked as the location in view.
 */
export const Location: Story = {
  args: { currentToken: "location" },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <Tree {...args}>
        {(item, row) => (
          <TreeItem asChild>
            <button
              type="button"
              onClick={() => updateArgs({ current: item.id })}
            >
              {!row.branch ? (
                <FileIcon />
              ) : row.expanded ? (
                <FolderOpenIcon />
              ) : (
                <FolderIcon />
              )}
              <TreeLabel>{item.name}</TreeLabel>
            </button>
          </TreeItem>
        )}
      </Tree>
    );
  },
  parameters: {
    docs: {
      source: {
        code: `<Tree aria-label="Files" items={files} current={current} currentToken="location">
  {(item, row) => (
    <TreeItem asChild>
      <button type="button" onClick={() => setCurrent(item.id)}>
        {!row.branch ? <FileIcon /> : row.expanded ? <FolderOpenIcon /> : <FolderIcon />}
        <TreeLabel>{item.name}</TreeLabel>
      </button>
    </TreeItem>
  )}
</Tree>`,
      },
    },
  },
};

/** The open branches held by the app: `expanded`, and `onExpandedChange` to follow the reader. */
export const Controlled: Story = {
  args: {
    expanded: ["src", "test"],
    onExpandedChange: fn(),
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <Tree
        {...args}
        onExpandedChange={(expanded) => {
          updateArgs({ expanded });
          args.onExpandedChange?.(expanded);
        }}
      />
    );
  },
  parameters: {
    docs: {
      source: {
        code: `<Tree
  aria-label="Files"
  items={files}
  current="src/components/button.tsx"
  expanded={expanded}
  onExpandedChange={setExpanded}
>
  ${FILE_ROW}
</Tree>`,
      },
    },
  },
};

/** A section of a workspace: its children's ids under its own. */
const section = (id: string, children: FileNode[]): FileNode => ({
  id,
  name: id,
  section: id,
  children: children.map((c) => rebase(c, id)),
});

const WORKSPACE: FileNode[] = [
  section("web", [
    dir("src", [file("app.tsx"), file("routes.tsx")]),
    file("package.json"),
  ]),
  section("api", [
    dir("src", [file("db.ts"), file("server.ts")]),
    dir("test", [file("server.test.ts")]),
    file("package.json"),
  ]),
];

/**
 * A root with `section` heads the rows under it: its children stand as roots below a heading
 * that reads its text, as a workspace of several folders lists each. The arrows, typing a name
 * and Shift's range run across the sections and pass over the headings.
 */
export const Sections: Story = {
  args: {
    items: WORKSPACE,
    current: "web/src/app.tsx",
    defaultExpanded: ["api/src"],
  },
  parameters: {
    docs: {
      source: {
        code: `const workspace = [
  { id: "web", section: "web", children: webFiles },
  { id: "api", section: "api", children: apiFiles },
];

<Tree aria-label="Files" items={workspace} current="web/src/app.tsx">
  ${FILE_ROW}
</Tree>`,
      },
    },
  },
};

const LAZY: FileNode[] = [
  dir("src", [file("index.ts")]),
  { id: "node_modules", name: "node_modules", hasChildren: true },
  { id: "dist", name: "dist", hasChildren: true },
  file("package.json"),
];

/**
 * Folders marked `hasChildren` with no `children` yet: opening one asks the app for them, and a
 * loading row stands in until they come.
 */
export const Lazy: Story = {
  args: { items: LAZY, current: undefined, defaultExpanded: undefined },
  render: function Render(args) {
    const [items, setItems] = useState(args.items);
    const load = (expanded: string[]) => {
      for (const id of expanded) {
        const node = items.find((n) => n.id === id);
        if (!node?.hasChildren || node.children) continue;
        setTimeout(() => {
          setItems((now) =>
            now.map((n) =>
              n.id === id ? dir(id, [file("index.js"), file("index.d.ts")]) : n,
            ),
          );
        }, 600);
      }
    };
    return <Tree {...args} items={items} onExpandedChange={load} />;
  },
  parameters: {
    docs: {
      source: {
        code: `const [items, setItems] = useState(roots);

<Tree
  aria-label="Files"
  items={items}
  onExpandedChange={(expanded) => {
    for (const id of expanded) {
      const node = find(items, id);
      if (node?.hasChildren && !node.children) {
        fetchChildren(id).then((children) => setItems(withChildren(items, id, children)));
      }
    }
  }}
>
  ${FILE_ROW}
</Tree>`,
      },
    },
  },
};

/**
 * Typing keeps the files whose names hold the text, with the folders on the way to them opened;
 * clearing it brings back the folders as they were.
 */
export const Filter: Story = {
  render: function Render(args) {
    const [text, setText] = useState("");
    const filter = useMemo(() => {
      const needle = text.trim().toLowerCase();
      return needle
        ? (item: FileNode) => item.name.toLowerCase().includes(needle)
        : undefined;
    }, [text]);
    return (
      <div className="flex flex-col gap-2">
        <Input
          aria-label="Filter files"
          placeholder="Filter"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Tree {...args} filter={filter} />
      </div>
    );
  },
  parameters: {
    docs: {
      source: {
        code: `const [text, setText] = useState("");
const filter = text
  ? (item) => item.name.toLowerCase().includes(text.toLowerCase())
  : undefined;

<Input aria-label="Filter files" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
<Tree aria-label="Files" items={files} filter={filter}>
  ${FILE_ROW}
</Tree>`,
      },
    },
  },
};

/**
 * `filterMode` keeps every row while filtering: `expand` opens the folders on the way to each
 * match on top of the reader's own, `collapse` opens only those. A row's `match` says it
 * matches, here drawn with `MatchedText`. The reader opens and closes folders for the search
 * alone, and clearing it brings back the folders as they were.
 */
export const FilterMode: Story = {
  args: { filterMode: "expand" },
  argTypes: {
    filterMode: {
      control: "inline-radio",
      options: ["hide", "expand", "collapse"],
    },
  },
  render: function Render(args) {
    const [text, setText] = useState("utils");
    const filter = useMemo(() => {
      const needle = text.trim().toLowerCase();
      return needle
        ? (item: FileNode) => item.name.toLowerCase().includes(needle)
        : undefined;
    }, [text]);
    return (
      <div className="flex flex-col gap-2">
        <Input
          aria-label="Filter files"
          placeholder="Filter"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Tree {...args} filter={filter}>
          {(item, row) => (
            <TreeItem href={`#${item.id}`}>
              {!row.branch ? (
                <FileIcon />
              ) : row.expanded ? (
                <FolderOpenIcon />
              ) : (
                <FolderIcon />
              )}
              <TreeLabel>
                {row.match ? (
                  <MatchedText text={item.name} query={text.trim()} />
                ) : (
                  item.name
                )}
              </TreeLabel>
            </TreeItem>
          )}
        </Tree>
      </div>
    );
  },
  parameters: {
    docs: {
      source: {
        code: `const [text, setText] = useState("utils");
// A new function is a new search: memoize it.
const filter = useMemo(
  () => (text ? (item) => item.name.toLowerCase().includes(text.toLowerCase()) : undefined),
  [text],
);

<Input aria-label="Filter files" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
<Tree aria-label="Files" items={files} filter={filter} filterMode="expand">
  {(item, row) => (
    <TreeItem href={\`#\${item.id}\`}>
      {!row.branch ? <FileIcon /> : row.expanded ? <FolderOpenIcon /> : <FolderIcon />}
      <TreeLabel>
        {row.match ? <MatchedText text={item.name} query={text} /> : item.name}
      </TreeLabel>
    </TreeItem>
  )}
</Tree>`,
      },
    },
  },
};

/** About 2000 rows: 40 folders of 49 files. */
const LARGE: FileNode[] = Array.from({ length: 40 }, (_, d) =>
  dir(
    `package-${d + 1}`,
    Array.from({ length: 49 }, (_, f) => file(`module-${f + 1}.ts`)),
  ),
);

/**
 * Only the rows near the screen are mounted, the rest standing as empty space in the scroller:
 * `virtualize` turns it on or off, and by default a tree turns it on past a few hundred rows. The
 * current place, scrolled into sight, and the row with the focus stay mounted wherever they are.
 */
export const Virtualize: Story = {
  args: {
    items: LARGE,
    current: "package-20/module-25.ts",
    defaultExpanded: LARGE.map((n) => n.id),
    virtualize: true,
  },
  decorators: [withScroller(320)],
  parameters: {
    docs: {
      source: {
        code: `<div className="h-80 overflow-y-auto">
  <Tree
    aria-label="Files"
    items={packages}
    current="package-20/module-25.ts"
    defaultExpanded={packages.map((p) => p.id)}
    virtualize
  >
    ${FILE_ROW}
  </Tree>
</div>`,
      },
    },
  },
};

/** Three packages, three parts in each, three modules in each part, six files in each module. */
const NESTED: FileNode[] = ["app", "core", "plugins"].map((pkg) =>
  dir(
    pkg,
    ["src", "test", "docs"].map((part) =>
      dir(
        part,
        ["alpha", "beta", "gamma"].map((mod) =>
          dir(
            mod,
            Array.from({ length: 6 }, (_, f) => file(`${mod}-${f + 1}.ts`)),
          ),
        ),
      ),
    ),
  ),
);

const allBranches = (nodes: readonly FileNode[]): string[] =>
  nodes.flatMap((n) => (n.children ? [n.id, ...allBranches(n.children)] : []));

/**
 * `stickyBranches` keeps the folders above the rows on screen at the top of the scroller, one
 * under the other, so the reader always sees which folder the rows belong to; the next folder
 * pushes the last one out. A pin's toggle closes its folder and leaves it under the pointer.
 */
export const StickyBranches: Story = {
  args: {
    items: NESTED,
    current: undefined,
    defaultExpanded: allBranches(NESTED),
    stickyBranches: true,
  },
  decorators: [withScroller(320)],
  parameters: {
    docs: {
      source: {
        code: `<div className="h-80 overflow-y-auto">
  <Tree aria-label="Files" items={files} defaultExpanded={folders} stickyBranches>
    ${FILE_ROW}
  </Tree>
</div>`,
      },
    },
  },
};

/** The tree with node `id` given by `change`, or taken out where it returns nothing. */
function edit(
  nodes: readonly FileNode[],
  id: string,
  change: (node: FileNode) => FileNode | undefined,
): FileNode[] {
  return nodes.flatMap((node) => {
    if (node.id === id) return change(node) ?? [];
    return node.children
      ? [{ ...node, children: edit(node.children, id, change) }]
      : [node];
  });
}

/** The tree with `item` taken from its place and put where `target` says. */
/**
 * F2 on the focused row, or a call to `handle.rename`, opens a field over its name. Enter or
 * leaving the field gives the name to `onRename`, which changes the items; Escape puts it back.
 * `validateName` says why a name will not do.
 */
export const Rename: Story = {
  args: {
    onRename: fn(),
    validateName: (_, name) =>
      name.includes("/") ? "A name cannot contain “/”." : undefined,
  },
  render: function Render(args) {
    const [items, setItems] = useState(args.items);
    return (
      <Tree
        {...args}
        items={items}
        onRename={(item, name) => {
          setItems((now) => edit(now, item.id, (n) => ({ ...n, name })));
          args.onRename?.(item, name);
        }}
      />
    );
  },
};

const OUTLINE: FileNode[] = [
  file("Introduction"),
  dir("Getting started", [file("Install"), file("First steps")]),
  dir("Guides", [file("Forms"), file("Tables"), file("Navigation")]),
  file("Changelog"),
];

/**
 * A tree the reader orders by hand: a row dragged onto another goes before it, into it or after
 * it by the pointer's height, and `onMove` puts it there, which `moveNodes` does for plain
 * objects. Ctrl+X and Ctrl+V move the focused row without a pointer.
 */
export const Move: Story = {
  args: {
    "aria-label": "Outline",
    items: OUTLINE,
    current: undefined,
    defaultExpanded: ["Getting started", "Guides"],
    onMove: fn(),
  },
  render: function Render(args) {
    const [items, setItems] = useState(args.items);
    return (
      <Tree
        {...args}
        items={items}
        onMove={(moved, target) => {
          setItems((now) => moveNodes(now, moved, target));
          args.onMove?.(moved, target);
        }}
      />
    );
  },
  parameters: {
    docs: {
      source: {
        code: `const [items, setItems] = useState(outline);

<Tree
  aria-label="Outline"
  items={items}
  defaultExpanded={["Getting started", "Guides"]}
  onMove={(moved, target) => setItems((now) => moveNodes(now, moved, target))}
>
  ${FILE_ROW}
</Tree>`,
      },
    },
  },
};

/**
 * `menu` draws a ⋯ button at the end of the current row, the focused one and the one under the
 * pointer, and of every row on a touch screen; Shift+F10 opens it on the focused row. A right
 * click stays the link's.
 */
export const Menu: Story = {
  args: { onRename: fn(), onMove: fn() },
  render: function Render(args) {
    const [items, setItems] = useState(args.items);
    return (
      <Tree
        {...args}
        items={items}
        onRename={(item, name) => {
          setItems((now) => edit(now, item.id, (n) => ({ ...n, name })));
          args.onRename?.(item, name);
        }}
        onMove={(moved, target) => {
          setItems((now) => moveNodes(now, moved, target));
          args.onMove?.(moved, target);
        }}
        menu={(item, actions) => (
          <>
            <DropdownMenuItem
              disabled={!actions.rename}
              onSelect={actions.rename}
            >
              Rename
              <DropdownMenuShortcut>F2</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!actions.cut} onSelect={actions.cut}>
              Cut
              <DropdownMenuShortcut>Ctrl+X</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!actions.paste}
              onSelect={actions.paste}
            >
              Paste
              <DropdownMenuShortcut>Ctrl+V</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() =>
                setItems((now) => edit(now, item.id, () => undefined))
              }
            >
              Delete
            </DropdownMenuItem>
          </>
        )}
      />
    );
  },
};

/**
 * `selectable`: the pointer on a row's icon draws a checkbox there, and a click on it selects the
 * row; a press on it dragged down the icons selects every row it crosses, from a selected row
 * deselects them. Space toggles the focused row and Shift with the arrows extends from it.
 * Dragging a selected row takes the whole selection along, and so do Ctrl+X and the row's menu,
 * whose Select is how a touch screen starts.
 */
export const Selection: Story = {
  args: {
    "aria-label": "Outline",
    items: OUTLINE,
    current: undefined,
    defaultExpanded: ["Getting started", "Guides"],
    selectable: true,
    selected: ["Guides/Forms", "Guides/Tables"],
    onSelectedChange: fn(),
    onMove: fn(),
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    const [items, setItems] = useState(args.items);
    return (
      <Tree
        {...args}
        items={items}
        onSelectedChange={(selected) => {
          updateArgs({ selected });
          args.onSelectedChange?.(selected);
        }}
        onMove={(moved, target) => {
          setItems((now) => moveNodes(now, moved, target));
          args.onMove?.(moved, target);
        }}
        menu={(_, actions) => (
          <>
            {actions.select && (
              <DropdownMenuItem onSelect={actions.select}>
                Select
                <DropdownMenuShortcut>Space</DropdownMenuShortcut>
              </DropdownMenuItem>
            )}
            {actions.deselect && (
              <DropdownMenuItem onSelect={actions.deselect}>
                Deselect
                <DropdownMenuShortcut>Space</DropdownMenuShortcut>
              </DropdownMenuItem>
            )}
            {actions.clearSelection && (
              <DropdownMenuItem onSelect={actions.clearSelection}>
                Clear selection
                <DropdownMenuShortcut>Esc</DropdownMenuShortcut>
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={!actions.cut} onSelect={actions.cut}>
              {actions.items.length > 1
                ? `Cut ${actions.items.length} items`
                : "Cut"}
              <DropdownMenuShortcut>Ctrl+X</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={!actions.paste}
              onSelect={actions.paste}
            >
              Paste
              <DropdownMenuShortcut>Ctrl+V</DropdownMenuShortcut>
            </DropdownMenuItem>
          </>
        )}
      />
    );
  },
  parameters: {
    docs: {
      source: {
        code: `const [items, setItems] = useState(outline);
const [selected, setSelected] = useState(["Guides/Forms", "Guides/Tables"]);

<Tree
  aria-label="Outline"
  items={items}
  defaultExpanded={["Getting started", "Guides"]}
  selectable
  selected={selected}
  onSelectedChange={setSelected}
  onMove={(moved, target) => setItems((now) => moveNodes(now, moved, target))}
  menu={(item, actions) => (
    <>
      {actions.select && <DropdownMenuItem onSelect={actions.select}>Select</DropdownMenuItem>}
      {actions.deselect && <DropdownMenuItem onSelect={actions.deselect}>Deselect</DropdownMenuItem>}
      {actions.clearSelection && (
        <DropdownMenuItem onSelect={actions.clearSelection}>Clear selection</DropdownMenuItem>
      )}
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={!actions.cut} onSelect={actions.cut}>
        {actions.items.length > 1 ? \`Cut \${actions.items.length} items\` : "Cut"}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!actions.paste} onSelect={actions.paste}>Paste</DropdownMenuItem>
    </>
  )}
>
  ${FILE_ROW}
</Tree>`,
      },
    },
  },
};

/** Ten levels, every one open: the indent and the guides at depth. */
function deep(level: number, path: string): FileNode[] {
  const name = `level-${level}`;
  const id = `${path}/${name}`;
  if (level === 10) return [{ id, name: "leaf.txt" }];
  return [
    { id, name, children: deep(level + 1, id) },
    { id: `${id}.txt`, name: `${name}.txt` },
  ];
}
const DEEP = deep(1, "");

export const Deep: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    items: DEEP,
    current: undefined,
    defaultExpanded: DEEP.flatMap(function ids(n): string[] {
      return n.children ? [n.id, ...n.children.flatMap(ids)] : [];
    }),
  },
};

/** About 2000 rows in a box that scrolls, virtualized as `"auto"` has it. */
export const Large: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    items: LARGE,
    current: "package-20/module-25.ts",
    defaultExpanded: LARGE.map((n) => n.id),
  },
  decorators: [withScroller(480)],
};

export const LongLabels: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    items: [
      dir("a-directory-whose-name-runs-on-well-past-the-width-of-the-pane", [
        file("and-a-file-inside-it-with-a-name-just-as-long-as-its-parent.tsx"),
      ]),
      file("short.ts"),
    ],
    current:
      "a-directory-whose-name-runs-on-well-past-the-width-of-the-pane/and-a-file-inside-it-with-a-name-just-as-long-as-its-parent.tsx",
  },
};

/** A matrix's rows: a `bare` one leads with its label, as a row with no icon does. */
const matrixRow = (item: FileNode, row: TreeRowState) =>
  item.bare ? (
    <TreeItem href={`#${item.id}`}>
      <TreeLabel>{item.name}</TreeLabel>
    </TreeItem>
  ) : (
    fileRow(item, row)
  );

const matrixMenu = () => <DropdownMenuItem>Open in a new tab</DropdownMenuItem>;

const MATRIX_REST: FileNode[] = [
  dir("src", [
    dir("components", [file("button.tsx"), file("dialog.tsx")]),
    dir("hooks", [file("use-media-query.ts")]),
    { id: "node_modules", name: "node_modules", hasChildren: true },
  ]),
  file("package.json"),
];

const MATRIX_SELECTED: FileNode[] = [
  dir("Drafts", [
    file("Proposal.md"),
    file("Notes.md"),
    { ...file("Ideas"), bare: true },
    { ...file("Someday"), bare: true },
    file("Budget.xlsx"),
  ]),
];

const MATRIX_GUIDE: FileNode[] = [
  file("Overview"),
  dir("Guides", [file("Forms")]),
  file("Glossary"),
];

const MATRIX_MAIL: FileNode[] = [
  dir("Inbox", [file("Receipt.pdf")]),
  dir("Sent", [file("Reply.eml")]),
  file("Trash"),
];

const MATRIX_SECTIONS: FileNode[] = [
  section("Website", [
    dir("pages", [file("home.tsx")]),
    file("site.config.ts"),
  ]),
  section("Backend", [dir("routes", [file("users.ts")]), file("db.ts")]),
];

const MATRIX_BOOK: FileNode[] = [
  file("Preface"),
  dir("Chapters", [file("Chapter one")]),
  file("Index"),
];

const MATRIX_COOKBOOK: FileNode[] = [
  file("Welcome"),
  dir("Recipes", [file("Soup")]),
  file("Credits"),
];

/** A heading, two levels of branches and enough rows under them to scroll past. */
const MATRIX_PINS: FileNode[] = [
  section("Monorepo", [
    dir("server", [
      dir(
        "handlers",
        Array.from({ length: 6 }, (_, i) => file(`handler-${i + 1}.ts`)),
      ),
      dir(
        "fixtures",
        Array.from({ length: 4 }, (_, i) => file(`fixture-${i + 1}.json`)),
      ),
    ]),
    file("server.json"),
    file("README.md"),
  ]),
];

const volume = (n: number) =>
  dir(
    `part-${n}`,
    Array.from({ length: 9 }, (_, i) => file(`part-${n}-${i + 1}.md`)),
  );

/** 64 rows, the second heading and a branch loading a few rows above the current one. */
const MATRIX_VOLUMES: FileNode[] = [
  section("Older", [1, 2, 3, 4].map(volume)),
  section("Newer", [
    { id: "incoming", name: "incoming", hasChildren: true },
    volume(5),
    volume(6),
  ]),
];

const MATRIX_JOURNAL: FileNode[] = [
  dir("Journal", [file("Monday.md")]),
  file("Plans.md"),
];

/** The row, or the heading, `el` stands in. */
function rowOf(el: Element): HTMLElement {
  const row = el.closest<HTMLElement>(
    "[data-slot=tree-row], [data-slot=tree-heading]",
  );
  if (!row) throw new Error(`${el.textContent} stands in no row`);
  return row;
}

/** A drag of `item` started from a play, which leaves the row's image in the body. */
function startDrag(item: Element) {
  const data = new DataTransfer();
  const rect = item.getBoundingClientRect();
  item.dispatchEvent(
    new DragEvent("dragstart", {
      bubbles: true,
      cancelable: true,
      dataTransfer: data,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    }),
  );
  return data;
}

/** That drag over `target`, `part` of the way down it: with no dragleave after it, it holds. */
function holdDrag(target: Element, data: DataTransfer, part: number) {
  const rect = target.getBoundingClientRect();
  target.dispatchEvent(
    new DragEvent("dragover", {
      bubbles: true,
      cancelable: true,
      dataTransfer: data,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height * part,
    }),
  );
}

/** A mouse come to rest on `item`'s icon. */
function pointAtIcon(item: Element) {
  const icon = item.querySelector("svg");
  if (!icon) throw new Error(`${item.textContent} has no icon`);
  const rect = icon.getBoundingClientRect();
  icon.dispatchEvent(
    new PointerEvent("pointermove", {
      bubbles: true,
      pointerType: "mouse",
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    }),
  );
}

/**
 * `MATRIX_PINS` scrolled five rows down in its scroller, mid-way through its rows, where its
 * heading and both branches above pin.
 */
async function pinThree(tree: HTMLElement) {
  const scroller = tree.parentElement;
  const row = tree.querySelector("[data-slot=tree-row]");
  if (!scroller || !row) throw new Error("no scroller round the tree");
  scroller.scrollTop = 5 * row.getBoundingClientRect().height;
  await waitFor(() =>
    expect(tree.querySelectorAll("[data-slot=tree-pin]")).toHaveLength(3),
  );
}

/**
 * Every state a row draws, ten trees in four columns. At rest: the current row and its ⋯, open
 * and closed branches with their counts, and a branch loading; selected rows, one of them
 * current and one whose label leads, a label leading on a row not selected, and the mouse on a
 * row's icon; a branch cut, the focus gone from it. Drags held: into a section by its heading,
 * into an open branch with two selected rows on the image and their count, before the first row
 * and after the last. A heading and two branches pinned over a scrolled tree; a virtual tree's
 * rows between its gaps, a heading and a branch loading among them; and a name turned down in the
 * rename field, its message under it.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: {
    onMove: fn(),
    onRename: fn(),
    validateName: (_, name) =>
      name.includes("/") ? "A name cannot contain “/”." : undefined,
  },
  render: (args) => (
    // Wider than the page's cap, and every drag held a few rows below the window's top: a drag
    // held still within 40px of the window's edge scrolls the page every frame.
    <div className="flex w-max items-start gap-6">
      <div className="flex w-64 flex-col gap-6">
        <Tree
          aria-label="At rest"
          items={MATRIX_REST}
          current="src/components/button.tsx"
          defaultExpanded={["src/node_modules"]}
          menu={matrixMenu}
        >
          {matrixRow}
        </Tree>
        <Tree
          aria-label="Drop before the first row"
          items={MATRIX_BOOK}
          onMove={args.onMove}
        >
          {matrixRow}
        </Tree>
      </div>
      <div className="flex w-64 flex-col gap-6">
        <Tree
          aria-label="Selected"
          items={MATRIX_SELECTED}
          current="Drafts/Notes.md"
          selectable
          defaultSelected={[
            "Drafts/Proposal.md",
            "Drafts/Notes.md",
            "Drafts/Ideas",
          ]}
        >
          {matrixRow}
        </Tree>
        <Tree
          aria-label="Drop into an open branch"
          items={MATRIX_GUIDE}
          defaultExpanded={["Guides"]}
          selectable
          defaultSelected={["Overview", "Glossary"]}
          onMove={args.onMove}
        >
          {matrixRow}
        </Tree>
        <Tree aria-label="Cut" items={MATRIX_MAIL} onMove={args.onMove}>
          {matrixRow}
        </Tree>
      </div>
      <div className="flex w-64 flex-col gap-6">
        <Tree
          aria-label="Drop into a section"
          items={MATRIX_SECTIONS}
          onMove={args.onMove}
        >
          {matrixRow}
        </Tree>
        <Tree
          aria-label="Drop after the last row"
          items={MATRIX_COOKBOOK}
          onMove={args.onMove}
        >
          {matrixRow}
        </Tree>
      </div>
      <div className="flex w-64 flex-col gap-6">
        <div className="h-60 overflow-y-auto">
          <Tree
            aria-label="Pinned branches"
            items={MATRIX_PINS}
            defaultExpanded={allBranches(MATRIX_PINS)}
            stickyBranches
            menu={matrixMenu}
          >
            {matrixRow}
          </Tree>
        </div>
        <div className="h-50 overflow-y-auto">
          <Tree
            aria-label="Virtual"
            items={MATRIX_VOLUMES}
            current="Newer/part-5/part-5-1.md"
            defaultExpanded={[...allBranches(MATRIX_VOLUMES), "Newer/incoming"]}
            virtualize
            // Its loading row named apart from the first tree's, as the probe pairs rows by name.
            loadingLabel="Loading incoming volumes…"
          >
            {matrixRow}
          </Tree>
        </div>
        <Tree
          aria-label="Rename"
          items={MATRIX_JOURNAL}
          defaultExpanded={["Journal"]}
          onRename={args.onRename}
          validateName={args.validateName}
        >
          {matrixRow}
        </Tree>
      </div>
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const tree = (name: string) => canvas.getByRole("tree", { name });
    const item = (of: string, name: string | RegExp) =>
      within(tree(of)).getByRole("treeitem", { name });

    // First, as it takes the focus, which the rename at the end takes away: a cut outlasts it.
    const sent = item("Cut", /^Sent/);
    sent.focus();
    await userEvent.keyboard("{Control>}x{/Control}");
    await waitFor(() => expect(rowOf(sent)).toHaveAttribute("data-cut"));

    const backend = rowOf(
      within(tree("Drop into a section")).getByText("Backend"),
    );
    holdDrag(
      backend,
      startDrag(item("Drop into a section", "site.config.ts")),
      0.5,
    );
    await waitFor(() => expect(backend).toHaveAttribute("data-drop-target"));

    const guides = rowOf(item("Drop into an open branch", /^Guides/));
    holdDrag(
      guides,
      startDrag(item("Drop into an open branch", "Overview")),
      0.5,
    );
    await waitFor(() => expect(guides).toHaveAttribute("data-drop-target"));

    const preface = rowOf(item("Drop before the first row", "Preface"));
    holdDrag(
      preface,
      startDrag(item("Drop before the first row", "Index")),
      0.25,
    );
    await waitFor(() => expect(preface).toHaveAttribute("data-drop-edge"));

    const credits = rowOf(item("Drop after the last row", "Credits"));
    holdDrag(
      credits,
      startDrag(item("Drop after the last row", "Welcome")),
      0.75,
    );
    await waitFor(() => expect(credits).toHaveAttribute("data-drop-edge"));

    const budget = item("Selected", "Budget.xlsx");
    pointAtIcon(budget);
    await waitFor(() =>
      expect(rowOf(budget)).toHaveAttribute("data-icon-hover"),
    );

    await pinThree(tree("Pinned branches"));

    item("Rename", /^Journal/).focus();
    await userEvent.keyboard("{F2}");
    const field = await within(tree("Rename")).findByRole("textbox", {
      name: "Rename Journal",
    });
    await userEvent.clear(field);
    await userEvent.keyboard("Journal/2026");
    await within(canvasElement.ownerDocument.body).findByText(
      "A name cannot contain “/”.",
    );
  },
};

/**
 * `Matrix` read from the right: a level steps left, a closed toggle points left, into its row, and
 * the counts, the line of a drop, the checkboxes and the rename field stand the other way round.
 */
export const MatrixRightToLeft: Story = {
  tags: ["edge", "!autodocs"],
  parameters: Matrix.parameters,
  args: Matrix.args,
  render: Matrix.render,
  play: Matrix.play,
  decorators: [withRtl],
};

/** A row's ⋯ menu held open, on a row neither current nor focused. */
export const MatrixMenu: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: Menu.args,
  render: Menu.render,
  play: async ({ canvas, canvasElement }) => {
    // Pressed rather than clicked: the ⋯ of a row the pointer is not on is hidden, out of a
    // pointer's reach. Found by its label, as what is hidden has no name.
    fireEvent.pointerDown(canvas.getByLabelText("Actions for utils.ts"));
    await within(canvasElement.ownerDocument.body).findByRole("menu");
  },
};

/**
 * A heading and two branches pinned over a scrolled tree, the last branch's own row, under its
 * pin, focused from the keys: the row takes the focus and its ⋯, the pin the ring it cannot show.
 */
export const MatrixFocused: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    items: MATRIX_PINS,
    current: undefined,
    defaultExpanded: allBranches(MATRIX_PINS),
    stickyBranches: true,
    menu: matrixMenu,
  },
  decorators: [withScroller(240)],
  play: async ({ canvas, userEvent }) => {
    const tree = canvas.getByRole("tree", { name: "Files" });
    await pinThree(tree);
    canvas
      .getByRole("treeitem", { name: /^handlers/ })
      .focus({ preventScroll: true });
    // A key shows the focus, whatever the browser made of the script's.
    await userEvent.keyboard("{Shift}");
    await waitFor(() =>
      expect(
        tree.querySelector("[data-slot=tree-pin] [data-focus-visible]"),
      ).not.toBeNull(),
    );
  },
};
