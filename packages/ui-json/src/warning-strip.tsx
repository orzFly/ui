import "#base/json-view.css";
import "#look/json-view.css";
import { ToolbarButton } from "@orz/ui/components/toolbar";
import { slotOf } from "@orz/ui/names";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cls, partClass } from "./names.ts";

/** A line across the view that says what it could not show. */
export function WarningStrip({
  children,
  action,
  dismiss,
  onDismiss,
}: {
  children: ReactNode;
  /** A button that acts on what it says, such as Retry, before the dismiss button. */
  action?: ReactNode;
  /** The dismiss button's name; without `onDismiss` there is none. */
  dismiss?: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="status"
      data-slot={slotOf("json-warning")}
      data-plain={(!onDismiss && !action) || undefined}
      className={partClass("json-warning")}
    >
      <span
        data-slot={slotOf("json-view-warning-text")}
        className={partClass("json-view-warning-text")}
      >
        {children}
      </span>
      {action}
      {onDismiss && (
        <ToolbarButton
          size="icon-xs"
          aria-label={dismiss}
          title={dismiss}
          className={cls("orz-json-view-warning-dismiss")}
          onClick={onDismiss}
        >
          <XIcon />
        </ToolbarButton>
      )}
    </div>
  );
}
