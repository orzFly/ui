import {
  bandRows,
  type CommandRegistry,
  type CompiledQuerySchema,
  type CompletionRow,
  type CompletionValue,
  didYouMean,
  parseQuery,
  type QueryPart,
  type RecognizedLine,
  recognizeCommandLine,
  type SourceResult,
  type ValueProviders,
} from "@orz/query";
import {
  ClockIcon,
  FilterIcon,
  SquareSlashIcon,
  TagIcon,
  XIcon,
} from "lucide-react";
import type {
  ComponentProps,
  KeyboardEvent,
  MouseEvent,
  ReactNode,
} from "react";
import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useQueryCompletion } from "../hooks/use-query-completion.ts";
import type {
  QueryHistory,
  QueryHistoryEntry,
} from "../hooks/use-query-history.ts";
import { isPlainClick } from "../lib/link.ts";
import { documentOf, windowOf } from "../lib/other-window.ts";
import { cn } from "../lib/utils.ts";
import { buttonVariants } from "./button.tsx";
import { FilterStatus } from "./dropdown-menu/filter-status.tsx";
import { LISTBOX_GROUP_LABEL } from "./group-label.ts";
import { type CaretPosition, HighlightedInput } from "./highlighted-input.tsx";
import { highlightCommand, highlightQuery } from "./query-highlight.tsx";

/**
 * What a row element wears, spread onto it whole. `onClick` takes the row the
 * way Enter would; an app that handles the click itself (a link, say)
 * replaces it.
 */
export type OptionProps = {
  id: string;
  role: "option";
  tabIndex: -1;
  "aria-selected": boolean;
  className: string;
  onMouseMove: () => void;
  onClick: () => void;
};

/**
 * Rows the app adds to the panel: jumps, words the schema cannot complete,
 * anything that is not syntax or history.
 */
export type RowSource<R> = {
  id: string;
  /**
   * A heading over the source's rows, drawn while it has any: `Pages`,
   * `In the text`. The rows are a group, named by it, to a screen reader.
   */
  label?: string;
  /** Whether the caret is on something this source recognises; see `bandRows`. */
  matched: boolean;
  /** Takes only what the other sources left. */
  yields?: boolean;
  rows: readonly R[];
  key: (row: R) => string;
  render: (row: R, option: OptionProps) => ReactNode;
  /** Tab takes it and keeps editing. */
  apply?: (row: R) => { value: string; caret: number } | null;
  /**
   * The rows finish the word being typed, as the schema's completions do:
   * Enter and a click take `apply` too, and submit nothing, and Tab with
   * nothing highlighted takes the first one that is `matched` (above the
   * submit row, where there is one). A row whose `apply` gives null is
   * submitted as any other app row.
   */
  completes?: boolean;
  /** Shift+Delete on the highlighted row. */
  remove?: (row: R) => void;
};

/**
 * What `renderValue` draws in a value row. Either part left out stays the
 * box's own.
 */
export type ValueRowContent = {
  /** In the icon's place: an avatar, a colour's swatch. */
  leading?: ReactNode;
  /** In place of the value's text: a label's chip, a status's pill. The hint still follows. */
  body?: ReactNode;
  /**
   * At the row's end, after the hint: a check on the value already in use.
   * Give it words for a screen reader (`aria-label` on an icon), as it is
   * part of what the row says.
   */
  trailing?: ReactNode;
};

/** What a query was submitted from: Enter in the box, or the row Enter or a click was on. */
export type QuerySubmission<R> =
  | {
      /** Enter in the box with no row highlighted: the query as typed. */
      from: "input";
      /**
       * The panel was showing. Escape hides it, and so does a submit the app
       * takes, until the query changes or the box is focused again; a box
       * without a submit row also has none to show while it has no rows.
       */
      panelOpen: boolean;
    }
  /** The submit row, by Enter or a click: the query as typed. */
  | { from: "submit-row" }
  /** A past query: the query submitted is that one, as it was searched before. */
  | { from: "history" }
  /** One of the app's rows. */
  | { from: "row"; row: R };

type BoxRow<R, C = never> =
  | { kind: "submit" }
  | { kind: "completion"; row: CompletionRow }
  | { kind: "app"; source: RowSource<R>; row: R }
  | { kind: "history"; entry: QueryHistoryEntry }
  /** A command a word names, compiled: picking it runs it. */
  | { kind: "command"; line: RecognizedLine<C>; text: string; compiled: C };

/**
 * `w-full` because a `<button>` row resolves `width: auto` to fit-content and
 * would otherwise shrink to a pill beside its full-width neighbours; on the
 * `<a>` and `<div>` rows, which are block already, it changes nothing.
 */
const OPTION =
  "flex w-full items-center gap-2 rounded-item px-2 py-1.5 text-ui min-h-row touch:min-h-touch raymond:py-0.5 raymond:touch:py-1.5";

/** Nothing highlighted. Enter then submits what was typed, not an offer. */
const NONE = -1;

/**
 * Over a group of rows in the panel: a listbox's group label, as a `List`
 * for picking draws one, set in as far as the rows' text.
 */
const GROUP_HEADING = `block px-2 pt-1.5 pb-1 ${LISTBOX_GROUP_LABEL}`;

/**
 * Where the panel grows from, floating below the box. Ten rows keep it
 * short in an ordinary window; a short one gets the measured height.
 */
const PANEL_ALIGN = {
  // The box starts at the edge of the screen, so the panel takes its width
  // and stops. A floor still applies, because the narrowest phone squeezes
  // the box down to ~250px and a row has to survive — but the floor stops
  // at the viewport, since a `min-width` beats a `max-width` and a flat
  // 20rem would push the page 16px wider at 320.
  start: "left-0 w-full min-w-[min(20rem,calc(100vw-2rem))]",
  // Centred on the box, not on the caret: the panel following the caret
  // across the line made the reader chase it (T-268).
  centered: "left-1/2 w-[28rem] -translate-x-1/2",
  // The box ends at the edge of its bar, so the panel grows back from it.
  end: "right-0 w-[28rem]",
};

/** A row taken that submits, or none: the box's own Enter. */
function submissionOf<R, C>(
  chosen: BoxRow<R, C> | undefined,
  panelOpen: boolean,
): QuerySubmission<R> {
  switch (chosen?.kind) {
    case undefined:
      return { from: "input", panelOpen };
    case "history":
      return { from: "history" };
    case "app":
      return { from: "row", row: chosen.row };
    default:
      return { from: "submit-row" };
  }
}

/** Also the React key; the highlight follows it, not an index. */
function rowKey<R, C>(row: BoxRow<R, C>): string {
  if (row.kind === "submit") return "submit";
  if (row.kind === "app") return `${row.source.id}:${row.source.key(row.row)}`;
  if (row.kind === "history") return `history:${row.entry.q}`;
  if (row.kind === "command") return `command:${row.text}`;
  return `completion:${row.row.id}`;
}

/** A word names a few commands; more would crowd out what it searched. */
const WORD_COMMANDS = 3;

/** A recognized line as it reads: its name, then its words one space apart. */
function lineOf<C>(line: RecognizedLine<C>): string {
  return [`/${line.command.name}`, ...line.words.map((w) => w.raw)].join(" ");
}

/** A reason as the status line says it: a sentence, ending in a stop. */
const sentence = (text: string) => (/[.?!]$/.test(text) ? text : `${text}.`);

/**
 * Why a line that starts with a slash runs nothing, or null for one that
 * runs, and for a bare slash, which asks nothing yet. A line that names no
 * command says so, with the nearest name; one whose words do not fit its
 * command says what is missing or over; the rest is `recognizeCommandLine`'s
 * reason, an argument that names nothing or the command's own.
 */
function commandRefusal<C>(
  value: string,
  registry: CommandRegistry<C>,
  recognized: RecognizedLine<C> | null,
): string | null {
  if (recognized !== null) {
    return recognized.compiled === null
      ? sentence(
          recognized.reason ?? `/${recognized.command.name} runs nothing here`,
        )
      : null;
  }
  const line = value.trim();
  const name = /^\/(\S*)/.exec(line)?.[1] ?? "";
  if (name === "") return null;
  const command = registry.byName.get(name);
  if (command === undefined) {
    const near = didYouMean(
      name,
      registry.commands.map((c) => c.name),
    );
    return near === null
      ? `No command /${name}.`
      : `No command /${name}. Did you mean /${near}?`;
  }
  const required = command.args.find((arg) => !arg.optional);
  if (line === `/${name}` && required !== undefined) {
    return `Type a <${required.name}> after /${name}.`;
  }
  return command.args.length === 0
    ? `/${name} takes no argument.`
    : `Too many arguments for /${name}.`;
}

/**
 * Past queries in two bands: those the box's value begins, and those it is
 * only part of; the one it equals is in neither, as taking it would change
 * nothing. Matched against the whole value, not the word at the caret: a past
 * query is a whole search, not the end of a word. Both bands yield, so they
 * take only the room the other rows leave, and the first counts as matched,
 * which puts it above the submit row, where there is one.
 */
function historyResults<R>(
  entries: readonly QueryHistoryEntry[],
  value: string,
): SourceResult<BoxRow<R>>[] {
  const needle = value.trim().toLowerCase();
  const prefix: BoxRow<R>[] = [];
  const within: BoxRow<R>[] = [];
  for (const entry of entries) {
    const q = entry.q.toLowerCase();
    if (q === needle) continue;
    if (q.startsWith(needle)) prefix.push({ kind: "history", entry });
    else if (q.includes(needle)) within.push({ kind: "history", entry });
  }
  return [
    { matched: true, yields: true, rows: prefix },
    { matched: false, yields: true, rows: within },
  ];
}

/**
 * One glyph per kind of offer. A row is a short run of monospace and a few
 * grey words, so the icon carries the whole distinction between a key, a
 * value and a command.
 */
const COMPLETION_ICON = {
  key: FilterIcon,
  value: TagIcon,
  command: SquareSlashIcon,
} satisfies Record<CompletionRow["icon"], typeof FilterIcon>;

/**
 * The icon column, which a value row's own `leading` stands in: as wide as
 * the icon, so the text after it starts where every row's does. Anything
 * wider, an avatar, is centred on it and reaches past it evenly into the
 * padding and the gap, rather than pushing this one row's text along.
 * An avatar is sized here to the line of the value's text however deep the
 * app wrapped it (under raymond its own small size, let past the line by a
 * pixel each way), so a person's row stands as tall as any other value's.
 * One wearing an `AvatarBadge` (an agent's) stands a step larger, let past
 * the line by a pixel each way so its row is no taller, its badge at the
 * size that holds an icon, as in a completion row; under raymond it keeps
 * the small size, the badge inside it.
 */
const VALUE_LEADING =
  "flex w-3.5 shrink-0 justify-center **:data-[slot=avatar]:size-4.5 **:data-[slot=avatar]:has-data-[slot=avatar-badge]:-my-px **:data-[slot=avatar]:has-data-[slot=avatar-badge]:size-5 **:data-[slot=avatar-badge]:size-2.5 **:data-[slot=avatar-badge]:[&>svg]:block! **:data-[slot=avatar-badge]:[&>svg]:size-2 raymond:**:data-[slot=avatar]:size-4 raymond:**:data-[slot=avatar]:has-data-[slot=avatar-badge]:size-4 raymond:**:data-[slot=avatar]:-my-px";

/**
 * A ghost icon button's look, but no button: a second action inside the
 * option, as a FilterMenu row's submenu half is. An option's children are
 * presentational, so a real button there would be read as nothing and nest
 * one control in another; the keyboard's way is Shift+Delete. `-my-1` keeps
 * the row its pointer height, as InfoPopover's button keeps a label's line.
 * A pointer that can hover brings it up on the highlighted row, which moving
 * onto a row makes it; with nothing to hover (touch, some styluses) it stays
 * on every row, or it could never be reached. Not `transition-all`, which
 * would keep it on a row the highlight has left for the length of a fade.
 * Under raymond the highlight's fill shows through it, and only its bevel
 * rises under the pointer. It reads its row by the row's slot, never
 * `group-…/option:`, whose `.part:is(… *)` restyled everything under any
 * element whose hover or `aria-selected` changed.
 */
const REMOVE = cn(
  buttonVariants({
    variant: "ghost",
    size: "icon-xs",
    className:
      "-my-1 text-muted-foreground transition-[color,background-color,box-shadow] hover:text-foreground can-hover:invisible can-hover:[@media(hover:hover)]:[:where([data-slot=query-history-row]):hover_&]:visible can-hover:[:where([data-slot=query-history-row])[aria-selected=true]_&]:visible raymond:hover:bg-transparent",
  }),
);

/**
 * A line in the box's colours: a command line as its command reads it, any
 * other as a query.
 */
function highlightLine<C>(
  text: string,
  schema: CompiledQuerySchema,
  providers: ValueProviders,
  commands: CommandRegistry<C> | undefined,
  parts: readonly QueryPart[] = parseQuery(schema, text),
): ReactNode {
  const command =
    commands === undefined || !text.startsWith("/")
      ? null
      : highlightCommand(text, commands, providers);
  return command ?? highlightQuery(text, parts, schema, providers);
}

/** A past query, in the schema's colours, with its × to forget it. */
function HistoryRow<C>({
  entry,
  option,
  href,
  schema,
  providers,
  commands,
  onChoose,
  onRemove,
}: {
  entry: QueryHistoryEntry;
  option: OptionProps;
  href: string | undefined;
  schema: CompiledQuerySchema;
  providers: ValueProviders;
  commands: CommandRegistry<C> | undefined;
  onChoose: () => void;
  onRemove: () => void;
}) {
  const props = {
    ...option,
    "data-slot": "query-history-row",
    className: cn(option.className, "group/option"),
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (href !== undefined) {
        // A modified or middle click is the browser's: a new tab, a window.
        if (!isPlainClick(event)) return;
        event.preventDefault();
      }
      onChoose();
    },
  };
  const content = (
    <>
      <ClockIcon
        className="size-3.5 shrink-0 text-muted-foreground"
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate">
        {highlightLine(entry.q, schema, providers, commands)}
      </span>
      <span
        aria-hidden
        data-slot="query-history-remove"
        className={REMOVE}
        // Kept from the row, whose click would submit the query, and from a
        // link row's default, which would go there or open a tab.
        onClick={(event) => {
          event.stopPropagation();
          event.preventDefault();
          onRemove();
        }}
        onAuxClick={(event) => {
          event.stopPropagation();
          event.preventDefault();
        }}
      >
        <XIcon />
      </span>
    </>
  );
  return href === undefined ? (
    <div {...props}>{content}</div>
  ) : (
    <a {...props} href={href}>
      {content}
    </a>
  );
}

/**
 * A query box: `HighlightedInput` with the schema's colours, its completions,
 * and the app's own rows in one panel, worked from the keyboard as follows.
 *
 * Enter submits it the way every search box on the web does, and where the
 * query goes is the app's: `onSubmit`. It is no `<form>` of its own, so it can
 * sit in one as a field; Enter never reaches the enclosing form, whose
 * submitting is `onSubmit`'s to decide.
 *
 * The listbox is hand-rolled rather than a radix popover because focus has to
 * stay in the input and `Content` wants to take it. Nothing is preselected:
 * the reader is typing a query, so Enter belongs to the query unless they
 * arrowed onto something else. Tab is the key that takes an offer. The one
 * exception is `highlightFirst`, for a box that has no query of its own to
 * submit: there Enter takes the first row while a word is being typed.
 *
 * Escape or a submit closes the panel; Down, or a click in the box, opens it
 * again, as a combobox opens on Down.
 *
 * Given a `history`, the panel offers past queries after everything else:
 * those the value begins above the submit row, those it is only part of
 * below it. Tab loads one into the box, Enter or a click submits it, and
 * Shift+Delete or its × forgets it. The box records nothing itself; the app
 * records a query in `onSubmit`, where it knows a search really ran.
 *
 * A box with nothing to search, one that only jumps to what a query names,
 * leaves out `renderSubmitRow`: its panel holds only the rows it offers, and
 * opens only when there are some. Enter on nothing still reaches `onSubmit`,
 * which returns `false` for a query that names nothing, and the box stays as
 * it was.
 *
 * Given `commands`, a value that starts with a slash is a command line, read
 * and drawn as `recognizeCommandLine` reads it: the panel completes the
 * commands' names, then their arguments' values. Enter or a click on a row
 * that leaves a whole command that runs runs it, `onCommand`; any other row
 * is written in to go on typing, and Tab only ever writes in. Enter with
 * nothing highlighted runs the line as typed, or says in the status line why
 * it cannot, and the box stays as it was. A command run empties the box. In
 * a query, the word at the caret also offers the commands it names (`dark`,
 * `dracula`), as whole lines that run when picked; a past command runs when
 * picked, as a past query is submitted.
 */
export function QueryBox<R, C = never>({
  schema,
  providers,
  value,
  onValueChange,
  onSubmit,
  sources = [],
  history,
  queryHref,
  renderSubmitRow,
  renderValue,
  limit = 20,
  onEscape,
  onOpenChange,
  listAlign = "centered",
  panel = "float",
  leading,
  busy = false,
  historyLabel,
  status,
  countLabel,
  highlightFirst = false,
  commands,
  onCommand,
  commandsLabel,
  inputProps = {},
  className,
  panelClassName,
}: {
  schema: CompiledQuerySchema;
  providers: ValueProviders;
  value: string;
  onValueChange: (value: string) => void;
  /**
   * Enter, or a click on a row that submits, with what it was on. An empty
   * box submits only from a row: `""` from its submit row.
   *
   * Returning `false` refuses it, there and then: the box stays as it was,
   * its panel, its highlight and its value, a past query chosen included.
   * Anything else returned, a navigation's promise say, is taken.
   */
  onSubmit: (query: string, submission: QuerySubmission<R>) => unknown;
  sources?: readonly RowSource<R>[];
  /** Past queries offered in the panel: `useQueryHistory`'s, or any with the same shape. */
  history?: Pick<QueryHistory, "entries" | "remove">;
  /** The address of a query's results; given, each history row is a link there. */
  queryHref?: (query: string) => string;
  /**
   * The row that submits the query as typed, between the matched rows and
   * the rest; given `""` in an empty box. Left out, the panel has no submit
   * row, and opens only with rows to show.
   */
  renderSubmitRow?: (query: string, option: OptionProps) => ReactNode;
  /**
   * Draws a value row's value as the app draws it elsewhere: a label as its
   * chip, a person with their avatar. Given the option as its provider gave
   * it, with the key and spec it is a value of; nothing returned draws the
   * box's own.
   */
  renderValue?: (value: CompletionValue) => ValueRowContent | null | undefined;
  /** Rows offered at most, the submit row not counted. */
  limit?: number;
  /**
   * Escape arriving with no panel left to close. The first press is the
   * box's own; where the second one goes is the app's to decide.
   */
  onEscape?: () => void;
  /** The panel opened or closed; how an app defers loading its value lists. */
  onOpenChange?: (open: boolean) => void;
  /**
   * Where the panel grows from: `centered` about the box, for a box that
   * sits in the middle of its row; `start` from the box's left edge, for one
   * that starts at the edge of the screen; `end` from its right edge, for one
   * that ends at the edge of its bar.
   */
  listAlign?: "centered" | "start" | "end";
  /**
   * `float` drops the panel over the page. `inline` sets it in the flow
   * below the box, as wide as the box, with no frame or shadow of its own
   * and no height of its own measured: for a box in a sheet or a pane, which
   * scrolls it, and where a floating panel would reach past the edge.
   */
  panel?: "float" | "inline";
  /** Drawn at the input's left edge, inside its border: a search icon. */
  leading?: ReactNode;
  /**
   * A heading over the past queries, drawn only where a source's heading
   * comes before them: an empty box's history needs none.
   */
  historyLabel?: string;
  /**
   * A line of words in the panel: what a search the app runs is doing
   * (`Searching…`), why it found nothing, or why a query could not be
   * taken. Given, the panel opens with no rows; with rows, it comes last. A
   * screen reader hears it from a live region kept outside the panel.
   */
  status?: ReactNode;
  /**
   * Spoken to a screen reader once typing in the box rests, with the rows
   * the panel offers: `5 results`. Left out, no count is spoken.
   */
  countLabel?: (count: number) => string;
  /**
   * For a box with no query of its own, one that only goes to what it
   * offers: while a word is typed and there are rows, the first is
   * highlighted, so Enter takes it. Never a command the word found, which
   * runs only once aimed at. An empty box, or one waiting after a space for
   * the next word, highlights nothing, and Up stops at the top row rather
   * than going back past it.
   */
  highlightFirst?: boolean;
  /** Reads a value that starts with a slash as a command line. */
  commands?: CommandRegistry<C>;
  /**
   * A whole command that runs, compiled, with its line as it reads (its
   * words one space apart): Enter on it, a row that completes it, a command
   * a word named, a past command. Returning `false` refuses it, and the box
   * stays as it was; anything else empties the box.
   */
  onCommand?: (command: C, line: string) => unknown;
  /** A heading over the commands a typed word names. */
  commandsLabel?: string;
  /**
   * The app is waiting on a query it was given, a pasted reference being
   * looked up, say: marked on the input as `aria-busy`, as the box marks its
   * own wait for a value list.
   */
  busy?: boolean;
  inputProps?: Omit<
    ComponentProps<"input">,
    "value" | "onChange" | "aria-busy"
  >;
  className?: string;
  panelClassName?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // A key, so a search answer that lands rows above it does not move it.
  const [highlightKey, setHighlightKey] = useState<string | null>(null);
  const [position, setPosition] = useState<CaretPosition>({ caret: 0 });

  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  // Typing since the box was focused, which is when a count is worth saying.
  const [edits, setEdits] = useState(0);
  // The status line's words as drawn, for the live region outside the panel:
  // `status` may be any node, and only its text can be spoken.
  const statusLine = useRef<HTMLDivElement>(null);
  const [statusText, setStatusText] = useState("");
  useLayoutEffect(() => {
    const text = statusLine.current?.textContent?.trim() ?? "";
    setStatusText((now) => (now === text ? now : text));
  });

  const { parts, completions, command, wordCommands, loading } =
    useQueryCompletion<C>({
      schema,
      value,
      caret: position.caret,
      providers,
      enabled: focused && !dismissed,
      ...(commands === undefined ? {} : { commands }),
    });
  // Why the last command asked for did not run, said in the status line
  // until the line is edited.
  const [refusal, setRefusal] = useState<string | null>(null);
  // Only what would run is offered: a command that would change nothing
  // compiles to nothing, and is no answer to the word.
  const commandRows: BoxRow<R, C>[] = [];
  if (commands !== undefined) {
    // Two lines that say they do the same (`/touch`, `/sizes touch`) are
    // one offer, the first and shortest.
    const said = new Set<string>();
    for (const found of wordCommands) {
      if (commandRows.length === WORD_COMMANDS) break;
      const line = recognizeCommandLine(found.line, commands, providers);
      if (line?.compiled == null) continue;
      const summary = line.command.summarize(line.args);
      if (said.has(summary)) continue;
      said.add(summary);
      commandRows.push({
        kind: "command",
        line,
        text: lineOf(line),
        compiled: line.compiled,
      });
    }
  }

  const results: SourceResult<BoxRow<R, C>>[] = [
    // App sources first: a row the app recognises (a jump to what the query
    // names) outranks finishing a word.
    ...sources.map((source) => ({
      matched: source.matched,
      ...(source.yields === undefined ? {} : { yields: source.yields }),
      rows: source.rows.map(
        (row): BoxRow<R, C> => ({ kind: "app", source, row }),
      ),
    })),
    ...completions.map((result) => ({
      matched: result.matched,
      rows: result.rows.map(
        (row): BoxRow<R, C> => ({ kind: "completion", row }),
      ),
    })),
    // After the app's rows, which answer what was searched, and before what
    // was searched before.
    { matched: commandRows.length > 0, rows: commandRows },
    ...(history === undefined ? [] : historyResults<R>(history.entries, value)),
  ];
  const bands = bandRows<BoxRow<R, C>>(results, limit);
  const rows: BoxRow<R, C>[] =
    renderSubmitRow === undefined
      ? [...bands.matched, ...bands.rest]
      : [...bands.matched, { kind: "submit" }, ...bands.rest];
  const query = value.trim();
  // A submit row says what Enter does once there is a query; without one, a
  // panel with no rows would say nothing at all, unless the app has a word
  // to say there.
  const shownStatus = refusal ?? status;
  const open =
    focused &&
    !dismissed &&
    (shownStatus != null ||
      (renderSubmitRow === undefined
        ? rows.length > 0
        : query !== "" || rows.length > 1));
  // The first row stands in for no highlight while a word is being typed:
  // after a space the reader is on to the next word, and nothing they typed
  // is aimed at yet.
  // A bare slash is no word: it asks which commands there are.
  const typed = /\S*$/.exec(value.slice(0, position.caret))?.[0] ?? "";
  // Never a command a word found: Enter on a row nobody aimed at goes
  // somewhere, and does not change everything on the strength of a word
  // typed before the results came in.
  const firstFound = rows.findIndex((row) => row.kind !== "command");
  const first =
    highlightFirst &&
    typed !== "" &&
    !(typed === "/" && commands !== undefined && value.startsWith("/"))
      ? firstFound
      : NONE;
  const aimed =
    highlightKey === null
      ? NONE
      : rows.findIndex((row) => rowKey(row) === highlightKey);
  const hl = aimed === NONE ? first : aimed;
  const setHighlight = (idx: number) => {
    const row = idx === NONE ? undefined : rows[idx];
    setHighlightKey(row === undefined ? null : rowKey(row));
  };

  // A value the app set (a submitted row loaded into the box, say) is a new
  // query, and nothing in it is aimed at yet.
  const emitted = useRef(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (value !== emitted.current) setHighlightKey(null);
  }
  const emit = (next: string) => {
    emitted.current = next;
    onValueChange(next);
  };
  const optionId = (idx: number) => `${listId}-${idx}`;

  // Reported on change only, so an app can tie loading to it without being
  // told the same thing on every keystroke.
  const reportOpen = useRef(onOpenChange);
  reportOpen.current = onOpenChange;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    reportOpen.current?.(open);
  }, [open]);

  // Ten rows already keep the panel short in an ordinary window; this is the
  // floor under a short one, where even a few rows reach past the bottom.
  // Measured rather than a `calc(100vh - …)`, because the same box can sit
  // anywhere on the page and the height above it is not a constant. Before
  // paint, or there is a frame of the too-tall panel.
  // An inline panel is scrolled by what holds it, and measures nothing.
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure whenever the panel opens or changes length
  useLayoutEffect(() => {
    const el = list.current;
    if (el === null || panel === "inline") {
      setMaxHeight(undefined);
      return;
    }
    // The panel's own window: a box in a Picture-in-Picture window has that
    // window's height below it, not this one's.
    const view = windowOf(el);
    const measure = () => {
      setMaxHeight(view.innerHeight - el.getBoundingClientRect().top - 8);
    };
    measure();
    view.addEventListener("resize", measure);
    return () => view.removeEventListener("resize", measure);
  }, [open, rows.length, panel]);

  // A scroll container can hold the highlight out of sight, and then the
  // arrow keys are moving something the reader cannot see. A row may sit in
  // a group, so it is found by its id; the first row of one brings its
  // heading along, or arrowing up into a group would leave it above the fold.
  useLayoutEffect(() => {
    if (hl === NONE) return;
    const row = documentOf(list.current).getElementById(`${listId}-${hl}`);
    const before = row?.previousElementSibling;
    if (before?.getAttribute("data-slot") === "query-group-heading") {
      before.scrollIntoView?.({ block: "nearest" });
    }
    row?.scrollIntoView?.({ block: "nearest" });
  }, [hl, listId]);

  /**
   * Accepting an offer rewrites the query; the caret goes where it says once
   * the new value is in the input. The value is the app's state, so that is
   * a later commit than this one.
   */
  const pending = useRef<{ value: string; caret: number } | null>(null);
  const accept = (apply: { value: string; caret: number }) => {
    setRefusal(null);
    emit(apply.value);
    setHighlight(NONE);
    setDismissed(false);
    pending.current = apply;
  };
  useLayoutEffect(() => {
    const apply = pending.current;
    const el = input.current;
    if (apply === null || el === null || el.value !== apply.value) return;
    pending.current = null;
    el.focus();
    el.setSelectionRange(apply.caret, apply.caret);
    setPosition({ caret: apply.caret });
  });

  /** What a row rewrites the query to when it finishes a word, or null. */
  const completion = (
    row: BoxRow<R, C>,
  ): { value: string; caret: number } | null => {
    if (row.kind === "completion") return row.row.apply;
    if (row.kind === "app" && row.source.completes)
      return row.source.apply?.(row.row) ?? null;
    return null;
  };

  /**
   * What Tab takes — the submit row is not an offer.
   *
   * A highlighted past query, or app row with `apply`, loads what it says
   * into the box, which is what Tab already means: take the offer and keep
   * editing. With nothing highlighted Tab still falls back to the first
   * *completion*, the schema's or a completing source's, and never to
   * either — an unaimed Tab means "finish the word I am typing", and a
   * whole past query is a long way from that.
   *
   * Only a matched completion counts, one the typed word really matches,
   * above the submit row where there is one. The key table under an empty
   * word is there to be read; taking it unaimed turned a held Tab into
   * `is:open is:open …` forever and left the box a focus trap. Without a
   * match Tab moves focus on.
   */
  const acceptable = (
    from: number,
  ): { value: string; caret: number } | null => {
    const at = rows[from];
    if (at?.kind === "completion") return at.row.apply;
    if (at?.kind === "history")
      return { value: at.entry.q, caret: at.entry.q.length };
    if (at?.kind === "command") {
      return { value: at.text, caret: at.text.length };
    }
    if (at?.kind === "app") {
      const apply = at.source.apply?.(at.row);
      if (apply != null) return apply;
    }
    // The matched band leads `rows`, with or without a submit row after it.
    for (const row of bands.matched) {
      const apply = completion(row);
      if (apply !== null) return apply;
    }
    return null;
  };

  /**
   * Runs a command that compiled. Taken, it leaves an empty box with its
   * panel closed; refused, the box stays as it was.
   */
  const run = (line: RecognizedLine<C>, compiled: C) => {
    if (onCommand?.(compiled, lineOf(line)) === false) return;
    setRefusal(null);
    emit("");
    setDismissed(true);
    setHighlight(NONE);
  };

  /** Says in the status line why a command did not run. */
  const refuse = (why: string) => {
    why = sentence(why);
    setRefusal(why);
    setDismissed(false);
  };

  /**
   * Runs a command line, or says why it cannot run; false for a line that
   * is no command at all, or a bare slash, which asks nothing yet.
   */
  const runLine = (text: string): boolean => {
    if (commands === undefined || !text.startsWith("/")) return false;
    const line = recognizeCommandLine(text, commands, providers);
    if (line?.compiled != null) {
      run(line, line.compiled);
      return true;
    }
    const why = commandRefusal(text, commands, line);
    if (why === null) return text.trim() === "/";
    refuse(why);
    return true;
  };

  /** Enter on `chosen`, or on nothing. */
  const choose = (chosen: BoxRow<R, C> | undefined) => {
    if (chosen?.kind === "command") {
      run(chosen.line, chosen.compiled);
      return;
    }
    // Enter on a completion takes it and stays put; the reader is still
    // building the query, not asking for it. One that makes a whole command
    // of the line is the reader asking for it, so it runs, or the line goes
    // in with the reason it cannot.
    const apply = chosen === undefined ? null : completion(chosen);
    if (apply !== null) {
      const whole =
        chosen?.kind === "completion" &&
        commands !== undefined &&
        apply.value.startsWith("/") &&
        apply.value.slice(apply.caret).trim() === "" &&
        recognizeCommandLine(apply.value, commands, providers);
      if (whole && whole.compiled != null) {
        run(whole, whole.compiled);
        return;
      }
      accept(apply);
      // A command's own row already says why it runs nothing.
      if (
        whole &&
        chosen?.kind === "completion" &&
        chosen.row.icon !== "command"
      ) {
        refuse(commandRefusal(apply.value, commands, whole) ?? "");
      }
      return;
    }
    // A past command runs again, as a past query is searched again.
    if (chosen?.kind === "history" && runLine(chosen.entry.q)) return;
    // A command line with nothing aimed at runs as typed.
    if (
      chosen === undefined &&
      commands !== undefined &&
      query.startsWith("/")
    ) {
      if (command?.compiled != null) run(command, command.compiled);
      else runLine(query);
      return;
    }
    // An empty box with nothing aimed at has nothing to submit. A row picked
    // there is submitted all the same, the submit row included: where an
    // empty query goes (a search page, everything unfiltered) is the app's.
    if (query === "" && chosen === undefined) return;
    // A past query is submitted as it was searched, in place of the value.
    // Loaded before `onSubmit`, so a value the app sets there has the last
    // word.
    const submitted = chosen?.kind === "history" ? chosen.entry.q : query;
    if (chosen?.kind === "history") emit(submitted);
    if (onSubmit(submitted, submissionOf(chosen, open)) === false) {
      // Refused: nothing was submitted, so the box is left as it was.
      if (chosen?.kind === "history") emit(value);
      return;
    }
    setDismissed(true);
    setHighlight(NONE);
  };

  /** Forgets a past query, or an app row that can be removed. */
  const removeRow = (row: BoxRow<R, C> | undefined): boolean => {
    if (row?.kind === "history" && history !== undefined) {
      history.remove(row.entry.q);
      return true;
    }
    if (row?.kind === "app" && row.source.remove !== undefined) {
      row.source.remove(row.row);
      return true;
    }
    return false;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    inputProps.onKeyDown?.(e);
    if (e.defaultPrevented) return;
    // An IME takes Enter to commit its candidate, and on some browsers the
    // keydown arrives with the composition already ended; keyCode 229 is how
    // that one still says so.
    const composing = e.nativeEvent.isComposing || e.keyCode === 229;
    if (e.key === "Enter") {
      // Implicit submission would otherwise send an enclosing form along with
      // this Enter, the IME's included.
      if (!e.nativeEvent.isComposing) e.preventDefault();
      // Esc hid the panel, and hiding it has to mean something: Enter then
      // does the plain thing rather than following an invisible highlight.
      // `open` is false after Escape, so nothing counts as chosen.
      if (!composing) choose(open && hl !== NONE ? rows[hl] : undefined);
      return;
    }
    // The IME owns every key until it commits: Escape cancels its candidate,
    // Tab and the arrows pick one.
    if (composing) return;
    if (e.key === "Escape") {
      // The first press closes the panel and stays the box's own; only with
      // nothing left to close is Escape the app's (leaving an overlay, say).
      if (!open) {
        onEscape?.();
        return;
      }
      setDismissed(true);
      setHighlight(NONE);
    } else if (e.key === "Tab" && open && !e.shiftKey) {
      // Never falls through to the submit row or an app row without
      // `apply`: with nothing to take, Tab moves focus as it always does.
      const apply = acceptable(hl);
      if (apply === null) return;
      accept(apply);
    } else if (!open) {
      // Down opens what Escape or a submit closed, as it opens a combobox;
      // nothing in it is aimed at until the next press.
      if (e.key !== "ArrowDown" || !dismissed) return;
      setDismissed(false);
    } else if (e.key === "Delete" && e.shiftKey) {
      // The address bar's own gesture for the same thing. macOS has no
      // Delete key of its own; a button on the row is the path there.
      // The highlight moves to the row taking this one's place, so a run of
      // them goes without arrowing back onto each.
      const next = rows[hl + 1] ?? rows[hl - 1];
      if (!removeRow(rows[hl])) return;
      setHighlightKey(next === undefined ? null : rowKey(next));
    } else if (e.key === "ArrowDown") {
      setHighlight(Math.min(hl + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      // Back past the first row is back to nothing selected, which is where
      // the box started and what Enter means by default; where a row is what
      // Enter means, Up stops at the top row instead.
      setHighlight(Math.max(hl - 1, first === NONE ? NONE : 0));
    } else if (e.key === "Home") {
      // While the panel is open the keys walk it, as in any listbox; with
      // it closed they move the caret as usual.
      setHighlight(0);
    } else if (e.key === "End") {
      setHighlight(rows.length - 1);
    } else {
      return;
    }
    e.preventDefault();
  };

  const optionProps = (idx: number): OptionProps => ({
    id: optionId(idx),
    role: "option",
    // Focus never leaves the input; aria-activedescendant does the walking.
    tabIndex: -1,
    "aria-selected": idx === hl,
    className: cn(
      OPTION,
      // Under raymond primary and its text colour swap inside the
      // highlighted row, as in a List's, so a query's keys and anything
      // else drawn in primary stay seen on the highlight; the swap goes
      // through --list-highlight, as two properties naming each other would
      // be a cycle and draw nothing.
      idx === hl &&
        "bg-accent text-accent-foreground state-cue raymond:bg-primary raymond:text-primary-foreground raymond:[--foreground:var(--primary-foreground)] raymond:[--muted-foreground:var(--primary-foreground)] raymond:[--list-highlight:var(--primary)] raymond:[--list-highlight-text:var(--primary-foreground)] raymond:*:[--primary:var(--list-highlight-text)] raymond:*:[--primary-foreground:var(--list-highlight)]",
    ),
    onMouseMove: () => setHighlight(idx),
    onClick: () => choose(rows[idx]),
  });

  /** One row as the panel draws it, wearing `optionProps(idx)`. */
  const renderRow = (row: BoxRow<R, C>, idx: number): ReactNode => {
    const option = optionProps(idx);
    if (row.kind === "submit") {
      return (
        <Fragment key={rowKey(row)}>
          {renderSubmitRow?.(query, option)}
        </Fragment>
      );
    }
    if (row.kind === "app") {
      return (
        <Fragment key={rowKey(row)}>
          {row.source.render(row.row, option)}
        </Fragment>
      );
    }
    if (row.kind === "history") {
      return (
        <HistoryRow
          key={rowKey(row)}
          entry={row.entry}
          option={option}
          href={queryHref?.(row.entry.q)}
          schema={schema}
          providers={providers}
          commands={commands}
          onChoose={() => choose(row)}
          onRemove={() => {
            removeRow(row);
            // Unlike Shift+Delete, nothing is highlighted after: the
            // pointer is where it was, and on touch the tap had
            // highlighted this row, so a highlight passed on would
            // make the keyboard's Search key submit the next query
            // rather than what was typed.
            setHighlight(NONE);
          }}
        />
      );
    }
    if (row.kind === "command") {
      return (
        <div key={rowKey(row)} {...option}>
          <SquareSlashIcon
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate">
            {highlightLine(row.text, schema, providers, commands)}
          </span>
          <span className="truncate text-muted-foreground text-ui-sm">
            {row.line.command.summarize(row.line.args)}
          </span>
        </div>
      );
    }
    const Icon = COMPLETION_ICON[row.row.icon];
    // A command that takes nothing and would run nothing says why in place
    // of what it is set to, before it is asked.
    const unrunnable =
      row.row.icon === "command" && commands !== undefined
        ? recognizeCommandLine(row.row.apply.value, commands, providers)
        : null;
    const blocked =
      unrunnable != null && unrunnable.compiled == null
        ? (commandRefusal(
            row.row.apply.value,
            commands as CommandRegistry<C>,
            unrunnable,
          ) ?? undefined)
        : undefined;
    const drawn =
      row.row.value === undefined ? undefined : renderValue?.(row.row.value);
    return (
      // A button, not a link: it goes nowhere, it rewrites the query
      // in place. Focus stays in the input regardless — the listbox
      // cancels the mousedown that would move it.
      <button
        type="button"
        key={rowKey(row)}
        {...option}
        // As Enter: a row that leaves a whole command runs it.
        onClick={() => choose(row)}
        {...(blocked === undefined ? {} : { "aria-disabled": true })}
      >
        {drawn?.leading == null ? (
          <Icon
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden
          />
        ) : (
          // The words say which value it is; the mark only shows it.
          <span
            aria-hidden
            data-slot="query-value-leading"
            className={VALUE_LEADING}
          >
            {drawn.leading}
          </span>
        )}
        {drawn?.body ?? (
          <span className="truncate font-mono text-ui-sm">{row.row.text}</span>
        )}
        {(blocked ?? row.row.hint) !== undefined && (
          <span className="truncate text-muted-foreground text-ui-sm">
            {blocked ?? row.row.hint}
          </span>
        )}
        {drawn?.trailing != null && (
          <span
            data-slot="query-value-trailing"
            className="ml-auto flex shrink-0 text-muted-foreground [&_svg]:size-3.5"
          >
            {drawn.trailing}
          </span>
        )}
      </button>
    );
  };

  // Runs of rows under one heading, in order. A source's rows are one run,
  // as `bandRows` keeps a source in one band. The history's heading waits
  // for a source's before it: an empty box's history stands bare.
  const segments: {
    key: string;
    heading: string | null;
    items: { row: BoxRow<R, C>; idx: number }[];
  }[] = [];
  let headed = false;
  for (const [idx, row] of rows.entries()) {
    const group =
      row.kind === "app" && row.source.label !== undefined
        ? { key: `source:${row.source.id}`, heading: row.source.label }
        : row.kind === "command" && commandsLabel !== undefined
          ? { key: "commands", heading: commandsLabel }
          : row.kind === "history" && historyLabel !== undefined && headed
            ? { key: "history", heading: historyLabel }
            : null;
    const key = group?.key ?? "rows";
    const last = segments.at(-1);
    if (last?.key === key) {
      last.items.push({ row, idx });
    } else {
      segments.push({ key, heading: group?.heading ?? null, items: [] });
      segments.at(-1)?.items.push({ row, idx });
    }
    if (group !== null) headed = true;
  }
  const seenKeys = new Map<string, number>();

  return (
    <search
      data-slot="query-box"
      className={cn("group/query-box relative", className)}
    >
      {/* The input's own box, which the leading icon stands against however
          the panel below is set. */}
      <div className="relative">
        {leading !== undefined && (
          // On the field's well, whose lit middle sits below the box's, and
          // faded with it when the field is disabled, as it is not inside it.
          <span
            aria-hidden
            className="pointer-events-none absolute top-sunken-centre left-2 z-10 flex -translate-y-1/2 text-muted-foreground [:where([data-slot=query-box]):has(input:disabled)_&]:opacity-50 raymond:[:where([data-slot=query-box]):has(input:disabled)_&]:opacity-100 [&_svg]:size-3.5"
          >
            {leading}
          </span>
        )}
        <HighlightedInput
          type="text"
          // The phone keyboard's Enter key reads Search, as a search box's
          // should.
          enterKeyHint="search"
          {...inputProps}
          inputRef={input}
          // The browser's own drop-down would cover this panel, and it knows
          // neither the syntax nor the app's values (T-268); past queries
          // come from `history` instead.
          autoComplete="off"
          // A combobox, so a screen reader follows `aria-activedescendant`
          // through the rows while focus stays here with the caret.
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && hl !== NONE ? optionId(hl) : undefined}
          aria-autocomplete="list"
          aria-busy={busy || loading || undefined}
          value={value}
          onValueChange={(next) => {
            emit(next);
            setDismissed(false);
            setHighlight(NONE);
            setRefusal(null);
            setEdits((n) => n + 1);
          }}
          onCaretChange={setPosition}
          render={(text) =>
            highlightLine(
              text,
              schema,
              providers,
              commands,
              text === value ? parts : parseQuery(schema, text),
            )
          }
          onKeyDown={onKeyDown}
          onClick={(e) => {
            inputProps.onClick?.(e);
            // A click in the box opens what Escape or a submit closed.
            setDismissed(false);
          }}
          onFocus={(e) => {
            setFocused(true);
            setDismissed(false);
            setHighlight(NONE);
            setRefusal(null);
            setEdits(0);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            inputProps.onBlur?.(e);
            // Clicking a row blurs the input before the click lands; the
            // listbox's own mousedown guard covers the pointer, this covers
            // a focus that really did move into it.
            if (list.current?.contains(e.relatedTarget)) return;
            setFocused(false);
          }}
          {...(leading === undefined ? {} : { padding: "pl-7" })}
        />
      </div>
      {open && (
        <div
          ref={list}
          id={listId}
          role="listbox"
          aria-label="Suggestions"
          data-slot="query-box-panel"
          // Without this, pressing on a row blurs the input first and the
          // listbox is gone before the click arrives.
          onMouseDown={(e) => e.preventDefault()}
          style={panel === "inline" ? undefined : { maxHeight }}
          className={cn(
            panel === "inline"
              ? // In the flow, as wide as the box: whatever holds it frames
                // and scrolls it.
                "mt-2"
              : [
                  // Under raymond the suggestions drop from the field as a
                  // combo box's list does: flush under it, on the window
                  // colour, in a one-pixel black frame, the highlighted row
                  // in the highlight. Its colour is the ground it hands down,
                  // as a popover's is.
                  "absolute top-full z-50 mt-1 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-overlay border bg-popover p-1 shadow-overlay [--background:var(--popover)] raymond:mt-0 raymond:border-(--3d-dark-shadow) raymond:bg-(--window) raymond:p-0 raymond:shadow-none raymond:[--background:var(--window)]",
                  PANEL_ALIGN[listAlign],
                ],
            panelClassName,
          )}
        >
          {segments.map((segment, i) => {
            const nth = seenKeys.get(segment.key) ?? 0;
            seenKeys.set(segment.key, nth + 1);
            const key = `${segment.key}:${nth}`;
            const items = segment.items.map(({ row, idx }) =>
              renderRow(row, idx),
            );
            if (segment.heading === null) {
              return <Fragment key={key}>{items}</Fragment>;
            }
            // By position: a source's id may hold spaces, which would split
            // aria-labelledby's list of ids.
            const headingId = `${listId}-group-${i}`;
            return (
              // A group of options inside a listbox, which a fieldset is not.
              // biome-ignore lint/a11y/useSemanticElements: an ARIA group of options
              <div key={key} role="group" aria-labelledby={headingId}>
                <div
                  id={headingId}
                  role="presentation"
                  data-slot="query-group-heading"
                  className={GROUP_HEADING}
                >
                  {segment.heading}
                </div>
                {items}
              </div>
            );
          })}
          {shownStatus != null && (
            <div
              ref={statusLine}
              role="presentation"
              data-slot="query-status"
              className={cn(
                "px-2 text-muted-foreground text-ui",
                // Alone it is the panel's whole answer, as a menu's empty
                // state is; after rows it is one more line under them.
                rows.length === 0 ? "py-4 text-center" : "py-1.5",
              )}
            >
              {shownStatus}
            </div>
          )}
        </div>
      )}
      <FilterStatus
        edits={open ? edits : 0}
        count={rows.filter((row) => row.kind !== "submit").length}
        empty={statusLine}
        countLabel={countLabel ?? (() => "")}
        note={open ? statusText : ""}
      />
    </search>
  );
}
