import "#base/editor-shortcuts-help.css";
import "#look/editor-shortcuts-help.css";
import { Button } from "@orz/ui/components/button";
import { Kbd } from "@orz/ui/components/kbd";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@orz/ui/components/popover";
import {
  ToolbarButton,
  ToolbarItem,
  useToolbar,
  useToolbarItem,
} from "@orz/ui/components/toolbar";
import { slotOf } from "@orz/ui/names";
import { KeyboardIcon } from "lucide-react";
import { useState } from "react";
import { type ModKeyLabels, modKeyLabels } from "../lib/platform.ts";
import { partClass } from "../names.ts";

/** A key and what it does, for `EditorShortcutsHelp`'s `shortcuts`. */
export type EditorShortcut = {
  /**
   * The key as CodeMirror's keymaps spell it, so a `KeyBinding`'s `key`
   * goes in as it is: `Mod-k`, `Alt-ArrowUp`, `Shift-Escape`.
   */
  key: string;
  /** What pressing it does. */
  text: string;
};

export type EditorShortcutsHelpProps = {
  /**
   * What Mod-Enter does, for an editor given an `onSubmit`: `Send`, `Save`.
   * Lists Mod-Enter, and Alt-Enter, which inserts the blank line Mod-Enter
   * would otherwise.
   */
  submit?: string;
  /** What Escape does, for an editor given an `onCancel`. */
  cancel?: string;
  /** Keys the app binds itself, through `extensions`, after the editor's own. */
  shortcuts?: readonly EditorShortcut[];
};

const PASTE_AND_QUOTE: EditorShortcut[] = [
  { key: "Mod-v", text: "Paste — formatting becomes Markdown" },
  { key: "Mod-Shift-v", text: "Paste as plain text" },
  { key: "Mod-Alt-v", text: "Paste as quote" },
  { key: "Mod-Alt-Shift-v", text: "Paste plain text as quote" },
  { key: "Mod-.", text: "Paste options, right after pasting" },
  { key: "Mod-Shift-.", text: "Quote or unquote selected lines" },
];

/** Keys printed otherwise than CodeMirror names them. */
const KEY_CAPS: Record<string, string> = {
  Escape: "Esc",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  " ": "Space",
};

/** The caps to press for a CodeMirror key name, modifiers first. */
function keyCaps(name: string, labels: ModKeyLabels): string[] {
  // Split as CodeMirror splits it: a `-` at the end is the key (`Mod--`).
  const parts = name.split(/-(?!$)/);
  const key = parts.pop() ?? "";
  const modifiers = parts.map((part) => {
    if (/^mod$/i.test(part)) return labels.mod;
    if (/^a(lt)?$/i.test(part)) return labels.alt;
    if (/^s(hift)?$/i.test(part)) return labels.shift;
    if (/^(c|ctrl|control)$/i.test(part)) return labels.ctrl;
    if (/^(cmd|meta|m)$/i.test(part)) return labels.meta;
    return part;
  });
  return [
    ...modifiers,
    KEY_CAPS[key] ?? (key.length === 1 ? key.toUpperCase() : key),
  ];
}

/**
 * The keys of `MarkdownEditor` that leave no trace on screen until they are
 * used, behind a keyboard button for a toolbar beside the editor: Mod-Enter
 * and Escape in the app's words, for an editor that binds them (`submit`,
 * `cancel`), its paste and quote keys, and the app's own (`shortcuts`).
 * Apple platforms get ⌘ ⌥ ⇧.
 *
 * In a `Toolbar` the button is one of the bar's commands, at the bar's size
 * and in its arrow-key order, and a part of its own unless the caller's
 * `ToolbarItem` holds it. It never goes into the ⋯ menu, which its list
 * could not open from.
 */
export function EditorShortcutsHelp({
  submit,
  cancel,
  shortcuts = [],
}: EditorShortcutsHelpProps) {
  const toolbar = useToolbar();
  const item = useToolbarItem();
  const labels = modKeyLabels();
  const rows: readonly EditorShortcut[] = [
    ...(submit === undefined
      ? []
      : [
          { key: "Mod-Enter", text: submit },
          { key: "Alt-Enter", text: "Blank line below" },
        ]),
    ...(cancel === undefined ? [] : [{ key: "Escape", text: cancel }]),
    ...PASTE_AND_QUOTE,
    ...shortcuts,
  ];
  // Portalled into the button's own subtree rather than <body>: a box that
  // folds once focus leaves its DOM would otherwise fold as the popover takes
  // focus, and take the popover's button away with it. `fixed` positioning
  // keeps it unclipped here all the same.
  const [host, setHost] = useState<HTMLElement | null>(null);
  const help = (
    <div
      ref={setHost}
      data-slot={slotOf("editor-shortcuts-help")}
      className={partClass("editor-shortcuts-help")}
    >
      <Popover>
        <PopoverTrigger asChild>
          {toolbar ? (
            // Held by an item, its own or the caller's, as a FilterMenu's
            // trigger is: a ToolbarButton that opens a surface of its own
            // warns only standing alone on the bar.
            <ToolbarButton aria-label="Keyboard shortcuts">
              <KeyboardIcon />
            </ToolbarButton>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts"
            >
              <KeyboardIcon />
            </Button>
          )}
        </PopoverTrigger>
        <PopoverContent
          container={host}
          aria-label="Keyboard shortcuts"
          className={partClass("editor-shortcuts-help-content")}
        >
          <table
            data-slot={slotOf("editor-shortcuts-help-table")}
            className={partClass("editor-shortcuts-help-table")}
          >
            <tbody>
              {rows.map(({ key, text }) => (
                <tr key={`${key} ${text}`}>
                  <th
                    scope="row"
                    data-slot={slotOf("editor-shortcuts-help-keys")}
                    className={partClass("editor-shortcuts-help-keys")}
                  >
                    <span
                      data-slot={slotOf("editor-shortcuts-help-caps")}
                      className={partClass("editor-shortcuts-help-caps")}
                    >
                      {keyCaps(key, labels).map((cap) => (
                        <Kbd key={cap}>{cap}</Kbd>
                      ))}
                    </span>
                  </th>
                  <td
                    data-slot={slotOf("editor-shortcuts-help-text")}
                    className={partClass("editor-shortcuts-help-text")}
                  >
                    {text}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </PopoverContent>
      </Popover>
    </div>
  );
  return toolbar && !item ? <ToolbarItem>{help}</ToolbarItem> : help;
}
