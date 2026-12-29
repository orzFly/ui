import { Children, type ComponentProps, type ReactNode } from "react";
import { partClass } from "../names/index.ts";
import { Button } from "./button.tsx";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./dialog.tsx";

/**
 * "Are you sure?" over the shared Dialog primitives. Controlled, because the
 * action that opens it usually lives in a menu that closes on select — there
 * is no trigger element left to own the open state by the time the dialog
 * appears.
 *
 * No type-the-name confirmation. The gate is sized for actions that are
 * reversible, or whose irreversible step has a reversible alternative the
 * wording can point at (T-145, T-281). A destructive action with no such
 * alternative would deserve more than this.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  pending = false,
  onConfirm,
  children,
  container,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /**
   * What cannot be undone, and the way back if there is one. Left out where
   * the title says it all, and the title then stands straight over the
   * buttons.
   */
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  /**
   * Block content below the description, which is a paragraph. Where a phone's keyboard leaves it too little
   * room, it scrolls between the title and the buttons.
   */
  children?: ReactNode;
  /** The element the dialog is portalled into, `document.body` by default. */
  container?: ComponentProps<typeof DialogContent>["container"];
  /**
   * Runs as the dialog begins to close, before it hands the focus back to what
   * opened it, and still on the page. When the confirmed action took that away with it (a row's menu item
   * that deleted the row), call `preventDefault()` and focus what stands in
   * its place.
   */
  onCloseAutoFocus?: ComponentProps<typeof DialogContent>["onCloseAutoFocus"];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent container={container} onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {Children.toArray(children).length > 0 && (
          <DialogBody className={partClass("confirm-dialog-body")}>
            {children}
          </DialogBody>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>
              {cancelLabel}
            </Button>
          </DialogClose>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={pending}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
