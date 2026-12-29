import "#base/theme-editor.css";
import "#look/theme-editor.css";
import type { TerminalTheme } from "@orz/themes";
import { useEffect, useId, useRef, useState } from "react";
import {
  type ImportEntry,
  type ImportStatus,
  type ParseResult,
  parseThemeFile,
  THEME_FILE_MAX_LENGTH,
} from "../../lib/theme-file.ts";
import { partClass, slotOf } from "../../names/index.ts";
import { Button } from "../button.tsx";
import { Checkbox } from "../checkbox.tsx";
import { FileDrop, FileDropTrigger } from "../file-drop.tsx";
import { InfoPopover } from "../info-popover.tsx";
import { Textarea } from "../textarea.tsx";

export interface ImportPanelProps {
  /** The lists the file's references resolve against (UI and terminal-only together). */
  themes: readonly TerminalTheme[];
  /** Labels imported themes must not take: custom themes of both kinds, and both slots' base themes. */
  labels: readonly string[];
  /** The store's slots: a terminal theme needs a terminal, and a UI theme without a UI slot comes in as a terminal theme. */
  slots: { ui: boolean; terminal: boolean };
  /** Writes the checked themes; ids are the caller's. */
  onImport: (themes: NonNullable<ImportEntry["theme"]>[]) => void;
  /** Why the last import could not be written, if it failed. */
  error: string | null;
  onBack: () => void;
}

const PARSE_DELAY = 200;
const TOO_LARGE = "This file is too large to be a theme file.";

// The chip's colours are the look's, keyed on the row's `data-status` (theme-editor.css).
const STATUS_LABEL: Record<ImportStatus, string> = {
  ok: "OK",
  renamed: "Renamed",
  adjusted: "Adjusted",
  rejected: "Rejected",
};

/** Takes a theme file (pasted, chosen or dropped) and lists what it would add before writing anything. */
export function ImportPanel({
  themes,
  labels,
  slots,
  onImport,
  error,
  onBack,
}: ImportPanelProps) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<ParseResult | null>(null);
  // Rows the user unchecked, by index; a fresh parse checks every row again.
  const [excluded, setExcluded] = useState<ReadonlySet<number>>(new Set());
  const [fileError, setFileError] = useState<string | null>(null);
  const reading = useRef(0);
  const statusId = useId();
  const headingId = useId();

  useEffect(() => {
    if (text.trim() === "") {
      setResult(null);
      return;
    }
    const timer = setTimeout(() => {
      setResult(parseThemeFile(text, themes, labels, { slots }));
      setExcluded(new Set());
    }, PARSE_DELAY);
    return () => clearTimeout(timer);
  }, [text, themes, labels, slots]);

  const edit = (next: string) => {
    reading.current++;
    setFileError(null);
    setText(next);
  };

  const readFile = async (file: File) => {
    const token = ++reading.current;
    // Checked before reading, so a huge file is never loaded into memory.
    if (file.size > THEME_FILE_MAX_LENGTH) {
      setFileError(TOO_LARGE);
      return;
    }
    let content: string;
    try {
      content = await file.text();
    } catch {
      if (token === reading.current) {
        setFileError(`"${file.name}" could not be read.`);
      }
      return;
    }
    if (token !== reading.current) return;
    setFileError(null);
    setText(content);
  };

  const entries = result?.ok ? result.entries : [];
  const picked = entries.flatMap((entry, i) =>
    entry.theme && !excluded.has(i) ? [entry.theme] : [],
  );
  const problem = fileError ?? (result?.ok === false ? result.error : null);

  const toggle = (index: number, on: boolean) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (on) next.delete(index);
      else next.add(index);
      return next;
    });

  return (
    <FileDrop
      aria-labelledby={headingId}
      accept=".json,application/json"
      onFile={(file) => void readFile(file)}
      onReject={(file) => {
        // A file still being read must not land over this message.
        reading.current++;
        setFileError(`"${file.name}" is not a JSON file.`);
      }}
      className={partClass("theme-editor-import")}
    >
      <div
        data-slot={slotOf("theme-editor-panel-head")}
        className={partClass("theme-editor-panel-head")}
      >
        <div
          data-slot={slotOf("theme-editor-import-heading")}
          className={partClass("theme-editor-import-heading")}
        >
          <h3
            id={headingId}
            data-slot={slotOf("theme-editor-import-title")}
            className={partClass("theme-editor-import-title")}
          >
            Import themes
          </h3>
          <InfoPopover label="About importing themes">
            Paste a theme file, choose one, or drop it on this panel. Nothing is
            added until you import.
          </InfoPopover>
        </div>
        <Button type="button" variant="ghost" onClick={onBack}>
          Back to the theme
        </Button>
      </div>
      <Textarea
        aria-label="Theme file"
        aria-describedby={problem ? statusId : undefined}
        aria-invalid={problem ? true : undefined}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder='{ "format": "orz-themes", … }'
        className={partClass("theme-editor-file")}
        value={text}
        onChange={(event) => edit(event.target.value)}
      />
      <div
        data-slot={slotOf("theme-editor-import-choose")}
        className={partClass("theme-editor-import-choose")}
      >
        <FileDropTrigger>Choose file…</FileDropTrigger>
      </div>
      {problem && (
        <p
          id={statusId}
          role="alert"
          data-slot={slotOf("theme-editor-error")}
          className={partClass("theme-editor-error")}
        >
          {problem}
        </p>
      )}
      {entries.length > 0 && (
        <ul
          aria-label="Themes in the file"
          data-slot={slotOf("theme-editor-import-list")}
          className={partClass("theme-editor-import-list")}
        >
          {entries.map((entry, i) => (
            <ImportRow
              // biome-ignore lint/suspicious/noArrayIndexKey: entries are positional; labels may repeat within a file.
              key={i}
              entry={entry}
              checked={entry.theme !== undefined && !excluded.has(i)}
              onCheckedChange={(on) => toggle(i, on)}
            />
          ))}
        </ul>
      )}
      {error && (
        <p
          role="alert"
          data-slot={slotOf("theme-editor-error")}
          className={partClass("theme-editor-error")}
        >
          {error}
        </p>
      )}
      {entries.length > 0 && (
        <div
          data-slot={slotOf("theme-editor-end-actions")}
          className={partClass("theme-editor-end-actions")}
        >
          <Button
            type="button"
            disabled={picked.length === 0}
            onClick={() => onImport(picked)}
          >
            Import {picked.length}
          </Button>
        </div>
      )}
    </FileDrop>
  );
}

function ImportRow({
  entry,
  checked,
  onCheckedChange,
}: {
  entry: ImportEntry;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const id = useId();
  const label = entry.theme?.label ?? (entry.sourceLabel || "Untitled theme");
  return (
    <li
      data-slot={slotOf("theme-editor-import-row")}
      data-status={entry.status}
      className={partClass("theme-editor-import-row")}
    >
      <Checkbox
        id={id}
        className={partClass("theme-editor-import-check")}
        checked={checked}
        disabled={entry.theme === undefined}
        onCheckedChange={(next) => onCheckedChange(next === true)}
      />
      <div
        data-slot={slotOf("theme-editor-import-body")}
        className={partClass("theme-editor-import-body")}
      >
        <div
          data-slot={slotOf("theme-editor-import-head")}
          className={partClass("theme-editor-import-head")}
        >
          <label
            htmlFor={id}
            data-slot={slotOf("theme-editor-import-name")}
            className={partClass("theme-editor-import-name")}
          >
            {label}
          </label>
          {entry.kind === "terminal" && (
            <span
              data-slot={slotOf("theme-editor-import-kind")}
              className={partClass("theme-editor-import-kind")}
            >
              Terminal
            </span>
          )}
          <span
            data-slot={slotOf("theme-editor-import-status")}
            className={partClass("theme-editor-import-status")}
          >
            {STATUS_LABEL[entry.status]}
          </span>
        </div>
        {entry.messages.map((message) => (
          <p
            key={message}
            data-slot={slotOf("theme-editor-note")}
            className={partClass("theme-editor-note")}
          >
            {message}
          </p>
        ))}
      </div>
    </li>
  );
}
