/**
 * What a diff draws inside pierre's shadow root, where no stylesheet reaches: the line under each
 * changed word, which says which words changed where the diff's two colours cannot be told apart.
 * A contrast theme draws neither its ground nor a shadow, so it underlines the word. And "No
 * newline at end of file" is a step off the quiet ink, as pierre fades it past reading.
 *
 * `LazyMultiFileDiff` draws it by itself. For a pierre component an app imports and renders on its
 * own, it goes in the options' `unsafeCSS`.
 */
export const PIERRE_DIFF_CSS = `
[data-diff-span] {
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}
[data-line-type=change-addition] [data-diff-span] {
  box-shadow: inset 0 -2px var(--diffs-addition-base);
}
[data-line-type=change-deletion] [data-diff-span] {
  box-shadow: inset 0 -2px var(--diffs-deletion-base);
}
@media (forced-colors: active) {
  [data-diff-span] { text-decoration: underline 2px; }
}
[data-no-newline] span {
  opacity: 1;
  color: color-mix(in oklab, var(--diffs-fg-number), var(--diffs-fg) 35%);
}
`;
