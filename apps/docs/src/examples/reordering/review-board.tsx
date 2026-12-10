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
  moveCards,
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
import { Pane } from "@orz/ui/components/pane";
import { EllipsisIcon } from "lucide-react";
import { useState } from "react";

const PULLS: Record<string, { title: string; label: string }> = {
  "81": { title: "Retry a failed fetch once", label: "bug" },
  "79": { title: "Fold diacritics in the filter menu", label: "feature" },
  "77": { title: "Smaller font files", label: "perf" },
  "74": { title: "Keyboard help for the demos", label: "docs" },
  "70": { title: "Undo after closing a task", label: "feature" },
};
const STAGES: Record<string, string> = {
  draft: "Draft",
  review: "In review",
  merging: "Merging",
};
/** The colour someone gave each stage, a tag colour's name. */
const COLORS: Record<string, string> = {
  draft: "gray",
  review: "blue",
  merging: "purple",
};

export function ReviewBoard() {
  const [columns, setColumns] = useState([
    { id: "draft", items: ["81", "79"] },
    { id: "review", items: ["77", "74", "70"] },
    { id: "merging", items: [] as string[] },
  ]);
  const [selected, setSelected] = useState<string[]>([]);
  const [folded, setFolded] = useState<string[]>([]);
  const move = (ids: string[], to: { column: string; index: number }) =>
    setColumns((now) => moveCards(now, ids, to));
  return (
    <Pane purpose="app" className="flex h-96 overflow-hidden">
      <Pane purpose="panel" className="flex min-w-0 flex-1 flex-col">
        <Board
          aria-label="Pull requests"
          className="flex-1"
          columns={columns}
          selected={selected}
          onSelectedChange={setSelected}
          folded={folded}
          onFoldedChange={setFolded}
          onMove={({ ids, to }) => move(ids, to)}
        >
          {columns.map((column) => (
            <BoardColumn
              key={column.id}
              id={column.id}
              color={COLORS[column.id]}
            >
              <BoardColumnHeader>
                <BoardColumnTitle>{STAGES[column.id]}</BoardColumnTitle>
                <BoardColumnCount>{column.items.length}</BoardColumnCount>
              </BoardColumnHeader>
              <BoardCards>
                {column.items.length === 0 && (
                  <BoardColumnEmpty>Nothing here</BoardColumnEmpty>
                )}
                {column.items.map((id) => (
                  <BoardCard key={id} id={id} name={`#${id}`}>
                    <div className="flex items-start gap-2">
                      <BoardCardLink href={`#pull-${id}`} className="flex-1">
                        {PULLS[id]?.title}
                      </BoardCardLink>
                      <BoardCardSelect id={id} className="mt-0.5" />
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground text-ui-sm">
                      <span className="font-mono">#{id}</span>
                      <Badge variant="dot">{PULLS[id]?.label}</Badge>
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
                              value={column.id}
                              onValueChange={(stage) => {
                                if (stage === column.id) return;
                                move([id], { column: stage, index: 0 });
                              }}
                            >
                              {Object.entries(STAGES).map(([stage, name]) => (
                                <DropdownMenuRadioItem
                                  key={stage}
                                  value={stage}
                                >
                                  {name}
                                </DropdownMenuRadioItem>
                              ))}
                            </DropdownMenuRadioGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </BoardCardActions>
                    </div>
                  </BoardCard>
                ))}
              </BoardCards>
            </BoardColumn>
          ))}
        </Board>
      </Pane>
    </Pane>
  );
}
