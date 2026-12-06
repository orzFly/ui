import { SearchIcon, XIcon } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/utils.ts";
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
 * goes to the field.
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
      data-slot="search-input"
      // Input's well, with the magnifier and the button inside it. Under
      // raymond the field is sunken on the window colour, as Input's; its
      // focus rectangle goes round the text alone.
      className={cn(
        "flex h-control w-full min-w-0 items-center rounded-control border border-input bg-field ps-2.5 pe-0.5 text-base shadow-sunken transition-colors has-[input:focus-visible]:focus-ring has-aria-invalid:border-destructive has-aria-invalid:ring-1 has-aria-invalid:ring-destructive has-[input:disabled]:cursor-not-allowed has-[input:disabled]:bg-input/10 has-[input:disabled]:opacity-50 md:text-ui dark:has-[input:disabled]:bg-input/40 touch:h-field-touch touch:text-base",
        "raymond:items-stretch raymond:border-transparent raymond:bg-(--window) raymond:bg-clip-padding raymond:shadow-sunken raymond:ps-1.5 raymond:has-[input:focus-visible]:outline-none raymond:has-aria-invalid:ring-0 raymond:has-[input:disabled]:bg-(--3d-face) raymond:has-[input:disabled]:opacity-100",
        className,
      )}
    >
      {/* On the well, whose lit middle sits below the box's. */}
      <SearchIcon
        aria-hidden
        className="pointer-events-none size-4 shrink-0 translate-y-(--sunken-centre) text-muted-foreground raymond:my-auto"
      />
      <input
        ref={field}
        type="search"
        data-slot="search-input-field"
        disabled={disabled}
        value={text}
        onChange={(event) => set(event.target.value)}
        // The browser draws its own clear button beside this one, in its own
        // colours and only while the field is focused; `display: none` is the
        // recipe every engine honours (UI-483).
        // Under raymond the focus rectangle goes round the text alone, so the
        // gap to the magnifier is the field's margin rather than its padding.
        className="h-full min-w-0 flex-1 bg-transparent py-1 ps-2 pe-1 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:hidden raymond:my-0.75 raymond:ms-1.5 raymond:me-0.5 raymond:h-auto raymond:px-0.5 raymond:py-0 raymond:focus-visible:focus-ring raymond:focus-visible:[--focus-offset:0px] raymond:disabled:text-(--3d-shadow)"
        {...props}
      />
      {text !== "" && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          data-slot="search-input-clear"
          aria-label="Clear"
          disabled={disabled}
          // The button fills the well's inside, so only its icon moves down to
          // the well's lit middle.
          className={cn(
            BUTTON_IN_FIELD,
            "[&_svg]:translate-y-(--sunken-centre) raymond:my-auto",
          )}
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
