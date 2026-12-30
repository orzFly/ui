// Ported from PicoTera (BSD-3-Clause); see NOTICE.
import "#base/json-view.css";
import "#look/json-view.css";
import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@orz/ui/components/dropdown-menu";
import { isolates } from "@orz/ui/lib/bidi";
import type { Direction } from "@orz/ui/lib/direction";
import { asksForList, isShortcut } from "@orz/ui/lib/keyboard";
import { slotOf } from "@orz/ui/names";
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
import { cls, partClass } from "./names.ts";
import {
  formatChars,
  isContainer,
  type JsonKind,
  type JsonNodeRow,
  type JsonRow,
  labelKey,
} from "./tree.ts";
import type { JsonSummary, JsonSummaryToken } from "./types.ts";

// Drawn once a row or more, so none is worked out as a row is.
const ROW = partClass("json-row");
const CONTENT = partClass("json-view-content");
const GUTTER = partClass("json-view-gutter");
const CHEVRON = partClass("json-view-chevron");
const CHEVRON_ICON = partClass("json-view-chevron-icon");
const KEY = partClass("json-view-key");
const KEY_TEXT = partClass("json-view-key-text");
const COLON = partClass("json-view-colon");
const INDEX = partClass("json-view-index");
const VALUE_BOX = partClass("json-view-value-box");
const RANGE = partClass("json-view-range");
const MARK = partClass("json-view-mark");
const TRAILING = partClass("json-view-trailing");
const COMMENT = partClass("json-view-comment");
const MATCH = partClass("json-view-match");
const TAG = partClass("json-view-tag");
const NAME = partClass("json-view-name");
const SNIPPET = partClass("json-view-snippet");
const MENU_ROOM = partClass("json-view-menu-room");
const ROW_MENU = cls("orz-json-row-menu");
const CUT = cls("orz-json-view-cut");
const VALUE: Record<JsonKind, string> = {
  string: partClass("json-view-value", { kind: "string" }),
  number: partClass("json-view-value", { kind: "number" }),
  boolean: partClass("json-view-value", { kind: "boolean" }),
  null: partClass("json-view-value", { kind: "null" }),
  object: partClass("json-view-value", { kind: "object" }),
  array: partClass("json-view-value", { kind: "array" }),
};
const ARG: Record<JsonSummaryToken["kind"], string> = {
  name: partClass("json-view-arg", { kind: "name" }),
  key: partClass("json-view-arg", { kind: "key" }),
  value: partClass("json-view-arg", { kind: "value" }),
  punct: partClass("json-view-arg", { kind: "punct" }),
};

/**
 * Whether a container row's last segment is in ink rather than muted. Under wrap the ellipsis
 * takes the value's colour, and the cut almost always lands in the last segment.
 */
function endsInInk({ summary }: JsonNodeRow): boolean {
  if (!summary || summary.text) return false;
  if (summary.args || summary.name) return true;
  return Boolean(summary.tags.at(-1)?.emphasis);
}

/** Where in a text the document's own words stand, between its marks: [from, to). */
type Words = readonly [from: number, to: number];

const ALL: Words = [0, Number.POSITIVE_INFINITY];

/** A string's words as the view writes it: within its quotes, and before the `…` of a cut one. */
function wordsOf(text: string, truncated = false): Words {
  const quote = text[0];
  const quoted = quote === '"' || quote === "'" || quote === "`";
  const closed = quoted && text.length > 1 && text.at(-1) === quote;
  return [
    quoted && (closed || truncated) ? 1 : 0,
    truncated || closed ? text.length - 1 : text.length,
  ];
}

/** A comment's words, after what marks it as one. */
const afterMark = (text: string): Words => [
  /^(?:\/\/|\/\*+|\*|#)*\s*/.exec(text)?.[0].length ?? 0,
  text.length,
];

/**
 * A run of text, each match of the search needle in it marked as FilterMenu marks its own. Runs
 * only for the rows on screen.
 *
 * `words` are the document's, and take their direction from themselves (`isolates`). What marks them
 * stays outside, and a match over both is marked in each.
 */
function Highlight({
  text,
  needle,
  words,
}: {
  text: string;
  needle: string;
  words?: Words;
}) {
  const matches: number[] = [];
  if (needle) {
    const lower = text.toLowerCase();
    for (let at = lower.indexOf(needle); at >= 0; ) {
      matches.push(at);
      at = lower.indexOf(needle, at + needle.length);
    }
  }
  const run = (from: number, to: number): ReactNode => {
    if (matches.length === 0) return text.slice(from, to);
    const parts: ReactNode[] = [];
    let cursor = from;
    for (const at of matches) {
      const start = Math.max(at, from);
      const end = Math.min(at + needle.length, to);
      if (start >= end) continue;
      if (start > cursor) parts.push(text.slice(cursor, start));
      parts.push(
        <mark key={at} className={MATCH}>
          {text.slice(start, end)}
        </mark>,
      );
      cursor = end;
    }
    if (cursor < to) parts.push(text.slice(cursor, to));
    return parts;
  };
  if (words === undefined || !isolates(text)) return <>{run(0, text.length)}</>;
  const [from, to] = [words[0], Math.min(words[1], text.length)];
  return (
    <>
      {run(0, from)}
      <bdi dir="auto">{run(from, to)}</bdi>
      {run(to, text.length)}
    </>
  );
}

/** The left edge of a row's content at `depth`: 6px, then 12px a level. */
export const indentOf = (depth: number) =>
  `calc(0.25rem * ${1.5 + Math.max(0, depth) * 3})`;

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
  /**
   * The selection's edges, given to the rows in it alone. As a variable over all the rows they
   * restyled every element in the tree at each move of the selection.
   */
  selectionLeft?: string;
  selectionRight?: string;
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
  dir,
  label,
  items,
  onClose,
  onCloseAutoFocus,
  children,
}: {
  id: string;
  open: boolean;
  /** The view's own: the ⋯ stands among rows read from the left on any page. */
  dir: Direction | undefined;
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
      <DropdownMenu
        open={open}
        onOpenChange={(next) => !next && onClose()}
        dir={dir}
      >
        {children}
        {open && (
          <DropdownMenuContent
            id={id}
            aria-labelledby={`${id}-button`}
            aria-label={label}
            align="end"
            className={cls("orz-json-view-menu")}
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
  shown,
  onMenu,
}: {
  label: string;
  menuKey: string;
  open: boolean;
  /** Drawn whether or not the pointer is on its row. */
  shown?: boolean;
  onMenu: OnRowMenu;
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
      data-shown={shown || undefined}
      data-slot={slotOf("json-row-menu")}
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
        else if (
          event.key === "ArrowDown" &&
          (!isShortcut(event) || asksForList(event))
        )
          onMenu(menuKey, true);
        else return;
        event.preventDefault();
      }}
      className={ROW_MENU}
    >
      <MoreHorizontalIcon />
      {open && (
        <DropdownMenuTrigger asChild>
          <span
            aria-hidden
            data-slot={slotOf("json-view-menu-anchor")}
            className={partClass("json-view-menu-anchor")}
          />
        </DropdownMenuTrigger>
      )}
    </Button>
  );
});

/**
 * The selection's ⋯, inside its frame at the bottom right of the part in view: held to the view's
 * bottom and right edges while the selection runs past them. With a pointer it is 2px taller than
 * a line, and its clear border lies on the frame's, so its ground stays inside the frame.
 */
export function SelectionMenu({
  top,
  height,
  right,
  wrap,
  label,
  menuKey,
  open,
  onMenu,
}: {
  top: number;
  height: number;
  /** The selection's right edge, once it is measured. */
  right: string | undefined;
  wrap: boolean;
  label: string;
  menuKey: string;
  open: boolean;
  onMenu: OnRowMenu;
}) {
  return (
    <div
      data-slot={slotOf("json-selection-menu")}
      className={partClass("json-selection-menu")}
      style={{
        top,
        height,
        width: wrap ? "100%" : right && `calc(${right} + var(--orz-json-slot))`,
      }}
    >
      <MenuButton label={label} menuKey={menuKey} open={open} onMenu={onMenu} />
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
            data-slot={slotOf("json-point-menu-anchor")}
            className={partClass("json-point-menu-anchor")}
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
        className={cls("orz-json-view-menu")}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        {items()}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A piece of a call's summary: a value written as code has the words within its quotes alone, each string's own. */
function Token({ text }: { text: string }) {
  if (!isolates(text)) return text;
  if (!/^["[{]/.test(text))
    return <Highlight text={text} needle="" words={ALL} />;
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const found of text.matchAll(/"((?:[^"\\]|\\.)*)"?/g)) {
    const from = found.index + 1;
    const said = found[1] as string;
    parts.push(
      text.slice(cursor, from),
      <bdi key={from} dir="auto">
        {said}
      </bdi>,
    );
    cursor = from + said.length;
  }
  return (
    <>
      {parts}
      {text.slice(cursor)}
    </>
  );
}

/** The first and the last key of a bucket, in the order the document has them. */
function KeyRange({
  ends: [first, last],
}: {
  ends: readonly [string, string];
}) {
  return (
    <>
      <Highlight text={labelKey(first)} needle="" words={ALL} /> …{" "}
      <Highlight text={labelKey(last)} needle="" words={ALL} />
    </>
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
          className={TAG}
          data-emphasis={tag.emphasis || undefined}
        >
          <Highlight text={tag.text} needle="" words={ALL} />
        </span>
      ))}
      {summary.name && (
        <span className={NAME}>
          <Highlight text={summary.name} needle="" words={ALL} />
        </span>
      )}
      {summary.args?.map((token, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: tokens are positional
        <span key={`a${i}`} className={ARG[token.kind]}>
          {token.kind === "punct" ? token.text : <Token text={token.text} />}
        </span>
      ))}
      {summary.text && (
        <span className={SNIPPET}>
          "<Highlight text={summary.text} needle="" words={ALL} />"
        </span>
      )}
    </>
  );
}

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
  needle: string;
  labels: JsonViewLabels;
}

/**
 * What a row shows, inside the element that names it. Apart from the row so that a row only
 * moved, below a container that opened or closed, or only selected, is placed or marked again
 * without being drawn again.
 */
const RowContent = memo(function RowContent({
  row,
  needle,
  labels,
}: RowContentProps) {
  if (row.kind === "comment") {
    return (
      <>
        <span
          data-part="gutter"
          className={GUTTER}
          style={{ width: `calc(${indentOf(row.depth)} + 0.875rem)` }}
        />
        <span data-end className={COMMENT}>
          <Highlight
            text={row.text}
            needle={needle}
            words={afterMark(row.text)}
          />
        </span>
      </>
    );
  }

  if (row.kind === "bucket") {
    return (
      <>
        <Gutter depth={row.depth} expandable />
        <span className={VALUE_BOX}>
          {/* Structure, not data: an index's grey, no key colour, no search marks. */}
          <span data-part="value" data-end className={RANGE}>
            {row.keys === null ? row.label : <KeyRange ends={row.keys} />}
          </span>
        </span>
      </>
    );
  }

  const container = isContainer(row.kind);
  const hasKey = row.key !== null && row.index === null;
  return (
    <>
      <Gutter depth={row.depth} expandable={row.expandable} />
      {hasKey ? (
        <>
          <span data-part="key" className={KEY}>
            <span className={KEY_TEXT}>
              <Highlight text={row.key as string} needle={needle} words={ALL} />
            </span>
          </span>
          <span data-part="gutter" className={COLON}>
            :&nbsp;
          </span>
        </>
      ) : row.index !== null ? (
        <span data-part="gutter" className={INDEX}>
          <Highlight text={String(row.index)} needle={needle} />
          :&nbsp;
        </span>
      ) : null}
      <span className={VALUE_BOX}>
        <span
          data-part="value"
          data-end
          data-tail={(container && endsInInk(row)) || undefined}
          className={VALUE[row.kind]}
        >
          {row.mark !== null && (
            <span className={MARK}>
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
            <Highlight
              text={row.preview}
              needle={needle}
              words={
                row.kind === "string"
                  ? wordsOf(row.preview, row.truncated)
                  : undefined
              }
            />
          )}
          {row.truncated && (
            <Badge variant="outline" className={CUT}>
              {labels.chars(formatChars(row.size))}
            </Badge>
          )}
        </span>
        {row.trailing !== null && (
          <span data-part="value" data-end className={TRAILING}>
            <Highlight
              text={row.trailing}
              needle={needle}
              words={afterMark(row.trailing)}
            />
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
  selectionLeft,
  selectionRight,
  keySelected,
  focused,
  showMenu,
  menuOpen,
  onMenu,
  measureRef,
}: JsonRowViewProps) {
  const reach = inBlock || valueSelected;
  // The row's content, up to where the ⋯ follows, is as wide as it is, or as the selection.
  // Under wrap every row's content runs to the ⋯'s room already.
  const reachStyle = reach
    ? ({
        minWidth: wrap ? undefined : selectionRight,
        "--orz-json-sel-left": inBlock ? selectionLeft : undefined,
      } as CSSProperties)
    : undefined;
  const shown = <RowContent row={row} needle={needle} labels={labels} />;
  // The piece of the selection the row draws, and whether the piece goes on below.
  const drawn = {
    "data-selected": inBlock
      ? "block"
      : valueSelected
        ? "value"
        : keySelected
          ? "key"
          : undefined,
    "data-joins-next": joinsNext || undefined,
  };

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
        data-slot={slotOf("json-row")}
        data-row="comment"
        data-index={index}
        data-path={row.path}
        {...drawn}
        className={ROW}
        style={{ top: start }}
      >
        <span className={CONTENT} style={reachStyle}>
          {shown}
        </span>
        <span aria-hidden className={MENU_ROOM} />
      </div>
    );
  }

  const ownMenu = (name: string) =>
    reach ? (
      // The selection's own ⋯ stands in this room.
      <span aria-hidden className={MENU_ROOM} />
    ) : (
      <MenuButton
        label={labels.rowActions(name)}
        menuKey={row.path}
        open={menuOpen}
        shown={showMenu}
        onMenu={onMenu}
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
        data-slot={slotOf("json-row")}
        data-row="bucket"
        data-index={index}
        data-path={row.path}
        data-focused={focused || undefined}
        {...drawn}
        className={ROW}
        style={{ top: start }}
      >
        <span className={CONTENT} style={reachStyle}>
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
      data-slot={slotOf("json-row")}
      data-row="node"
      data-index={index}
      data-path={row.path}
      data-focused={focused || undefined}
      {...drawn}
      className={ROW}
      style={{ top: start }}
    >
      {description !== null && (
        <span id={`${id}-note`} hidden>
          {description}
        </span>
      )}
      <span id={`${id}-content`} className={CONTENT} style={reachStyle}>
        {shown}
      </span>
      {ownMenu(row.path)}
    </div>
  );
}

/** A row's indent, ending in its chevron's place: a node's or a bucket's. */
function Gutter({ depth, expandable }: { depth: number; expandable: boolean }) {
  return (
    <span
      data-part="gutter"
      className={GUTTER}
      style={{ width: `calc(${indentOf(depth)} + 0.875rem)` }}
    >
      <span data-chevron={expandable || undefined} className={CHEVRON}>
        {expandable && (
          <ChevronRightIcon aria-hidden className={CHEVRON_ICON} />
        )}
      </span>
    </span>
  );
}

export const JsonRowView = memo(JsonRowViewImpl, sameProps);
