/**
 * How a row (a menu's item, a select's, a FilterMenu's, a NavList's link, a
 * tree's item) sizes the icons it holds: one that sets no size of its own is
 * drawn at 16px. The size sits in `:where()`, so the rule weighs only the
 * row's class: a part placed in the row that sizes its own icons, a Badge,
 * outranks it. A Button's icons are left out by name: its CSS sits in a
 * cascade layer under the row's utilities, which would win whatever they
 * weigh.
 */
export const ROW_ICONS =
  "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_:where(svg:not([class*='size-']):not(.orz-button_*))]:size-4";
