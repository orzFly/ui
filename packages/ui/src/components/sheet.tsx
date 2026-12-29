import "#base/sheet.css";
import "#look/sheet.css";
import { clsx } from "clsx";
import { XIcon } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";
import * as React from "react";
import type { PartState } from "../contract.ts";
import { NoteOpener } from "../lib/focus-return.ts";
import { useOpenState } from "../lib/open-state.ts";
import { holdFocusIn, otherDocument } from "../lib/other-window.ts";
import { usePageHold } from "../lib/page-hold.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import { useOverlayDirection } from "../lib/standing-direction.ts";
import { useStandingListeners } from "../lib/standing-listeners.ts";
import { useKeepClear } from "../lib/toast-clearance.ts";
import { ToastRegionBranches } from "../lib/toast-region.ts";
import { partClass, slotOf } from "../names/index.ts";
import { Button } from "./button.tsx";
import { ModuleMarker } from "./card.tsx";
import { ScrimEdges, SurfaceEdges } from "./dialog/bar-edges.tsx";
import {
  type DialogState,
  OtherWindowScrim,
  useDialogLayer,
  useDialogState,
  useOutside,
} from "./dialog/elsewhere.tsx";
import { pressOnScrim, useFocusHandlers } from "./dialog/hand-back.ts";
import { useKeyboardRoom } from "./dialog/room.ts";
import { isLeftUnkept } from "./menu-sheet/open-layers.ts";
import { useComposedRef } from "./overflow/util.ts";

type SheetSide = PartState<"sheet-content">["side"];
type SheetOverlayKind = PartState<"sheet-overlay">["overlay"];

const SheetOpen = React.createContext<DialogState | null>(null);

function Sheet({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  modal = true,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Root>) {
  useStandingListeners();
  const [open, setOpen] = useOpenState(openProp, defaultOpen, onOpenChange);
  const state = useDialogState(open, modal, setOpen);
  return (
    <SheetOpen.Provider value={state}>
      <SheetPrimitive.Root
        data-slot={slotOf("sheet")}
        open={open}
        onOpenChange={setOpen}
        modal={modal}
        {...props}
      />
    </SheetOpen.Provider>
  );
}

function SheetTrigger({
  ref,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  const trigger = React.useContext(SheetOpen)?.trigger;
  return (
    <SheetPrimitive.Trigger
      ref={useComposedRef(ref, trigger)}
      data-slot={slotOf("sheet-trigger")}
      {...props}
    />
  );
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot={slotOf("sheet-close")} {...props} />;
}

function SheetPortal({
  container,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  const fallback = usePortalContainer();
  return (
    <SheetPrimitive.Portal
      data-slot={slotOf("sheet-portal")}
      container={container ?? fallback}
      {...props}
    />
  );
}

function SheetOverlay({
  className,
  overlay = "dim",
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay> & {
  overlay?: SheetOverlayKind;
}) {
  return (
    <SheetPrimitive.Overlay
      data-slot={slotOf("sheet-overlay")}
      className={clsx(partClass("sheet-overlay", { overlay }), className)}
      {...props}
    />
  );
}

function SheetContent({
  ref,
  className,
  style,
  children,
  side = "right",
  showCloseButton = true,
  overlay = "dim",
  onKeyDown,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onPointerDownCapture,
  onPointerDownOutside,
  onFocusOutside,
  onInteractOutside,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: SheetSide;
  showCloseButton?: boolean;
  overlay?: SheetOverlayKind;
}) {
  const container = usePortalContainer();
  // Another window's, when the sheet is portalled into one.
  const owner = otherDocument(container);
  const state = React.useContext(SheetOpen);
  const content = React.useRef<HTMLDivElement | null>(null);
  const { layer, held } = useDialogLayer(
    owner,
    state,
    content,
    props.onEscapeKeyDown,
  );
  usePageHold(state?.open === true && state.modal, container, content);
  const [surface, setSurface] = React.useState<HTMLDivElement | null>(null);
  // From the bottom edge it leaves room over it; the others run the window's height.
  useKeepClear(side === "bottom" ? surface : null);
  const room = useKeyboardRoom(
    state?.open ?? false,
    side,
    state?.trigger,
    container,
  );
  const contentRef = useComposedRef<HTMLDivElement>(
    ref,
    setSurface,
    content,
    room,
  );
  const focus = useFocusHandlers(layer, state, content, {
    onKeyDown,
    onOpenAutoFocus,
    onCloseAutoFocus,
  });
  const outside = useOutside(layer, state, {
    onPointerDownCapture,
    onPointerDownOutside,
    onFocusOutside,
    onInteractOutside,
  });
  const edges = owner === null && (
    <SurfaceEdges
      open={state?.open ?? true}
      surface={content}
      side={side}
      trigger={state?.trigger}
      into={container}
    />
  );
  return (
    <SheetPortal>
      {owner !== null && state?.modal ? (
        <OtherWindowScrim
          data-slot={slotOf("sheet-overlay")}
          className={partClass("sheet-overlay", { overlay })}
          owner={owner}
          state={state}
          content={content}
          onPointerDownOutside={onPointerDownOutside}
          onInteractOutside={onInteractOutside}
        />
      ) : (
        <SheetOverlay
          overlay={overlay}
          onMouseDown={(event) => pressOnScrim(event, state, content)}
        >
          {overlay === "dim" && (
            <ScrimEdges
              open={state?.open ?? true}
              trigger={state?.trigger}
              covered={side}
            />
          )}
          {state?.modal && edges}
        </SheetOverlay>
      )}
      <SheetPrimitive.Content
        ref={contentRef}
        dir={useOverlayDirection(
          state?.open === true,
          () => state?.trigger.current,
          container,
        )}
        data-slot={slotOf("sheet-content")}
        className={clsx(partClass("sheet-content", { side }), className)}
        style={held ? { ...held, ...style } : style}
        {...focus}
        {...outside}
        {...props}
      >
        {children}
        <NoteOpener
          content={content}
          owner={owner}
          // Kept in as from Radix's event, which it sends for none that has it.
          then={(surface) => holdFocusIn(surface, () => isLeftUnkept(layer))}
        />
        <ToastRegionBranches />
        {!state?.modal && edges}
        {showCloseButton && <SheetCloseButton />}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

function SheetCloseButton() {
  return (
    <SheetPrimitive.Close data-slot={slotOf("sheet-close")} asChild>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Close"
        className={partClass("sheet-close")}
      >
        <XIcon />
      </Button>
    </SheetPrimitive.Close>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot={slotOf("sheet-header")}
      className={clsx(partClass("sheet-header"), className)}
      {...props}
    />
  );
}

/** The part between the header and the footer that scrolls on a short screen. */
function SheetBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot={slotOf("sheet-body")}
      className={clsx(partClass("sheet-body"), className)}
      {...props}
    />
  );
}

function SheetFooter({
  ref,
  className,
  ...props
}: React.ComponentProps<"div">) {
  const [footer, setFooter] = React.useState<HTMLDivElement | null>(null);
  useKeepClear(footer);
  return (
    <div
      ref={useComposedRef(ref, setFooter)}
      data-slot={slotOf("sheet-footer")}
      className={clsx(partClass("sheet-footer"), className)}
      {...props}
    />
  );
}

/** The title, after the module marker. */
function SheetTitle({
  className,
  icon,
  children,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title> & {
  /** The module marker's icon; omitted, the title has none. */
  icon?: React.ReactNode;
}) {
  return (
    <SheetPrimitive.Title
      data-slot={slotOf("sheet-title")}
      className={clsx(partClass("sheet-title"), className)}
      {...props}
    >
      <ModuleMarker icon={icon} />
      {children}
    </SheetPrimitive.Title>
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot={slotOf("sheet-description")}
      className={clsx(partClass("sheet-description"), className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  type SheetOverlayKind,
  type SheetSide,
  SheetTitle,
  SheetTrigger,
};
