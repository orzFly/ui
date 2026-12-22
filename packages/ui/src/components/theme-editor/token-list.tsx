import {
  type AnyCustomTheme,
  type ColorScheme,
  type CustomTheme,
  type TerminalTokenName,
  type TerminalTokens,
  type TokenName,
  type Tokens,
  tagFill,
} from "@orz/themes";
import { ChevronRightIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { type Dispatch, useId, useRef, useState } from "react";
import { contrastRatio, formatColor, parseColor } from "../../lib/color.ts";
import { cn } from "../../lib/utils.ts";
import { BUTTON_IN_FIELD, Button } from "../button.tsx";
import { ColorPickerPopover } from "../color-picker.tsx";
import { MatchedText, matchText } from "../filter-menu.tsx";
import { Input } from "../input.tsx";
import { Label } from "../label.tsx";
import { Switch } from "../switch.tsx";
import {
  type DraftAction,
  isOverridden,
  isTerminalOverridden,
  sideMode,
  type TerminalTarget,
  terminalMode,
} from "./draft.ts";
import {
  rowTokens,
  TERMINAL_CONTRAST_WITH,
  TERMINAL_TOKEN_GROUPS,
  type TokenEntry,
  type TokenGroup,
  type TokenRow,
  UI_CONTRAST_WITH,
  UI_TOKEN_GROUPS,
} from "./tokens.ts";

interface TokenListCommon {
  draft: AnyCustomTheme;
  dispatch: Dispatch<DraftAction>;
  /**
   * The groups the user opened or closed, by group id. Pass it with
   * `onOpenGroupsChange` to keep them per tab while the list unmounts;
   * absent, the list keeps its own.
   */
  openGroups?: Readonly<Record<string, boolean>>;
  onOpenGroupsChange?: (openGroups: Record<string, boolean>) => void;
}

export type TokenListProps = TokenListCommon &
  (
    | {
        kind: "ui";
        scheme: ColorScheme;
        /** The colours the side shows now. */
        values: Tokens;
        /** A drag in a picker; `null` when its popover closes. */
        onPreview?: (name: TokenName, value: string | null) => void;
      }
    | {
        kind: "terminal";
        target: TerminalTarget;
        values: TerminalTokens;
        onPreview?: (name: TerminalTokenName, value: string | null) => void;
      }
  );

export function TokenList(props: TokenListProps) {
  const { draft, dispatch, openGroups, onOpenGroupsChange } = props;
  if (props.kind === "ui") {
    const { scheme, values } = props;
    const contrastOf = (name: TokenName): Contrast | undefined => {
      const against = UI_CONTRAST_WITH[name];
      if (against === undefined) return undefined;
      if (against !== "tag-fill") {
        return { against: values[against], label: against };
      }
      const ground = parseColor(values.background);
      if (ground === null) return undefined;
      const page = formatColor(ground.color, "hex", { alpha: false });
      return {
        against: (color) => tagFill(color, page, scheme),
        label: "its fill",
      };
    };
    return (
      <TokenListView
        groups={UI_TOKEN_GROUPS}
        values={values}
        contrastOf={contrastOf}
        format="oklch"
        showState={sideMode(draft, scheme) === "based"}
        // The UI list only ever shows a UI theme.
        overridden={(name) => isOverridden(draft as CustomTheme, scheme, name)}
        onPreview={props.onPreview}
        onCommit={(name, value) =>
          dispatch({ type: "setToken", scheme, name, value })
        }
        onReset={(name) => dispatch({ type: "resetToken", scheme, name })}
        openGroups={openGroups}
        onOpenGroupsChange={onOpenGroupsChange}
      />
    );
  }
  const { target } = props;
  // A shared terminal is equal on both sides, so either one answers.
  const scheme: ColorScheme =
    target === "both" ? (draft.light ? "light" : "dark") : target;
  const mode = terminalMode(draft, scheme);
  return (
    <TokenListView
      groups={TERMINAL_TOKEN_GROUPS}
      values={props.values}
      contrastOf={(name) => {
        const against = TERMINAL_CONTRAST_WITH[name];
        return against === undefined
          ? undefined
          : { against: props.values[against], label: against };
      }}
      format="hex"
      showState={mode === "based" || mode === "follow"}
      overridden={(name) => isTerminalOverridden(draft, scheme, name)}
      onPreview={props.onPreview}
      onCommit={(name, value) =>
        dispatch({ type: "setTerminalToken", target, name, value })
      }
      onReset={(name) => dispatch({ type: "resetTerminalToken", target, name })}
      openGroups={openGroups}
      onOpenGroupsChange={onOpenGroupsChange}
    />
  );
}

/** What a single token's popover measures it against, and what it calls that. */
interface Contrast {
  against: string | ((color: string) => string);
  label: string;
}

interface ViewProps<N extends string> {
  groups: readonly TokenGroup<N>[];
  values: Readonly<Record<N, string>>;
  contrastOf: (name: N) => Contrast | undefined;
  format: "oklch" | "hex";
  /** A based side (or terminal): rows say inherited or overridden. */
  showState: boolean;
  overridden: (name: N) => boolean;
  onPreview?: (name: N, value: string | null) => void;
  onCommit: (name: N, value: string) => void;
  onReset: (name: N) => void;
  openGroups?: Readonly<Record<string, boolean>>;
  onOpenGroupsChange?: (openGroups: Record<string, boolean>) => void;
}

// The default trigger's checkerboard, so a translucent colour reads as one.
const CHECKERBOARD = {
  backgroundImage: "conic-gradient(#ccc 25%, #fff 0 50%, #ccc 0 75%, #fff 0)",
  backgroundSize: "8px 8px",
} as const;

function TokenListView<N extends string>({
  groups,
  values,
  contrastOf,
  format,
  showState,
  overridden,
  onPreview,
  onCommit,
  onReset,
  openGroups: controlledOpen,
  onOpenGroupsChange,
}: ViewProps<N>) {
  const id = useId();
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const [onlyOverridden, setOnlyOverridden] = useState(false);
  const [ownOpen, setOwnOpen] = useState<Record<string, boolean>>({});
  const opened = controlledOpen ?? ownOpen;
  const q = query.trim();
  const only = showState && onlyOverridden;
  const filtering = q !== "" || only;
  // Toggles made while filtering last until the filter changes, so clearing
  // it brings back the groups the user had open.
  const filterKey = `${q}\0${only}`;
  const [filterOpen, setFilterOpen] = useState<{
    key: string;
    open: Record<string, boolean>;
  }>({ key: filterKey, open: {} });
  const transient = filterOpen.key === filterKey ? filterOpen.open : {};

  const passes = (entry: TokenEntry<N>) =>
    (q === "" ||
      matchText(entry.label, q) !== null ||
      matchText(entry.name, q) !== null) &&
    (!only || overridden(entry.name));

  const shown = groups
    .map((group, index) => {
      const names = group.rows.flatMap((row) =>
        rowTokens(row).map((t) => t.name),
      );
      const count = showState ? names.filter(overridden).length : 0;
      const rows = group.rows.filter((row) => rowTokens(row).some(passes));
      const open = filtering
        ? (transient[group.id] ?? true)
        : (opened[group.id] ?? (index === 0 || count > 0));
      return { group, count, rows, open };
    })
    .filter(({ rows }) => rows.length > 0);

  const toggle = (groupId: string, open: boolean) => {
    if (filtering) {
      setFilterOpen({
        key: filterKey,
        open: { ...transient, [groupId]: open },
      });
      return;
    }
    const next = { ...opened, [groupId]: open };
    if (onOpenGroupsChange) onOpenGroupsChange(next);
    if (controlledOpen === undefined) setOwnOpen(next);
  };

  const swatchFor = (entry: TokenEntry<N>, className?: string) => {
    const others = new Set<string>();
    for (const [name, value] of Object.entries(values) as [N, string][]) {
      if (name !== entry.name) others.add(value);
    }
    const contrast = contrastOf(entry.name);
    return (
      <ColorPickerPopover
        value={values[entry.name]}
        format={format}
        alpha
        swatches={[{ label: "This theme", colors: [...others] }]}
        contrastWith={contrast?.against}
        contrastLabel={contrast?.label}
        onValueChange={(value) => onPreview?.(entry.name, value)}
        onValueCommit={(value) => onCommit(entry.name, value)}
        onOpenChange={(open) => {
          if (!open) onPreview?.(entry.name, null);
        }}
        align="end"
        aria-label={`${entry.label} (${entry.name})`}
      >
        <button
          type="button"
          data-slot="theme-editor-swatch"
          title={values[entry.name]}
          className={cn(
            "size-control-sm shrink-0 overflow-hidden rounded-[min(var(--radius-control),8px)] border border-black/15 shadow-raised outline-none focus-visible:focus-ring dark:border-white/15",
            className,
          )}
          style={CHECKERBOARD}
        >
          <span
            data-slot="theme-editor-swatch-colour"
            className="block size-full"
            style={{ backgroundColor: values[entry.name] }}
          />
        </button>
      </ColorPickerPopover>
    );
  };

  const resetButton = (entry: TokenEntry<N>) => (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={`Reset ${entry.name}`}
      title="Remove the override"
      onClick={() => onReset(entry.name)}
      className="text-muted-foreground hover:text-foreground"
    >
      <RotateCcwIcon />
    </Button>
  );

  const state = (entry: TokenEntry<N>) => {
    if (!showState) return null;
    return overridden(entry.name) ? (
      <span
        data-slot="theme-editor-overridden"
        className="flex shrink-0 items-center gap-0.5 text-ui-sm"
      >
        overridden
        {resetButton(entry)}
      </span>
    ) : (
      <span
        data-slot="theme-editor-inherited"
        className="shrink-0 text-ui-sm text-muted-foreground"
      >
        inherited
      </span>
    );
  };

  const entryRow = (entry: TokenEntry<N>) => (
    <div
      key={entry.name}
      data-slot="theme-editor-token"
      className="flex min-h-control items-center gap-2"
    >
      <div data-slot="theme-editor-token-names" className="min-w-0 flex-1">
        <div data-slot="theme-editor-token-label" className="truncate text-ui">
          <MatchedText text={entry.label} query={q} />
        </div>
        <div
          data-slot="theme-editor-token-name"
          className="truncate font-mono text-ui-2xs text-muted-foreground"
        >
          <MatchedText text={entry.name} query={q} />
        </div>
      </div>
      {state(entry)}
      {/* As tall as the reset button beside it, on touch too. */}
      {swatchFor(entry, "touch:size-field-touch")}
    </div>
  );

  const renderRow = (row: TokenRow<N>, key: number) => {
    if (row.kind === "single") {
      return <li key={key}>{entryRow(row.token)}</li>;
    }
    if (row.kind === "pair") {
      return (
        <li key={key} data-slot="theme-editor-pair" className="flex gap-3">
          <PairSample
            surface={values[row.surface.name]}
            text={values[row.text.name]}
            label={`${row.text.label} on ${row.surface.label}`}
          />
          <div
            data-slot="theme-editor-pair-tokens"
            className="min-w-0 flex-1 space-y-1"
          >
            {entryRow(row.surface)}
            {entryRow(row.text)}
          </div>
        </li>
      );
    }
    return (
      <li
        key={key}
        data-slot="theme-editor-strip"
        className="grid gap-1"
        style={{
          gridTemplateColumns: `repeat(${row.tokens.length}, minmax(0, 1fr))`,
        }}
      >
        {row.tokens.map((entry) =>
          passes(entry) ? (
            <div
              key={entry.name}
              data-slot="theme-editor-strip-cell"
              className="flex min-w-0 flex-col items-center gap-0.5"
            >
              {swatchFor(entry, "h-control-sm w-full")}
              <span
                data-slot="theme-editor-strip-label"
                title={entry.name}
                className={cn(
                  "max-w-full truncate text-ui-3xs",
                  showState && !overridden(entry.name)
                    ? "text-muted-foreground"
                    : undefined,
                )}
              >
                <MatchedText text={entry.label} query={q} />
              </span>
              {showState && overridden(entry.name) && resetButton(entry)}
            </div>
          ) : (
            <div key={entry.name} aria-hidden />
          ),
        )}
      </li>
    );
  };

  return (
    <div data-slot="theme-editor-tokens" className="flex flex-col gap-2">
      <div
        data-slot="theme-editor-tokens-bar"
        className="flex items-center gap-3"
      >
        {/* The browser draws its own clear button for a search field, in its
            own colours or not at all; this one is the library's, laid over
            the field's end so it takes none of the room the query is read
            in. */}
        <div
          data-slot="theme-editor-find-box"
          className="relative flex min-w-0 flex-1 items-center"
        >
          <Input
            ref={field}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query !== "") setQuery("");
            }}
            data-keeps-escape={query !== "" ? "" : undefined}
            placeholder="Find a colour…"
            aria-label="Find a colour"
            className={cn("w-full", query !== "" && "pe-8")}
          />
          {query !== "" && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Clear"
              className={cn(
                BUTTON_IN_FIELD,
                "absolute end-1 mx-0 [&_svg]:translate-y-(--sunken-centre)",
              )}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setQuery("");
                field.current?.focus({ preventScroll: true });
              }}
            >
              <XIcon />
            </Button>
          )}
        </div>
        {showState && (
          <div
            data-slot="theme-editor-only"
            className="flex shrink-0 items-center gap-1.5"
          >
            <Switch
              id={`${id}-only`}
              checked={onlyOverridden}
              onCheckedChange={setOnlyOverridden}
            />
            <Label htmlFor={`${id}-only`} className="text-ui-sm font-normal">
              Only overridden
            </Label>
          </div>
        )}
      </div>
      {shown.length === 0 ? (
        <p
          data-slot="theme-editor-tokens-empty"
          className="py-4 text-center text-ui text-muted-foreground"
        >
          {only && q === ""
            ? "No colours are overridden."
            : "No colours match."}
        </p>
      ) : (
        shown.map(({ group, count, rows, open }) => (
          <section
            key={group.id}
            data-slot="theme-editor-group"
            className="border-t pt-1"
          >
            <button
              type="button"
              data-slot="theme-editor-group-toggle"
              aria-expanded={open}
              aria-controls={`${id}-${group.id}`}
              onClick={() => toggle(group.id, !open)}
              className="flex w-full items-center gap-1.5 rounded-[min(var(--radius-item),4px)] py-1 text-left text-ui font-medium hover:bg-accent/50"
            >
              <ChevronRightIcon
                aria-hidden
                data-slot="theme-editor-group-chevron"
                className={cn(
                  "size-3.5 text-muted-foreground transition-transform",
                  open && "rotate-90",
                )}
              />
              {group.label}
              {count > 0 && (
                <span
                  data-slot="theme-editor-group-count"
                  className="ml-auto text-ui-sm font-normal text-muted-foreground"
                >
                  {count} overridden
                </span>
              )}
            </button>
            {open && (
              <ul
                id={`${id}-${group.id}`}
                data-slot="theme-editor-group-rows"
                className="space-y-2 pt-1 pb-2"
              >
                {rows.map((r) => renderRow(r, group.rows.indexOf(r)))}
              </ul>
            )}
          </section>
        ))
      )}
    </div>
  );
}

/** "Aa" in the pair's colours, with their WCAG 2 ratio; amber below 4.5:1. */
function PairSample({
  surface,
  text,
  label,
}: {
  surface: string;
  text: string;
  label: string;
}) {
  const bg = parseColor(surface);
  const fg = parseColor(text);
  const ratio = bg && fg ? contrastRatio(fg.color, bg.color) : null;
  const low = ratio !== null && ratio < 4.5;
  return (
    <div
      data-slot="theme-editor-pair-sample"
      className="flex w-14 shrink-0 flex-col items-center gap-1 pt-0.5"
    >
      <div
        aria-hidden
        data-slot="theme-editor-pair-preview"
        className="flex h-control-lg w-full items-center justify-center rounded-item border text-base font-semibold"
        style={{ backgroundColor: surface, color: text }}
      >
        Aa
      </div>
      {ratio !== null && (
        <span
          data-slot="theme-editor-pair-ratio"
          data-contrast
          data-low={low || undefined}
          title={`WCAG 2 contrast of ${label}`}
          className={cn(
            "font-mono text-ui-2xs tabular-nums",
            low ? "text-warning" : "text-muted-foreground",
          )}
        >
          {/* Truncated as the picker does, so 4.4997 never reads 4.50. */}
          {`${(Math.floor(ratio * 100 + 1e-6) / 100).toFixed(2)}:1`}
        </span>
      )}
    </div>
  );
}
