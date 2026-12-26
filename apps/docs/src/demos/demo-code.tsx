import { CopyButton } from "@orz/ui/components/copy-button";
import { FileTree, FileTreeItem } from "@orz/ui/components/file-tree";
import { Pane, PaneGroup } from "@orz/ui/components/pane";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { TreeCount } from "@orz/ui/components/tree";
import { isPlainClick } from "@orz/ui/lib/link";
import { CodeBlock } from "@orz/ui-code";
import { useEffect, useId, useMemo, useState } from "react";
import { type DemoLookParam, sourceHref } from "./demo-page-state.ts";
import { type DemoFile, loadDemoFiles } from "./demo-source.ts";

/** Each group's folder in the site's source, which heads its section. */
const GROUPS: { group: DemoFile["group"]; folder: (dir: string) => string }[] =
  [
    { group: "skin", folder: () => "drafting/" },
    { group: "demo", folder: (dir) => `demos/${dir}/` },
    { group: "shared", folder: () => "demos/" },
    { group: "fixtures", folder: () => "@orz/fixtures/" },
  ];

/** Where a file lives in the site's source, as its row and the bar above it name it. */
const pathOf = (dir: string, file: DemoFile) =>
  file.group === "fixtures" || file.group === "skin"
    ? file.name
    : file.group === "shared"
      ? `demos/${file.name.replace(/^\.\.\//, "")}`
      : `demos/${dir}/${file.name}`;

/** Every folder on the way to each path, so the tree starts with them all open. */
const foldersOf = (paths: readonly string[]) =>
  paths.flatMap((path) =>
    path
      .split("/")
      .slice(0, -1)
      .map((_, i, parts) => `${parts.slice(0, i + 1).join("/")}/`),
  );

const lineCount = (contents: string) => contents.trimEnd().split("\n").length;

/**
 * A demo's files beside the one picked, the way an app lays out a column of files beside the
 * open one: the files a tree on the ground, a section for each group, and the file a card headed
 * by its path. On a phone the tree folds into a Select in that heading line. The files load when
 * the view first opens; `source` names the one shown, the first when it names none of them.
 */
export function DemoCode({
  dir,
  look,
  source,
  onSource,
}: {
  dir: string;
  /** The look the demo is drawn in, whose files lead the list. */
  look: DemoLookParam;
  source: string | null;
  onSource: (name: string) => void;
}) {
  const titleId = useId();
  const [files, setFiles] = useState<DemoFile[]>();
  useEffect(() => {
    let live = true;
    void loadDemoFiles(dir, look).then((loaded) => live && setFiles(loaded));
    return () => {
      live = false;
    };
  }, [dir, look]);

  const tree = useMemo(() => {
    if (files === undefined) return undefined;
    const byPath = new Map(files.map((each) => [pathOf(dir, each), each]));
    const paths = [...byPath.keys()];
    return {
      byPath,
      paths,
      folders: foldersOf(paths),
      sections: GROUPS.filter(({ group }) =>
        files.some((each) => each.group === group),
      ).map(({ folder }) => folder(dir)),
    };
  }, [dir, files]);

  if (files === undefined || tree === undefined) {
    return (
      <p className="p-4 text-muted-foreground text-ui" role="status">
        Loading the source…
      </p>
    );
  }
  const file = files.find(({ name }) => name === source) ?? files[0];
  if (file === undefined) return null;
  const path = pathOf(dir, file);
  return (
    <PaneGroup className="flex h-full overflow-hidden">
      <Pane
        variant="sidebar"
        edge="end"
        className="hidden w-64 shrink-0 flex-col md:flex"
      >
        <div className="flex min-h-0 flex-1 flex-col">
          <nav aria-label="Source" className="min-h-0 flex-1 overflow-y-auto">
            <FileTree
              // Opened afresh for each demo and look, every folder open.
              key={`${dir} ${look}`}
              aria-label="Files"
              paths={tree.paths}
              sections={tree.sections}
              defaultExpanded={tree.folders}
              current={path}
              stickyBranches
            >
              {(node) => {
                const each = tree.byPath.get(node.path);
                return each === undefined ? (
                  <FileTreeItem />
                ) : (
                  <FileTreeItem
                    href={sourceHref(each.name)}
                    onClick={(event) => {
                      if (!isPlainClick(event)) return;
                      event.preventDefault();
                      onSource(each.name);
                    }}
                  >
                    <TreeCount>{lineCount(each.contents)}</TreeCount>
                  </FileTreeItem>
                );
              }}
            </FileTree>
          </nav>
        </div>
      </Pane>
      <Pane asChild>
        <section
          aria-labelledby={titleId}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <Pane variant="toolbar" edge="bottom" asChild>
            <header className="flex shrink-0 items-center gap-3 px-3 py-2 md:px-4">
              <Select value={file.name} onValueChange={onSource}>
                <SelectTrigger
                  aria-label="File"
                  className="min-w-0 flex-1 font-mono md:hidden"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GROUPS.map(({ group, folder }) => {
                    const members = files.filter(
                      (each) => each.group === group,
                    );
                    if (members.length === 0) return null;
                    const prefix = folder(dir);
                    return (
                      <SelectGroup key={group}>
                        <SelectLabel>{prefix.slice(0, -1)}</SelectLabel>
                        {members.map((each) => (
                          <SelectItem key={each.name} value={each.name}>
                            {pathOf(dir, each).replace(prefix, "")}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    );
                  })}
                </SelectContent>
              </Select>
              <h2
                id={titleId}
                className="min-w-0 truncate font-mono font-semibold text-ui-sm max-md:sr-only"
              >
                {path}
              </h2>
              <span className="shrink-0 text-muted-foreground text-ui-sm max-md:hidden">
                {lineCount(file.contents)} lines
              </span>
              <CopyButton
                key={file.name}
                text={file.contents}
                size="sm"
                className="ml-auto"
              >
                Copy
              </CopyButton>
            </header>
          </Pane>
          <Pane className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-auto p-2">
              <CodeBlock
                filename={path}
                contents={file.contents}
                lineNumbers
                copy={false}
              />
            </div>
          </Pane>
        </section>
      </Pane>
    </PaneGroup>
  );
}
