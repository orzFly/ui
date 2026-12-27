import "#base/dropdown-menu.css";
import "#look/dropdown-menu.css";
import { type RefObject, useEffect, useRef, useState } from "react";
import { partClass, slotOf } from "../../names/index.ts";

/**
 * How long the typing rests before what it left is spoken: longer than the
 * gap between two keys, so a burst of letters is read out once, for the
 * last, rather than queueing a stale count per letter.
 */
export const FILTER_STATUS_MS = 500;

export const resultCount = (count: number) =>
  count === 1 ? "1 result" : `${count} results`;

/**
 * What typing in a filter box left, spoken to a screen reader once the
 * typing rests: how many rows, or with none the empty state's own words,
 * or while rows are still on their way `loadingLabel`. It says nothing
 * until the box is typed in, so opening a menu reads only the box. Rows
 * that arrive late, from a filter that lags the query, are waited for in
 * the same way, and spoken once they are in. A `note`, the box's own words
 * about what it searched, is spoken after the count, or alone where there is
 * no count to give: over no rows, and while they are on their way.
 *
 * Two regions take turns: a region given the words it already holds has not
 * changed, and a screen reader would stay silent after a letter that leaves
 * the count as it was.
 */
export function FilterStatus({
  edits,
  count,
  empty,
  countLabel,
  loading = false,
  loadingLabel = "",
  note = "",
}: {
  /** Changes the user made in the box since it opened; none means silence. */
  edits: number;
  count: number;
  /**
   * The empty state as drawn; its text is spoken when no rows are left. Left
   * out, by a box that draws none, `countLabel` words the zero.
   */
  empty?: RefObject<HTMLElement | null>;
  countLabel: (count: number) => string;
  /** More rows are on their way; `loadingLabel` is spoken in place of the count. */
  loading?: boolean;
  loadingLabel?: string;
  /** Spoken after the count, or alone with no rows or while they load. */
  note?: string;
}) {
  const [said, setSaid] = useState({ text: "", turn: 0 });
  const label = useRef(countLabel);
  label.current = countLabel;
  const waiting = useRef(loadingLabel);
  waiting.current = loadingLabel;
  useEffect(() => {
    if (edits === 0) {
      setSaid((now) => (now.text === "" ? now : { text: "", turn: 0 }));
      return;
    }
    const timer = setTimeout(() => {
      const text = loading
        ? waiting.current || note
        : count === 0
          ? note ||
            (empty === undefined
              ? label.current(0)
              : (empty.current?.textContent?.trim() ?? ""))
          : [label.current(count), note].filter(Boolean).join(". ");
      setSaid((now) => ({ text, turn: 1 - now.turn }));
    }, FILTER_STATUS_MS);
    return () => clearTimeout(timer);
  }, [edits, count, empty, loading, note]);
  return (
    <>
      <span
        data-slot={slotOf("dropdown-menu-filter-status")}
        role="status"
        className={partClass("dropdown-menu-filter-status")}
      >
        {said.turn === 0 ? said.text : ""}
      </span>
      <span
        data-slot={slotOf("dropdown-menu-filter-status")}
        role="status"
        className={partClass("dropdown-menu-filter-status")}
      >
        {said.turn === 1 ? said.text : ""}
      </span>
    </>
  );
}
