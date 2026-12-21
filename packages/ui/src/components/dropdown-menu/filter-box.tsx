import "#base/dropdown-menu.css";
import "#look/dropdown-menu.css";
import { clsx } from "clsx";
import { SearchIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { POINTER_FINE } from "../../hooks/use-media-query.ts";
import { partClass } from "../../names/index.ts";

// An inline FilterMenu sits in containers not in the contract yet that size each svg in them
// whose class names no size, with a utility a look's rule loses to: the magnifier keeps its size
// class, which leaves it out, until they join.
const HELD_ICON_SIZE = "size-4";

/** The search row both filter surfaces draw: FilterMenu's and a filtering submenu's. */
export function FilterBox({
  expanded,
  className,
  ...props
}: ComponentProps<"input"> & { expanded: boolean }) {
  return (
    <div
      data-slot="dropdown-menu-filter-box"
      className={partClass("dropdown-menu-filter-box")}
    >
      <SearchIcon
        data-slot="dropdown-menu-filter-icon"
        aria-hidden
        className={clsx(partClass("dropdown-menu-filter-icon"), HELD_ICON_SIZE)}
      />
      <input
        data-slot="dropdown-menu-filter-input"
        type="text"
        role="combobox"
        aria-expanded={expanded}
        aria-autocomplete="list"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className={clsx(partClass("dropdown-menu-filter-input"), className)}
        {...props}
      />
    </div>
  );
}

/**
 * A `[data-pointer]` ancestor first, as `touch:` reads it, so a preview that
 * forces touch sizing opens the menu as a phone does; then the primary pointer.
 */
export function finePointer(el: Element | null): boolean {
  const forced = el?.closest("[data-pointer]")?.getAttribute("data-pointer");
  if (forced === "coarse" || forced === "fine") return forced === "fine";
  return typeof matchMedia !== "function" || matchMedia(POINTER_FINE).matches;
}

/** An Enter or Escape that belongs to the IME: `isComposing`, or Safari's keyCode 229. */
export const isComposing = (event: globalThis.KeyboardEvent) =>
  event.isComposing || event.keyCode === 229;
