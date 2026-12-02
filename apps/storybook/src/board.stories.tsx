import { Badge } from "@orz/ui/components/badge";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardColumn,
  BoardColumnCount,
  BoardColumnEmpty,
  BoardColumnHeader,
  BoardColumnTitle,
  moveCards,
} from "@orz/ui/components/board";
import { Pane } from "@orz/ui/components/pane";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { argsUpdater } from "./args.ts";

/** Pull requests waiting on someone, a column for each stage. */
const PULLS: Record<string, { title: string; label: string }> = {
  "pr-81": { title: "Retry a failed fetch once", label: "bug" },
  "pr-79": { title: "Fold diacritics in the filter menu", label: "feature" },
  "pr-77": { title: "Smaller font files", label: "perf" },
  "pr-74": { title: "Keyboard help for the demos", label: "docs" },
  "pr-70": { title: "Undo after closing a task", label: "feature" },
  "pr-66": { title: "Tag a release from the mirror", label: "chore" },
};
const STAGES: Record<string, string> = {
  triage: "Triage",
  draft: "Draft",
  review: "In review",
  testing: "Testing",
  merging: "Merging",
  shipped: "Shipped",
};

/** Six stages of eight pull requests each: taller than the pane, and wider. */
const LONG = Object.keys(STAGES).map((stage, s) => ({
  id: stage,
  items: Array.from({ length: 8 }, (_, i) => `pr-${200 + s * 8 + i}`),
}));
const PULLED = Object.values(PULLS);
const CARDS: Record<string, { title: string; label: string }> = {
  ...PULLS,
  ...Object.fromEntries(
    LONG.flatMap((column) => column.items).map((id, i) => [
      id,
      PULLED[i % PULLED.length] ?? { title: id, label: "chore" },
    ]),
  ),
};
const COLUMNS = [
  { id: "draft", items: ["pr-81", "pr-79", "pr-77"] },
  { id: "review", items: ["pr-74", "pr-70"] },
  { id: "merging", items: ["pr-66"] },
];

/** The board fills a pane, as it does in an app; its lanes are sunk to the ground below. */
const withPane: Decorator = (Story) => (
  <Pane purpose="app" className="flex h-[28rem] max-w-4xl overflow-hidden">
    <Pane purpose="panel" className="flex min-w-0 flex-1 flex-col">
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
    "aria-label": "Pull requests",
  },
  argTypes: {
    onMove: { control: false },
    onSelectedChange: { control: false },
  },
  decorators: [withPane],
  render: function Render(args, context) {
    // Held here rather than written back to the args: the open place needs the new columns in
    // the same frame, and an args update comes later.
    const [columns, setColumns] = useState(args.columns);
    useEffect(() => setColumns(args.columns), [args.columns]);
    const update = argsUpdater(context);
    return (
      <Board
        {...args}
        className="flex-1"
        columns={columns}
        onMove={(move) =>
          setColumns((now) => moveCards(now, move.ids, move.to))
        }
        onSelectedChange={(selected) => update({ selected })}
      >
        {columns.map((column) => (
          <BoardColumn key={column.id} id={column.id}>
            <BoardColumnHeader>
              <BoardColumnTitle>{STAGES[column.id]}</BoardColumnTitle>
              <BoardColumnCount>{column.items.length}</BoardColumnCount>
            </BoardColumnHeader>
            <BoardCards>
              {column.items.length === 0 && (
                <BoardColumnEmpty>Nothing here</BoardColumnEmpty>
              )}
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
