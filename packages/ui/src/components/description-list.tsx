import type * as React from "react";

import { cn } from "../lib/utils.ts";

/**
 * Terms and what each stands for, a `<dl>` of `DescriptionItem`s. `purpose` is what the list is
 * for: `facts`, the default, a term in a narrow column and its value beside it in the rest (who
 * shipped a release, when it started); `keys`, what a key does in the wide column and its keys at
 * the far end; `figures`, numbers read at a glance (open, closed this week), each value large
 * under its term, the items side by side. A value runs onto more lines in its own column. What a
 * key does takes the list's colour: a muted list is keys turned off.
 */
function DescriptionList({
  purpose = "facts",
  className,
  ...props
}: React.ComponentProps<"dl"> & { purpose?: "facts" | "keys" | "figures" }) {
  return (
    <dl
      data-slot="description-list"
      data-purpose={purpose}
      className={cn(
        // Centred, not on a baseline: a value led by an avatar or a control
        // has none it shares with its words (a clipped avatar's is its
        // bottom edge, a field's text is larger on touch). Under raymond the
        // rows close up, as a properties dialog's do.
        "group/dl text-ui",
        purpose === "figures"
          ? "flex flex-wrap gap-x-8 gap-y-3"
          : "grid items-center gap-x-4 gap-y-1.5 raymond:gap-y-1",
        purpose === "keys" && "grid-cols-[minmax(0,1fr)_auto] gap-x-6",
        purpose === "facts" && "grid-cols-[auto_minmax(0,1fr)]",
        className,
      )}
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
      data-slot="description-item"
      // A figure stacks its term over its value; the other purposes lay the
      // pair out in the list's own columns.
      className="contents group-data-[purpose=figures]/dl:grid"
    >
      <dt
        className={cn(
          // A fact's term, and a figure's, is quiet beside its value; under
          // raymond it is in the window text, as a dialog's own words are.
          // What a key does is the line itself, in the list's own colour,
          // which a list of keys turned off mutes.
          "group-data-[purpose=facts]/dl:text-muted-foreground raymond:group-data-[purpose=facts]/dl:text-foreground",
          "group-data-[purpose=figures]/dl:text-muted-foreground raymond:group-data-[purpose=figures]/dl:text-foreground",
        )}
      >
        {htmlFor ? <label htmlFor={htmlFor}>{term}</label> : term}
      </dt>
      <dd className="min-w-0 group-data-[purpose=keys]/dl:justify-self-end group-data-[purpose=figures]/dl:text-heading-3 group-data-[purpose=figures]/dl:font-bold group-data-[purpose=figures]/dl:tabular-nums">
        {children}
      </dd>
    </div>
  );
}

export { DescriptionItem, DescriptionList };
