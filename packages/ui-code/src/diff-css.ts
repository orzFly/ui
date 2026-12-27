/**
 * What a diff draws inside pierre's shadow root, where no stylesheet reaches. A contrast theme does
 * not draw the ground a changed word is marked by, so it underlines the word; nor the bar beside a
 * changed line, a fill on an added one and a gradient on a deleted one, so there it is whole on the
 * one and dotted on the other, as nothing else tells them apart. What pierre fades past
 * reading is in the quiet ink: in a file's header the name it had before and the icon of a file
 * shown by itself, and, a step off it, "No newline at end of file", which lies on a changed line.
 * That line wraps where the code does: kept on one row it made its column that wide, and two columns
 * side by side ran out of a phone's box.
 *
 * `LazyMultiFileDiff` draws it by itself. For a pierre component an app imports and renders on its
 * own, it goes in the options' `unsafeCSS`.
 */
export const PIERRE_DIFF_CSS = `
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
