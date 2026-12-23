import "#base/info-popover.css";
import "#look/info-popover.css";
import { clsx } from "clsx";
import { InfoIcon } from "lucide-react";
import type * as React from "react";
import { cls, slotOf } from "../names/index.ts";
import { Button } from "./button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx";

/**
 * An (i) button that opens a line or two of explanation in a popover. Put it right after the label
 * or title it explains; `children` is the explanation, which may hold a link.
 *
 * `label` names the button for a screen reader, "More information" when left out; name what it
 * explains ("About format on save") when a view holds several. `side` and `align` place the
 * popover; `className` goes on the popover.
 */
function InfoPopover({
  label = "More information",
  side = "top",
  align = "start",
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Popover>, "children"> & {
  label?: string;
  side?: React.ComponentProps<typeof PopoverContent>["side"];
  align?: React.ComponentProps<typeof PopoverContent>["align"];
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Popover {...props}>
      <PopoverTrigger asChild>
        <Button
          data-slot={slotOf("info-popover-trigger")}
          variant="ghost"
          size="icon-xs"
          aria-label={label}
          className={cls("orz-info-popover-trigger")}
        >
          <InfoIcon aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        data-slot={slotOf("info-popover-content")}
        side={side}
        align={align}
        className={clsx(cls("orz-info-popover-content"), className)}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

export { InfoPopover };
