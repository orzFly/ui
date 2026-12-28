import "#base/info-popover.css";
import "#look/info-popover.css";
import { clsx } from "clsx";
import { InfoIcon } from "lucide-react";
import * as React from "react";
import { cls, sel, slotOf } from "../names/index.ts";
import { Button } from "./button.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "./popover.tsx";
import { Roving } from "./toolbar/command.tsx";
import { ToolbarInternalContext } from "./toolbar/store.ts";

/**
 * An (i) button that opens a line or two of explanation in a popover. Put it right after the label
 * or title it explains; `children` is the explanation, which may hold a link.
 *
 * `label` names the button and its popover for a screen reader, "More information" when left out;
 * name what it explains ("About format on save") when a view holds several. `side` and `align`
 * place the popover; `className` goes on the popover. In a `Toolbar` the arrow keys reach it, as
 * they do the bar's commands.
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
  const toolbar = React.useContext(ToolbarInternalContext);
  // Asked of the document: the context reaches into a dialog or a popover that a part of the bar
  // opens as well, where Tab goes from control to control.
  const [inRow, setInRow] = React.useState(false);
  const place = React.useCallback((el: HTMLButtonElement | null) => {
    if (el) setInRow(el.closest(sel("orz-toolbar-row")) !== null);
  }, []);
  const trigger = (
    <PopoverTrigger asChild>
      <Button
        ref={toolbar ? place : undefined}
        data-slot={slotOf("info-popover-trigger")}
        variant="ghost"
        size="icon-xs"
        aria-label={label}
        className={cls("orz-info-popover-trigger")}
      >
        <InfoIcon aria-hidden />
      </Button>
    </PopoverTrigger>
  );
  return (
    <Popover {...props}>
      {toolbar && inRow ? <Roving>{trigger}</Roving> : trigger}
      <PopoverContent
        data-slot={slotOf("info-popover-content")}
        side={side}
        align={align}
        aria-label={label}
        className={clsx(cls("orz-info-popover-content"), className)}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

export { InfoPopover };
