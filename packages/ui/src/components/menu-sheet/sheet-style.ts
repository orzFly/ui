import type * as React from "react";

/** The tallest a sheet can be over an on-screen keyboard. */
export const SHEET_ROOM =
  "calc(var(--orz-menu-sheet-room, 100dvh) - var(--orz-menu-sheet-strip, 3rem))";

/**
 * The sizes a menu, a submenu, a select's list or a popover takes as a phone's sheet: the whole
 * width, as tall as what it holds, up to 85% of the screen and the room above an on-screen
 * keyboard (`--orz-menu-sheet-room`, room.ts), less a strip of the page to tap away
 * (`--orz-menu-sheet-strip`, next to none where there is little room). Inline, under
 * the caller's own `style`: the sheet is the same element the caller sizes as a floating surface
 * with a class (`w-44`), and an app's class beats every rule a look writes, so only an inline
 * style keeps a sheet the screen's width. A size the caller gives inline is meant for the sheet
 * too, and wins.
 */
export function sheetStyle(style?: React.CSSProperties): React.CSSProperties {
  return {
    width: "100%",
    maxWidth: "none",
    minWidth: 0,
    height: "auto",
    maxHeight: `min(85dvh, ${SHEET_ROOM})`,
    ...style,
  };
}
