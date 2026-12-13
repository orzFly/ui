import { Label as LabelPrimitive } from "radix-ui";
import type * as React from "react";

import { cn } from "../lib/utils.ts";

function Label({
  className,
  ...props
}: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      // Under raymond a disabled control's label is embossed grey, not faded.
      // The group's and the peer's states are read as `[:where(.group)…_&]:`
      // and `[:where(.peer):disabled~&]:`, never `group-…:` and `peer-…:`:
      // Tailwind writes those `.label:is(… *)`, from which Chromium cannot
      // tell which elements a state styles.
      className={cn(
        "flex items-center gap-2 text-ui leading-none font-medium select-none [:where(.group)[data-disabled=true]_&]:pointer-events-none [:where(.group)[data-disabled=true]_&]:opacity-50 [:where(.peer):disabled~&]:cursor-not-allowed [:where(.peer):disabled~&]:opacity-50 raymond:[:where(.group)[data-disabled=true]_&]:opacity-100 raymond:[:where(.group)[data-disabled=true]_&]:text-(--3d-shadow) raymond:[:where(.group)[data-disabled=true]_&]:[text-shadow:1px_1px_var(--3d-highlight)] raymond:[:where(.peer):disabled~&]:opacity-100 raymond:[:where(.peer):disabled~&]:text-(--3d-shadow) raymond:[:where(.peer):disabled~&]:[text-shadow:1px_1px_var(--3d-highlight)]",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
