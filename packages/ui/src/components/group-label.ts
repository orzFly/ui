/**
 * The heading over a group of a menu's, a select's or a list's rows:
 * secondary type at the weight a label takes. One string, so a heading reads
 * the same in each.
 */
export const GROUP_LABEL = "text-ui-sm font-medium text-muted-foreground";

/** The same inside a floating menu, set in as far as its rows' text. */
export const MENU_GROUP_LABEL = `px-1.5 py-1 ${GROUP_LABEL}`;

/**
 * Over a listbox's group, wherever the listbox is drawn: a `List` for
 * picking, a `QueryBox`'s panel. Raymond sets it bold in the text colour.
 */
export const LISTBOX_GROUP_LABEL = `${GROUP_LABEL} raymond:font-bold raymond:text-foreground`;
