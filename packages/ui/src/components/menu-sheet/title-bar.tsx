import { ChevronLeftIcon, XIcon } from "lucide-react";
import { cn } from "../../lib/utils.ts";
import { Button } from "../button.tsx";
import { ModuleMarker } from "../card.tsx";

// Under raymond each is the caption's small raised box, as a dialog's title
// bar draws its own, with what its 16px leave of the touch spacing beside it.
// Its glyph's size names the icons Button sizes, as Button's own rule does,
// which a bare [&_svg] loses to.
const CAPTION_BOX =
  "raymond:h-3.5 raymond:w-4 raymond:min-w-0 raymond:touch:[--hit-room:calc((var(--spacing-touch)-16px)/2)] raymond:bg-(--3d-face) raymond:text-foreground raymond:shadow-raised raymond:hover:bg-(--3d-face) raymond:hover:shadow-raised raymond:focus-visible:shadow-[inset_-1px_-1px_var(--3d-dark-shadow),inset_1px_1px_var(--3d-highlight),inset_-2px_-2px_var(--3d-shadow),inset_2px_2px_var(--3d-light)] raymond:[--focus-offset:-3px] raymond:active:shadow-pressed raymond:[&_svg:not([class*='size-'])]:size-2.5 raymond:[&_svg]:stroke-3";

/**
 * The bar over a sheet's rows: which menu it is, and the way out. A
 * submenu's leads with ‹, back to the menu it came from, where the menu's
 * own leads with its marker, set in line with the rows' icons. Away from the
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
        // The ‹ keeps its touch room before it, which puts its icon where the
        // marker's square would stand.
        onBack ? "pl-0" : "pl-2.5",
        // Under raymond the whole strip is the caption, as a dialog's title
        // bar is, three pixels in from the frame.
        "raymond:mx-[3px] raymond:mt-[3px] raymond:gap-0.5 raymond:border-b-0 raymond:bg-[linear-gradient(to_right,var(--caption),color-mix(in_oklab,var(--caption),var(--caption-gradient))_60%,var(--caption-gradient))] raymond:pr-0.5 raymond:pl-[3px] raymond:font-bold raymond:text-(--caption-foreground) raymond:[--muted-foreground:currentColor] raymond:[&>[data-slot=module-marker]]:bg-transparent raymond:[&>[data-slot=module-marker]]:text-current",
      )}
    >
      {onBack ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Back"
          className={cn(CAPTION_BOX, "raymond:ml-px raymond:mr-1.5")}
          onClick={onBack}
        >
          <ChevronLeftIcon className="rtl:rotate-180" />
        </Button>
      ) : (
        <ModuleMarker />
      )}
      <span
        id={id}
        className="min-w-0 flex-1 truncate font-heading text-title font-medium raymond:font-bold"
      >
        {title}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close"
        className={CAPTION_BOX}
        onClick={onClose}
      >
        <XIcon />
      </Button>
    </div>
  );
}
