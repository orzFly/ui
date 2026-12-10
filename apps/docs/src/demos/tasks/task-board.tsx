import {
  TASK_STATUS_COLORS,
  type Task,
  type TaskStatus,
} from "@orz/fixtures/tasks.ts";
import { Badge } from "@orz/ui/components/badge";
import {
  Board,
  BoardCard,
  BoardCardActions,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardColumn,
  BoardColumnCount,
  BoardColumnEmpty,
  BoardColumnHeader,
  BoardColumnTitle,
  type BoardMove,
} from "@orz/ui/components/board";
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@orz/ui/components/dropdown-menu";
import { isPlainClick } from "@orz/ui/lib/link";
import { ArrowDownIcon, ArrowRightLeftIcon, ArrowUpIcon } from "lucide-react";
import { useId } from "react";
import {
  type Column,
  labelColor,
  personOf,
  STATUSES,
  statusLabel,
  taskKey,
} from "./board.ts";
import { taskHref } from "./location.ts";
import { PersonAvatar } from "./parts.tsx";
import { type RowActions, RowMenu } from "./task-table.tsx";

/** Where a card stands, for the moves its menu offers without a drag. */
interface Spot {
  status: TaskStatus;
  index: number;
  count: number;
}

/**
 * A task on the board: its title a link to it, whose plain click opens its details beside the
 * board; its key, labels and assignee under it, and a menu that moves it without a drag.
 */
function TaskCard({
  task,
  spot,
  open,
  actions,
  onMove,
}: {
  task: Task;
  spot: Spot;
  open: boolean;
  actions: RowActions;
  onMove: (move: BoardMove) => void;
}) {
  const person = task.assignee === null ? undefined : personOf(task.assignee);
  const key = taskKey(task.id);
  const id = String(task.id);
  const step = (by: number) =>
    onMove({ ids: [id], to: { column: spot.status, index: spot.index + by } });
  return (
    <BoardCard id={id} name={key} current={open} data-task={task.id}>
      <div className="flex items-start gap-2">
        <BoardCardLink
          href={taskHref(task.id, "board")}
          aria-current={open ? "true" : undefined}
          className="line-clamp-3 flex-1"
          onClick={(event) => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            actions.onOpen(task.id);
          }}
        >
          {task.title}
        </BoardCardLink>
        <BoardCardSelect id={id} name={key} className="mt-0.5" />
      </div>
      <div className="flex min-h-6 items-center gap-2 text-muted-foreground text-ui-sm">
        <span className="font-mono">{key}</span>
        <span className="flex min-w-0 flex-1 flex-wrap gap-x-2.5">
          {task.labels.map((label) => (
            <Badge key={label} variant="dot" color={labelColor(label)}>
              {label}
            </Badge>
          ))}
        </span>
        {person && (
          <span className="flex shrink-0">
            <PersonAvatar login={person.login} />
            <span className="sr-only">{person.name}</span>
          </span>
        )}
        <BoardCardActions className="-my-1 -mr-1">
          <RowMenu task={task} actions={actions}>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <ArrowRightLeftIcon />
                Move to
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-44">
                <DropdownMenuRadioGroup
                  value={task.status}
                  onValueChange={(status) => {
                    if (status === task.status) return;
                    onMove({ ids: [id], to: { column: status, index: 0 } });
                  }}
                >
                  {STATUSES.map(({ value, label }) => (
                    <DropdownMenuRadioItem key={value} value={value}>
                      {label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem
              disabled={spot.index === 0}
              onSelect={() => step(-1)}
            >
              <ArrowUpIcon />
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={spot.index === spot.count - 1}
              onSelect={() => step(1)}
            >
              <ArrowDownIcon />
              Move down
            </DropdownMenuItem>
          </RowMenu>
        </BoardCardActions>
      </div>
    </BoardCard>
  );
}

function TaskColumn({
  column,
  openId,
  actions,
  onMove,
}: {
  column: Column;
  openId: number | null;
  actions: RowActions;
  onMove: (move: BoardMove) => void;
}) {
  const headingId = useId();
  return (
    <BoardColumn
      id={column.status}
      name={statusLabel(column.status)}
      color={TASK_STATUS_COLORS[column.status]}
      aria-labelledby={headingId}
    >
      <BoardColumnHeader>
        <BoardColumnTitle id={headingId}>
          {statusLabel(column.status)}
        </BoardColumnTitle>
        <BoardColumnCount>{column.tasks.length}</BoardColumnCount>
      </BoardColumnHeader>
      <BoardCards>
        {column.tasks.length === 0 && (
          <BoardColumnEmpty>No tasks</BoardColumnEmpty>
        )}
        {column.tasks.map((task, index) => (
          <TaskCard
            key={task.id}
            task={task}
            spot={{
              status: column.status,
              index,
              count: column.tasks.length,
            }}
            open={task.id === openId}
            actions={actions}
            onMove={onMove}
          />
        ))}
      </BoardCards>
    </BoardColumn>
  );
}

/**
 * The tasks as a board: a column for each status, side by side, which scroll sideways when they
 * run out of room and down each on its own; on a phone a column at a time, snapped into place.
 * A card dragged to another column takes its status, and its place in the column is its place
 * in the list; ticked cards go together. A drag from a card's box across others ticks them all,
 * across columns too. Each column wears the colour its status was given, and folds to a strip from
 * the button at its header's end.
 */
export function TaskBoard({
  columns,
  openId,
  actions,
  selected,
  onSelectedChange,
  folded,
  onFoldedChange,
  onMove,
}: {
  columns: readonly Column[];
  openId: number | null;
  actions: RowActions;
  selected: readonly number[];
  onSelectedChange: (selected: number[]) => void;
  folded: readonly string[];
  onFoldedChange: (folded: string[]) => void;
  onMove: (move: BoardMove) => void;
}) {
  return (
    <Board
      aria-label="Board"
      className="flex-1"
      columns={columns.map((column) => ({
        id: column.status,
        items: column.tasks.map((task) => String(task.id)),
      }))}
      selected={selected.map(String)}
      onSelectedChange={(ids) => onSelectedChange(ids.map(Number))}
      folded={folded}
      onFoldedChange={onFoldedChange}
      onMove={onMove}
    >
      {columns.map((column) => (
        <TaskColumn
          key={column.status}
          column={column}
          openId={openId}
          actions={actions}
          onMove={onMove}
        />
      ))}
    </Board>
  );
}
