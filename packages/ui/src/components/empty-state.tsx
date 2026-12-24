import "#base/empty-state.css";
import "#look/empty-state.css";
import { clsx } from "clsx";
import * as React from "react";

import type { PartState } from "../contract.ts";
import { partClass, slotOf } from "../names/index.ts";

type EmptyStatePart = PartState<"empty-state">;
export type EmptyStateTone = EmptyStatePart["tone"];
export type EmptyStateOrientation = EmptyStatePart["orientation"];

type IconComponent = React.ComponentType<{
  className?: string;
  "aria-hidden"?: boolean;
}>;

/**
 * What stands in a list, a pane or a page that has nothing to show: an icon for the place, a
 * title that says what is missing, `children` saying why or what to do, and `action`, the next
 * step as a button. It is a groove with nothing in it, with room of its own round the words: place it
 * with `className` (the margin between it and the edges of what holds it, its share of the space).
 *
 * `icon` takes an icon component, drawn at the state's own size and colour, or an element, drawn
 * as it is. `orientation="horizontal"` sets the icon beside the text and the action at the end of
 * the row, for a state that sits among other content rather than filling its space.
 * `tone="destructive"` draws the icon and the title in the destructive colour, for a place that
 * has nothing to show because something failed.
 */
function EmptyState({
  icon,
  title,
  action,
  orientation = "vertical",
  tone = "default",
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "title"> & {
  icon?: IconComponent | React.ReactElement;
  title: React.ReactNode;
  action?: React.ReactNode;
  orientation?: EmptyStateOrientation;
  tone?: EmptyStateTone;
}) {
  let visual: React.ReactNode = null;
  if (React.isValidElement(icon)) visual = icon;
  else if (icon) {
    const Icon = icon;
    visual = (
      <Icon
        data-slot={slotOf("empty-state-icon")}
        aria-hidden
        className={partClass("empty-state-icon")}
      />
    );
  }
  return (
    <div
      data-slot={slotOf("empty-state")}
      className={clsx(
        partClass("empty-state", { tone, orientation }),
        className,
      )}
      {...props}
    >
      {visual}
      <div
        data-slot={slotOf("empty-state-body")}
        className={partClass("empty-state-body")}
      >
        <p
          data-slot={slotOf("empty-state-title")}
          className={partClass("empty-state-title")}
        >
          {title}
        </p>
        {children && (
          <p
            data-slot={slotOf("empty-state-description")}
            className={partClass("empty-state-description")}
          >
            {children}
          </p>
        )}
      </div>
      {action && (
        <div
          data-slot={slotOf("empty-state-action")}
          className={partClass("empty-state-action")}
        >
          {action}
        </div>
      )}
    </div>
  );
}

export { EmptyState };
