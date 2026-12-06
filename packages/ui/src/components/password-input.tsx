import { EyeIcon } from "lucide-react";
import * as React from "react";

import { cn } from "../lib/utils.ts";
import { BUTTON_IN_FIELD, Button } from "./button.tsx";

/**
 * A password field with a button on its trailing edge that shows what was typed while it is
 * pressed. `className` places the whole box; every other prop goes to the field, `autoComplete`
 * (`current-password` or `new-password`) included.
 */
function PasswordInput({
  className,
  id,
  disabled,
  ref,
  ...props
}: Omit<React.ComponentProps<"input">, "type">) {
  const own = React.useId();
  const fieldId = id ?? own;
  const [shown, setShown] = React.useState(false);
  const field = React.useRef<HTMLInputElement>(null);
  React.useImperativeHandle(ref, () => field.current as HTMLInputElement);
  // The selection to put back once the field has changed its type, which
  // can move the caret to the end.
  const selection = React.useRef<
    [number, number, "forward" | "backward" | "none"] | null
  >(null);

  React.useLayoutEffect(() => {
    const kept = selection.current;
    selection.current = null;
    if (kept && field.current === document.activeElement) {
      field.current?.setSelectionRange(...kept);
    }
  });

  // A browser's password manager knows a password by its field's type when
  // the form goes, so a shown one is hidden before React renders again.
  React.useEffect(() => {
    const form = field.current?.form;
    if (!form) return;
    const hide = () => {
      if (field.current) field.current.type = "password";
      setShown(false);
    };
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, []);

  return (
    <div
      data-slot="password-input"
      // Input's well, with the button inside it on the trailing edge. Under
      // raymond the field is sunken on the window colour, as Input's, and
      // the button a raised one inside its bevel, as Select's arrow is;
      // its focus rectangle goes round the text alone.
      className={cn(
        "flex h-control w-full min-w-0 items-center rounded-control border border-input bg-field pe-0.5 text-base shadow-sunken transition-colors has-[input:focus-visible]:focus-ring has-aria-invalid:border-destructive has-aria-invalid:ring-1 has-aria-invalid:ring-destructive has-[input:disabled]:cursor-not-allowed has-[input:disabled]:bg-input/10 has-[input:disabled]:opacity-50 md:text-ui dark:has-[input:disabled]:bg-input/40 touch:h-field-touch touch:text-base",
        "raymond:items-stretch raymond:border-transparent raymond:bg-(--window) raymond:bg-clip-padding raymond:shadow-sunken raymond:has-[input:focus-visible]:outline-none raymond:has-aria-invalid:ring-0 raymond:has-[input:disabled]:bg-(--3d-face) raymond:has-[input:disabled]:opacity-100",
        className,
      )}
    >
      <input
        ref={field}
        id={fieldId}
        type={shown ? "text" : "password"}
        data-slot="password-input-field"
        disabled={disabled}
        className="h-full min-w-0 flex-1 bg-transparent py-1 ps-2.5 pe-1 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed raymond:mx-0.5 raymond:my-0.75 raymond:h-auto raymond:px-0.5 raymond:py-0 raymond:focus-visible:focus-ring raymond:focus-visible:[--focus-offset:0px] raymond:disabled:text-(--3d-shadow)"
        {...props}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        data-slot="password-input-toggle"
        aria-label="Show password"
        aria-pressed={shown}
        aria-controls={fieldId}
        disabled={disabled}
        // The field keeps the focus and its selection under a pointer; the
        // keyboard reaches the button after the field and stays on it.
        onPointerDown={(event) => {
          if (event.button === 0) event.preventDefault();
        }}
        onMouseDown={(event) => {
          if (event.button === 0) event.preventDefault();
        }}
        onClick={() => {
          const at = field.current;
          selection.current =
            at && at === document.activeElement && at.selectionStart !== null
              ? [
                  at.selectionStart,
                  at.selectionEnd ?? at.selectionStart,
                  at.selectionDirection ?? "none",
                ]
              : null;
          setShown((was) => !was);
        }}
        // The button fills the well's inside, so only its icon moves down to
        // the well's lit middle.
        className={cn(
          BUTTON_IN_FIELD,
          "[&_svg]:translate-y-(--sunken-centre) raymond:mx-0 raymond:my-0.5 raymond:h-auto raymond:w-4.5 raymond:bg-(--3d-face) raymond:text-foreground raymond:shadow-raised raymond:hover:bg-(--3d-face) raymond:hover:shadow-raised raymond:active:shadow-pressed raymond:aria-pressed:bg-(--3d-face) raymond:aria-pressed:shadow-sunken raymond:[&_svg]:size-3",
        )}
      >
        <EyeIcon />
      </Button>
    </div>
  );
}

export { PasswordInput };
