import "#base/password-input.css";
import "#look/password-input.css";
import { clsx } from "clsx";
import { EyeIcon } from "lucide-react";
import * as React from "react";

import { cls, partClass, slotOf } from "../names/index.ts";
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
      data-slot={slotOf("password-input")}
      className={clsx(partClass("password-input"), className)}
    >
      <input
        ref={field}
        id={fieldId}
        type={shown ? "text" : "password"}
        data-slot={slotOf("password-input-field")}
        disabled={disabled}
        // Of a password field a browser asks none of it; shown, it is text.
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={partClass("password-input-field")}
        {...props}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        data-slot={slotOf("password-input-toggle")}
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
        className={clsx(BUTTON_IN_FIELD, cls("orz-password-input-toggle"))}
      >
        <EyeIcon />
      </Button>
    </div>
  );
}

export { PasswordInput };
