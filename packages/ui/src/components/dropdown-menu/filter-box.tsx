import "#base/dropdown-menu.css";
import "#look/dropdown-menu.css";
import { clsx } from "clsx";
import { SearchIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { partClass, slotOf } from "../../names/index.ts";

/** The search row both filter surfaces draw: FilterMenu's and a filtering submenu's. */
export function FilterBox({
  expanded,
  className,
  ...props
}: ComponentProps<"input"> & { expanded: boolean }) {
  return (
    <div
      data-slot={slotOf("dropdown-menu-filter-box")}
      className={partClass("dropdown-menu-filter-box")}
    >
      <SearchIcon
        data-slot={slotOf("dropdown-menu-filter-icon")}
        aria-hidden
        className={partClass("dropdown-menu-filter-icon")}
      />
      <input
        data-slot={slotOf("dropdown-menu-filter-input")}
        type="text"
        role="combobox"
        aria-expanded={expanded}
        aria-autocomplete="list"
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={clsx(partClass("dropdown-menu-filter-input"), className)}
        {...props}
      />
    </div>
  );
}

/** An Enter or Escape that belongs to the IME: `isComposing`, or Safari's keyCode 229. */
export const isComposing = (event: globalThis.KeyboardEvent) =>
  event.isComposing || event.keyCode === 229;
