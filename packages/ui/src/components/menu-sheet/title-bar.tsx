import "#base/menu-sheet.css";
import "#look/menu-sheet.css";
import { ChevronLeftIcon, XIcon } from "lucide-react";
import { partClass, slotOf } from "../../names/index.ts";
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
      data-slot={slotOf("menu-sheet-title-bar")}
      // The ‹ keeps its touch room before it.
      data-back={onBack ? "" : undefined}
      className={partClass("menu-sheet-title-bar")}
    >
      {onBack && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back"
          onClick={onBack}
        >
          <ChevronLeftIcon
            data-slot={slotOf("menu-sheet-back-icon")}
            className={partClass("menu-sheet-back-icon")}
          />
        </Button>
      )}
      <span
        data-slot={slotOf("menu-sheet-title")}
        id={id}
        className={partClass("menu-sheet-title")}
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
