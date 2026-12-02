/**
 * Under raymond, the buttons on a window's caption as Windows 2000 draws
 * them: an icon button, or a link drawn as one, is a small raised box on the
 * face, 16 × 14px, its icon drawn heavy, sunk while held; on touch each keeps
 * beside it what its 16px leave of the touch spacing. A pane's titlebar, a
 * dialog's title bar and a frame's lid in an intent, all captions, draw theirs
 * from this one list.
 */
export const CAPTION_BUTTONS =
  "raymond:[&_:is(button,a)[data-size^=icon]]:h-3.5 raymond:[&_:is(button,a)[data-size^=icon]]:w-4 raymond:[&_:is(button,a)[data-size^=icon]]:min-w-0 raymond:touch:[&_:is(button,a)[data-size^=icon]]:[--hit-room:calc((var(--spacing-touch)-16px)/2)] raymond:[&_:is(button,a)[data-size^=icon]]:bg-(--3d-face) raymond:[&_:is(button,a)[data-size^=icon]]:text-foreground raymond:[&_:is(button,a)[data-size^=icon]]:shadow-raised raymond:[&_:is(button,a)[data-size^=icon]:active]:shadow-pressed raymond:[&_:is(button,a)[data-size^=icon]:hover]:bg-(--3d-face) raymond:[&_:is(button,a)[data-size^=icon]:hover]:shadow-raised raymond:[&_:is(button,a)[data-size^=icon]:focus-visible]:shadow-[inset_-1px_-1px_var(--3d-dark-shadow),inset_1px_1px_var(--3d-highlight),inset_-2px_-2px_var(--3d-shadow),inset_2px_2px_var(--3d-light)] raymond:[&_:is(button,a)[data-size^=icon]]:[--focus-offset:-3px] raymond:[&_:is(button,a)[data-size^=icon]_svg]:size-2.5 raymond:[&_:is(button,a)[data-size^=icon]_svg]:stroke-3";

/**
 * Under raymond, a caption's buttons with words, and links drawn as buttons
 * (a link with no button size is words, such as a file's name): raised boxes
 * as tall as the icon ones, the window text on the face, since the caption's
 * white over the light end of a window's gradient reads at about 2:1. One
 * held on sinks. A dialog's title bar and a frame's lid in an intent draw
 * theirs from this one list.
 */
export const CAPTION_WORD_BUTTONS =
  "raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:h-3.5 raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:min-h-0 raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:px-1 raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:bg-(--3d-face) raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:text-foreground raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:font-normal raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:shadow-raised raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:[--muted-foreground:var(--foreground)] raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon]):hover]:bg-(--3d-face) raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon]):hover]:shadow-raised raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon]):active]:shadow-pressed raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])[aria-pressed=true]]:shadow-pressed raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon]):focus-visible]:shadow-[inset_-1px_-1px_var(--3d-dark-shadow),inset_1px_1px_var(--3d-highlight),inset_-2px_-2px_var(--3d-shadow),inset_2px_2px_var(--3d-light)] raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:[--focus-offset:-3px] raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])_svg]:size-3";
