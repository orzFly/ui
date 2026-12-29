import "#base/search-input.css";
import "#look/search-input.css";
import { clsx } from "clsx";
import { SearchIcon, XIcon } from "lucide-react";
import * as React from "react";

import { useFocusInPlace } from "../lib/focus-in-place.ts";
import { cls, partClass, slotOf } from "../names/index.ts";
import { BUTTON_IN_FIELD, Button } from "./button.tsx";

export interface SearchInputProps
  extends Omit<
    React.ComponentProps<"input">,
    "type" | "value" | "defaultValue" | "onChange"
  > {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

/**
 * A field to search or filter by: a magnifier on its leading edge, and on its trailing edge a
 * button that empties it, standing whenever there is text. `value` with `onValueChange` controls
 * it, `defaultValue` leaves it to itself; `className` places the whole box, and every other prop
 * goes to the field. The browser does not check its spelling: a query is names and halves of words.
 */
function SearchInput({
  className,
  value,
  defaultValue,
  onValueChange,
  disabled,
  ref,
  ...props
}: SearchInputProps) {
  useFocusInPlace();
  const [own, setOwn] = React.useState(defaultValue ?? "");
  const text = value ?? own;
  const field = React.useRef<HTMLInputElement>(null);
  React.useImperativeHandle(ref, () => field.current as HTMLInputElement);

  const set = (next: string) => {
    if (value === undefined) setOwn(next);
    onValueChange?.(next);
  };

  return (
    <div
      data-slot={slotOf("search-input")}
      className={clsx(partClass("search-input"), className)}
    >
      <SearchIcon
        aria-hidden
        data-slot={slotOf("search-input-icon")}
        className={partClass("search-input-icon")}
      />
      <input
        ref={field}
        type="search"
        data-slot={slotOf("search-input-field")}
        disabled={disabled}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={text}
        onChange={(event) => set(event.target.value)}
        // Its base hides the browser's own clear button, which would stand
        // beside this one (search-input.base.css).
        className={partClass("search-input-field")}
        {...props}
      />
      {text !== "" && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          data-slot={slotOf("search-input-clear")}
          aria-label="Clear"
          disabled={disabled}
          className={clsx(BUTTON_IN_FIELD, cls("orz-search-input-clear"))}
          onClick={() => {
            set("");
            field.current?.focus({ preventScroll: true });
          }}
        >
          <XIcon />
        </Button>
      )}
    </div>
  );
}

export { SearchInput };
