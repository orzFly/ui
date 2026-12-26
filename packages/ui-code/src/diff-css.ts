/**
 * What a diff draws inside pierre's shadow root, where no stylesheet reaches. A contrast theme does
 * not draw the ground a changed word is marked by, so it underlines the word. And "No newline at end
 * of file" is a step off the quiet ink, as pierre fades it past reading.
 *
 * `LazyMultiFileDiff` draws it by itself. For a pierre component an app imports and renders on its
 * own, it goes in the options' `unsafeCSS`.
 */
export const PIERRE_DIFF_CSS = `
@media (forced-colors: active) {
  [data-diff-span] { text-decoration: underline 2px; }
}
[data-no-newline] span {
  opacity: 1;
  color: color-mix(in oklab, var(--diffs-fg-number), var(--diffs-fg) 35%);
}
`;
