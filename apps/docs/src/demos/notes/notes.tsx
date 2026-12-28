import { ATTACHMENT_RENDERERS } from "@orz/fixtures/renderers.ts";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@orz/ui/components/dropdown-menu";
import { Pane, PaneGroup } from "@orz/ui/components/pane";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@orz/ui/components/segmented-control";
import { Timestamp } from "@orz/ui/components/timestamp";
import {
  Toolbar,
  ToolbarButton,
  ToolbarItem,
  ToolbarOverflow,
} from "@orz/ui/components/toolbar";
import { TooltipProvider } from "@orz/ui/components/tooltip";
import { MD_UP } from "@orz/ui/hooks/use-media-query";
import { isPlainClick } from "@orz/ui/lib/link";
import { EditorShortcutsHelp } from "@orz/ui-codemirror/components/editor-shortcuts-help";
import { MarkdownEditor } from "@orz/ui-codemirror/components/markdown-editor";
import { ContentRenderers } from "@orz/ui-content";
import {
  AttachmentLinkDownload,
  AttachmentViewerProvider,
} from "@orz/ui-content/attachment";
import {
  attachmentLinks,
  type FileLinkOptions,
  Markdown,
  markdownEmbeds,
} from "@orz/ui-markdown";
import { mermaidContent } from "@orz/ui-mermaid";
import { clsx } from "clsx";
import { ArrowLeftIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useDeferredValue, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { hrefOf } from "../../routes.ts";
import { setHash, useHash } from "../demo-state.ts";
import { useStableActions } from "../stable-actions.ts";
import { useViewerHistory } from "../viewer-history.ts";
import { noteCompletions } from "./completions.ts";
import { type ListedNote, NoteList } from "./note-list.tsx";
import {
  FILE_RESOLVER,
  findFile,
  matches,
  NOTES,
  tagCounts,
  titleOf,
  wordCount,
} from "./notebook.ts";

// A mermaid fence is a diagram before it is code; files a note embeds or links go to the rest.
const RENDERERS = [mermaidContent, ...ATTACHMENT_RENDERERS];

// A click on a file's name opens it here; the icon at its end saves it.
const FILES = {
  ...FILE_RESOLVER,
  action: (file) => <AttachmentLinkDownload file={file} />,
} satisfies FileLinkOptions & typeof FILE_RESOLVER;
const PLUGINS = [markdownEmbeds(FILES), attachmentLinks(FILES)];

/** What a wide screen shows of the open note. */
type Mode = "edit" | "split" | "preview";

const MODES: { mode: Mode; label: string }[] = [
  { mode: "edit", label: "Edit" },
  { mode: "split", label: "Split" },
  { mode: "preview", label: "Preview" },
];

/** The least width the note's title keeps in its bar before the view switch gives up its room. */
const TITLE_MIN_WIDTH = 96;

// The list of notes, for the phone's Back. Absolute, so a prerendered link carries the base.
const LIST = hrefOf("/demos/notes/", import.meta.env.BASE_URL);

/** Marks the history entry `show` pushed for a note, so the phone's Back to notes can step back over it. */
interface Pushed {
  notesNote: true;
}

/**
 * Show the note `id`, kept in the URL as `#<id>`; null is the list, which a phone shows alone.
 * A note opened from the list on a phone covers it, so it pushes an entry, which Back pops. On a
 * wide screen the list stays beside the note, and from another note the list is covered already:
 * there it replaces the entry, so Back never lands on a screen that looks the same, nor walks
 * through every note read.
 */
function show(id: string | null) {
  const pushed = (history.state as Partial<Pushed> | null)?.notesNote;
  if (id === null) {
    if (pushed) history.back();
    else setHash("", { push: false });
  } else if (location.hash === "" && !matchMedia(MD_UP).matches) {
    setHash(id, { push: true, state: { notesNote: true } satisfies Pushed });
  } else {
    setHash(id, { push: false, state: history.state });
  }
}

let created = 0;

/**
 * A notebook: notes in folders, filtered by words and `#tags`, each written in markdown beside its
 * rendered preview. `/` at the start of a line offers blocks — diagrams among them — and `#` the
 * tags already in use. Below `md` the list and the note take turns, as the inbox's do; below `lg`
 * there is room for the editor or the preview, not both.
 */
export function Notes() {
  const [notes, setNotes] = useState<ListedNote[]>(() =>
    NOTES.map((note) => ({ ...note })),
  );
  const hash = useHash();
  // A note named in the address is open: on a phone it is pushed over the list.
  const opened = notes.some(({ id }) => id === hash);
  // The note shown while the address names none: a wide screen's, and the list's mark on a phone.
  const [last, setLast] = useState(NOTES[0]?.id ?? "");
  if (opened && last !== hash) setLast(hash);
  const shownId = opened ? hash : last;
  const [mode, setMode] = useState<Mode>("split");
  // A phone opens a note to read it, and writes only when asked to.
  const [phoneEditing, setPhoneEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [fresh, setFresh] = useState<string | null>(null);

  // Typing updates the editor at once; the list, the tags and the preview follow when React has
  // time, so a long note or a diagram never holds up a keystroke.
  const settled = useDeferredValue(notes);
  const tags = useMemo(
    () => tagCounts(settled.map((note) => note.body)),
    [settled],
  );
  const tagsNow = useRef(tags);
  tagsNow.current = tags;
  // Built once: MarkdownEditor reconfigures whenever it gets a new extension.
  const extensions = useMemo(() => noteCompletions(() => tagsNow.current), []);

  // A tag no note carries any more has no chip to turn it off with.
  const active = useMemo(
    () => new Set([...chosen].filter((tag) => tags.some(([t]) => t === tag))),
    [chosen, tags],
  );
  const shown = useMemo(
    () => settled.filter((note) => matches(note.body, query, active)),
    [settled, query, active],
  );
  const note = notes.find(({ id }) => id === shownId) ?? notes[0];
  const preview = settled.find(({ id }) => id === note?.id)?.body ?? "";

  const open = (id: string) => {
    show(id);
    setPhoneEditing(false);
    setFresh(null);
  };

  const create = () => {
    created += 1;
    const id = `new-${created}`;
    setNotes((list) => [
      ...list,
      {
        id,
        folder: note?.folder ?? "Journal",
        updated: new Date().toISOString(),
        body: "",
      },
    ]);
    setQuery("");
    setChosen(new Set());
    show(id);
    setPhoneEditing(true);
    setMode((was) => (was === "preview" ? "split" : was));
    setFresh(id);
  };

  // Nothing is asked first: the note comes back from the toast, where it was.
  const remove = (id: string) => {
    const at = notes.findIndex((each) => each.id === id);
    const gone = notes[at];
    if (!gone) return;
    const rest = notes.filter((each) => each.id !== id);
    setNotes(rest);
    setLast(rest[Math.min(at, rest.length - 1)]?.id ?? "");
    show(null);
    toast(`Deleted “${titleOf(gone.body)}”`, {
      action: {
        label: "Undo",
        onClick: () => {
          setNotes((list) => [...list.slice(0, at), gone, ...list.slice(at)]);
          show(id);
        },
      },
    });
  };

  const onList = useStableActions({
    onToggleTag: (tag: string) =>
      setChosen((was) => {
        const next = new Set(was);
        if (!next.delete(tag)) next.add(tag);
        return next;
      }),
    onClear: () => {
      setQuery("");
      setChosen(new Set());
    },
    onOpen: open,
    onNew: create,
  });

  const viewer = useViewerHistory(findFile);

  const edit = (id: string, body: string) =>
    setNotes((list) =>
      list.map((each) =>
        each.id === id
          ? { ...each, body, updated: new Date().toISOString() }
          : each,
      ),
    );

  return (
    <TooltipProvider>
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider
          state={viewer.state}
          onStateChange={viewer.onStateChange}
        >
          <PaneGroup className="flex h-full overflow-hidden">
            <Pane edge={{ md: "end" }} asChild>
              <nav
                aria-label="Notebook"
                className={clsx(
                  "flex min-w-0 flex-1 flex-col md:w-72 md:flex-none",
                  opened && "max-md:hidden",
                )}
              >
                <NoteList
                  notes={shown}
                  selected={shownId}
                  query={query}
                  onQuery={setQuery}
                  tags={tags}
                  chosen={active}
                  {...onList}
                />
              </nav>
            </Pane>
            {note && (
              <Pane asChild>
                <article
                  aria-labelledby="note-title"
                  className={clsx(
                    "flex min-w-0 flex-1 flex-col",
                    !opened && "max-md:hidden",
                  )}
                >
                  <header className="shrink-0">
                    {/* The title runs to two lines, taller than a control: before the page lays
                        the bar out, its row is not cut to a control's height. */}
                    <Toolbar
                      edge="bottom"
                      aria-labelledby="note-title"
                      className="gap-2 px-2 py-2 [--orz-toolbar-row-cap:none] md:px-4"
                    >
                      <ToolbarButton
                        asChild
                        className="md:hidden"
                        priority="pin"
                      >
                        <a
                          href={LIST}
                          aria-label="Back to notes"
                          onClick={(event) => {
                            if (!isPlainClick(event)) return;
                            event.preventDefault();
                            show(null);
                          }}
                        >
                          <ArrowLeftIcon />
                        </a>
                      </ToolbarButton>
                      <ToolbarItem flex minWidth={TITLE_MIN_WIDTH}>
                        <div className="min-w-0 flex-1">
                          <h2
                            id="note-title"
                            className="truncate font-semibold leading-snug"
                          >
                            {titleOf(note.body)}
                          </h2>
                          <p className="truncate text-muted-foreground text-ui-sm">
                            {note.folder} · Edited{" "}
                            <Timestamp value={note.updated} />
                          </p>
                        </div>
                      </ToolbarItem>
                      <SegmentedControl
                        aria-label="View"
                        value={mode}
                        onValueChange={(value) => setMode(value as Mode)}
                        className="max-lg:hidden"
                      >
                        {MODES.map(({ mode: value, label }) => (
                          <SegmentedControlItem key={value} value={value}>
                            {label}
                          </SegmentedControlItem>
                        ))}
                      </SegmentedControl>
                      <SegmentedControl
                        aria-label="View"
                        value={phoneEditing ? "edit" : "preview"}
                        onValueChange={(value) =>
                          setPhoneEditing(value === "edit")
                        }
                        className="lg:hidden"
                      >
                        <SegmentedControlItem value="edit">
                          Edit
                        </SegmentedControlItem>
                        <SegmentedControlItem value="preview">
                          Preview
                        </SegmentedControlItem>
                      </SegmentedControl>
                      <ToolbarItem
                        className={clsx(
                          mode === "preview" && "lg:hidden",
                          !phoneEditing && "max-lg:hidden",
                        )}
                      >
                        <EditorShortcutsHelp />
                      </ToolbarItem>
                      <ToolbarOverflow contentClassName="w-44">
                        <DropdownMenuItem onSelect={create}>
                          <PlusIcon />
                          New note
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => remove(note.id)}
                        >
                          <Trash2Icon />
                          Delete note
                        </DropdownMenuItem>
                      </ToolbarOverflow>
                    </Toolbar>
                  </header>
                  <div className="flex min-h-0 flex-1">
                    <Pane
                      edge={mode === "split" ? { lg: "end" } : "none"}
                      asChild
                    >
                      <section
                        aria-label="Markdown"
                        className={clsx(
                          "flex min-w-0 flex-1 flex-col",
                          mode === "preview" && "lg:hidden",
                          !phoneEditing && "max-lg:hidden",
                        )}
                      >
                        <MarkdownEditor
                          key={note.id}
                          initialValue={note.body}
                          ariaLabel="Note"
                          placeholder="Start with a # heading. Type / at the start of a line for a block."
                          autoFocus={fresh === note.id}
                          onChange={(body) => edit(note.id, body)}
                          extensions={extensions}
                          variant="document"
                          className="h-full min-h-0 px-2 py-2 md:px-3"
                        />
                      </section>
                    </Pane>
                    <Pane asChild>
                      <section
                        aria-label="Preview"
                        className={clsx(
                          "flex min-w-0 flex-1 flex-col",
                          mode === "edit" && "lg:hidden",
                          phoneEditing && "max-lg:hidden",
                        )}
                      >
                        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">
                          {preview.trim() === "" ? (
                            <p className="text-muted-foreground text-ui">
                              Nothing to preview yet.
                            </p>
                          ) : (
                            <Markdown
                              plugins={PLUGINS}
                              headingLevel={2}
                              className="mx-auto max-w-prose"
                            >
                              {preview}
                            </Markdown>
                          )}
                        </div>
                      </section>
                    </Pane>
                  </div>
                  <Pane variant="statusbar" asChild>
                    <footer className="shrink-0 px-4 py-1.5">
                      {wordCount(note.body)} words · Kept in this tab only
                    </footer>
                  </Pane>
                </article>
              </Pane>
            )}
          </PaneGroup>
        </AttachmentViewerProvider>
      </ContentRenderers>
    </TooltipProvider>
  );
}
