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
import { cn } from "@orz/ui/lib/utils";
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
import type { LevelCounts } from "../parse/level-tracker.ts";
import { LEVELS, type LogLevel } from "../parse/levels.ts";
import { MATCH_CAP } from "./search.ts";

export type LevelKey = LogLevel | "other";

/** The chips' order: the levels from fatal to trace, then Other. */
export const LEVEL_KEYS: readonly LevelKey[] = [...LEVELS, "other"];

const formatCount = (n: number) => n.toLocaleString("en-US");

/** The search box's height at its bar's size, as a `ToolbarSearch`'s own field takes it. */
const BOX_HEIGHT = {
  xs: "h-control-xs",
  sm: "h-control-sm",
  default: "h-control",
} as const;

// In an `xs` box the buttons are as tall as its inside, which `icon-xs`
// buttons, as tall as the box, would overflow. On touch the box is a field's
// own height, and they are `xs` ones inside it, as in any field.
const IN_XS_BOX = "size-[calc(var(--spacing-control-xs)-2px)]";

// Under raymond a button that latches is a toolbar button, as WordPad's bold
// is, and while on sunk by a pixel over the face dithered with its highlight,
// as @orz/ui's Toggle is.
const RAYMOND_LATCH =
  "raymond:aria-pressed:bg-(--3d-highlight) raymond:aria-pressed:bg-[conic-gradient(var(--3d-face)_25%,transparent_0_50%,var(--3d-face)_0_75%,transparent_0)] raymond:aria-pressed:bg-size-[2px_2px] raymond:aria-pressed:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:aria-pressed:hover:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)]";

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
  className?: string;
}

/**
 * A toggle chip per level that occurs, with its line count, then what a chip's face cannot show
 * (Shift+click) behind an `InfoPopover`.
 */
export function LevelChips({
  counts,
  hidden,
  onChange,
  className,
}: LevelChipsProps) {
  const present = LEVEL_KEYS.filter((key) => counts[key] > 0);
  const onClick = (key: LevelKey) => (event: MouseEvent) =>
    onChange(toggleLevel(hidden, key, event.shiftKey, present));
  return (
    <div className={cn("flex flex-wrap gap-1", className)}>
      {present.map((key) => (
        <Button
          key={key}
          size="xs"
          variant="ghost"
          aria-pressed={!hidden.has(key)}
          // styles.css gives [data-level] its --log-level, which colours the dot.
          data-level={key === "other" ? undefined : key}
          // On touch a chip keeps its size, as a Toggle does, where a button
          // is a field's height, and the rest of the touch spacing above and
          // below it, so the lines of chips that wrap share no tap.
          className={cn(
            "rounded-chip font-mono text-muted-foreground line-through opacity-60 touch:my-hit-xs touch:h-control-xs aria-pressed:no-underline aria-pressed:opacity-100",
            RAYMOND_LATCH,
          )}
          onClick={onClick(key)}
        >
          <span
            aria-hidden
            className="size-2 rounded-full bg-[var(--log-level,var(--color-muted-foreground))]"
          />
          {key === "other" ? "Other" : key.toUpperCase()}{" "}
          <span className="text-muted-foreground">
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

function Toggle({
  label,
  pressed,
  onPressed,
  className,
  children,
}: {
  label: string;
  pressed: boolean;
  onPressed: (on: boolean) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <CommandTooltip enabled text={label}>
      <Button
        size="icon-xs"
        variant="ghost"
        aria-label={label}
        aria-pressed={pressed}
        className={cn(RAYMOND_LATCH, className)}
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
  const size = toolbar?.size ?? "default";
  const inBox = cn(BUTTON_IN_FIELD, size === "xs" && IN_XS_BOX);
  // Holding a phone's bar, the box is as wide as the screen and no wider:
  // the modes, set once a search, give their room to the query and go into
  // one menu, while the steps a search is gone through stay at hand.
  const gathered = !!toolbar?.searchTakeover && !!toolbar.coarsePointer;
  const modesOn = [caseSensitive, regex, onlyMatching].filter(Boolean).length;
  const mode = cn(inBox, gathered && "hidden");
  return (
    <div
      data-slot="ansi-search"
      // Under raymond the input and its buttons sit in one sunken field on
      // the window colour. Its icons, the glass's and the buttons', move
      // down to the well's lit middle, below the box's; the words stay on
      // the line their height gives them.
      className={cn(
        "flex w-full min-w-0 items-center gap-0.5 rounded-[min(var(--radius-control),8px)] border border-input bg-field pl-1.5 shadow-sunken has-[input:focus-visible]:focus-ring touch:h-field-touch raymond:bg-clip-padding raymond:shadow-sunken raymond:[--background:var(--window)] raymond:[--input:transparent] [&_svg]:translate-y-(--sunken-centre)",
        BOX_HEIGHT[size],
      )}
    >
      <SearchIcon
        aria-hidden
        className="size-3 shrink-0 text-muted-foreground"
      />
      {/* The clear button lies over the field's end, so it takes none of
          the room the query is read in. */}
      <div className="relative flex min-w-0 flex-auto items-center">
        <input
          ref={field}
          type="search"
          aria-label="Search log"
          placeholder="Search"
          aria-invalid={invalid || undefined}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          onKeyDown={onKeyDown}
          // The browser's own placeholder, the text at half strength, reads
          // below 4.5:1 on a title bar's field; a field's muted grey does
          // not. Its own clear button would be drawn in the browser's
          // colours, or not at all; the box draws the library's, as
          // ToolbarSearch does. Under a finger a field's 16px, which iOS
          // Safari needs not to zoom the page on focus; with a mouse the
          // bar's own size, which 16px would overfill in an `xs` box.
          className={cn(
            "h-full w-36 min-w-0 flex-auto bg-transparent px-1 font-mono text-foreground outline-none placeholder:text-muted-foreground aria-invalid:text-destructive touch:text-base [&::-webkit-search-cancel-button]:appearance-none",
            query !== "" && "pe-5",
          )}
        />
        {query !== "" && (
          <CommandTooltip enabled text="Clear">
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Clear"
              className={cn(inBox, "absolute end-0 mx-0")}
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
        aria-live="polite"
        className={cn(
          "shrink-0 text-right text-muted-foreground tabular-nums",
          invalid && "text-destructive",
        )}
      >
        {counterLabel(query, counter)}
      </span>
      <CommandTooltip enabled text="Previous match" shortcut="Shift+Enter">
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Previous match"
          className={inBox}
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
          className={inBox}
          onClick={() => onStep(false)}
        >
          <ChevronDownIcon />
        </Button>
      </CommandTooltip>
      <Toggle
        label="Match case"
        pressed={caseSensitive}
        onPressed={onCaseSensitive}
        className={mode}
      >
        <CaseSensitiveIcon />
      </Toggle>
      <Toggle
        label="Regular expression"
        pressed={regex}
        onPressed={onRegex}
        className={mode}
      >
        <RegexIcon />
      </Toggle>
      <Toggle
        label="Only matching lines"
        pressed={onlyMatching}
        onPressed={onOnlyMatching}
        className={mode}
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
                // Beside a count it is as wide as it holds, as the ⋯ is.
                className={cn(
                  inBox,
                  modesOn > 0 && "mx-0 w-auto gap-[3px] px-1 touch:w-auto",
                )}
              >
                <SlidersHorizontalIcon />
                {modesOn > 0 && (
                  <Badge
                    variant="marker"
                    aria-hidden
                    className="h-4 min-w-4 px-1 py-0 leading-none tabular-nums raymond:h-3.5"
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
