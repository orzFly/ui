import * as React from "react";

import { cn } from "../lib/utils.ts";

type IconComponent = React.ComponentType<{
  className?: string;
  "aria-hidden"?: boolean;
}>;

/**
 * What stands in a list, a pane or a page that has nothing to show: an icon for the place, a
 * title that says what is missing, `children` saying why or what to do, and `action`, the next
 * step as a button. Place it with `className` (the padding around it, its share of the space).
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
  orientation?: "vertical" | "horizontal";
  tone?: "default" | "destructive";
}) {
  const horizontal = orientation === "horizontal";
  const destructive = tone === "destructive";
  let visual: React.ReactNode = null;
  if (React.isValidElement(icon)) visual = icon;
  else if (icon) {
    const Icon = icon;
    visual = (
      <Icon
        data-slot="empty-state-icon"
        aria-hidden
        className={cn(
          "shrink-0",
          destructive ? "text-destructive" : "text-muted-foreground",
          horizontal ? "size-5" : "size-8",
        )}
      />
    );
  }
  return (
    <div
      data-slot="empty-state"
      data-orientation={orientation}
      data-tone={tone}
      className={cn(
        horizontal
          ? "flex flex-wrap items-center gap-x-3 gap-y-2"
          : "grid justify-items-center gap-2 text-center",
        className,
      )}
      {...props}
    >
      {visual}
      <div
        data-slot="empty-state-body"
        className={
          horizontal ? "grid min-w-0 flex-1 basis-48 gap-0.5" : "contents"
        }
      >
        <p
          data-slot="empty-state-title"
          className={cn(
            "font-medium",
            horizontal && "text-ui",
            destructive && "text-destructive",
          )}
        >
          {title}
        </p>
        {children && (
          <p
            data-slot="empty-state-description"
            className={cn(
              "text-muted-foreground",
              horizontal ? "text-ui-sm" : "text-ui",
            )}
          >
            {children}
          </p>
        )}
      </div>
      {action && (
        <div
          data-slot="empty-state-action"
          className={cn("flex gap-2", !horizontal && "mt-2")}
        >
          {action}
        </div>
      )}
    </div>
  );
}

export { EmptyState };
