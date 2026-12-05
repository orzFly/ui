import * as React from "react";

import { cn } from "../lib/utils.ts";
import { InfoPopover } from "./info-popover.tsx";
import { Label } from "./label.tsx";

/** What a `Field` hands its control: its id, and what names, describes and marks it. */
interface FieldControlProps {
  id: string;
  "aria-labelledby": string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  disabled?: true;
}

/** The props of a control a `Field` reads before it wires it. */
interface ControlOwnProps {
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
  disabled?: boolean;
}

const shown = (node: React.ReactNode) =>
  node !== undefined && node !== null && node !== false && node !== "";

/**
 * "About format on save" for a label "Format on save": the first word in lower case, unless it
 * is spelled with capitals of its own, a name or an abbreviation ("About GitHub token").
 */
function aboutOf(label: React.ReactNode) {
  if (typeof label !== "string") return undefined;
  const lower = /^[A-Z][a-z]*(?![A-Za-z])/.test(label)
    ? label.charAt(0).toLowerCase() + label.slice(1)
    : label;
  return `About ${lower}`;
}

/**
 * A label, its control and the lines under it, wired together: the control takes the field's `id`
 * (its own, or one made up), the label names it through `htmlFor` and `aria-labelledby`, so a
 * group such as a `RadioGroup` is named too, and `aria-describedby` reads the `error`, then the
 * `description`, then any it already had, with it. An `error` also sets `aria-invalid`.
 *
 * `children` is the one control, which takes these props; a `Select` hands them to its trigger.
 * Where the control sits among other things (a slider beside its number, a unit after it), pass a
 * function, which gets them to spread on the control: `{(control) => …}`. A control's own
 * `aria-label` or `aria-labelledby` keeps its name. `info` goes behind an `InfoPopover` after the
 * label, named "About <label>" (`infoLabel` when the label is not a string).
 *
 * `disabled` greys the label and disables the control; a control disabled on its own greys the
 * label too. `purpose` is what the field is for: `form`, a value in a form, takes its label above
 * it; `setting`, a setting that applies as it changes, puts the label on the leading edge and the
 * control on the trailing one, as a phone's settings do.
 */
function Field({
  label,
  info,
  infoLabel,
  description,
  error,
  id,
  disabled,
  purpose = "form",
  className,
  children,
}: {
  label: React.ReactNode;
  info?: React.ReactNode;
  infoLabel?: string;
  description?: React.ReactNode;
  error?: React.ReactNode;
  id?: string;
  disabled?: boolean;
  purpose?: "form" | "setting";
  className?: string;
  children:
    | React.ReactElement
    | ((control: FieldControlProps) => React.ReactNode);
}) {
  const own = React.useId();
  const element = React.isValidElement<ControlOwnProps>(children)
    ? children
    : undefined;
  const mine = element?.props;
  const controlId = id ?? mine?.id ?? own;
  const labelId = `${controlId}-label`;
  const descriptionId = shown(description)
    ? `${controlId}-description`
    : undefined;
  const errorId = shown(error) ? `${controlId}-error` : undefined;
  const off = disabled === true || mine?.disabled === true;
  const describedBy =
    [errorId, descriptionId, mine?.["aria-describedby"]]
      .filter(Boolean)
      .join(" ") || undefined;
  const control: FieldControlProps = {
    id: controlId,
    "aria-labelledby": labelId,
    ...(describedBy && { "aria-describedby": describedBy }),
    ...(errorId && { "aria-invalid": true as const }),
    ...(disabled && { disabled: true as const }),
  };
  let rendered: React.ReactNode;
  if (element) {
    const { "aria-labelledby": labelledBy, ...wired } = control;
    rendered = React.cloneElement(element, {
      ...wired,
      // A name the control was given on purpose outranks the label's.
      ...(!mine?.["aria-label"] &&
        !mine?.["aria-labelledby"] && { "aria-labelledby": labelledBy }),
    });
  } else if (typeof children === "function") {
    rendered = children(control);
  }
  const head = (
    <div
      className="group flex min-w-0 items-center gap-1"
      data-disabled={off || undefined}
    >
      <Label id={labelId} htmlFor={controlId}>
        {label}
      </Label>
      {shown(info) && (
        <InfoPopover label={infoLabel ?? aboutOf(label)}>{info}</InfoPopover>
      )}
    </div>
  );
  // Read the other way round: the error first, as it is what to act on.
  const notes = (
    <>
      {descriptionId && (
        <FieldDescription id={descriptionId}>{description}</FieldDescription>
      )}
      {errorId && <FieldError id={errorId}>{error}</FieldError>}
    </>
  );
  if (purpose === "setting") {
    return (
      <div
        data-slot="field"
        data-purpose="setting"
        className={cn(
          "flex items-center justify-between gap-4 touch:min-h-touch",
          className,
        )}
      >
        {errorId || descriptionId ? (
          <div className="grid min-w-0 gap-1">
            {head}
            {notes}
          </div>
        ) : (
          head
        )}
        {rendered}
      </div>
    );
  }
  return (
    <div
      data-slot="field"
      data-purpose="form"
      // Under raymond the label sits close over its box, as a dialog's do.
      className={cn("grid gap-2 raymond:gap-1", className)}
    >
      {head}
      {rendered}
      {notes}
    </div>
  );
}

/**
 * The line under a field that gives a limit on what goes in it: a format, a length. A `Field`
 * draws it from its `description`; by hand, give it an `id` and point the control's
 * `aria-describedby` at it.
 */
function FieldDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-description"
      // Under raymond in the window text, as a dialog's own lines are.
      className={cn(
        "text-ui text-muted-foreground raymond:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/**
 * What is wrong with a field and how to put it right, under it. A `Field` draws it from its
 * `error`; by hand, give it an `id`, point the control's `aria-describedby` at it, and set
 * `aria-invalid` on the control.
 */
function FieldError({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-error"
      className={cn("text-ui text-destructive", className)}
      {...props}
    />
  );
}

export { Field, type FieldControlProps, FieldDescription, FieldError };
