import { Badge } from "@orz/ui/components/badge";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardCardsFooter,
  BoardColumn,
  BoardColumnCount,
  BoardColumnEmpty,
  BoardColumnHeader,
  BoardColumnTitle,
  moveCards,
} from "@orz/ui/components/board";
import { LoadMoreFooter } from "@orz/ui/components/load-more";
import { Pane } from "@orz/ui/components/pane";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { CircleCheckIcon, CircleDashedIcon, CircleXIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { argsUpdater } from "./args.ts";

type Checks = "passing" | "failing" | "running";
interface Pull {
  title: string;
  label: string;
  checks: Checks;
}

/** Pull requests waiting on someone, a column for each stage. */
const PULLS: Record<string, Pull> = {
  "pr-81": {
    title: "Retry a failed fetch once",
    label: "bug",
    checks: "failing",
  },
  "pr-79": {
    title: "Fold diacritics in the filter menu",
    label: "feature",
    checks: "passing",
  },
  "pr-77": { title: "Smaller font files", label: "perf", checks: "running" },
  "pr-74": {
    title: "Keyboard help for the demos",
    label: "docs",
    checks: "passing",
  },
  "pr-70": {
    title: "Undo after closing a task",
    label: "feature",
    checks: "passing",
  },
  "pr-66": {
    title: "Tag a release from the mirror",
    label: "chore",
    checks: "running",
  },
};

/** How a pull request's checks went, as the icon its card's box stands in for. */
const CHECKS: Record<Checks, { icon: ReactNode; label: string }> = {
  passing: {
    icon: <CircleCheckIcon className="size-4" />,
    label: "Checks passing",
  },
  failing: {
    icon: <CircleXIcon className="size-4 text-destructive" />,
    label: "Checks failing",
  },
  running: {
    icon: <CircleDashedIcon className="size-4" />,
    label: "Checks running",
  },
};
const STAGES: Record<string, string> = {
  triage: "Triage",
  draft: "Draft",
  review: "In review",
  testing: "Testing",
  merging: "Merging",
  shipped: "Shipped",
};

/** The colour someone gave each stage, as a tag's. */
const STAGE_COLORS: Record<string, string> = {
  triage: "red",
  draft: "gray",
  review: "blue",
  testing: "orange",
  merging: "purple",
  shipped: "green",
};

/** Six stages of eight pull requests each: taller than the pane, and wider. */
const LONG = Object.keys(STAGES).map((stage, s) => ({
  id: stage,
  items: Array.from({ length: 8 }, (_, i) => `pr-${200 + s * 8 + i}`),
}));
const PULLED = Object.values(PULLS);
const CARDS: Record<string, Pull> = {
  ...PULLS,
  ...Object.fromEntries(
    LONG.flatMap((column) => column.items).map((id, i) => [
      id,
      PULLED[i % PULLED.length] ?? {
        title: id,
        label: "chore",
        checks: "passing",
      },
    ]),
  ),
};
const COLUMNS = [
  { id: "draft", items: ["pr-81", "pr-79", "pr-77"] },
  { id: "review", items: ["pr-74", "pr-70"] },
  { id: "merging", items: ["pr-66"] },
];
/** Everything shipped, read three at a time. */
const SHIPPED = LONG.find((column) => column.id === "shipped")?.items ?? [];
const PAGE = 3;
const NO_TICKS: string[] = [];

const LOAD_MORE_SOURCE = `import {
  Board,
  BoardCard,
  BoardCards,
  BoardCardsFooter,
  BoardColumn,
  BoardColumnCount,
  BoardColumnHeader,
  BoardColumnTitle,
} from "@orz/ui/components/board";
import { LoadMoreFooter } from "@orz/ui/components/load-more";

// Shipped holds the cards read so far; its count, how many it holds in all.
<Board columns={columns} onMove={onMove} aria-label="Pull requests">
  …
  <BoardColumn id="shipped">
    <BoardColumnHeader>
      <BoardColumnTitle>Shipped</BoardColumnTitle>
      <BoardColumnCount>{shipped.count}</BoardColumnCount>
    </BoardColumnHeader>
    <BoardCards>
      {shipped.items.map((id) => (
        <BoardCard key={id} id={id}>…</BoardCard>
      ))}
      {shipped.items.length < shipped.count && (
        <BoardCardsFooter>
          <LoadMoreFooter
            pending={pending}
            error={error}
            onLoadMore={loadMore}
            focusRequested={focusRequested}
          />
        </BoardCardsFooter>
      )}
    </BoardCards>
  </BoardColumn>
</Board>`;

/** The board fills a pane, as it does in an app; its lanes are sunk to the ground below. */
const withPane: Decorator = (Story) => (
  <Pane variant="app" className="flex h-[28rem] max-w-4xl overflow-hidden">
    <Pane variant="panel" className="flex min-w-0 flex-1 flex-col">
      <Story />
    </Pane>
  </Pane>
);

const meta = {
  title: "ui/Board",
  component: Board,
  parameters: { guidelines: "/guidelines/patterns/reordering/" },
  args: {
    columns: COLUMNS,
    onMove: () => {},
    selected: [],
    disabled: false,
    tint: "column",
    folded: [],
    "aria-label": "Pull requests",
  },
  argTypes: {
    onMove: { control: false },
    onSelectedChange: { control: false },
    onFoldedChange: { control: false },
  },
  decorators: [withPane],
  render: function Render(args, context) {
    // Held here rather than written back to the args: the open place needs the new columns in
    // the same frame, and an args update comes later.
    const [columns, setColumns] = useState(args.columns);
    useEffect(() => setColumns(args.columns), [args.columns]);
    // The ticks an app cleared as it moved the cards, cleared in the frame its own state would,
    // until the args update that follows.
    const [cleared, setCleared] = useState<unknown>(null);
    const update = argsUpdater(context);
    // Each column's colour, by its id, which a story names in its parameters: no arg of the
    // board's carries it. So are the ways an app's own store takes a move.
    const { colors, exact, late, clears, icons } = context.parameters as {
      colors?: Record<string, string>;
      exact?: boolean;
      /** The store tells the board of a move in a task after it, on a timeout. */
      late?: boolean;
      /** The app clears the ticks as it moves the cards. */
      clears?: boolean;
      /** Each card's box stands in for its checks' icon, leading the line under its title. */
      icons?: boolean;
    };
    return (
      <Board
        {...args}
        className="flex-1"
        columns={columns}
        selected={cleared === args.selected ? NO_TICKS : args.selected}
        onMove={(move) => {
          const apply = () =>
            setColumns((now) => moveCards(now, move.ids, move.to));
          if (late) setTimeout(apply, 0);
          else apply();
          if (clears) {
            setCleared(args.selected);
            update({ selected: [] });
          }
        }}
        onSelectedChange={(selected) => update({ selected })}
        onFoldedChange={(folded) => update({ folded })}
      >
        {columns.map((column) => (
          <BoardColumn
            key={column.id}
            id={column.id}
            color={colors?.[column.id]}
            exact={exact}
          >
            <BoardColumnHeader>
              <BoardColumnTitle>{STAGES[column.id]}</BoardColumnTitle>
              <BoardColumnCount>{column.items.length}</BoardColumnCount>
            </BoardColumnHeader>
            <BoardCards>
              {column.items.length === 0 && (
                <BoardColumnEmpty>Nothing here</BoardColumnEmpty>
              )}
              {column.items.map((id) => {
                const checks = CHECKS[CARDS[id]?.checks ?? "passing"];
                return (
                  <BoardCard key={id} id={id}>
                    <div className="flex items-start gap-2">
                      <BoardCardLink href={`#${id}`} className="flex-1">
                        {CARDS[id]?.title}
                      </BoardCardLink>
                      {!icons && <BoardCardSelect id={id} className="mt-0.5" />}
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground text-ui-sm">
                      {icons && (
                        <>
                          <BoardCardSelect id={id} icon={checks.icon} />
                          <span className="sr-only">{checks.label}</span>
                        </>
                      )}
                      <span className="font-mono">#{id.slice(3)}</span>
                      <Badge variant="dot">{CARDS[id]?.label}</Badge>
                    </div>
                  </BoardCard>
                );
              })}
            </BoardCards>
          </BoardColumn>
        ))}
      </Board>
    );
  },
} satisfies Meta<typeof Board>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Drag a card to another column or another place in its own; hold a finger on it first on a
 * touch screen. From its link, Alt and an arrow (⌥ on a Mac) moves it a column over or a place
 * up or down.
 */
export const Playground: Story = {};

/**
 * Ticked cards go together: grab one of them and the rest follow, stacked under it. Press a
 * card's box and drag across others to tick each one the pointer crosses, in any column; from a
 * ticked box, the drag unticks them.
 */
export const Selected: Story = {
  args: { selected: ["pr-81", "pr-77"] },
};

/**
 * A card's box can stand in for an icon the card shows, its checks here, leading the line under
 * its title: the icon until the pointer is on the card, the box from then on, and on every card
 * once one is ticked. A touch screen shows the icon until a card is ticked, and a tap on it ticks
 * the card.
 */
export const CardIcons: Story = {
  parameters: { icons: true },
};

/**
 * Columns that keep their own order, the latest change first: a card dragged into another
 * column lands at its top wherever it is let go, and neither a drag within a column nor Alt and
 * ↑ or ↓ moves it.
 */
export const SortedColumns: Story = {
  args: { columns: COLUMNS.map((column) => ({ ...column, landsAt: 0 })) },
};

/**
 * A column read a page at a time keeps its Load more at its foot, after its cards and the place
 * a drag opens there.
 */
export const LoadMore: Story = {
  args: {
    columns: [...COLUMNS, { id: "shipped", items: SHIPPED.slice(0, PAGE) }],
  },
  parameters: {
    docs: { source: { code: LOAD_MORE_SOURCE, language: "tsx" } },
  },
  render: function Render(args, context) {
    const [columns, setColumns] = useState(args.columns);
    useEffect(() => setColumns(args.columns), [args.columns]);
    const [pending, setPending] = useState(false);
    const focusRequested = useRef(false);
    const update = argsUpdater(context);
    const read = new Set(columns.flatMap((column) => column.items));
    const unread = SHIPPED.filter((id) => !read.has(id));
    const loadMore = () => {
      focusRequested.current = true;
      setPending(true);
      setTimeout(() => {
        setColumns((now) =>
          now.map((column) =>
            column.id === "shipped"
              ? {
                  ...column,
                  items: [...column.items, ...unread.slice(0, PAGE)],
                }
              : column,
          ),
        );
        setPending(false);
      }, 600);
    };
    const counted = columns.map((column) =>
      column.id === "shipped"
        ? { ...column, count: column.items.length + unread.length }
        : column,
    );
    return (
      <Board
        {...args}
        className="flex-1"
        columns={counted}
        onMove={(move) =>
          setColumns((now) => moveCards(now, move.ids, move.to))
        }
        onSelectedChange={(selected) => update({ selected })}
      >
        {counted.map((column) => (
          <BoardColumn key={column.id} id={column.id}>
            <BoardColumnHeader>
              <BoardColumnTitle>{STAGES[column.id]}</BoardColumnTitle>
              <BoardColumnCount>
                {column.count ?? column.items.length}
              </BoardColumnCount>
            </BoardColumnHeader>
            <BoardCards>
              {column.items.map((id) => (
                <BoardCard key={id} id={id}>
                  <div className="flex items-start gap-2">
                    <BoardCardLink href={`#${id}`} className="flex-1">
                      {CARDS[id]?.title}
                    </BoardCardLink>
                    <BoardCardSelect id={id} className="mt-0.5" />
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground text-ui-sm">
                    <span className="font-mono">#{id.slice(3)}</span>
                    <Badge variant="dot">{CARDS[id]?.label}</Badge>
                  </div>
                </BoardCard>
              ))}
              {column.id === "shipped" && unread.length > 0 && (
                <BoardCardsFooter>
                  <LoadMoreFooter
                    pending={pending}
                    error={null}
                    onLoadMore={loadMore}
                    focusRequested={focusRequested}
                  />
                </BoardCardsFooter>
              )}
            </BoardCards>
          </BoardColumn>
        ))}
      </Board>
    );
  },
};

/**
 * A column folded to a strip draws none of its cards and gives the others its room. Its button
 * opens it again, as a click anywhere on the strip does; an open column's button waits at its
 * header's end for the pointer. A card dragged onto the strip, or moved into it with Alt and an
 * arrow, lands at its top.
 */
export const FoldedColumns: Story = {
  args: { folded: ["merging"] },
};

/**
 * Each column in the colour of its stage, a tag colour the theme draws: a band along its top,
 * and the lane tinted with it. A folded column's strip takes it whole, and a card dragged over
 * the strip rings it in the colour.
 */
export const ColumnColors: Story = {
  parameters: { colors: STAGE_COLORS },
};

/**
 * The colour on the header alone, for a board whose cards already carry colours of their own:
 * the band, and the header tinted under it, the cards standing on the lane's ground.
 */
export const HeaderTint: Story = {
  args: {
    tint: "header",
    columns: [...COLUMNS.slice(0, 2), { id: "merging", items: [] }],
  },
  parameters: { colors: STAGE_COLORS },
};

/** An empty column says so, and gives way to the place a card dragged over it would land. */
export const EmptyColumn: Story = {
  args: {
    columns: [
      { id: "draft", items: ["pr-81", "pr-79", "pr-77", "pr-74"] },
      { id: "review", items: ["pr-70", "pr-66"] },
      { id: "merging", items: [] },
    ],
  },
};

/**
 * Columns taller than the pane, and a board wider: a sweep held at a column's foot scrolls it
 * down, and one resting at the board's end scrolls the board sideways, ticking the cards they
 * bring in.
 */
export const LongColumns: Story = {
  tags: ["edge", "!autodocs"],
  args: { columns: LONG },
};

/**
 * Colours drawn as they are given, where a stage must show the very colour someone picked: the
 * band and the tint keep it, and a strip's ring under a drag takes the theme's at its hue, so it
 * still stands off the strip. A gray close to the ground fades into it, which `exact` accepts.
 */
export const ExactColors: Story = {
  tags: ["edge", "!autodocs"],
  args: { folded: ["merging"] },
  parameters: {
    colors: { draft: "#94a3b8", review: "#3b82f6", merging: "#f59e0b" },
    exact: true,
  },
};

/**
 * Long columns, the first folded: a drag resting at the board's end scrolls it by the column it
 * brings in, and a card dropped on a strip there lands in it.
 */
export const FoldedLongColumns: Story = {
  tags: ["edge", "!autodocs"],
  args: { columns: LONG, folded: ["triage"] },
};

/**
 * Long columns that keep their own order: scroll one down, then drag a card in from another, and
 * the column scrolls to its top once the drag rests over it.
 */
export const SortedLongColumns: Story = {
  tags: ["edge", "!autodocs"],
  args: { columns: LONG.map((column) => ({ ...column, landsAt: 0 })) },
};

/**
 * An app whose store tells the board of a move only in a task after it, as a query cache that
 * notifies its subscribers on a timeout does: the cards are in their new column a frame or so
 * after the drop. Two cards ticked; In review keeps its own order, the others are ordered by hand.
 */
export const LateMoves: Story = {
  tags: ["edge", "!autodocs"],
  args: {
    columns: COLUMNS.map((column) =>
      column.id === "review" ? { ...column, landsAt: 0 } : column,
    ),
    selected: ["pr-81", "pr-79"],
  },
  parameters: { late: true },
};

/** An app that clears the ticks as it moves the cards they marked. */
export const ClearedTicks: Story = {
  tags: ["edge", "!autodocs"],
  args: { selected: ["pr-81", "pr-79"] },
  parameters: { clears: true },
};

/**
 * An app that clears the ticks on the drop and shows the move a task later: until then the board
 * still opens the place for the whole stack, and the copy's box shows only while the pointer
 * rests where the grabbed card itself lands.
 */
export const LateClearedTicks: Story = {
  tags: ["edge", "!autodocs"],
  args: { selected: ["pr-81", "pr-79"] },
  parameters: { late: true, clears: true },
};
