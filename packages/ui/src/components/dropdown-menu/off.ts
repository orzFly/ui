import { createContext } from "react";

/**
 * Disables every item inside it, whatever the item was given: the items a
 * part hands a menu to show for it while the part itself is disabled, such
 * as a disabled SegmentedControl's SegmentedControlMenu in a toolbar's ⋯.
 */
export const ItemsOffContext = createContext(false);
