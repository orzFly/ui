import "#base/description-list.css";
import "#look/description-list.css";
import { clsx } from "clsx";
import type * as React from "react";

import type { PartState } from "../contract.ts";
import { partClass, slotOf } from "../names/index.ts";

export type DescriptionListVariant = PartState<"description-list">["variant"];

/**
 * Terms and what each stands for, a `<dl>` of `DescriptionItem`s. `variant` is what the list is
 * for: `facts`, the default, a term in a narrow column and its value beside it in the rest (who
 * shipped a release, when it started); `keys`, what a key does in the wide column and its keys at
 * the far end; `figures`, numbers read at a glance (open, closed this week), each value large
 * under its term, the items side by side. A value runs onto more lines in its own column. What a
 * key does takes the list's colour: a muted list is keys turned off.
 */
function DescriptionList({
  variant = "facts",
  className,
  ...props
}: React.ComponentProps<"dl"> & { variant?: DescriptionListVariant }) {
  return (
    <dl
      data-slot={slotOf("description-list")}
      className={clsx(partClass("description-list", { variant }), className)}
      {...props}
    />
  );
}

/**
 * One term and its value. Where the value is a control, give its `id` as `htmlFor`: the term is
 * then its label, and a click on it reaches the control.
 */
function DescriptionItem({
  term,
  htmlFor,
  children,
}: {
  term: React.ReactNode;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-slot={slotOf("description-item")}
      className={partClass("description-item")}
    >
      <dt
        data-slot={slotOf("description-list-term")}
        className={partClass("description-list-term")}
      >
        {htmlFor ? <label htmlFor={htmlFor}>{term}</label> : term}
      </dt>
      <dd
        data-slot={slotOf("description-list-value")}
        className={partClass("description-list-value")}
      >
        {children}
      </dd>
    </div>
  );
}

export { DescriptionItem, DescriptionList };
