import "#base/theme-editor.css";
import "#look/theme-editor.css";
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
import { clsx } from "clsx";
import { ChevronRightIcon, RotateCcwIcon, XIcon } from "lucide-react";
import { type Dispatch, useId, useRef, useState } from "react";
import { contrastRatio, formatColor, parseColor } from "../../lib/color.ts";
import { partClass, slotOf } from "../../names/index.ts";
import { BUTTON_IN_FIELD, Button } from "../button.tsx";
import { ColorPickerPopover } from "../color-picker.tsx";
import { Input } from "../input.tsx";
import { Label } from "../label.tsx";
import { MatchedText, matchText } from "../matched-text.tsx";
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
      // What a palette's tags are solved against: a dark side's groove, a light one's card.
      const ground = parseColor(scheme === "dark" ? values.muted : values.card);
      if (ground === null) return undefined;
      const under = formatColor(ground.color, "hex", { alpha: false });
      return {
        against: (color) => tagFill(color, under, scheme),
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

  const swatchFor = (entry: TokenEntry<N>) => {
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
          data-slot={slotOf("theme-editor-swatch")}
          title={values[entry.name]}
          className={partClass("theme-editor-swatch")}
          style={CHECKERBOARD}
        >
          <span
            data-slot={slotOf("theme-editor-swatch-colour")}
            className={partClass("theme-editor-swatch-colour")}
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
      className={partClass("theme-editor-reset")}
    >
      <RotateCcwIcon />
    </Button>
  );

  const state = (entry: TokenEntry<N>) => {
    if (!showState) return null;
    return overridden(entry.name) ? (
      <span
        data-slot={slotOf("theme-editor-overridden")}
        className={partClass("theme-editor-overridden")}
      >
        overridden
        {resetButton(entry)}
      </span>
    ) : (
      <span
        data-slot={slotOf("theme-editor-inherited")}
        className={partClass("theme-editor-inherited")}
      >
        inherited
      </span>
    );
  };

  const entryRow = (entry: TokenEntry<N>) => (
    <div
      key={entry.name}
      data-slot={slotOf("theme-editor-token")}
      className={partClass("theme-editor-token")}
    >
      <div
        data-slot={slotOf("theme-editor-token-names")}
        className={partClass("theme-editor-token-names")}
      >
        <div
          data-slot={slotOf("theme-editor-token-label")}
          className={partClass("theme-editor-token-label")}
        >
          <MatchedText text={entry.label} query={q} />
        </div>
        <div
          data-slot={slotOf("theme-editor-token-name")}
          className={partClass("theme-editor-token-name")}
        >
          <MatchedText text={entry.name} query={q} />
        </div>
      </div>
      {state(entry)}
      {swatchFor(entry)}
    </div>
  );

  const renderRow = (row: TokenRow<N>, key: number) => {
    if (row.kind === "single") {
      return <li key={key}>{entryRow(row.token)}</li>;
    }
    if (row.kind === "pair") {
      return (
        <li
          key={key}
          data-slot={slotOf("theme-editor-pair")}
          className={partClass("theme-editor-pair")}
        >
          <PairSample
            surface={values[row.surface.name]}
            text={values[row.text.name]}
            label={`${row.text.label} on ${row.surface.label}`}
          />
          <div
            data-slot={slotOf("theme-editor-pair-tokens")}
            className={partClass("theme-editor-pair-tokens")}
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
        data-slot={slotOf("theme-editor-strip")}
        className={partClass("theme-editor-strip")}
        style={{
          gridTemplateColumns: `repeat(${row.tokens.length}, minmax(0, 1fr))`,
        }}
      >
        {row.tokens.map((entry) =>
          passes(entry) ? (
            <div
              key={entry.name}
              data-slot={slotOf("theme-editor-strip-cell")}
              className={partClass("theme-editor-strip-cell")}
            >
              {swatchFor(entry)}
              <span
                data-slot={slotOf("theme-editor-strip-label")}
                data-inherited={
                  showState && !overridden(entry.name) ? "" : undefined
                }
                title={entry.name}
                className={partClass("theme-editor-strip-label")}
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
    <div
      data-slot={slotOf("theme-editor-tokens")}
      className={partClass("theme-editor-tokens")}
    >
      <div
        data-slot={slotOf("theme-editor-tokens-bar")}
        className={partClass("theme-editor-tokens-bar")}
      >
        {/* The browser draws its own clear button for a search field, in its
            own colours or not at all; this one is the library's, laid over
            the field's end so it takes none of the room the query is read
            in. */}
        <div
          data-slot={slotOf("theme-editor-find-box")}
          className={partClass("theme-editor-find-box")}
        >
          <Input
            ref={field}
            type="search"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query !== "") setQuery("");
            }}
            data-keeps-escape={query !== "" ? "" : undefined}
            placeholder="Find a colour…"
            aria-label="Find a colour"
            className={partClass("theme-editor-find")}
          />
          {query !== "" && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="Clear"
              className={clsx(
                BUTTON_IN_FIELD,
                partClass("theme-editor-find-clear"),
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
            data-slot={slotOf("theme-editor-only")}
            className={partClass("theme-editor-only")}
          >
            <Switch
              id={`${id}-only`}
              checked={onlyOverridden}
              onCheckedChange={setOnlyOverridden}
            />
            <Label
              htmlFor={`${id}-only`}
              className={partClass("theme-editor-only-label")}
            >
              Only overridden
            </Label>
          </div>
        )}
      </div>
      {shown.length === 0 ? (
        <p
          data-slot={slotOf("theme-editor-tokens-empty")}
          className={partClass("theme-editor-tokens-empty")}
        >
          {only && q === ""
            ? "No colours are overridden."
            : "No colours match."}
        </p>
      ) : (
        shown.map(({ group, count, rows, open }) => (
          <section
            key={group.id}
            data-slot={slotOf("theme-editor-group")}
            className={partClass("theme-editor-group")}
          >
            <button
              type="button"
              data-slot={slotOf("theme-editor-group-toggle")}
              aria-expanded={open}
              aria-controls={`${id}-${group.id}`}
              onClick={() => toggle(group.id, !open)}
              className={partClass("theme-editor-group-toggle")}
            >
              <ChevronRightIcon
                aria-hidden
                data-slot={slotOf("theme-editor-group-chevron")}
                className={partClass("theme-editor-group-chevron")}
              />
              {group.label}
              {count > 0 && (
                <span
                  data-slot={slotOf("theme-editor-group-count")}
                  className={partClass("theme-editor-group-count")}
                >
                  {count} overridden
                </span>
              )}
            </button>
            {open && (
              <ul
                id={`${id}-${group.id}`}
                data-slot={slotOf("theme-editor-group-rows")}
                className={partClass("theme-editor-group-rows")}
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
      data-slot={slotOf("theme-editor-pair-sample")}
      className={partClass("theme-editor-pair-sample")}
    >
      <div
        aria-hidden
        data-slot={slotOf("theme-editor-pair-preview")}
        className={partClass("theme-editor-pair-preview")}
        style={{ backgroundColor: surface, color: text }}
      >
        Aa
      </div>
      {ratio !== null && (
        <span
          data-slot={slotOf("theme-editor-pair-ratio")}
          data-contrast
          data-low={low || undefined}
          title={`WCAG 2 contrast of ${label}`}
          className={partClass("theme-editor-pair-ratio")}
        >
          {/* Truncated as the picker does, so 4.4997 never reads 4.50. */}
          {`${(Math.floor(ratio * 100 + 1e-6) / 100).toFixed(2)}:1`}
        </span>
      )}
    </div>
  );
}
