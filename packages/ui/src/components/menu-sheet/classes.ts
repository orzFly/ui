/**
 * A menu, a `FilterMenu` or a select opened on a phone: the whole width, on
 * the bottom edge (styles.css places Radix's wrapper there, above an
 * on-screen keyboard), as a bottom `Sheet` is drawn. Written after a
 * caller's class, so its width, height, edge and motion win over what the
 * caller sized the floating surface with. A strip of the page above it stays
 * to tap away. The safe-area insets are transparent borders, as the sheet's
 * are. It slides in as the sheet does and leaves faster; handed over from
 * another sheet it neither enters nor leaves, so the swap reads as one
 * surface changing what it holds.
 */
export const MENU_SHEET =
  "z-50 flex h-auto max-h-[min(85dvh,calc(var(--menu-sheet-room,100dvh)-3rem))] w-full max-w-none min-w-0 flex-col overflow-hidden rounded-none border-t border-x-transparent border-b-transparent border-r-[length:env(safe-area-inset-right)] border-b-[length:env(safe-area-inset-bottom)] border-l-[length:env(safe-area-inset-left)] bg-popover p-0 text-popover-foreground shadow-overlay ring-0 outline-none duration-(--duration-sheet) transition-none data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-bottom-sheet data-closed:animate-out data-closed:fade-out-0 data-closed:slide-out-to-bottom-sheet data-closed:duration-[calc(var(--duration-sheet)*0.75)] data-handoff:animate-none! raymond:border-t-0 raymond:shadow-menu";

/**
 * The part of a sheet that scrolls: its rows. Under raymond it stands inside
 * the frame's bevel, which a separator's full width would otherwise cover.
 */
export const MENU_SHEET_LIST =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 outline-none raymond:mx-0.5 raymond:mb-0.5";
