import { ChevronLeftIcon, XIcon } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Button } from "../button.tsx";

/**
 * The bar over a sheet's rows: which menu it is, and the way out. A
 * submenu's leads with ‹, back to the menu it came from. Away from the
 * trigger, the title is what still says whose menu this is.
 */
export function MenuSheetTitleBar({
  id,
  title,
  onBack,
  onClose,
}: {
  /** The title's, which the sheet and its list are labelled by. */
  id: string;
  title: string;
  onBack?: () => void;
  onClose: () => void;
}) {
  return (
    <div
      data-slot="menu-sheet-title-bar"
      className={cn(
        "flex min-h-touch shrink-0 items-center gap-2 border-b border-border/60 text-foreground",
        // The ‹ keeps its touch room before it.
        onBack ? "pl-0" : "pl-2.5",
      )}
    >
      {onBack && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back"
          onClick={onBack}
        >
          <ChevronLeftIcon
            data-slot="menu-sheet-back-icon"
            className="rtl:rotate-180"
          />
        </Button>
      )}
      <span
        data-slot="menu-sheet-title"
        id={id}
        className="min-w-0 flex-1 truncate font-heading text-title font-medium"
      >
        {title}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close"
        onClick={onClose}
      >
        <XIcon />
      </Button>
    </div>
  );
}
