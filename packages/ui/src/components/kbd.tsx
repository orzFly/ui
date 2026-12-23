import "#base/kbd.css";
import "#look/kbd.css";
import { clsx } from "clsx";
import type * as React from "react";

import { partClass, slotOf } from "../names/index.ts";

/**
 * A key to press, as a keycap: the `/` hint in a search box, a row of a shortcuts list. Write
 * the key as it is printed on the keyboard (`Esc`, `⇧`, `E`).
 */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot={slotOf("kbd")}
      className={clsx(partClass("kbd"), className)}
      {...props}
    />
  );
}

export { Kbd };
