import { Button } from "@orz/ui/components/button";
import { EmptyState } from "@orz/ui/components/empty-state";
import { List, ListItem, ListLabel } from "@orz/ui/components/list";
import { Pane } from "@orz/ui/components/pane";
import { SearchInput } from "@orz/ui/components/search-input";
import { Timestamp } from "@orz/ui/components/timestamp";
import { Toggle } from "@orz/ui/components/toggle";
import { isPlainClick } from "@orz/ui/lib/link";
import { NotebookIcon, PlusIcon } from "lucide-react";
import { memo } from "react";
import { NOTE_FOLDERS, snippetOf, titleOf } from "./notebook.ts";

/** A note as the list shows it: the text as it stands, and when it last changed. */
export interface ListedNote {
  id: string;
  folder: string;
  updated: string;
  body: string;
}

const NoteRow = memo(function NoteRow({
  note,
  selected,
  onOpen,
}: {
  note: ListedNote;
  selected: boolean;
  onOpen: (id: string) => void;
}) {
  return (
    <li>
      <ListItem asChild current={selected}>
        <a
          href={`#${note.id}`}
          aria-current={selected ? "true" : undefined}
          onClick={(event) => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            onOpen(note.id);
          }}
          className="grid w-full grid-cols-[1fr_auto] items-baseline gap-x-2 px-2.5 py-2 text-left touch:min-h-touch"
        >
          <span className="truncate font-semibold text-ui">
            {titleOf(note.body)}
          </span>
          <Timestamp
            value={note.updated}
            format="date"
            className="text-muted-foreground text-ui-sm"
          />
          <span className="col-span-2 line-clamp-2 text-muted-foreground text-ui-sm md:line-clamp-1">
            {snippetOf(note.body)}
          </span>
        </a>
      </ListItem>
    </li>
  );
});

/**
 * The notebook's left column: a filter over the notes, the tags to narrow them by, and the notes
 * themselves under their folders, the latest change first. The list follows a key in the editor
 * once React has time, and the key itself leaves it alone.
 */
export const NoteList = memo(function NoteList({
  notes,
  selected,
  query,
  onQuery,
  tags,
  chosen,
  onToggleTag,
  onClear,
  onOpen,
  onNew,
}: {
  /** Already filtered. */
  notes: readonly ListedNote[];
  selected: string;
  query: string;
  onQuery: (query: string) => void;
  /** Every tag in the notebook with its count. */
  tags: readonly [string, number][];
  chosen: ReadonlySet<string>;
  onToggleTag: (tag: string) => void;
  onClear: () => void;
  onOpen: (id: string) => void;
  onNew: () => void;
}) {
  const filtered = query !== "" || chosen.size > 0;
  return (
    <>
      <Pane className="grid shrink-0 gap-2 px-3.5 py-3 touch:pt-hit-sm">
        <div className="flex items-center gap-2 touch:min-h-touch">
          <h2 className="flex-1 font-semibold">Notes</h2>
          <Button size="sm" variant="outline" onClick={onNew}>
            <PlusIcon />
            New note
          </Button>
        </div>
        <SearchInput
          aria-label="Filter notes"
          placeholder="Filter notes…"
          enterKeyHint="search"
          value={query}
          onValueChange={onQuery}
        />
        {tags.length > 0 && (
          <fieldset aria-label="Tags" className="flex min-w-0 flex-wrap gap-1">
            {tags.map(([tag, count]) => (
              <Toggle
                key={tag}
                pressed={chosen.has(tag)}
                onPressedChange={() => onToggleTag(tag)}
              >
                #{tag}
                <span className="font-normal tabular-nums">{count}</span>
              </Toggle>
            ))}
          </fieldset>
        )}
      </Pane>
      {/* The room at the sides is for the point an open note makes at the text beside it, and its ring. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-3">
        {notes.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={NotebookIcon}
              title="No notes match"
              action={
                <Button variant="outline" size="sm" onClick={onClear}>
                  Clear filter
                </Button>
              }
            >
              Try fewer words, or fewer tags.
            </EmptyState>
          ) : (
            <EmptyState
              icon={NotebookIcon}
              title="No notes yet"
              action={
                <Button variant="outline" size="sm" onClick={onNew}>
                  <PlusIcon />
                  New note
                </Button>
              }
            >
              A note is markdown, kept in this tab. Start one with a # heading.
            </EmptyState>
          )
        ) : (
          <div className="grid gap-3">
            {NOTE_FOLDERS.map((folder) => {
              const inFolder = notes
                .filter((note) => note.folder === folder)
                .sort((a, b) => b.updated.localeCompare(a.updated));
              if (inFolder.length === 0) return null;
              return (
                <List key={folder} variant="listbox" framed beside="md" asChild>
                  <section aria-labelledby={`notes-folder-${folder}`}>
                    <ListLabel asChild>
                      <h3 id={`notes-folder-${folder}`}>{folder}</h3>
                    </ListLabel>
                    <ul>
                      {inFolder.map((note) => (
                        <NoteRow
                          key={note.id}
                          note={note}
                          selected={note.id === selected}
                          onOpen={onOpen}
                        />
                      ))}
                    </ul>
                  </section>
                </List>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
});
