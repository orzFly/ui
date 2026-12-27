import "#base/ansi-view.css";
import "#look/ansi-view.css";
import { Badge } from "@orz/ui/components/badge";
import { BUTTON_IN_FIELD, Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { InfoPopover } from "@orz/ui/components/info-popover";
import { CommandTooltip, useToolbar } from "@orz/ui/components/toolbar";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import {
  CaseSensitiveIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ListFilterIcon,
  RegexIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  XIcon,
} from "lucide-react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useRef,
} from "react";
import { partClass } from "../names.ts";
import type { LevelCounts } from "../parse/level-tracker.ts";
import { LEVELS, type LogLevel } from "../parse/levels.ts";
import { MATCH_CAP } from "./search.ts";

export type LevelKey = LogLevel | "other";

/** The chips' order: the levels from fatal to trace, then Other. */
export const LEVEL_KEYS: readonly LevelKey[] = [...LEVELS, "other"];

const formatCount = (n: number) => n.toLocaleString("en-US");

/**
 * The filter after a click on the chip of `key`: a click toggles it, a
 * shift+click shows it alone, or everything again when it already was.
 */
export function toggleLevel(
  hidden: ReadonlySet<LevelKey>,
  key: LevelKey,
  solo: boolean,
  present: readonly LevelKey[],
): Set<LevelKey> {
  if (!solo) {
    const next = new Set(hidden);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  }
  const alone =
    !hidden.has(key) && present.every((k) => k === key || hidden.has(k));
  return alone ? new Set() : new Set(LEVEL_KEYS.filter((k) => k !== key));
}

export interface LevelChipsProps {
  counts: LevelCounts;
  hidden: ReadonlySet<LevelKey>;
  onChange: (hidden: Set<LevelKey>) => void;
}

/**
 * A toggle chip per level that occurs, with its line count, then what a chip's face cannot show
 * (Shift+click) behind an `InfoPopover`.
 */
export function LevelChips({ counts, hidden, onChange }: LevelChipsProps) {
  const present = LEVEL_KEYS.filter((key) => counts[key] > 0);
  const onClick = (key: LevelKey) => (event: MouseEvent) =>
    onChange(toggleLevel(hidden, key, event.shiftKey, present));
  return (
    <div
      data-slot={slotOf("ansi-view-chips")}
      className={partClass("ansi-view-chips")}
    >
      {present.map((key) => (
        <Button
          key={key}
          size="xs"
          variant="ghost"
          aria-pressed={!hidden.has(key)}
          // The look gives it the level's colour by this, which its dot takes.
          data-level={key === "other" ? undefined : key}
          className={partClass("ansi-view-chip")}
          onClick={onClick(key)}
        >
          <span
            aria-hidden
            data-slot={slotOf("ansi-view-chip-dot")}
            className={partClass("ansi-view-chip-dot")}
          />
          {key === "other" ? "Other" : key.toUpperCase()}{" "}
          <span
            data-slot={slotOf("ansi-view-chip-count")}
            className={partClass("ansi-view-chip-count")}
          >
            {formatCount(counts[key])}
          </span>
        </Button>
      ))}
      <InfoPopover label="About the level filter">
        Shift+click a level to show it alone, and again to show every level.
      </InfoPopover>
    </div>
  );
}

export interface SearchCounter {
  /** The current match's index, or -1. */
  current: number;
  count: number;
  capped: boolean;
  scanning: boolean;
  error: "invalid" | null;
}

/** "3 / 41", with "…" while the scan runs and "100,000+" past the cap. */
export function counterLabel(query: string, c: SearchCounter): string {
  if (query === "") return "";
  if (c.error) return "Invalid regex";
  const total = c.capped ? `${formatCount(MATCH_CAP)}+` : formatCount(c.count);
  return `${formatCount(c.current + 1)} / ${total}${c.scanning ? "…" : ""}`;
}

export interface SearchBoxProps {
  query: string;
  onQuery: (query: string) => void;
  counter: SearchCounter;
  caseSensitive: boolean;
  onCaseSensitive: (on: boolean) => void;
  regex: boolean;
  onRegex: (on: boolean) => void;
  onlyMatching: boolean;
  onOnlyMatching: (on: boolean) => void;
  /** Goes to the next match, or the previous with `back`. */
  onStep: (back: boolean) => void;
  /** Escape: leaves the box, keeping the query. */
  onLeave: () => void;
}

// Each of them is a field's own button: `xs` on touch, whatever its bar's size.
const IN_BOX = clsx(BUTTON_IN_FIELD, partClass("ansi-view-search-button"));
const MODE = clsx(IN_BOX, partClass("ansi-view-search-mode"));

function Toggle({
  label,
  pressed,
  onPressed,
  children,
}: {
  label: string;
  pressed: boolean;
  onPressed: (on: boolean) => void;
  children: ReactNode;
}) {
  return (
    <CommandTooltip enabled text={label}>
      <Button
        size="icon-xs"
        variant="ghost"
        aria-label={label}
        aria-pressed={pressed}
        className={MODE}
        onClick={() => onPressed(!pressed)}
      >
        {children}
      </Button>
    </CommandTooltip>
  );
}

/**
 * The field of a `ToolbarSearch` in a log's bar: its count, its steps and its modes, at the bar's
 * field height and as wide as the search lets it be.
 */
export function SearchBox({
  query,
  onQuery,
  counter,
  caseSensitive,
  onCaseSensitive,
  regex,
  onRegex,
  onlyMatching,
  onOnlyMatching,
  onStep,
  onLeave,
}: SearchBoxProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onStep(event.shiftKey);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onLeave();
    }
  };
  const invalid = counter.error !== null && query !== "";
  const field = useRef<HTMLInputElement>(null);
  const toolbar = useToolbar();
  // Holding a phone's bar, the box is as wide as the screen and no wider:
  // the modes, set once a search, give their room to the query and go into
  // one menu, while the steps a search is gone through stay at hand.
  const gathered = !!toolbar?.searchTakeover && !!toolbar.coarsePointer;
  const modesOn = [caseSensitive, regex, onlyMatching].filter(Boolean).length;
  return (
    <div
      data-slot={slotOf("ansi-search")}
      data-filled={query !== "" ? "" : undefined}
      data-gathered={gathered ? "" : undefined}
      data-invalid={invalid ? "" : undefined}
      className={partClass("ansi-search")}
    >
      <SearchIcon
        aria-hidden
        data-slot={slotOf("ansi-view-search-glass")}
        className={partClass("ansi-view-search-glass")}
      />
      {/* The clear button lies over the field's end, so it takes none of
          the room the query is read in. */}
      <div
        data-slot={slotOf("ansi-view-search-field")}
        className={partClass("ansi-view-search-field")}
      >
        <input
          data-slot={slotOf("ansi-view-search-input")}
          ref={field}
          type="search"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Search log"
          placeholder="Search"
          aria-invalid={invalid || undefined}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={onKeyDown}
          className={partClass("ansi-view-search-input")}
        />
        {query !== "" && (
          <CommandTooltip enabled text="Clear">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Clear"
              className={clsx(IN_BOX, partClass("ansi-view-search-clear"))}
              // The field keeps the focus, and the keyboard with it.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onQuery("");
                field.current?.focus({ preventScroll: true });
              }}
            >
              <XIcon />
            </Button>
          </CommandTooltip>
        )}
      </div>
      <span
        data-slot={slotOf("ansi-view-search-count")}
        aria-live="polite"
        className={partClass("ansi-view-search-count")}
      >
        {counterLabel(query, counter)}
      </span>
      <CommandTooltip enabled text="Previous match" shortcut="Shift+Enter">
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Previous match"
          className={IN_BOX}
          onClick={() => onStep(true)}
        >
          <ChevronUpIcon />
        </Button>
      </CommandTooltip>
      <CommandTooltip enabled text="Next match" shortcut="Enter">
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Next match"
          className={IN_BOX}
          onClick={() => onStep(false)}
        >
          <ChevronDownIcon />
        </Button>
      </CommandTooltip>
      <Toggle
        label="Match case"
        pressed={caseSensitive}
        onPressed={onCaseSensitive}
      >
        <CaseSensitiveIcon />
      </Toggle>
      <Toggle label="Regular expression" pressed={regex} onPressed={onRegex}>
        <RegexIcon />
      </Toggle>
      <Toggle
        label="Only matching lines"
        pressed={onlyMatching}
        onPressed={onOnlyMatching}
      >
        <ListFilterIcon />
      </Toggle>
      {gathered && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <CommandTooltip enabled text="Search options">
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={
                  modesOn > 0
                    ? `Search options (${modesOn} on)`
                    : "Search options"
                }
                data-counted={modesOn > 0 ? "" : undefined}
                className={clsx(IN_BOX, partClass("ansi-view-search-options"))}
              >
                <SlidersHorizontalIcon />
                {modesOn > 0 && (
                  <Badge
                    variant="marker"
                    aria-hidden
                    className={partClass("ansi-view-search-options-count")}
                  >
                    {modesOn}
                  </Badge>
                )}
              </Button>
            </CommandTooltip>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" aria-label="Search options">
            <DropdownMenuCheckboxItem
              checked={caseSensitive}
              onCheckedChange={onCaseSensitive}
            >
              Match case
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={regex} onCheckedChange={onRegex}>
              Regular expression
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={onlyMatching}
              onCheckedChange={onOnlyMatching}
            >
              Only matching lines
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
