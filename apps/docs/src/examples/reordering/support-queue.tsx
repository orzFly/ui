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
  BoardColumnHeader,
  type BoardColumnPlaces,
  BoardColumnTitle,
  type BoardPlace,
  BoardPlaceholder,
  moveCards,
  useBoardRows,
} from "@orz/ui/components/board";
import { Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { LoadMoreFooter } from "@orz/ui/components/load-more";
import { Pane } from "@orz/ui/components/pane";
import { useVirtualizer } from "@tanstack/react-virtual";
import { EllipsisIcon } from "lucide-react";
import {
  type ComponentProps,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const QUEUES: Record<string, string> = {
  new: "New",
  open: "Open",
  solved: "Solved",
};
const SUBJECTS = [
  "Can't sign in after the update",
  "Invoice shows the wrong currency",
  "Export stops at ten thousand rows",
  "Reset link has expired",
  "Two-factor code is rejected",
  "Upload times out on large files",
  "Search misses archived messages",
  "Dark theme resets on reload",
  "Charged twice this month",
  "Calendar shows the wrong time zone",
  "Can't remove a former teammate",
  "Webhook fires twice",
];
const TOPICS = ["account", "billing", "bug", "question"];

const tickets = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => String(from - i));
const SOLVED = tickets(4600, 600);
const PAGE = 100;

type Move = (ids: string[], to: BoardPlace) => void;

function Ticket({
  id,
  queue,
  move,
  ...props
}: Omit<ComponentProps<typeof BoardCard>, "id" | "name"> & {
  id: string;
  queue: string;
  move: Move;
}) {
  const n = Number(id);
  return (
    <BoardCard id={id} name={`#${id}`} {...props}>
      <div className="flex items-start gap-2">
        <BoardCardLink href={`#ticket-${id}`} className="flex-1">
          {SUBJECTS[n % SUBJECTS.length]}
        </BoardCardLink>
        <BoardCardSelect id={id} className="mt-0.5" />
      </div>
      <div className="flex items-center gap-2 text-muted-foreground text-ui-sm">
        <span className="font-mono">#{id}</span>
        <Badge variant="dot">{TOPICS[n % TOPICS.length]}</Badge>
        <BoardCardActions className="-my-1 ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Actions for #${id}`}
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuLabel>Move to</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={queue}
                onValueChange={(next) => {
                  if (next !== queue) move([id], { column: next, index: 0 });
                }}
              >
                {Object.entries(QUEUES).map(([each, name]) => (
                  <DropdownMenuRadioItem key={each} value={each}>
                    {name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </BoardCardActions>
      </div>
    </BoardCard>
  );
}

/** A queue too long to draw whole: only the rows near its view, each placed where it stands. */
function VirtualTickets({
  queue,
  move,
  children,
}: {
  queue: string;
  move: Move;
  children?: ReactNode;
}) {
  const rows = useBoardRows();
  const scroller = useRef<HTMLUListElement>(null);
  // The rows start below the list's own padding, as its cards would in the flow.
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    const list = scroller.current;
    if (list) setTop(Number.parseFloat(getComputedStyle(list).paddingTop) || 0);
  }, []);
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller.current,
    estimateSize: (index) => {
      const row = rows[index];
      return row?.type === "place" ? row.height : 76;
    },
    getItemKey: (index) => {
      const row = rows[index];
      return row?.type === "card" ? row.id : "place";
    },
    gap: 8,
    overscan: 4,
    scrollMargin: top,
    scrollPaddingStart: top,
  });
  return (
    <BoardCards
      ref={scroller}
      className="relative"
      scrollToRow={(index) => virtualizer.scrollToIndex(index)}
    >
      <li
        aria-hidden
        className="shrink-0"
        style={{ height: virtualizer.getTotalSize() }}
      />
      {virtualizer.getVirtualItems().map((item) => {
        const row = rows[item.index];
        const place = {
          ref: virtualizer.measureElement,
          "data-index": item.index,
          className: "absolute inset-x-2 top-0",
          style: { transform: `translateY(${item.start}px)` },
        };
        return row?.type === "card" ? (
          <Ticket
            key={row.id}
            id={row.id}
            queue={queue}
            move={move}
            {...place}
          />
        ) : (
          <BoardPlaceholder key="place" {...place} />
        );
      })}
      {children}
    </BoardCards>
  );
}

export function SupportQueue() {
  const [columns, setColumns] = useState<BoardColumnPlaces[]>(() => [
    { id: "new", items: tickets(4612, 4), landsAt: 0 },
    { id: "open", items: tickets(4608, 8), landsAt: 0 },
    { id: "solved", items: SOLVED.slice(0, PAGE), landsAt: 0 },
  ]);
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const focusRequested = useRef(false);
  const read = new Set(columns.flatMap((column) => column.items));
  const unread = SOLVED.filter((id) => !read.has(id));
  const move: Move = (ids, to) => setColumns((now) => moveCards(now, ids, to));
  const loadMore = () => {
    focusRequested.current = true;
    setPending(true);
    setTimeout(() => {
      setColumns((now) =>
        now.map((column) =>
          column.id === "solved"
            ? { ...column, items: [...column.items, ...unread.slice(0, PAGE)] }
            : column,
        ),
      );
      setPending(false);
    }, 600);
  };
  const counted = columns.map((column) =>
    column.id === "solved"
      ? { ...column, count: column.items.length + unread.length }
      : column,
  );
  return (
    <Pane purpose="app" className="flex h-96 overflow-hidden">
      <Pane purpose="panel" className="flex min-w-0 flex-1 flex-col">
        <Board
          aria-label="Tickets"
          className="flex-1"
          columns={counted}
          selected={selected}
          onSelectedChange={setSelected}
          onMove={({ ids, to }) => move(ids, to)}
        >
          {counted.map((column) => (
            <BoardColumn key={column.id} id={column.id}>
              <BoardColumnHeader>
                <BoardColumnTitle>{QUEUES[column.id]}</BoardColumnTitle>
                <BoardColumnCount>
                  {column.count ?? column.items.length}
                </BoardColumnCount>
              </BoardColumnHeader>
              {column.id === "solved" ? (
                <VirtualTickets queue={column.id} move={move}>
                  {unread.length > 0 && (
                    <BoardCardsFooter>
                      <LoadMoreFooter
                        pending={pending}
                        error={null}
                        onLoadMore={loadMore}
                        focusRequested={focusRequested}
                      />
                    </BoardCardsFooter>
                  )}
                </VirtualTickets>
              ) : (
                <BoardCards>
                  {column.items.map((id) => (
                    <Ticket key={id} id={id} queue={column.id} move={move} />
                  ))}
                </BoardCards>
              )}
            </BoardColumn>
          ))}
        </Board>
      </Pane>
    </Pane>
  );
}
