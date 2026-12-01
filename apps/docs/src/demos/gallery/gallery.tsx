import { Button } from "@orz/ui/components/button";
import { ModuleGrid } from "@orz/ui/components/card";
import { EmptyState } from "@orz/ui/components/empty-state";
import {
  FilterMenu,
  MatchedText,
  matchText,
} from "@orz/ui/components/filter-menu";
import { GroupHeading } from "@orz/ui/components/group-heading";
import { Toolbar, ToolbarSearch } from "@orz/ui/components/toolbar";
import { TooltipProvider } from "@orz/ui/components/tooltip";
import { ContentRenderers } from "@orz/ui-content";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import { ChevronDownIcon, SearchXIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { RENDERERS } from "./renderers.ts";
import { nameOf, ScrollerContext, type Tile, TileFrame } from "./tile.tsx";
import { GROUPS } from "./tiles.ts";

const packageName = (dir: string) => `@orz/${dir}`;

/**
 * How many of the sheet's columns a package's tiles fill, so that small packages share a line
 * and each line comes out whole on a wide screen; `@orz/ui` takes every line it needs.
 */
const COLUMNS: Record<string, number> = {
  "ui-ansi": 3,
  "ui-asciinema": 3,
  "ui-code": 5,
  "ui-codemirror": 5,
  "ui-content": 5,
  "ui-hex": 5,
  "ui-json": 3,
  "ui-mail": 3,
  "ui-markdown": 2,
  "ui-mermaid": 5,
};

const wide = (tile: Tile) => tile.span === "wide" || tile.span === "big";
const tall = (tile: Tile) => tile.span === "tall" || tile.span === "big";

/**
 * A section's share of its line, as wide as its columns and growing with the rest to fill it,
 * and its grid, which keeps to those columns however wide it grows, so the tiles widen rather
 * than leave a column empty. The columns are as few as fill the rows the tiles need: a filter
 * that leaves eight cells of a five-column package draws them as two rows of four, not as two
 * rows of five with a hole.
 */
function layoutOf(
  dir: string,
  tiles: readonly Tile[],
): { flex: string; columns: string } {
  const wanted = COLUMNS[dir];
  if (wanted === undefined) {
    return {
      flex: "1 1 100%",
      columns: "repeat(auto-fill, minmax(15rem, 1fr))",
    };
  }
  const across = tiles.reduce((sum, tile) => sum + (wide(tile) ? 2 : 1), 0);
  const cells = tiles.reduce(
    (sum, tile) => sum + (wide(tile) ? 2 : 1) * (tall(tile) ? 2 : 1),
    0,
  );
  const most = Math.max(1, Math.min(wanted, across));
  const rows = Math.ceil(cells / most);
  const k = Math.max(tiles.some(wide) ? 2 : 1, Math.ceil(cells / rows));
  const gaps = `${k - 1} * var(--spacing-module)`;
  return {
    flex: `${k} 1 calc(${k} * 15rem + ${gaps})`,
    columns: `repeat(auto-fill, minmax(max(15rem, calc((100% - ${gaps}) / ${k})), 1fr))`,
  };
}

const sectionId = (dir: string) => `pkg-${dir}`;

/**
 * Which package's section is at the top of the sheet: the last one whose heading has scrolled
 * to within a row of the sheet's top edge.
 */
function useSectionInView(
  box: HTMLElement | null,
  /** What the sheet is filtered by: a new filter moves the sections, so look again. */
  query: string,
): string {
  const [dir, setDir] = useState(GROUPS[0]?.dir ?? "ui");
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new filter moves the sections.
  useEffect(() => {
    if (!box) return;
    const update = () => {
      const top = box.getBoundingClientRect().top;
      // At the foot of the sheet the last sections can rise no further: the last one in view.
      const reach =
        box.scrollTop + box.clientHeight >= box.scrollHeight - 1
          ? box.clientHeight
          : 48;
      const sections = box.querySelectorAll<HTMLElement>("section[data-pkg]");
      let current = sections[0]?.dataset.pkg ?? GROUPS[0]?.dir ?? "ui";
      for (const section of sections) {
        if (section.getBoundingClientRect().top - top <= reach) {
          current = section.dataset.pkg ?? current;
        }
      }
      setDir(current);
    };
    update();
    box.addEventListener("scroll", update, { passive: true });
    return () => box.removeEventListener("scroll", update);
  }, [box, query]);
  return dir;
}

function Section({
  dir,
  tiles,
  query,
}: {
  dir: string;
  tiles: readonly Tile[];
  query: string;
}) {
  const { flex, columns } = layoutOf(dir, tiles);
  return (
    <section
      id={sectionId(dir)}
      data-pkg={dir}
      aria-labelledby={`${sectionId(dir)}-name`}
      className="@container min-w-0"
      style={{ flex }}
    >
      <GroupHeading asChild>
        <h2
          id={`${sectionId(dir)}-name`}
          className="px-1 pt-1 pb-1.5 font-mono"
        >
          {packageName(dir)}
        </h2>
      </GroupHeading>
      <ModuleGrid
        className="grid-flow-dense auto-rows-[minmax(9rem,auto)]"
        style={{ gridTemplateColumns: columns }}
      >
        {tiles.map((tile) => (
          <TileFrame key={tile.title} tile={tile} query={query} />
        ))}
      </ModuleGrid>
    </section>
  );
}

function PackageMenu({
  counts,
  current,
}: {
  counts: Record<string, number>;
  current: string;
}) {
  const [query, setQuery] = useState("");
  const rows = GROUPS.map(({ dir }) => ({
    id: dir,
    label: packageName(dir),
    disabled: (counts[dir] ?? 0) === 0,
  })).filter((row) => matchText(row.label, query));
  return (
    <FilterMenu
      query={query}
      onQueryChange={setQuery}
      sections={[{ id: "packages", rows }]}
      selectedId={current}
      rowLink={(row) => `#${sectionId(row.id)}`}
      renderRow={(row, state) => (
        <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
          <span className="truncate font-mono">
            <MatchedText text={row.label} query={state.query} />
          </span>
          <span className="text-muted-foreground tabular-nums">
            {counts[row.id] ?? 0}
          </span>
        </span>
      )}
      placeholder="Filter packages…"
      inputLabel="Filter packages"
      listLabel="Package"
      align="start"
      className="w-64"
      toolbarLabel="Package"
      toolbarValue={packageName(current)}
    >
      <Button variant="outline" size="sm" className="shrink-0">
        <span className="text-muted-foreground">Package:</span>
        <span className="font-mono">{packageName(current)}</span>
        <ChevronDownIcon className="text-muted-foreground" />
      </Button>
    </FilterMenu>
  );
}

/**
 * Every component page as one live tile, a package to a group: a contact sheet of the library,
 * filtered by name from the bar above it.
 */
export function Gallery() {
  const [query, setQuery] = useState("");
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const current = useSectionInView(scroller, query);
  const shown = GROUPS.map((group) => ({
    ...group,
    tiles: group.tiles.filter((tile) => matchText(nameOf(tile.title), query)),
  }));
  const counts = Object.fromEntries(
    shown.map((group) => [group.dir, group.tiles.length]),
  );
  const any = shown.some((group) => group.tiles.length > 0);

  return (
    <TooltipProvider>
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <div className="flex h-full min-h-0 flex-col overflow-hidden">
            <Toolbar
              edge="bottom"
              size="sm"
              aria-label="Gallery"
              className="shrink-0 gap-2 px-2 py-2"
            >
              <ToolbarSearch
                label="Filter components"
                placeholder="Filter components…"
                minWidth={140}
                maxWidth={288}
                value={query}
                onValueChange={setQuery}
              />
              <PackageMenu counts={counts} current={current} />
            </Toolbar>
            <div ref={setScroller} className="min-h-0 flex-1 overflow-y-auto">
              <ScrollerContext value={scroller}>
                {any ? (
                  <ModuleGrid className="flex flex-wrap items-start">
                    {shown.map(
                      ({ dir, tiles }) =>
                        tiles.length > 0 && (
                          <Section
                            key={dir}
                            dir={dir}
                            tiles={tiles}
                            query={query}
                          />
                        ),
                    )}
                  </ModuleGrid>
                ) : (
                  <EmptyState
                    icon={SearchXIcon}
                    title="No components match"
                    className="py-16"
                    action={
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setQuery("")}
                      >
                        Clear filter
                      </Button>
                    }
                  />
                )}
              </ScrollerContext>
            </div>
          </div>
        </AttachmentViewerProvider>
      </ContentRenderers>
    </TooltipProvider>
  );
}
