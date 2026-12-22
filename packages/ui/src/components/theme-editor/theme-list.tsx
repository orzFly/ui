import "#base/theme-editor.css";
import "#look/theme-editor.css";
import {
  type AnyCustomTheme,
  isCustomTerminalTheme,
  type TerminalTheme,
} from "@orz/themes";
import { ChevronDownIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import { partClass } from "../../names/index.ts";
import { Button } from "../button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../dropdown-menu.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "../select.tsx";
import { composeDraft } from "./draft.ts";

type Kind = "ui" | "terminal";

export interface ThemeListProps {
  /** The store's custom themes of the kinds this editor offers, in its order. */
  customs: readonly AnyCustomTheme[];
  /** The kinds this store offers, UI first; with both, the list groups them and New asks which. */
  kinds: readonly Kind[];
  /** The draft in the form; listed last in its group when the store does not hold it (new, or deleted elsewhere). */
  draft: AnyCustomTheme;
  dirty: boolean;
  /** The base lists, to flag themes that no longer compose. */
  themes: readonly TerminalTheme[];
  onSelect: (id: string) => void;
  onNew: (kind: Kind) => void;
  onImport: () => void;
  exportAllDisabled: boolean;
  onExportAll: () => void;
}

export const displayLabel = (label: string) => label.trim() || "Untitled theme";

const GROUP_LABEL: Record<Kind, string> = {
  ui: "Themes",
  terminal: "Terminal themes",
};
const NEW_LABEL: Record<Kind, string> = {
  ui: "Theme",
  terminal: "Terminal theme",
};
const kindOf = (custom: AnyCustomTheme): Kind =>
  isCustomTerminalTheme(custom) ? "terminal" : "ui";

// The warning keeps its size class, which leaves it out of the 16px select.css gives each svg in
// a trigger (Radix copies an item's words into the trigger's value) and in an item (row-icons):
// the trigger's rule weighs (0,2,1), which a size in this look would have to outweigh.
const HELD_ICON_SIZE = "size-3.5";

/** The header: which custom theme the form edits, and the list-wide actions. */
export function ThemeList({
  customs,
  kinds,
  draft,
  dirty,
  themes,
  onSelect,
  onNew,
  onImport,
  exportAllDisabled,
  onExportAll,
}: ThemeListProps) {
  const entries = customs.some((c) => c.id === draft.id)
    ? customs
    : [...customs, draft];
  const groups = kinds.map((kind) => ({
    kind,
    entries: entries.filter((c) => kindOf(c) === kind),
  }));
  const grouped = kinds.length > 1;

  const item = (custom: AnyCustomTheme) => {
    const current = custom.id === draft.id;
    const unavailable = composeDraft(custom, themes) === null;
    return (
      <SelectItem key={custom.id} value={custom.id}>
        <span
          data-slot="theme-editor-theme-name"
          className={partClass("theme-editor-theme-name")}
        >
          {displayLabel(current ? draft.label : custom.label)}
        </span>
        {current && dirty && (
          <span
            data-unsaved
            data-slot="theme-editor-unsaved"
            title="Unsaved changes"
            className={partClass("theme-editor-unsaved")}
          >
            <span
              data-slot="theme-editor-spoken"
              className={partClass("theme-editor-spoken")}
            >
              (unsaved)
            </span>
          </span>
        )}
        {unavailable && (
          <span
            data-unavailable
            data-slot="theme-editor-unavailable"
            title="Its base themes are missing, so the theme menu does not show it."
            className={partClass("theme-editor-unavailable")}
          >
            <TriangleAlertIcon aria-hidden className={HELD_ICON_SIZE} />
            <span
              data-slot="theme-editor-spoken"
              className={partClass("theme-editor-spoken")}
            >
              (base missing)
            </span>
          </span>
        )}
      </SelectItem>
    );
  };

  return (
    <div
      data-slot="theme-editor-themes"
      className={partClass("theme-editor-themes")}
    >
      <Select
        value={draft.id}
        onValueChange={(id) => {
          if (id !== draft.id) onSelect(id);
        }}
      >
        <SelectTrigger
          aria-label="Custom theme"
          className={partClass("theme-editor-pick")}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          {grouped
            ? groups
                .filter((g) => g.entries.length > 0)
                .map((g) => (
                  <SelectGroup key={g.kind}>
                    <SelectLabel>{GROUP_LABEL[g.kind]}</SelectLabel>
                    {g.entries.map(item)}
                  </SelectGroup>
                ))
            : entries.map(item)}
        </SelectContent>
      </Select>
      {grouped ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline">
              <PlusIcon aria-hidden />
              New
              <ChevronDownIcon aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {kinds.map((kind) => (
              <DropdownMenuItem key={kind} onSelect={() => onNew(kind)}>
                {NEW_LABEL[kind]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() => onNew(kinds[0] ?? "ui")}
        >
          <PlusIcon aria-hidden />
          New
        </Button>
      )}
      <Button type="button" variant="outline" onClick={onImport}>
        Import…
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={exportAllDisabled}
        onClick={onExportAll}
      >
        Export all
      </Button>
    </div>
  );
}
