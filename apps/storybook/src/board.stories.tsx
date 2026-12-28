import { Badge } from "@orz/ui/components/badge";
import {
  Board,
  BoardCard,
  BoardCardActions,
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
import { Button } from "@orz/ui/components/button";
import { LoadMoreFooter } from "@orz/ui/components/load-more";
import { Pane, PaneGroup } from "@orz/ui/components/pane";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleXIcon,
  EllipsisIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { expect, waitFor } from "storybook/test";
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
    icon: <CircleXIcon className="size-4 text-destructive-ink" />,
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

/**
 * The board fills a pane, as it does in an app; its lanes are sunk to the ground below. A story
 * of two boards, one above the other (`parameters.stacked`), takes a pane the window's width and
 * tall enough for both.
 */
const withPane: Decorator = (Story, { parameters }) => (
  <PaneGroup
    className={
      parameters.stacked
        ? "flex h-[46rem] overflow-hidden"
        : "flex h-[28rem] max-w-4xl overflow-hidden"
    }
  >
    <Pane className="flex min-w-0 flex-1 flex-col">
      <Story />
    </Pane>
  </PaneGroup>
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
 * Each column in the colour of its stage, a tag colour the theme draws: a stake before its title,
 * and the lane's floor tinted with it. A folded column's strip takes it whole, and a card dragged over
 * the strip rings it in the colour.
 */
export const ColumnColors: Story = {
  parameters: { colors: STAGE_COLORS },
};

/**
 * The colour on the header alone, for a board whose cards already carry colours of their own:
 * the stake, and the lane's head tinted, fading out over the cards.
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
 * bring in. A card let go on a column that only peeks in at that end lands in it, whether at once
 * or after the scroll has brought the column in.
 */
export const LongColumns: Story = {
  tags: ["edge", "!autodocs"],
  args: { columns: LONG },
};

/**
 * Colours drawn as they are given, where a stage must show the very colour someone picked: the
 * stake and the tint keep it, and a strip's ring under a drag takes the theme's at its hue, so it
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

/** The matrix's pull requests: those above and four more, each under a title of its own. */
const MATRIX_PULLS: Record<string, Pull> = {
  ...PULLS,
  "pr-63": {
    title: "Sort the inbox by sender",
    label: "feature",
    checks: "failing",
  },
  "pr-61": { title: "Wrap long table cells", label: "bug", checks: "passing" },
  "pr-56": {
    title: "Name the default theme",
    label: "docs",
    checks: "running",
  },
  "pr-54": {
    title: "Show the offset column in hex",
    label: "feature",
    checks: "passing",
  },
};

/** A card of the matrix, and what it shows beyond a plain card's. */
interface MatrixCard {
  id: string;
  /** Its details are open. */
  current?: boolean;
  /** A ⋯ among its own controls. */
  actions?: boolean;
  /** Its box stands in for its checks' icon. */
  icon?: boolean;
}

/** A lane of the matrix; `folded`, a strip that counts its cards and draws none. */
interface MatrixLane {
  id: string;
  title: string;
  color?: string;
  folded?: boolean;
  cards: MatrixCard[];
  /** What it says while it holds no card. */
  empty?: string;
  /** A Load more at its foot. */
  more?: boolean;
}

const matrixBoard = (
  label: string,
  tint: "column" | "header",
  selected: string[],
  lanes: MatrixLane[],
) => ({
  label,
  tint,
  selected,
  lanes,
  columns: lanes.map((lane) => ({
    id: lane.id,
    items: lane.cards.map((card) => card.id),
  })),
  folded: lanes.filter((lane) => lane.folded).map((lane) => lane.id),
});

/**
 * Two boards, every lane and card under a title no other has: lanes tinted with nothing ticked,
 * and headers tinted with two cards ticked. Each has a plain lane and a coloured one, a coloured
 * strip and a plain one, and an empty lane; the first, a Load more at a lane's foot.
 */
const MATRIX = [
  matrixBoard(
    "Pull requests, lanes tinted",
    "column",
    [],
    [
      {
        id: "draft",
        title: "Draft",
        cards: [{ id: "pr-81" }, { id: "pr-79", actions: true }],
      },
      {
        id: "review",
        title: "In review",
        color: "blue",
        cards: [
          { id: "pr-77", current: true },
          { id: "pr-74", icon: true },
        ],
        more: true,
      },
      {
        id: "testing",
        title: "Testing",
        color: "orange",
        folded: true,
        cards: [{ id: "pr-60" }, { id: "pr-59" }],
      },
      {
        id: "merging",
        title: "Merging",
        folded: true,
        cards: [{ id: "pr-57" }],
      },
      { id: "shipped", title: "Shipped", cards: [], empty: "Nothing shipped" },
    ],
  ),
  matrixBoard(
    "Pull requests, headers tinted",
    "header",
    ["pr-70", "pr-66"],
    [
      {
        id: "triage",
        title: "Triage",
        color: "red",
        cards: [
          { id: "pr-70" },
          { id: "pr-66", current: true },
          { id: "pr-63", actions: true },
        ],
      },
      {
        id: "planned",
        title: "Planned",
        cards: [
          { id: "pr-61" },
          { id: "pr-56", current: true },
          { id: "pr-54", icon: true },
        ],
      },
      {
        id: "building",
        title: "Building",
        color: "green",
        folded: true,
        cards: [{ id: "pr-53" }, { id: "pr-52" }],
      },
      {
        id: "blocked",
        title: "Blocked",
        folded: true,
        cards: [{ id: "pr-51" }],
      },
      { id: "done", title: "Done", cards: [], empty: "Nothing done" },
    ],
  ),
];

/** A card of the matrix, drawn as the stories above draw theirs, with what `card` adds. */
const matrixCard = ({ id, current, actions, icon }: MatrixCard) => {
  const pull = MATRIX_PULLS[id];
  const checks = CHECKS[pull?.checks ?? "passing"];
  return (
    <BoardCard key={id} id={id} current={current}>
      <div className="flex items-start gap-2">
        <BoardCardLink href={`#${id}`} className="flex-1">
          {pull?.title}
        </BoardCardLink>
        {!icon && <BoardCardSelect id={id} className="mt-0.5" />}
      </div>
      <div className="flex items-center gap-2 text-muted-foreground text-ui-sm">
        {icon && (
          <>
            <BoardCardSelect id={id} icon={checks.icon} />
            <span className="sr-only">{checks.label}</span>
          </>
        )}
        <span className="font-mono">#{id.slice(3)}</span>
        <Badge variant="dot">{pull?.label}</Badge>
        {actions && (
          <BoardCardActions className="-my-1 ml-auto">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for #${id.slice(3)}`}
            >
              <EllipsisIcon />
            </Button>
          </BoardCardActions>
        )}
      </div>
    </BoardCard>
  );
};

/**
 * Presses `link` with a made-up mouse, pointer `pointerId`, and drags its card to rest at the
 * middle of `over`, where it stays held until the story is left. The press is near the link's
 * end, so the copy hangs to the left of the pointer, its count in view.
 */
function holdDrag(link: HTMLElement, over: Element | null, pointerId: number) {
  if (!over) throw new Error("nothing to hold the card over");
  const win = link.ownerDocument.defaultView;
  if (!win) throw new Error("the card is in no window");
  const fire = (type: string, target: EventTarget, x: number, y: number) =>
    target.dispatchEvent(
      new win.PointerEvent(type, {
        pointerId,
        isPrimary: true,
        pointerType: "mouse",
        button: type === "pointerdown" ? 0 : -1,
        buttons: 1,
        clientX: x,
        clientY: y,
        bubbles: true,
        cancelable: true,
      }),
    );
  const from = link.getBoundingClientRect();
  const x = from.right - 8;
  const y = from.top + 4;
  fire("pointerdown", link, x, y);
  // Past the 4px a press goes before it lifts the card.
  fire("pointermove", win, x - 8, y + 8);
  const to = over.getBoundingClientRect();
  fire("pointermove", win, to.left + to.width / 2, to.top + to.height / 2);
}

/** Waits out the slide of the cards a lifted card leaves room for, over 200ms after the lift. */
const slid = (root: HTMLElement) =>
  waitFor(() => expect(root.querySelector("[data-shifting]")).toBeNull());

/**
 * Every part, each under a name of its own, on two boards one above the other: lanes tinted with
 * nothing ticked, and headers tinted with two cards ticked. Each has a plain lane and a coloured
 * one, a coloured strip and a plain one, an empty lane, and every lane's key to fold; the first a
 * Load more at a lane's foot. Their cards are plain, open, with a ⋯ among their controls and with
 * their box in place of an icon, and on the second ticked, and ticked and open.
 */
export const Matrix: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { stacked: true },
  render: function Render(args) {
    const focusRequested = useRef(false);
    return (
      <div className="grid min-h-0 flex-1 grid-rows-2 gap-4">
        {MATRIX.map((board) => (
          <Board
            key={board.label}
            aria-label={board.label}
            columns={board.columns}
            onMove={args.onMove}
            selected={board.selected}
            disabled={args.disabled}
            tint={board.tint}
            folded={board.folded}
            // Given so each header draws its key to fold; the matrix's folds stay as they are.
            onFoldedChange={() => {}}
          >
            {board.lanes.map((lane) => (
              <BoardColumn key={lane.id} id={lane.id} color={lane.color}>
                <BoardColumnHeader>
                  <BoardColumnTitle>{lane.title}</BoardColumnTitle>
                  <BoardColumnCount>{lane.cards.length}</BoardColumnCount>
                </BoardColumnHeader>
                <BoardCards>
                  {lane.empty && (
                    <BoardColumnEmpty>{lane.empty}</BoardColumnEmpty>
                  )}
                  {lane.cards.map((card) => matrixCard(card))}
                  {lane.more && (
                    <BoardCardsFooter>
                      <LoadMoreFooter
                        pending={false}
                        error={null}
                        onLoadMore={() => {}}
                        focusRequested={focusRequested}
                      />
                    </BoardCardsFooter>
                  )}
                </BoardCards>
              </BoardColumn>
            ))}
          </Board>
        ))}
      </div>
    );
  },
};

/**
 * The second board's two ticked cards held by a mouse over its empty lane: their copy stacked
 * under the pointer with its count, the place they would land open there in place of the lane's
 * words, and the keys to fold put away.
 */
export const MatrixDragging: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { stacked: true, docs: { story: { inline: false } } },
  render: Matrix.render,
  play: async ({ canvas, canvasElement }) => {
    const empty = await canvas.findByText("Nothing done");
    holdDrag(
      await canvas.findByRole("link", { name: "Undo after closing a task" }),
      empty.closest("ul"),
      41,
    );
    await waitFor(() => expect(empty).not.toBeVisible());
    await slid(canvasElement);
  },
};

/**
 * A card of each board held over a strip, a mouse on each: the coloured strip ringed in its
 * colour and tinted a step deeper, the plain one ringed in the focus ring's.
 */
export const MatrixOverStrip: Story = {
  tags: ["edge", "!autodocs"],
  parameters: { stacked: true, docs: { story: { inline: false } } },
  render: Matrix.render,
  play: async ({ canvas, canvasElement }) => {
    const coloured = (
      await canvas.findByRole("heading", { name: "Testing" })
    ).closest("section");
    const plain = (
      await canvas.findByRole("heading", { name: "Blocked" })
    ).closest("section");
    holdDrag(
      await canvas.findByRole("link", { name: "Retry a failed fetch once" }),
      coloured,
      41,
    );
    holdDrag(
      await canvas.findByRole("link", { name: "Wrap long table cells" }),
      plain,
      42,
    );
    await waitFor(() => {
      expect(coloured).toHaveAttribute("data-target");
      expect(plain).toHaveAttribute("data-target");
    });
    await slid(canvasElement);
  },
};

/**
 * The matrix on a phone: each lane most of the screen wide and snapped to its edge, the headers,
 * boxes and controls at touch size, and the plain boxes and the keys to fold always in view.
 */
export const MatrixOnAPhone: Story = {
  tags: ["edge", "!autodocs"],
  globals: {
    pointer: "coarse",
    viewport: { value: "mobile2", isRotated: false },
  },
  parameters: { stacked: true, docs: { story: { inline: false } } },
  render: Matrix.render,
};
