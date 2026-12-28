import "#base/radio-group.css";
import "#look/radio-group.css";
import { clsx } from "clsx";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import type * as React from "react";

import { useGivenDirection } from "../lib/standing-direction.ts";
import { partClass, slotOf } from "../names/index.ts";
import { PressedGroup } from "./tooltip/pressed-focus.tsx";

/**
 * Picks exactly one of a few options, all of them in view at once. The arrow
 * keys move between options.
 */
function RadioGroup({
  className,
  asChild,
  dir,
  onMouseDown,
  onFocus,
  children,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  const given = useGivenDirection(dir);
  return (
    <RadioGroupPrimitive.Root
      data-slot={slotOf("radio-group")}
      className={clsx(partClass("radio-group"), className)}
      {...props}
      dir={given}
      asChild
    >
      <PressedGroup
        asChild={asChild}
        dir={given}
        loop={props.loop}
        picks
        onAnyMouseDown={onMouseDown}
        onAnyFocus={onFocus}
      >
        {children}
      </PressedGroup>
    </RadioGroupPrimitive.Root>
  );
}

function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot={slotOf("radio-group-item")}
      // `peer`: a Label after it reads a disabled radio by it.
      className={clsx(partClass("radio-group-item"), "peer", className)}
      {...props}
    >
      <RadioGroupPrimitive.Indicator
        data-slot={slotOf("radio-group-indicator")}
        className={partClass("radio-group-indicator")}
      />
    </RadioGroupPrimitive.Item>
  );
}

export { RadioGroup, RadioGroupItem };
