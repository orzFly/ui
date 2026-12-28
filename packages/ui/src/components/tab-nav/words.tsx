import * as React from "react";
import { slotOf } from "../../names/index.ts";

/** The text written straight into a node, leaving out its elements: an icon, a count. */
export function ownText(node: React.ReactNode): string {
  return React.Children.toArray(node)
    .filter((each) => typeof each === "string" || typeof each === "number")
    .join("")
    .trim();
}

/**
 * A node's own words, each run of them in a box of its own (`slot`, `className`), marked
 * `data-cut` while cut short; its elements (an icon, a count) as they are. A run of white space
 * alone stays bare, as a flex box drops it. Each reads by itself (`dir="auto"`), whichever way
 * the row does.
 *
 * The box is a part of the caller's family (a TabNav link's, a tab's, a breadcrumb level's), so
 * the caller hands its part's class in and its own look draws the cut: this file is shared by
 * three looks and imports none of them.
 */
export function ownWords(
  node: React.ReactNode,
  cut: boolean,
  slot: string,
  className: string,
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let run = "";
  const flush = () => {
    if (run.trim() === "") out.push(run);
    else {
      out.push(
        <span
          key={`words-${out.length}`}
          dir="auto"
          data-slot={slotOf(slot)}
          data-cut={cut ? "" : undefined}
          className={className}
        >
          {run}
        </span>,
      );
    }
    run = "";
  };
  for (const each of React.Children.toArray(node)) {
    if (typeof each === "string" || typeof each === "number") run += each;
    else {
      if (run) flush();
      out.push(each);
    }
  }
  if (run) flush();
  return out;
}
