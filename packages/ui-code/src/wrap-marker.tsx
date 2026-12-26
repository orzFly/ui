import "#base/code-block.css";
import "#look/code-block.css";
import { slotOf } from "@orz/ui/names";
import { partClass } from "./names.ts";
import { WRAP_MARKER_STYLE } from "./wrap-indent.ts";

const MARKER = partClass("code-block-wrap-marker");

/** The ↳ of a wrapped line of what stands in for pierre's, on a line `wrapLineStyle` hangs. */
export function WrapMarker() {
  return (
    <span
      data-slot={slotOf("code-block-wrap-marker")}
      aria-hidden
      className={MARKER}
      style={WRAP_MARKER_STYLE}
    />
  );
}
