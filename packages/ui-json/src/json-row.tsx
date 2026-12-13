// Ported from PicoTera (BSD-3-Clause); see NOTICE.
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { cn } from "@orz/ui/lib/utils";
import { ChevronRightIcon, MoreHorizontalIcon } from "lucide-react";
import {
  type CSSProperties,
  createContext,
  memo,
  type ReactNode,
  type Ref,
  useContext,
  useRef,
} from "react";
import { createPortal } from "react-dom";
import type { JsonViewLabels } from "./labels.ts";
import {
  formatChars,
  isContainer,
  type JsonKind,
  type JsonNodeRow,
  type JsonRow,
} from "./tree.ts";
import type { JsonSummary, JsonSummaryToken } from "./types.ts";

const VALUE_CLASS: Record<JsonKind, string> = {
  string: "text-warning",
  number: "text-success",
  boolean: "text-primary",
  null: "text-muted-foreground",
  object: "text-muted-foreground",
  array: "text-muted-foreground",
};

const TOKEN_CLASS: Record<JsonSummaryToken["kind"], string> = {
  name: "font-semibold text-foreground",
  key: "text-muted-foreground",
  punct: "text-muted-foreground",
  value: "text-foreground",
};

/**
 * The colour of a container row's last segment. Under wrap the ellipsis takes the row's colour,
 * and the cut almost always lands in the last segment, so the row takes that segment's colour.
 */
function containerTailClass(row: JsonNodeRow): string {
  const summary = row.summary;
  if (summary?.text) return "text-muted-foreground";
  if (summary?.args) return TOKEN_CLASS.value;
  if (summary?.name) return "text-foreground";
  const lastTag = summary?.tags.at(-1);
  if (lastTag) {
    return lastTag.emphasis ? "text-foreground" : "text-muted-foreground";
  }
  return VALUE_CLASS[row.kind];
}

/**
 * Splits text on the search needle, marking each match as FilterMenu marks its own. Runs only for
 * the rows on screen.
 */
function Highlight({ text, needle }: { text: string; needle: string }) {
  if (!needle) return <>{text}</>;
  const lower = text.toLowerCase();
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (;;) {
    const at = lower.indexOf(needle, cursor);
    if (at < 0) break;
    if (at > cursor) parts.push(text.slice(cursor, at));
    parts.push(
      <mark
        key={at}
        className="bg-transparent font-semibold text-inherit underline decoration-primary/60 underline-offset-2"
      >
        {text.slice(at, at + needle.length)}
      </mark>,
    );
    cursor = at + needle.length;
  }
  if (parts.length === 0) return <>{text}</>;
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

/** A row's height, from the style's dense row; the touch row is `Tree`'s. */
export const ROW_HEIGHT_CLASS = "h-row-dense touch:h-touch";

/** The left edge of a row's content at `depth`: 6px, then 12px a level. */
export const indentOf = (depth: number) =>
  `calc(var(--spacing) * ${1.5 + Math.max(0, depth) * 3})`;

// A selection is one shape. Each piece of it (a key, a value from where it
// starts, a member's row from the members' indent) draws one box twice: its
// edge, a primary border, and above every piece's edge its fill, a clear
// border of the same width with the accent inside. Drawn as borders, the
// frame snaps to the device's pixels as every other border does: at a
// fractional scale a layer 1px larger than the fill drew it one pixel wide
// on some sides and two on others. A box starts 1px out from its piece on
// the left, top and bottom and ends with the ⋯'s room, inside the view, so
// the boxes of two pieces in a row overlap by 2px, each fill covers the
// other's edge there, and one contour runs round the whole. A fill the
// selection goes on below reaches 2px further: under a scale below 1 a
// border is wider than 1px. The layers share the tree's stacking context,
// which is why rows are placed by `top` rather than a transform, and they
// sit above every row's own background, so a hovered neighbour cannot cover
// the contour; text sits above the fills. Under raymond the highlight,
// white on navy, with no frame.
const EDGE =
  "before:absolute before:z-1 before:border before:border-primary before:content-['']";
const FILL =
  "after:absolute after:z-2 after:border after:border-transparent after:bg-accent after:bg-clip-padding after:content-[''] raymond:after:bg-primary";
/**
 * A value's piece: its element, and the ⋯'s room after the row's content, which the selection's
 * ⋯ stands in.
 */
const PIECE = cn(
  EDGE,
  FILL,
  "before:-inset-y-px before:-left-px before:right-[calc(-1*var(--json-slot))] after:-top-px after:-bottom-px after:-left-px after:right-[calc(-1*var(--json-slot))]",
);
/**
 * A key's piece, which meets no other: its frame is drawn inside the room its padding makes, so
 * it stays clear of the colon after it.
 */
const KEY_PIECE = cn(EDGE, FILL, "before:inset-0 after:inset-0");
const JOINS_NEXT = "after:-bottom-[3px]";
/**
 * The ⋯'s room after every row's content: its margins and the button, as `--json-slot` on the
 * rows' box. On touch its end margin is the rest of its hit area, which the view would clip
 * where the ⋯ is held to the view's right edge. Its margins replace the room an icon button
 * keeps on both sides on touch: the selection's frame is built from them, and its only
 * neighbour is its own row, a target wider than the touch spacing.
 */
export const SLOT_ROOM =
  "[--json-slot:calc(var(--spacing-control-xs)+var(--spacing))] touch:[--json-slot:calc(var(--spacing-field-touch)+var(--spacing)/2+var(--spacing-hit-field))]";
const SLOT = "mx-0.5 flex-none touch:mr-hit-field";
/**
 * A ⋯ held to the view's right edge stands in from it on touch by the rest of its hit area, which
 * the view would clip, and draws its own ground over that room, so the text of a long row it is
 * held over does not show beside it.
 */
const HELD = cn(
  "sticky right-0 touch:right-hit-field",
  "touch:before:absolute touch:before:inset-y-0 touch:before:left-full touch:before:w-hit-field touch:before:bg-inherit touch:before:content-['']",
);
/**
 * A ⋯ on the last line of what it stands beside, held to the view's bottom edge while that runs
 * past it: a wrapped row's own, and the selection's, which a tap on the row's ⋯ opens in its place.
 * Its margins make it as tall as a line, the touch row's height under touch: a wrapped row is as
 * tall as its lines rather than the button, and a held ⋯ rises no higher than the first line, so
 * a row barely in view shows no ⋯ ahead of its text. Held on touch, it stands its margin above
 * the edge, which would clip the rest of its hit area.
 */
const ON_LAST_LINE =
  "bottom-0 my-[calc((var(--spacing-row-dense)-var(--spacing-control-xs))/2)] touch:bottom-hit-field touch:my-hit-field";
// Under touch a wrapped row's lines keep the dense line's height, with a band above the first
// and below the last that makes a one-line row the touch row's height, its line in the middle as
// an unwrapped row's. The band is margin on what sits on a line, so a selected key's frame stays
// round its text, and padding inside the value's piece, so the selection's fill covers it.
const LINE_BAND =
  "touch:my-[calc((var(--spacing-touch)-var(--spacing-row-dense))/2)]";
const PIECE_BAND =
  "touch:py-[calc((var(--spacing-touch)-var(--spacing-row-dense))/2)]";
/** A member row's piece: from the members' indent to the selection's right edge and its ⋯. */
const BLOCK_PIECE = cn(
  EDGE,
  FILL,
  "before:-inset-y-px before:right-[calc(-1*var(--json-slot))] before:left-[calc(var(--json-sel-left)-1px)] after:-top-px after:-bottom-px after:right-[calc(-1*var(--json-slot))] after:left-[calc(var(--json-sel-left)-1px)]",
);
/** Text and controls, above the fills. */
const ABOVE = "relative z-3";
// What the selection covers is lettered in the highlight's text under
// raymond, every token colour included. A rule over the state that named
// every token (`data-in-selection:**:`) would restyle everything under any
// element that toggles the state, so the state sets --json-in-selection, and
// one rule under a container query on it colours the tokens, at the weight the
// old rule had (`&&&`). A row's parts read its hover and the view's focus by
// their slots, never `group-…:`, whose `.part:is(… *)` restyled the same way.
const SELECTED_TEXT =
  "raymond:data-in-selection:text-primary-foreground raymond:data-in-selection:[--json-in-selection:1] [@container_style(--json-in-selection:1)]:[:is(&&&_*)]:text-primary-foreground";
/** The keyboard's row, ringed above the selection's fills. */
const FOCUS_RING =
  "after:pointer-events-none after:absolute after:inset-0 after:z-4 after:content-[''] [:where([data-slot=json-view-tree]):focus-visible_&]:after:focus-ring-inset";
/** The selection's right edge, which the selected rows' content reaches. */
const REACH_SELECTION = { minWidth: "var(--json-sel-right)" };

/** Asks for the menu of the row with this key, a node's path or a bucket's key, open or closed. */
export type OnRowMenu = (key: string, open: boolean) => void;

export interface JsonRowViewProps {
  row: JsonRow;
  id: string;
  index: number;
  start: number;
  wrap: boolean;
  needle: string;
  labels: JsonViewLabels;
  /** The row is inside a selection block, which draws its fill. */
  inBlock: boolean;
  /** The row's own value is selected: its fill starts at the value. */
  valueSelected: boolean;
  /** The selection goes on into the next row. */
  joinsNext: boolean;
  keySelected: boolean;
  focused: boolean;
  /** The row is the one the keyboard and the ⋯ menu follow, or its key is selected: its ⋯ shows. */
  showMenu: boolean;
  /** The view's menu is open at this row's ⋯. */
  menuOpen: boolean;
  /** One function for every row, so a row that did not change is not drawn again. */
  onMenu: OnRowMenu;
  measureRef?: Ref<HTMLDivElement>;
}

/** The view's menu's id; the ⋯ it is open at is `<id>-button`, which names it. */
const MenuIdContext = createContext("");

/**
 * The menu every ⋯ in the view opens, one root for them all: a root under each row's ⋯ cost
 * each row on screen a menu's render on every toggle. It stands at the ⋯ that holds its trigger,
 * which only the ⋯ it is open at does.
 */
export function RowMenu({
  id,
  open,
  label,
  items,
  onClose,
  onCloseAutoFocus,
  children,
}: {
  id: string;
  open: boolean;
  /** What a phone's sheet calls the menu; elsewhere it is named by its ⋯. */
  label: string;
  /** The items, asked for only while the menu is open. */
  items: () => ReactNode;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
  children: ReactNode;
}) {
  return (
    <MenuIdContext.Provider value={id}>
      <DropdownMenu open={open} onOpenChange={(next) => !next && onClose()}>
        {children}
        {open && (
          <DropdownMenuContent
            id={id}
            aria-labelledby={`${id}-button`}
            aria-label={label}
            align="end"
            className="w-auto min-w-56"
            onCloseAutoFocus={onCloseAutoFocus}
          >
            {items()}
          </DropdownMenuContent>
        )}
      </DropdownMenu>
    </MenuIdContext.Provider>
  );
}

/**
 * A ⋯: a plain button that asks the view for its menu, opening on a press as a menu trigger
 * does, and on a tap's click. While its menu is open it holds the menu's trigger, laid over it,
 * which the menu is placed against.
 */
const MenuButton = memo(function MenuButton({
  label,
  menuKey,
  open,
  onMenu,
  className,
}: {
  label: string;
  menuKey: string;
  open: boolean;
  onMenu: OnRowMenu;
  className: string;
}) {
  const menuId = useContext(MenuIdContext);
  // What a tap leaves the menu as, decided at its pointerdown: by its click, a tap that dismissed
  // the open menu reads it closed already.
  const tap = useRef<boolean | null>(null);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      tabIndex={-1}
      id={open ? `${menuId}-button` : undefined}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? menuId : undefined}
      data-state={open ? "open" : "closed"}
      data-slot="json-row-menu"
      // A press leaves the focus on the tree.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        tap.current = null;
        if (event.button !== 0 || event.ctrlKey) return;
        // A finger lands on a ⋯ at the start of every scroll that crosses it: a tap waits for
        // its click, which the browser withholds once the touch has become a scroll.
        if (event.pointerType === "touch" || event.pointerType === "pen") {
          tap.current = !open;
          return;
        }
        onMenu(menuKey, !open);
        // Leaves the focus for the menu to take.
        if (!open) event.preventDefault();
      }}
      onClick={() => {
        const next = tap.current;
        tap.current = null;
        if (next !== null && next !== open) onMenu(menuKey, next);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") onMenu(menuKey, !open);
        else if (event.key === "ArrowDown") onMenu(menuKey, true);
        else return;
        event.preventDefault();
      }}
      className={cn(ABOVE, "text-muted-foreground", className)}
    >
      <MoreHorizontalIcon />
      {open && (
        <DropdownMenuTrigger asChild>
          {/* Over the button's border box: an absolute box starts inside the border. */}
          <span
            aria-hidden
            className="pointer-events-none absolute -inset-px"
          />
        </DropdownMenuTrigger>
      )}
    </Button>
  );
});

const SELECTION_BUTTON = cn(
  "pointer-events-auto mx-0 mr-0.5 bg-accent touch:mr-hit-field raymond:bg-primary raymond:text-primary-foreground",
  HELD,
  ON_LAST_LINE,
);

/**
 * The selection's ⋯, inside its frame at the bottom right of the part in view: held to the view's
 * bottom and right edges while the selection runs past them. With a pointer it is 2px taller than
 * a line, and its clear border lies on the frame's, so its ground stays inside the frame.
 */
export function SelectionMenu({
  top,
  height,
  wrap,
  label,
  menuKey,
  open,
  onMenu,
}: {
  top: number;
  height: number;
  wrap: boolean;
  label: string;
  menuKey: string;
  open: boolean;
  onMenu: OnRowMenu;
}) {
  return (
    <div
      data-slot="json-selection-menu"
      className="pointer-events-none absolute left-0 z-3 flex flex-col items-end justify-end"
      style={{
        top,
        height,
        width: wrap ? "100%" : "calc(var(--json-sel-right) + var(--json-slot))",
      }}
    >
      <MenuButton
        label={label}
        menuKey={menuKey}
        open={open}
        onMenu={onMenu}
        className={SELECTION_BUTTON}
      />
    </div>
  );
}

/**
 * The row menu a right-click opens, anchored where it landed: Radix's dropdown menu anchors to
 * its trigger, so a trigger with no size stands at that point.
 */
export function PointMenu({
  point,
  label,
  items,
  onClose,
  onCloseAutoFocus,
}: {
  point: { x: number; y: number };
  /** The menu's name, which its anchor, hidden, cannot give it. */
  label: string;
  items: () => ReactNode;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()}>
      {/* In the body: inside the tree, whose containment holds fixed boxes, it would be placed
          against the tree rather than the window. */}
      {createPortal(
        <DropdownMenuTrigger asChild>
          <span
            aria-hidden
            tabIndex={-1}
            data-slot="json-point-menu-anchor"
            className="pointer-events-none fixed size-0"
            style={{ left: point.x, top: point.y }}
          />
        </DropdownMenuTrigger>,
        document.body,
      )}
      <DropdownMenuContent
        aria-label={label}
        side="bottom"
        align="start"
        sideOffset={0}
        className="w-auto min-w-56"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {items()}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Summary({ row }: { row: JsonNodeRow }) {
  const summary = row.summary;
  if (!summary) return null;
  return (
    <>
      {summary.tags.map((tag, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: tags are positional
          key={i}
          className={cn(
            "ml-1.5",
            tag.emphasis ? "text-foreground" : "text-muted-foreground",
          )}
        >
          {tag.text}
        </span>
      ))}
      {summary.name && (
        <span className="ml-1.5 font-semibold text-foreground">
          {summary.name}
        </span>
      )}
      {summary.args?.map((token, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional
        <span key={`a${i}`} className={TOKEN_CLASS[token.kind]}>
          {token.text}
        </span>
      ))}
      {summary.text && (
        <span className="ml-1.5 text-muted-foreground">"{summary.text}"</span>
      )}
    </>
  );
}

function rowStyle(start: number, wrap: boolean): CSSProperties {
  return {
    top: start,
    lineHeight: wrap ? "var(--spacing-row-dense)" : undefined,
  };
}

const ROW_BASE =
  "group/row absolute left-0 flex cursor-default font-mono text-data select-none";

function sameSummary(a: JsonSummary | null, b: JsonSummary | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (a.name !== b.name || a.text !== b.text) return false;
  if (a.tags.length !== b.tags.length) return false;
  for (let i = 0; i < a.tags.length; i++) {
    const x = a.tags[i];
    const y = b.tags[i];
    if (
      x?.key !== y?.key ||
      x?.text !== y?.text ||
      Boolean(x?.emphasis) !== Boolean(y?.emphasis)
    ) {
      return false;
    }
  }
  if (a.args === b.args) return true;
  if (a.args === null || b.args === null || a.args.length !== b.args.length) {
    return false;
  }
  return a.args.every(
    (x, i) => x.kind === b.args?.[i]?.kind && x.text === b.args?.[i]?.text,
  );
}

/**
 * Whether two rows draw the same. Each walk of the tree builds its rows anew, so a row that did
 * not change is a new object all the same; its value is compared by reference, never walked.
 */
function sameRow(a: JsonRow, b: JsonRow): boolean {
  if (a === b) return true;
  if (a.kind !== b.kind || a.path !== b.path) return false;
  const x = a as unknown as Record<string, unknown>;
  const y = b as unknown as Record<string, unknown>;
  for (const key in x) {
    if (Object.is(x[key], y[key])) continue;
    if (key === "summary") {
      if (
        sameSummary(x[key] as JsonSummary | null, y[key] as JsonSummary | null)
      ) {
        continue;
      }
      return false;
    }
    if (key === "keys") {
      const p = x[key] as [string, string] | null;
      const q = y[key] as [string, string] | null;
      if (p !== null && q !== null && p[0] === q[0] && p[1] === q[1]) continue;
    }
    return false;
  }
  return true;
}

function sameProps<P extends { row: JsonRow }>(prev: P, next: P): boolean {
  for (const key in next) {
    if (key === "row") {
      if (!sameRow(prev.row, next.row)) return false;
    } else if (!Object.is(prev[key], next[key])) {
      return false;
    }
  }
  return true;
}

interface RowContentProps {
  row: JsonRow;
  wrap: boolean;
  needle: string;
  labels: JsonViewLabels;
  keySelected: boolean;
  valueSelected: boolean;
  joinsNext: boolean;
}

/**
 * What a row shows, inside the element that names it. Apart from the row so that a row only
 * moved, below a container that opened or closed, is placed again without being drawn again.
 */
const RowContent = memo(function RowContent({
  row,
  wrap,
  needle,
  labels,
  keySelected,
  valueSelected,
  joinsNext,
}: RowContentProps) {
  if (row.kind === "comment") {
    return (
      <>
        <span
          data-part="gutter"
          className="flex-none self-stretch"
          style={{ width: `calc(${indentOf(row.depth)} + 0.875rem)` }}
        />
        <span
          data-end
          className={cn(
            ABOVE,
            "text-muted-foreground",
            wrap &&
              cn("min-w-0 flex-1 break-all whitespace-pre-wrap", LINE_BAND),
          )}
        >
          <Highlight text={row.text} needle={needle} />
        </span>
      </>
    );
  }

  if (row.kind === "bucket") {
    return (
      <>
        <Gutter depth={row.depth} expandable expanded={row.expanded} />
        <span
          className={cn(
            "relative flex min-w-0 flex-1 self-stretch pr-1.5",
            wrap ? cn("items-start", PIECE_BAND) : "items-center",
          )}
        >
          {/* Structure, not data: an index's grey, no key colour, no search marks. */}
          <span
            data-part="value"
            data-end
            className={cn(
              ABOVE,
              "text-muted-foreground",
              wrap && "min-w-0 flex-1 truncate",
            )}
          >
            {row.label}
          </span>
        </span>
      </>
    );
  }

  const container = isContainer(row.kind);
  const hasKey = row.key !== null && row.index === null;
  return (
    <>
      <Gutter
        depth={row.depth}
        expandable={row.expandable}
        expanded={row.expanded}
      />
      {hasKey ? (
        <>
          <span
            data-part="key"
            data-in-selection={keySelected || undefined}
            className={cn(
              "relative flex-none text-primary",
              wrap && cn("max-w-1/2 break-all whitespace-pre-wrap", LINE_BAND),
              keySelected && cn(KEY_PIECE, "-mx-0.5 px-0.5", SELECTED_TEXT),
            )}
          >
            <span className={ABOVE}>
              <Highlight text={row.key as string} needle={needle} />
            </span>
          </span>
          <span
            data-part="gutter"
            className={cn(
              ABOVE,
              "flex-none text-muted-foreground",
              wrap && LINE_BAND,
            )}
          >
            :&nbsp;
          </span>
        </>
      ) : row.index !== null ? (
        <span
          data-part="gutter"
          className={cn(
            ABOVE,
            "flex-none text-muted-foreground",
            wrap && LINE_BAND,
          )}
        >
          <Highlight text={String(row.index)} needle={needle} />
          :&nbsp;
        </span>
      ) : null}
      <span
        data-in-selection={valueSelected || undefined}
        className={cn(
          "relative flex min-w-0 flex-1 self-stretch pr-1.5",
          wrap ? cn("items-start", PIECE_BAND) : "items-center",
          valueSelected && cn(PIECE, joinsNext && JOINS_NEXT, SELECTED_TEXT),
        )}
      >
        <span
          data-part="value"
          data-end
          className={cn(
            ABOVE,
            VALUE_CLASS[row.kind],
            wrap &&
              (container
                ? cn("min-w-0 flex-1 truncate", containerTailClass(row))
                : "min-w-0 flex-1 break-all whitespace-pre-wrap"),
          )}
        >
          {row.mark !== null && (
            <span data-mark className="text-muted-foreground">
              <Highlight text={row.mark} needle={needle} />
              {(row.preview !== "" || row.summary !== null) && <>&nbsp;</>}
            </span>
          )}
          {container ? (
            <>
              <span>{row.preview}</span>
              <Summary row={row} />
            </>
          ) : (
            <Highlight text={row.preview} needle={needle} />
          )}
          {row.truncated && (
            <Badge
              variant="outline"
              className="ml-2 align-middle font-normal text-muted-foreground tabular-nums"
            >
              {labels.chars(formatChars(row.size))}
            </Badge>
          )}
        </span>
        {row.trailing !== null && (
          <span
            data-part="value"
            data-end
            className={cn(
              ABOVE,
              "ml-[2ch] flex-none text-muted-foreground",
              wrap && "min-w-0 shrink break-all whitespace-pre-wrap",
            )}
          >
            <Highlight text={row.trailing} needle={needle} />
          </span>
        )}
      </span>
    </>
  );
}, sameProps);

function JsonRowViewImpl({
  row,
  id,
  index,
  start,
  wrap,
  needle,
  labels,
  inBlock,
  valueSelected,
  joinsNext,
  keySelected,
  focused,
  showMenu,
  menuOpen,
  onMenu,
  measureRef,
}: JsonRowViewProps) {
  const layout = wrap
    ? "w-full min-h-row-dense items-start"
    : cn("w-max min-w-full items-center whitespace-nowrap", ROW_HEIGHT_CLASS);
  // The row's content, up to where the ⋯ follows: as wide as it is, or as the selection.
  const content = cn(
    "relative flex self-stretch",
    wrap ? "min-w-0 flex-1 items-start" : "flex-none items-center",
  );
  const reach = inBlock || valueSelected;
  // Under wrap every row's content runs to the ⋯'s room already.
  const reachStyle = reach && !wrap ? REACH_SELECTION : undefined;
  const shown = (
    <RowContent
      row={row}
      wrap={wrap}
      needle={needle}
      labels={labels}
      keySelected={keySelected}
      valueSelected={valueSelected}
      joinsNext={joinsNext}
    />
  );

  if (row.kind === "comment") {
    // A comment its member's row reads out is hidden here, so browse mode and the keyboard,
    // which never stops on it, hear the same tree; the hidden root's stay rows of their own.
    const reached = row.described
      ? ({ "aria-hidden": true } as const)
      : ({
          role: "treeitem",
          "aria-level": row.depth + 1,
          "aria-disabled": true,
          "aria-selected": false,
        } as const);
    return (
      <div
        ref={measureRef}
        id={id}
        {...reached}
        data-slot="json-row"
        data-row="comment"
        data-index={index}
        data-path={row.path}
        className={cn(ROW_BASE, layout, focused && FOCUS_RING)}
        style={rowStyle(start, wrap)}
      >
        <span
          data-in-selection={inBlock || undefined}
          className={cn(
            content,
            "pr-1.5",
            inBlock && cn(BLOCK_PIECE, joinsNext && JOINS_NEXT),
            SELECTED_TEXT,
          )}
          style={reachStyle}
        >
          {shown}
        </span>
        <span
          aria-hidden
          className={cn(SLOT, "w-control-xs touch:w-field-touch")}
        />
      </div>
    );
  }

  const rowClass = cn(
    ROW_BASE,
    layout,
    !inBlock && "can-hover:hover:bg-muted/70 raymond:hover:bg-transparent",
    focused && FOCUS_RING,
  );
  const blockClass = cn(
    content,
    inBlock && cn(BLOCK_PIECE, joinsNext && JOINS_NEXT),
    SELECTED_TEXT,
  );
  const ownMenu = (name: string) =>
    reach ? (
      // The selection's own ⋯ stands in this room.
      <span
        aria-hidden
        className={cn(SLOT, "w-control-xs touch:w-field-touch")}
      />
    ) : (
      <MenuButton
        label={labels.rowActions(name)}
        menuKey={row.path}
        open={menuOpen}
        onMenu={onMenu}
        // After the row's content; held at the view's right edge when the row runs past it,
        // on the ground so the text under it does not show.
        className={cn(
          SLOT,
          HELD,
          "bg-background invisible [@media(hover:hover)]:[:where([data-slot=json-row]):hover_&]:visible can-hover:[@media(hover:hover)]:[:where([data-slot=json-row]):hover_&]:bg-[color-mix(in_oklab,var(--muted)_70%,var(--background))] aria-expanded:visible touch:visible raymond:can-hover:[@media(hover:hover)]:[:where([data-slot=json-row]):hover_&]:bg-background",
          wrap ? cn("self-end", ON_LAST_LINE) : "self-center",
          showMenu && "visible",
        )}
      />
    );

  if (row.kind === "bucket") {
    return (
      // biome-ignore lint/a11y/useFocusableInteractive: reached through the tree's aria-activedescendant; a focusable row would take a press's focus from the tree
      <div
        ref={measureRef}
        id={id}
        role="treeitem"
        // Its label shows the range the way the tree writes it; a screen reader hears words.
        aria-label={
          row.keys
            ? labels.keyRange(row.keys[0], row.keys[1])
            : labels.itemRange(row.from, row.to)
        }
        aria-level={row.depth + 1}
        aria-expanded={row.expanded}
        aria-selected={inBlock}
        aria-setsize={row.setSize}
        aria-posinset={row.posInSet}
        data-slot="json-row"
        data-row="bucket"
        data-index={index}
        data-path={row.path}
        data-focused={focused || undefined}
        className={rowClass}
        style={rowStyle(start, wrap)}
      >
        <span
          data-in-selection={inBlock || undefined}
          className={blockClass}
          style={reachStyle}
        >
          {shown}
        </span>
        {ownMenu(`${row.container} ${row.label}`)}
      </div>
    );
  }

  const said = keySelected
    ? labels.keySelected
    : valueSelected
      ? labels.valueSelected
      : null;
  const description = [said, row.note].filter(Boolean).join(". ") || null;
  return (
    // biome-ignore lint/a11y/useFocusableInteractive: reached through the tree's aria-activedescendant; a focusable row would take a press's focus from the tree
    <div
      ref={measureRef}
      id={id}
      role="treeitem"
      // Named by its content, which leaves the ⋯ out: a browser reads a visible button's label
      // into a name from content, so the name would change as the ⋯ comes and goes.
      aria-labelledby={`${id}-content`}
      aria-level={row.depth + 1}
      aria-expanded={row.expandable ? row.expanded : undefined}
      aria-selected={inBlock || valueSelected || keySelected}
      aria-setsize={row.setSize}
      aria-posinset={row.posInSet}
      aria-describedby={description === null ? undefined : `${id}-note`}
      data-slot="json-row"
      data-row="node"
      data-index={index}
      data-path={row.path}
      data-focused={focused || undefined}
      className={rowClass}
      style={rowStyle(start, wrap)}
    >
      {description !== null && (
        <span id={`${id}-note`} hidden>
          {description}
        </span>
      )}
      <span
        id={`${id}-content`}
        data-in-selection={inBlock || undefined}
        className={blockClass}
        style={reachStyle}
      >
        {shown}
      </span>
      {ownMenu(row.path)}
    </div>
  );
}

/** A row's indent, ending in its chevron's place: a node's or a bucket's. */
function Gutter({
  depth,
  expandable,
  expanded,
}: {
  depth: number;
  expandable: boolean;
  expanded: boolean;
}) {
  return (
    <span
      data-part="gutter"
      className="flex flex-none items-start justify-end self-stretch"
      style={{ width: `calc(${indentOf(depth)} + 0.875rem)` }}
    >
      <span
        data-chevron={expandable || undefined}
        className={cn(
          ABOVE,
          // Under wrap the gutter is the row's height, and the touch row's height from its
          // top is the first line's.
          "inline-flex h-row-dense w-3.5 flex-none -translate-x-px translate-y-px items-center justify-center text-muted-foreground touch:h-touch",
        )}
      >
        {expandable && (
          <ChevronRightIcon
            aria-hidden
            className={cn(
              "size-3 transition-transform motion-reduce:transition-none",
              expanded && "rotate-90",
            )}
          />
        )}
      </span>
    </span>
  );
}

export const JsonRowView = memo(JsonRowViewImpl, sameProps);
