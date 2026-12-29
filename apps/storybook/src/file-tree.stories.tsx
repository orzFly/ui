import { MIXED_NAMES } from "@orz/fixtures/names.ts";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@orz/ui/components/dropdown-menu";
import {
  FileStatusMark,
  FileTree,
  FileTreeItem,
} from "@orz/ui/components/file-tree";
import { Input } from "@orz/ui/components/input";
import type { TreeHandle } from "@orz/ui/components/tree";
import {
  type FileNode,
  type FileRowStatus,
  type FileStatus,
  movePath,
} from "@orz/ui/lib/file-tree";
import { isPlainClick } from "@orz/ui/lib/link";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { KeyRoundIcon, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { expect, fn, waitFor } from "storybook/test";
import { argsUpdater } from "./args.ts";
import { withScroller, withWidth } from "./decorators.tsx";

const PATHS = [
  ".github/workflows/ci.yml",
  ".env.local",
  ".gitignore",
  "LICENSE",
  "README.md",
  "package.json",
  "pnpm-lock.yaml",
  "config/deploy.json",
  "config/flags.json",
  "dist/bundle.zip",
  "docs/assets/logo.svg",
  "docs/assets/sprite.png",
  "docs/appendix.md",
  "docs/guide.md",
  "docs/old-guide.md",
  "docs/paper.pdf",
  "packages/client/src/fetch-task.ts",
  "packages/client/src/index.ts",
  "packages/client/src/retry.ts",
  "packages/client/src/types.d.ts",
  "packages/client/test/retry.test.ts",
  "packages/client/package.json",
  "scripts/",
  "test/fixtures/media/clip.webm",
  "test/fixtures/media/tone.ogg",
];

const STATUS: Record<string, FileStatus> = {
  ".env.local": "untracked",
  "dist/": "ignored",
  "docs/old-guide.md": "deleted",
  "packages/client/src/fetch-task.ts": "modified",
  "packages/client/src/retry.ts": "added",
  "packages/client/test/retry.test.ts": "renamed",
  "README.md": "modified",
};

const ROW = `{(file) => <FileTreeItem href={\`#\${file.path}\`} />}`;

const meta = {
  title: "ui/FileTree",
  component: FileTree,
  parameters: { guidelines: "/guidelines/patterns/navigation/" },
  args: {
    "aria-label": "Files",
    paths: PATHS,
    current: "packages/client/src/retry.ts",
    children: () => null,
  },
  argTypes: {
    filterMode: {
      control: "inline-radio",
      options: ["hide", "expand", "collapse"],
    },
    virtualize: { control: "inline-radio", options: ["auto", true, false] },
    children: { control: false },
  },
  decorators: [withWidth("max-w-72")],
  // Each row a link to its path; a plain click also makes it the current file.
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    return (
      <FileTree {...args}>
        {(file) => (
          <FileTreeItem
            href={`#${file.path}`}
            onClick={(event) => {
              if (isPlainClick(event)) updateArgs({ current: file.path });
            }}
          />
        )}
      </FileTree>
    );
  },
} satisfies Meta<typeof FileTree>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Paths in, a tree out: folders first in natural order, each row a link with its file type's
 * icon. `current` opens the way to the file on screen.
 */
export const Playground: Story = {
  parameters: {
    docs: {
      source: {
        code: `<FileTree aria-label="Files" paths={paths} current="packages/client/src/retry.ts">
  ${ROW}
</FileTree>`,
      },
    },
  },
};

/**
 * `status` by path: a letter at the row's end and the name in the status's colour, a dot on a
 * folder holding a change, and an ignored folder's files faded with it.
 */
export const Status: Story = {
  args: {
    status: STATUS,
    defaultExpanded: ["docs", "packages/client/test", "dist"],
  },
  parameters: {
    docs: {
      source: {
        code: `<FileTree
  aria-label="Files"
  paths={paths}
  current="packages/client/src/retry.ts"
  status={{
    "packages/client/src/retry.ts": "added",
    "packages/client/src/fetch-task.ts": "modified",
    "docs/old-guide.md": "deleted",
    ".env.local": "untracked",
    "dist/": "ignored",
  }}
>
  ${ROW}
</FileTree>`,
      },
    },
  },
};

/** `flatten: false` keeps a row per folder where the default merges a chain of lone ones. */
export const Flatten: Story = {
  args: {
    flatten: false,
    defaultExpanded: [".github", "test", "test/fixtures"],
  },
  parameters: {
    docs: {
      source: {
        code: `<FileTree aria-label="Files" paths={paths} flatten={false}>
  ${ROW}
</FileTree>`,
      },
    },
  },
};

/**
 * `sections` heads a section with each folder's path, holding what lies under it; the paths under
 * none stay above the first. The rows run on as one list from section to section.
 */
export const Sections: Story = {
  args: {
    sections: ["packages/client/", "docs/"],
    status: STATUS,
    defaultExpanded: ["packages/client/src"],
  },
  parameters: {
    docs: {
      source: {
        code: `<FileTree
  aria-label="Files"
  paths={paths}
  sections={["packages/client/", "docs/"]}
  current="packages/client/src/retry.ts"
>
  ${ROW}
</FileTree>`,
      },
    },
  },
};

/**
 * `query` filters by path, the matching text marked; `filterMode` says what becomes of the rest:
 * `hide` leaves the matches and their folders, `expand` keeps every row and opens the folders on
 * the way to a match, `collapse` opens only those.
 */
export const Search: Story = {
  args: { query: "retry", filterMode: "hide", status: STATUS },
  render: function Render(args) {
    const [query, setQuery] = useState(args.query ?? "");
    useEffect(() => setQuery(args.query ?? ""), [args.query]);
    return (
      <div className="flex flex-col gap-2">
        <Input
          aria-label="Filter files"
          placeholder="Filter"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <FileTree {...args} query={query}>
          {(file) => <FileTreeItem href={`#${file.path}`} />}
        </FileTree>
      </div>
    );
  },
  parameters: {
    docs: {
      source: {
        code: `const [query, setQuery] = useState("retry");

<Input aria-label="Filter files" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={query} onChange={(e) => setQuery(e.target.value)} />
<FileTree aria-label="Files" paths={paths} query={query} filterMode="hide">
  ${ROW}
</FileTree>`,
      },
    },
  },
};

/**
 * A router's link through `asChild`: the row draws its icon, name and status inside the link
 * the router renders.
 */
export const RouterLink: Story = {
  args: { status: STATUS },
  render: function Render(args) {
    return (
      <FileTree {...args}>
        {(file) => (
          <FileTreeItem asChild>
            {/* biome-ignore lint/a11y/useAnchorContent: FileTreeItem draws the icon, name and status inside it */}
            <a href={`#/repo/${file.path}`} />
          </FileTreeItem>
        )}
      </FileTree>
    );
  },
  parameters: {
    docs: {
      source: {
        code: `<FileTree aria-label="Files" paths={paths} current={path} status={status}>
  {(file) => (
    <FileTreeItem asChild>
      <Link to="/repo/$" params={{ _splat: file.path }} />
    </FileTreeItem>
  )}
</FileTree>`,
      },
    },
  },
};

/** About 3000 files in 60 folders, every folder open. */
const LARGE = Array.from(
  { length: 3000 },
  (_, i) =>
    `packages/package-${(i % 12) + 1}/src/module-${(i % 5) + 1}/file-${i + 1}.ts`,
);
const LARGE_OPEN = [
  "packages/",
  ...Array.from({ length: 12 }, (_, p) => [
    `packages/package-${p + 1}/src/`,
    ...Array.from(
      { length: 5 },
      (_, m) => `packages/package-${p + 1}/src/module-${m + 1}/`,
    ),
  ]).flat(),
];

/**
 * `stickyBranches` keeps the folders above the rows on screen at the top of the scroller, so the
 * reader always sees which folder the files belong to; the next folder pushes the last one out.
 */
export const StickyBranches: Story = {
  args: {
    paths: LARGE,
    current: undefined,
    defaultExpanded: LARGE_OPEN,
    stickyBranches: true,
  },
  decorators: [withScroller(320)],
  parameters: {
    docs: {
      source: {
        code: `<div className="h-80 overflow-y-auto">
  <FileTree aria-label="Files" paths={paths} defaultExpanded={folders} stickyBranches>
    ${ROW}
  </FileTree>
</div>`,
      },
    },
  },
};

/**
 * `paths`, `status` and `sections` with every path in them carried along each `[from, to]` in
 * turn.
 */
function carried(
  paths: readonly string[],
  status: Readonly<Record<string, FileStatus>>,
  sections: readonly string[] | undefined,
  moves: readonly (readonly [string, string])[],
) {
  const carry = (path: string) =>
    moves.reduce((p, [from, to]) => movePath(p, from, to), path);
  return {
    paths: paths.map(carry),
    status: Object.fromEntries(
      Object.entries(status).map(([path, s]) => [carry(path), s]),
    ),
    sections: sections?.map(carry),
  };
}

/**
 * F2 renames a file in place, with its name up to the extension selected; a file or a folder
 * dragged onto a folder, or onto a file in it, moves there, and Ctrl+X and Ctrl+V do the same
 * without a pointer. `selectable` lets the reader select several, by their icons (a click, or a
 * drag down them), Space or the menu, and move them as one. The ⋯ menu holds it all. Each hands
 * over the paths before and after, which `movePath` applies to `paths`, `status` and `sections`.
 */
export const Editing: Story = {
  args: {
    status: STATUS,
    defaultExpanded: ["docs"],
    selectable: true,
    onRename: fn(),
    onMove: fn(),
  },
  render: function Render(args, context) {
    const updateArgs = argsUpdater(context);
    const [files, setFiles] = useState({
      paths: args.paths,
      status: args.status ?? {},
      sections: args.sections,
    });
    const change = (moves: readonly (readonly [string, string])[]) => {
      setFiles((now) => carried(now.paths, now.status, now.sections, moves));
      const { current } = args;
      if (current !== undefined)
        updateArgs({
          current: moves.reduce(
            (p, [from, to]) => movePath(p, from, to),
            current,
          ),
        });
    };
    return (
      <FileTree
        {...args}
        paths={files.paths}
        status={files.status}
        sections={files.sections}
        onRename={(from, to) => {
          change([[from, to]]);
          args.onRename?.(from, to);
        }}
        onMove={(moves) => {
          change(moves);
          args.onMove?.(moves);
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
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!actions.rename}
              onSelect={actions.rename}
            >
              Rename
              <DropdownMenuShortcut>F2</DropdownMenuShortcut>
            </DropdownMenuItem>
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
      >
        {(file) => (
          <FileTreeItem
            href={`#${file.path}`}
            onClick={(event) => {
              if (isPlainClick(event)) updateArgs({ current: file.path });
            }}
          />
        )}
      </FileTree>
    );
  },
  parameters: {
    docs: {
      source: {
        code: `const [paths, setPaths] = useState(initialPaths);
const [status, setStatus] = useState(initialStatus);
const carry = (moves) => (path) =>
  moves.reduce((p, [from, to]) => movePath(p, from, to), path);
const change = (moves) => {
  setPaths((paths) => paths.map(carry(moves)));
  setStatus((status) =>
    Object.fromEntries(
      Object.entries(status).map(([path, s]) => [carry(moves)(path), s]),
    ),
  );
};

<FileTree
  aria-label="Files"
  paths={paths}
  status={status}
  selectable
  onRename={(from, to) => change([[from, to]])}
  onMove={change}
  menu={(file, actions) => (
    <>
      {actions.select && <DropdownMenuItem onSelect={actions.select}>Select</DropdownMenuItem>}
      {actions.deselect && <DropdownMenuItem onSelect={actions.deselect}>Deselect</DropdownMenuItem>}
      <DropdownMenuSeparator />
      <DropdownMenuItem disabled={!actions.rename} onSelect={actions.rename}>Rename</DropdownMenuItem>
      <DropdownMenuItem disabled={!actions.cut} onSelect={actions.cut}>Cut</DropdownMenuItem>
      <DropdownMenuItem disabled={!actions.paste} onSelect={actions.paste}>Paste</DropdownMenuItem>
    </>
  )}
>
  ${ROW}
</FileTree>`,
      },
    },
  },
};

export const Large: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    paths: LARGE,
    current: "packages/package-6/src/module-3/file-1498.ts",
    defaultExpanded: LARGE_OPEN,
  },
  decorators: [withScroller(480)],
};

export const LongNames: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    paths: [
      "a-folder-whose-name-runs-on-well-past-the-width-of-the-pane/another-folder-just-as-long-inside-it/and-a-file-with-a-name-just-as-long-as-its-parents.tsx",
      "short.ts",
    ],
    status: {
      "a-folder-whose-name-runs-on-well-past-the-width-of-the-pane/another-folder-just-as-long-inside-it/and-a-file-with-a-name-just-as-long-as-its-parents.tsx":
        "modified",
    },
    current:
      "a-folder-whose-name-runs-on-well-past-the-width-of-the-pane/another-folder-just-as-long-inside-it/and-a-file-with-a-name-just-as-long-as-its-parents.tsx",
  },
};

/** Twelve folders deep, with a sibling at each level so none merge. */
export const DeepPath: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    paths: Array.from({ length: 12 }, (_, level) => {
      const folder = Array.from(
        { length: level + 1 },
        (_, k) => `level-${k + 1}`,
      ).join("/");
      return `${folder}/notes-${level + 1}.md`;
    }),
    current:
      "level-1/level-2/level-3/level-4/level-5/level-6/level-7/level-8/level-9/level-10/level-11/level-12/notes-12.md",
  },
};

export const SingleFile: Story = {
  tags: ["edge", "!autodocs"],
  args: { paths: ["README.md"], current: undefined },
};

/** The matrix's trees, no row's name in two of them. */
const MATRIX = {
  renaming: {
    paths: [
      ".github/workflows/ci.yml",
      ".github/workflows/release.yml",
      "CHANGELOG.md",
    ],
    status: {
      ".github/workflows/ci.yml": "modified",
      "CHANGELOG.md": "deleted",
    },
  },
  cut: {
    paths: ["config/app.yml", "config/base.yml", "config/local.yml"],
    status: { "config/app.yml": "modified", "config/local.yml": "ignored" },
  },
  filtered: {
    paths: [
      "packages/server/routes/app.ts",
      "packages/server/routes/db.ts",
      "packages/server/package.json",
    ],
    status: {
      "packages/server/routes/app.ts": "added",
      "packages/server/package.json": "modified",
    },
  },
  ignored: {
    paths: ["keys/deploy.pem", "keys/notes.txt", "keys/token.json"],
    status: { "keys/": "ignored" },
  },
  every: {
    paths: [
      "cache/index.bin",
      "cache/pages.bin",
      "logs/app.log",
      "src/legacy.ts",
      "src/notes.md",
      "src/router.ts",
      "src/secrets.env",
      "src/store.ts",
      "src/view.tsx",
      "README.txt",
    ],
    status: {
      "cache/": "ignored",
      "logs/": "ignored",
      "src/legacy.ts": "deleted",
      "src/notes.md": "untracked",
      "src/router.ts": "added",
      "src/secrets.env": "ignored",
      "src/store.ts": "modified",
      "src/view.tsx": "renamed",
    },
  },
  pinned: {
    paths: [
      ...Array.from(
        { length: 10 },
        (_, i) => `web/vendor/lib/chunk-${String(i + 1).padStart(2, "0")}.js`,
      ),
      "web/vendor/LICENSE",
      "web/index.html",
    ],
    status: { "web/vendor/": "ignored", "web/index.html": "modified" },
  },
} satisfies Record<
  string,
  { paths: readonly string[]; status: Record<string, FileStatus> }
>;

const MATRIX_ICONS: Readonly<Record<string, LucideIcon | null>> = {
  "keys/deploy.pem": KeyRoundIcon,
  "keys/notes.txt": null,
};

const MARKS: readonly (readonly [FileRowStatus, string])[] = [
  ["added", "Added"],
  ["modified", "Modified"],
  ["deleted", "Deleted"],
  ["renamed", "Renamed"],
  ["untracked", "Untracked"],
  ["ignored", "Ignored"],
  ["changes", "Contains changes"],
];

const matrixRow = (file: FileNode) => (
  <FileTreeItem href={`#${file.path}`} icon={MATRIX_ICONS[file.path]} />
);

/**
 * Every status a row draws, each tree under a name of its own: added, modified, deleted, renamed,
 * untracked and ignored on files, ignored (open and closed) and holding changes on folders, a
 * modified and an ignored file selected; the current row on a file of each colour, the ignored
 * one beside a file with an icon of its own and one with none; a merged folder whose first
 * segment the filter marks; three branches pinned over a scroll, the last the current ignored
 * folder; and each mark on its own. The play cuts an ignored file, then opens the rename of a
 * merged folder, its folders before the field still in sight.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { docs: { story: { inline: false } } },
  args: { onRename: fn(), onMove: fn() },
  render: function Render(args) {
    const pinned = useRef<TreeHandle>(null);
    // Far enough down that every branch above the rows in sight pins.
    useEffect(() => {
      pinned.current?.scrollToItem("web/vendor/lib/chunk-04.js", "start");
    }, []);
    return (
      <div className="grid gap-6">
        <FileTree
          aria-label="Current deleted, renaming"
          paths={MATRIX.renaming.paths}
          status={MATRIX.renaming.status}
          current="CHANGELOG.md"
          defaultExpanded={[".github/workflows/"]}
          onRename={args.onRename}
        >
          {matrixRow}
        </FileTree>
        <FileTree
          aria-label="Current modified, one cut"
          paths={MATRIX.cut.paths}
          status={MATRIX.cut.status}
          current="config/app.yml"
          onMove={args.onMove}
        >
          {matrixRow}
        </FileTree>
        <FileTree
          aria-label="Current added, filtered"
          paths={MATRIX.filtered.paths}
          status={MATRIX.filtered.status}
          current="packages/server/routes/app.ts"
          query="pack"
        >
          {matrixRow}
        </FileTree>
        <FileTree
          aria-label="Current ignored, own icons"
          paths={MATRIX.ignored.paths}
          status={MATRIX.ignored.status}
          current="keys/token.json"
        >
          {matrixRow}
        </FileTree>
        <FileTree
          aria-label="Every status"
          paths={MATRIX.every.paths}
          status={MATRIX.every.status}
          defaultExpanded={["cache/", "src/"]}
          selectable
          defaultSelected={["src/store.ts", "src/secrets.env"]}
        >
          {matrixRow}
        </FileTree>
        {/* Half its height holds three rows of either pointer, up to 44px
            each, so three branches pin. */}
        <div className="overflow-y-auto" style={{ height: 264 }}>
          <FileTree
            aria-label="Pinned branches"
            paths={MATRIX.pinned.paths}
            status={MATRIX.pinned.status}
            current="web/vendor/lib/"
            defaultExpanded={["web/", "web/vendor/", "web/vendor/lib/"]}
            stickyBranches
            handle={pinned}
          >
            {matrixRow}
          </FileTree>
        </div>
        <div className="flex gap-3">
          {MARKS.map(([status, label]) => (
            <FileStatusMark key={status} status={status} label={label} />
          ))}
        </div>
      </div>
    );
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await waitFor(() =>
      expect(
        canvasElement.querySelectorAll("[data-slot=tree-pin]"),
      ).toHaveLength(3),
    );
    // The cut first: it outlasts the focus leaving its tree, and the rename's
    // field takes the focus and finishes when it leaves.
    const cut = await canvas.findByRole("treeitem", { name: /^local\.yml\b/ });
    cut.focus();
    await userEvent.keyboard("{Control>}x{/Control}");
    await waitFor(() =>
      expect(cut.closest("[data-slot=tree-row]")).toHaveAttribute("data-cut"),
    );
    // The testing library drops the spaces round a name's pieces, which a browser keeps.
    (
      await canvas.findByRole("treeitem", {
        name: /^\.github ?\/ ?workflows\b/,
      })
    ).focus();
    await userEvent.keyboard("{F2}");
    const field = await canvas.findByRole("textbox", {
      name: "Rename workflows",
    });
    await waitFor(() => expect(field).toHaveFocus());
  },
};

const MIXED = [...MIXED_NAMES, ".github/workflows/ci.yml", "مجلد/فرعي/ملف."];

/**
 * Names in scripts read from either side, on a page read from the left and in a part read from the
 * right: each keeps its marks at its own end, and folders drawn as one row stand in their own order.
 */
export const MixedNames: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    paths: MIXED,
    current: undefined,
    defaultExpanded: ["مجلد/فرعي", ".github/workflows"],
  },
  render: (args) => (
    <div className="grid gap-4">
      {["ltr", "rtl"].map((dir) => (
        <div key={dir} dir={dir}>
          <FileTree {...args} aria-label={`Files, ${dir}`}>
            {(file) => <FileTreeItem href={`#${file.path}`} />}
          </FileTree>
        </div>
      ))}
    </div>
  ),
};
