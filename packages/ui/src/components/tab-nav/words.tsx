import * as React from "react";

/** The text written straight into a node, leaving out its elements: an icon, a count. */
export function ownText(node: React.ReactNode): string {
  return React.Children.toArray(node)
    .filter((each) => typeof each === "string" || typeof each === "number")
    .join("")
    .trim();
}

/**
 * A node's own words, each run of them in a box of its own (`slot`), cut
 * short with an ellipsis under `cut`; its elements (an icon, a count) as
 * they are. A run of white space alone stays bare, as a flex box drops it.
 */
export function ownWords(
  node: React.ReactNode,
  cut: boolean,
  slot: string,
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let run = "";
  const flush = () => {
    if (run.trim() === "") out.push(run);
    else {
      out.push(
        <span
          key={`words-${out.length}`}
          data-slot={slot}
          className={cut ? "min-w-0 truncate" : undefined}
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
