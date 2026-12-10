import type { EditorView } from "@codemirror/view";
import { Button } from "@orz/ui/components/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orz/ui/components/dialog";
import {
  FileStatusMark,
  FileTree,
  FileTreeItem,
} from "@orz/ui/components/file-tree";
import { NavListFrame } from "@orz/ui/components/nav-list";
import { Pane } from "@orz/ui/components/pane";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@orz/ui/components/select";
import { UnsavedChangesDialog } from "@orz/ui/components/unsaved-changes-dialog";
import type { FileStatus } from "@orz/ui/lib/file-tree";
import { isPlainClick } from "@orz/ui/lib/link";
import { CodeDiffBlock } from "@orz/ui-code";
import { CodeEditor } from "@orz/ui-codemirror/components/code-editor";
import { jsonSupport } from "@orz/ui-codemirror/extensions/json";
import { CircleAlertIcon, CircleCheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { setHash, useHash } from "../demo-state.ts";
import { configExtensions, PROBLEM_ID } from "./editor.ts";
import { CONFIG_FILES } from "./files.ts";
import { checkJson } from "./json-check.ts";

type Texts = Record<string, string>;

const initialTexts = (): Texts =>
  Object.fromEntries(
    CONFIG_FILES.map(({ name, contents }) => [name, contents]),
  );

/** The folder the files are in, which heads the list of them. */
const FOLDER = "config/";
const SECTIONS = [FOLDER];
const PATHS = CONFIG_FILES.map(({ name }) => FOLDER + name);
const UNSAVED = { modified: "Unsaved" };
/** In the tree's order, for the Select that stands in for it on a phone. */
const BY_NAME = [...CONFIG_FILES].sort((a, b) => a.name.localeCompare(b.name));

/**
 * Shows the file `name`, kept in the URL as `#<name>`. Replaces rather than pushes: Back leaves the
 * demo instead of stepping through the files, so it never switches files past the unsaved-edits
 * prompt.
 */
const show = (name: string) => setHash(name, { push: false });

/**
 * A JSON config editor: a file tree beside the open file, its first syntax error named by line
 * under the editor, the edits reviewed as a diff before they are saved, and a prompt before
 * switching away from unsaved ones. Saves last as long as the page.
 */
export function ConfigEditor() {
  const [saved, setSaved] = useState(initialTexts);
  const [drafts, setDrafts] = useState(initialTexts);
  const hash = useHash();
  const name = CONFIG_FILES.some((file) => file.name === hash)
    ? hash
    : (CONFIG_FILES[0]?.name ?? "");
  // Bumped when the draft changes under the editor (a discard, its undo), so it reopens on the new text.
  const [revision, setRevision] = useState(0);
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const view = useRef<EditorView | null>(null);
  const saveButton = useRef<HTMLButtonElement>(null);

  const draft = drafts[name] ?? "";
  const before = saved[name] ?? "";
  const dirty = draft !== before;
  const problem = checkJson(draft);
  const unsaved = CONFIG_FILES.filter(
    (file) => drafts[file.name] !== saved[file.name],
  ).map((file) => file.name);
  const anyDirty = unsaved.length > 0;
  // An unsaved file is marked as the tree marks a modified one, named "Unsaved".
  const status: Record<string, FileStatus> = Object.fromEntries(
    unsaved.map((each) => [FOLDER + each, "modified"]),
  );

  useEffect(() => {
    if (!anyDirty) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", onUnload);
    return () => removeEventListener("beforeunload", onUnload);
  }, [anyDirty]);

  const open = (next: string) => {
    if (next === name) return;
    if (dirty) setLeavingTo(next);
    else show(next);
  };

  const save = () => {
    if (!dirty || problem !== null) return;
    setSaved((was) => ({ ...was, [name]: draft }));
    setReviewing(false);
    toast.success(`${name} saved`);
  };
  // The editor binds its keys once, at mount; Mod-S calls whatever save is current.
  const saveNow = useRef(save);
  saveNow.current = save;
  const [keys] = useState(() => [
    {
      key: "Mod-s",
      preventDefault: true,
      run: () => {
        saveNow.current();
        return true;
      },
    },
  ]);

  const discard = () => {
    const file = name;
    const lost = draft;
    setDrafts((was) => ({ ...was, [file]: saved[file] ?? "" }));
    setRevision((count) => count + 1);
    setReviewing(false);
    toast(`Changes to ${file} discarded`, {
      action: {
        label: "Undo",
        onClick: () => {
          setDrafts((was) => ({ ...was, [file]: lost }));
          show(file);
          setRevision((count) => count + 1);
        },
      },
    });
  };

  const showProblem = () => {
    const current = view.current;
    if (!current || problem === null) return;
    current.dispatch({
      selection: { anchor: problem.from },
      scrollIntoView: true,
    });
    current.focus();
  };

  return (
    <Pane purpose="app" className="flex h-full overflow-hidden">
      <Pane
        purpose="sidebar"
        edge="end"
        className="hidden w-64 shrink-0 flex-col md:flex"
      >
        <NavListFrame className="flex min-h-0 flex-1 flex-col">
          <nav aria-label="Config" className="min-h-0 flex-1 overflow-y-auto">
            <FileTree
              aria-label="Files"
              paths={PATHS}
              sections={SECTIONS}
              current={FOLDER + name}
              status={status}
              statusLabels={UNSAVED}
            >
              {(file) => {
                const to = file.path.slice(FOLDER.length);
                return (
                  <FileTreeItem
                    href={`#${to}`}
                    onClick={(event) => {
                      if (!isPlainClick(event)) return;
                      event.preventDefault();
                      open(to);
                    }}
                  />
                );
              }}
            </FileTree>
          </nav>
        </NavListFrame>
      </Pane>
      <Pane purpose="panel" asChild>
        <section
          aria-labelledby="config-file-title"
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <Pane purpose="toolbar" edge="bottom" asChild>
            <header className="flex shrink-0 items-center gap-3 px-3 py-2 md:px-4">
              {/* The tree folds into a Select on a phone, where a column would take the editor's room. */}
              <Select value={name} onValueChange={open}>
                <SelectTrigger
                  aria-label="File"
                  className="min-w-0 flex-1 font-mono md:hidden"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>{FOLDER.slice(0, -1)}</SelectLabel>
                    {BY_NAME.map((file) => (
                      <SelectItem key={file.name} value={file.name}>
                        {file.name}
                        {unsaved.includes(file.name) && (
                          <>
                            <span className="sr-only">
                              , {UNSAVED.modified}
                            </span>
                            <FileStatusMark status="modified" />
                          </>
                        )}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <h2
                id="config-file-title"
                className="min-w-0 truncate font-mono font-semibold text-ui-sm max-md:sr-only"
              >
                {FOLDER + name}
              </h2>
              {dirty && (
                <span className="shrink-0 text-muted-foreground text-ui-sm max-md:hidden">
                  Unsaved
                </span>
              )}
              <div className="ml-auto flex shrink-0 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!dirty}
                  onClick={() => setReviewing(true)}
                >
                  Review changes
                </Button>
                <Button
                  size="sm"
                  disabled={!dirty || problem !== null}
                  aria-keyshortcuts="Control+S Meta+S"
                  onClick={save}
                >
                  Save
                </Button>
              </div>
            </header>
          </Pane>
          <CodeEditor
            key={`${name}:${revision}`}
            initialValue={draft}
            ariaLabel={name}
            language={jsonSupport}
            extensions={configExtensions}
            keymap={keys}
            ownerManagedDirty
            onChange={(text) => setDrafts((was) => ({ ...was, [name]: text }))}
            onView={(next) => {
              view.current = next;
            }}
            purpose="document"
            lineNumbers
            className="min-h-0 flex-1"
          />
          <Pane purpose="statusbar" asChild>
            <footer
              id={PROBLEM_ID}
              className="flex min-h-9 shrink-0 items-center px-3 md:px-4"
            >
              {problem === null ? (
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <CircleCheckIcon className="size-3.5" />
                  Valid JSON · {draft.split("\n").length} lines
                </span>
              ) : (
                // Stretched rather than min-h-9, so a style that tightens the bar brings it in too.
                <button
                  type="button"
                  onClick={showProblem}
                  className="flex items-center gap-1.5 self-stretch text-left text-destructive hover:underline touch:min-h-touch"
                >
                  <CircleAlertIcon className="size-3.5 shrink-0" />
                  Line {problem.line}: {problem.message}
                </button>
              )}
            </footer>
          </Pane>
        </section>
      </Pane>
      <Dialog open={reviewing} onOpenChange={setReviewing}>
        <DialogContent
          className="sm:max-w-3xl"
          // Radix would focus Discard, first in the footer, and a stray Enter
          // would throw the edits away. Save takes the focus, or the dialog
          // itself while a problem disables Save. Not autoFocus: it skips
          // this handler and the dialog's own, which notes the opener to
          // hand the focus back to.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            const target = problem === null ? saveButton.current : null;
            (target ?? (event.currentTarget as HTMLElement)).focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Changes to {name}</DialogTitle>
            <DialogDescription className="sr-only">
              The saved file against your edits
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Pane purpose="document">
              <CodeDiffBlock filename={name} before={before} after={draft} />
            </Pane>
          </DialogBody>
          <DialogFooter className="items-center">
            {problem !== null && (
              <p className="mr-auto text-destructive text-ui-sm">
                Line {problem.line}: {problem.message}
              </p>
            )}
            <Button variant="ghost" onClick={discard}>
              Discard changes
            </Button>
            <Button ref={saveButton} disabled={problem !== null} onClick={save}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog
        open={leavingTo !== null}
        onStay={() => setLeavingTo(null)}
        onProceed={() => {
          setDrafts((was) => ({ ...was, [name]: before }));
          setRevision((count) => count + 1);
          if (leavingTo !== null) show(leavingTo);
          setLeavingTo(null);
        }}
      />
    </Pane>
  );
}
