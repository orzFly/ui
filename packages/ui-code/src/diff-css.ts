/**
 * What a diff draws inside pierre's shadow root, where no stylesheet reaches. A reader who does not
 * tell red from green sees an added line and a deleted one on one ground, and pierre's bar beside a
 * deleted line, 1px on and 1px off, runs together into a paler whole one: so it is cut into dashes one
 * can see, two to a line, and an added line's stays whole. A screen reader is given neither ground nor
 * bar, so it is told which of the two it is at the head of each changed line, by an empty `::before`
 * left in the line: taken out of it (`position: absolute`), Chromium says nothing of it. An app that
 * asks for pierre's other indicators (`classic`, `none`) has them as pierre draws them.
 *
 * A contrast theme does not draw the ground a changed word is marked by, so it underlines the word;
 * nor the bar beside a changed line, a fill on an added one and a gradient on a deleted one, so there it
 * is whole on the one and dotted on the other. What pierre fades past reading is in the quiet ink: in a
 * file's header the name it had before and the icon of a file shown by itself, and, a step off it, "No
 * newline at end of file", which lies on a changed line. That line wraps where the code does: kept on
 * one row it made its column that wide, and two columns side by side ran out of a phone's box.
 *
 * `LazyMultiFileDiff` draws it by itself. For a pierre component an app imports and renders on its
 * own, it goes in the options' `unsafeCSS`.
 */
export const PIERRE_DIFF_CSS = `
:where([data-diff][data-indicators=bars]) [data-column-number][data-line-type=change-deletion]::before {
  background: linear-gradient(var(--diffs-deletion-base) 60%, transparent 0) 0 0 / 100% 0.5lh;
}
:where([data-diff][data-indicators=bars]) [data-line][data-line-type=change-addition]::before {
  content: "" / "Added: ";
}
:where([data-diff][data-indicators=bars]) [data-line][data-line-type=change-deletion]::before {
  content: "" / "Deleted: ";
}
@media (forced-colors: active) {
  [data-diff-span] { text-decoration: underline 2px; }
  [data-column-number][data-line-type=change-addition]::before { background: CanvasText; }
  [data-column-number][data-line-type=change-deletion]::before {
    background: none;
    border-left: 4px dotted CanvasText;
  }
}
[data-prev-name], [data-change-icon=file] {
  opacity: 1;
  color: var(--diffs-fg-number);
}
[data-no-newline] span {
  opacity: 1;
  color: color-mix(in oklab, var(--diffs-fg-number), var(--diffs-fg) 35%);
}
[data-overflow=wrap] [data-no-newline] {
  white-space: pre-wrap;
  word-break: break-word;
}
`;
