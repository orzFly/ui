import "#base/patch-view.css";
import "#look/patch-view.css";
import { slotOf } from "@orz/ui/names";
import { partClass } from "./names.ts";

const COUNTS = partClass("patch-view-counts");
const ADDED = partClass("patch-view-added");
const DELETED = partClass("patch-view-deleted");

/**
 * Lines added and removed, `+24 −5`, in the theme's diff colours as `PatchView` counts them; a
 * count of none is left out. For a patch named somewhere its diffs are not drawn.
 */
export function PatchCounts({ plus, minus }: { plus: number; minus: number }) {
  return (
    <span data-slot={slotOf("patch-view-counts")} className={COUNTS}>
      {plus > 0 && (
        <span data-slot={slotOf("patch-view-added")} className={ADDED}>
          +{plus}
        </span>
      )}
      {plus > 0 && minus > 0 && " "}
      {minus > 0 && (
        <span data-slot={slotOf("patch-view-deleted")} className={DELETED}>
          −{minus}
        </span>
      )}
    </span>
  );
}
