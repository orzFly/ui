import "#base/dropdown-menu.css";
import "#look/dropdown-menu.css";
import { clsx } from "clsx";
import { ChevronRightIcon } from "lucide-react";
import { DropdownMenu as DropdownMenuPrimitive, Slot } from "radix-ui";
import type * as React from "react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { roundedEdgePadding } from "../lib/collision-padding.ts";
import { finePointer } from "../lib/fine-pointer.ts";
import { type MenuReturn, rememberMenu } from "../lib/focus-return.ts";
import { asksForList, isShortcut } from "../lib/keyboard.ts";
import { isModifiedClick } from "../lib/link.ts";
import {
  documentOf,
  holdPointer,
  isElement,
  lockScroll,
  otherDocument,
  windowOf,
} from "../lib/other-window.ts";
import { usePageHold } from "../lib/page-hold.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import {
  useGivenDirection,
  useStandingDirection,
} from "../lib/standing-direction.ts";
import { useStandingListeners } from "../lib/standing-listeners.ts";
import { steady } from "../lib/steady-rect.ts";
import { useKeepClear } from "../lib/toast-clearance.ts";
import { ToastRegionBranches } from "../lib/toast-region.ts";
import { type PartState, partClass, slotOf } from "../names/index.ts";
import { PlainKeys } from "./arrow-group/plain-keys.tsx";
import { CheckboxMark } from "./checkbox/mark.tsx";
import { MenuSheetEdge } from "./dialog/bar-edges.tsx";
import {
  focusFirstItem,
  keysElsewhere,
  useBlurElsewhere,
  useHiddenElsewhere,
  usePressOutsideElsewhere,
} from "./dropdown-menu/elsewhere.ts";
import { FilterBox, isComposing } from "./dropdown-menu/filter-box.tsx";
import { FilterStatus, resultCount } from "./dropdown-menu/filter-status.tsx";
import { useFromKeyboard } from "./dropdown-menu/from-keyboard.ts";
import { ChoiceMark, MARK_ROOM, MarkPlace } from "./dropdown-menu/mark.tsx";
import { ItemsOffContext } from "./dropdown-menu/off.ts";
import { useOpeningPress } from "./dropdown-menu/opening-press.ts";
import { nameOf, type SheetForm, useSheetForm } from "./menu-sheet/form.ts";
import { onceHeard } from "./menu-sheet/heard-press.ts";
import { useOpenLayer } from "./menu-sheet/open-layers.ts";
import { usePressOutside } from "./menu-sheet/press-outside.ts";
import { useMenuSheetRoom } from "./menu-sheet/room.ts";
import { SHEET_ROOM, sheetStyle } from "./menu-sheet/sheet-style.ts";
import { useTapOutside } from "./menu-sheet/tap-outside.ts";
import { MenuSheetTitleBar } from "./menu-sheet/title-bar.tsx";
import { useComposedRef } from "./overflow/util.ts";

const OpenContext = createContext<
  | ({
      open: boolean;
      setOpen: (open: boolean) => void;
      /** Whether the menu is open as of the last `setOpen`, ahead of the render it asks for. */
      live: React.RefObject<boolean>;
      /** The trigger, which decides the form and names a sheet. */
      triggerRef: React.RefObject<HTMLElement | null>;
      /** The last press on the trigger, which opens the menu. */
      press: React.RefObject<PointerEvent | null>;
      /** Whether the page around it takes no taps while it is open. */
      modal: boolean;
      /** Where a dialog or sheet one of its items opens hands the focus back. */
      overlayReturn: MenuReturn;
      /** The other window's document the menu is in, or null in this one's. */
      elsewhere: Document | null;
      /** There, whether the last thing done was a key rather than the pointer. */
      usingKeys: React.RefObject<boolean>;
    } & SheetForm)
  | null
>(null);

/**
 * Marks a menu in another window that holds the page there (`DropdownMenu`),
 * whose body then takes no pointer: the look's base gives the menu the pointer
 * back, as Radix gives its own modal menu in this window.
 */
const holdsWindow = (menu: React.ContextType<typeof OpenContext>) =>
  menu?.elsewhere && menu.modal ? "" : undefined;

/** From `DropdownMenuSub` to its trigger and content. */
interface SubContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  /**
   * Closes the submenu alone and puts the focus back on its trigger once the
   * trigger shows again: in a sheet, the menu around it is hidden until then.
   */
  leave: () => void;
  trigger: React.RefObject<HTMLElement | null>;
  /** The pointerType of the last press, or mouse move, on the trigger; null after a key. */
  opener: React.RefObject<string | null>;
  /** Whether its content filters: set by `DropdownMenuSubContent` while it renders with a query. */
  filtered: boolean;
  setFiltered: (filtered: boolean) => void;
  /** The filter box while the submenu is open with one. */
  box: React.RefObject<HTMLInputElement | null>;
  /** What the trigger taking the focus does, set by a filtering content while it is open. */
  triggerFocused: React.RefObject<(() => void) | null>;
}

const SubContext = createContext<SubContextValue | null>(null);

type Highlight = {
  id: string | null;
  by: "user" | "hit";
  /** Whether the pointer put it there, rather than a key or what was typed. */
  pointed: boolean;
};

/** From a filtering `DropdownMenuSubContent` to its rows. */
interface FilterContextValue {
  highlighted: string | null;
  fromKeyboard: boolean;
  /** The pointer moved onto a row, or off it. */
  point: (id: string | null) => void;
}

const FilterContext = createContext<FilterContextValue | null>(null);

/**
 * What a row merges onto its Radix item inside a filtering submenu, where
 * the focus stays in the box: the row is an option whose highlight the
 * submenu sets, and the mouse moves that highlight instead of the focus.
 * Outside one it adds no key at all: Radix spreads a row's props after its
 * own `role` and `data-highlighted`, so even an undefined one would win.
 */
function useFilterRow({
  id,
  disabled,
  onPointerMove,
  onPointerLeave,
}: {
  id?: string;
  disabled?: boolean;
  onPointerMove?: React.PointerEventHandler<HTMLDivElement>;
  onPointerLeave?: React.PointerEventHandler<HTMLDivElement>;
}) {
  const filter = useContext(FilterContext);
  const own = useId();
  if (filter === null) return null;
  const rowId = id ?? own;
  const highlighted = filter.highlighted === rowId;
  return {
    id: rowId,
    role: "option",
    "aria-selected": highlighted,
    "data-highlighted": highlighted ? "" : undefined,
    "data-from-keyboard": highlighted && filter.fromKeyboard ? "" : undefined,
    // preventDefault() is what makes Radix skip focusing the row, and on
    // leaving it, focusing the submenu: either would take the box's focus.
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      onPointerMove?.(event);
      if (event.defaultPrevented || event.pointerType !== "mouse") return;
      event.preventDefault();
      if (!disabled && (!highlighted || filter.fromKeyboard))
        filter.point(rowId);
    },
    onPointerLeave: (event: React.PointerEvent<HTMLDivElement>) => {
      onPointerLeave?.(event);
      if (event.defaultPrevented || event.pointerType !== "mouse") return;
      event.preventDefault();
      if (highlighted) filter.point(null);
    },
  } as const;
}

/**
 * Leaves the focus where it is while the mouse moves over, or off, a row of
 * a closing menu. Radix keeps a closed menu mounted through its exit motion,
 * and its rows still focus themselves under the mouse, and the menu as the
 * mouse leaves one. A surface the chosen row opened (a `FilterMenu` from the
 * ⋯, a popover) has the focus by then, and reads the move as a focus
 * outside, which closes it. One that opens under the pointer is itself what
 * the pointer leaves the row for, without moving. preventDefault() makes
 * Radix skip both.
 */
function keepFocusWhileClosing(event: React.PointerEvent<HTMLElement>) {
  if (event.defaultPrevented) return;
  const menu = event.currentTarget.closest("[data-radix-menu-content]");
  if (menu?.getAttribute("data-state") === "closed") event.preventDefault();
}

/**
 * Tells a dialog or sheet one of the content's items opens where the menu
 * hands the focus back. The item had the focus, and goes with the menu as
 * the overlay opens: closed, the overlay hands the focus there instead.
 */
function useOverlayReturn(surface: HTMLElement | null) {
  const overlayReturn = useContext(OpenContext)?.overlayReturn;
  useLayoutEffect(() => {
    if (surface !== null && overlayReturn !== undefined)
      rememberMenu(surface, overlayReturn);
  }, [surface, overlayReturn]);
}

/** What every row merges onto its Radix item: `useFilterRow`'s props, and `keepFocusWhileClosing`. */
function useRowProps(props: Parameters<typeof useFilterRow>[0]) {
  const filterRow = useFilterRow(props);
  const move = filterRow?.onPointerMove ?? props.onPointerMove;
  const leave = filterRow?.onPointerLeave ?? props.onPointerLeave;
  return {
    ...filterRow,
    // Radix composes these with its own rather than spreading over them, so
    // they are safe to pass outside a filter too.
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      move?.(event);
      keepFocusWhileClosing(event);
    },
    onPointerLeave: (event: React.PointerEvent<HTMLDivElement>) => {
      leave?.(event);
      keepFocusWhileClosing(event);
    },
  };
}

/**
 * Whether the keys are in use in another window's document, which decides
 * whether opening the menu there puts the focus on an item: Radix hears them
 * in this one alone (UI-465).
 */
function useKeysElsewhere(
  elsewhere: Document | null,
  usingKeys: React.RefObject<boolean>,
) {
  useEffect(() => {
    if (elsewhere === null) return;
    const keys = () => {
      usingKeys.current = true;
    };
    const pointer = () => {
      usingKeys.current = false;
    };
    elsewhere.addEventListener("keydown", keys, true);
    elsewhere.addEventListener("pointerdown", pointer, true);
    elsewhere.addEventListener("pointermove", pointer, true);
    return () => {
      elsewhere.removeEventListener("keydown", keys, true);
      elsewhere.removeEventListener("pointerdown", pointer, true);
      elsewhere.removeEventListener("pointermove", pointer, true);
    };
  }, [elsewhere, usingKeys]);
}

/**
 * Radix's entry onto a menu's first item as its content takes the focus,
 * which it does only when it heard a key in this window, and then by
 * comparing with this window's focus, which ran it on to the last item. In
 * another window the content does it instead, from the keys heard there. A
 * filtering submenu's box takes the focus itself.
 */
function entryElsewhere(
  menu: React.ContextType<typeof OpenContext>,
  filtering: boolean,
): object {
  if (!menu?.elsewhere) return {};
  return {
    onEntryFocus: (event: Event) => {
      event.preventDefault();
      if (filtering || !menu.usingKeys.current) return;
      if (isElement(event.currentTarget)) focusFirstItem(event.currentTarget);
    },
  };
}

// Held here rather than left to Radix so the trigger can open the menu from a
// click, which Radix's own trigger never does, and so the menu can decide
// its form as it opens.
/**
 * On a phone, narrower than `md` with no fine pointer at the trigger, the
 * menu opens as a sheet from the bottom edge, the whole width, under a title
 * bar naming it (the content's `aria-label`, or the trigger's name) with a
 * close button, and a submenu takes the sheet's place in turn, ‹ leading
 * back. The rows are the same either way; the width and height the caller
 * gave the floating menu do not apply to the sheet.
 */
function DropdownMenu({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  modal,
  dir,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Root>) {
  useStandingListeners();
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = openProp ?? uncontrolled;
  const live = useRef(open);
  useLayoutEffect(() => {
    live.current = open;
  });
  // Set while this window loses the focus, as the menu's own window, the
  // other, takes it: Radix closes the menu on that, which it must not.
  const thisWindowBlurring = useRef(false);
  const setOpen = (next: boolean) => {
    if (!next && thisWindowBlurring.current) return;
    live.current = next;
    if (openProp === undefined) setUncontrolled(next);
    onOpenChange?.(next);
  };
  const triggerRef = useRef<HTMLElement | null>(null);
  const press = useRef<PointerEvent | null>(null);
  const [elsewhere, setElsewhere] = useState<Document | null>(null);
  useLayoutEffect(() => {
    const found = otherDocument(triggerRef.current);
    if (found !== elsewhere) setElsewhere(found);
  });
  const usingKeys = useRef(false);
  useKeysElsewhere(elsewhere, usingKeys);
  useBlurElsewhere(elsewhere, open, thisWindowBlurring, () => setOpen(false));
  // Its content gives it `restore`.
  const [overlayReturn] = useState<MenuReturn>(() => ({
    trigger: () => triggerRef.current,
    restore: () => triggerRef.current?.focus({ preventScroll: true }),
  }));
  const form = useSheetForm(open, triggerRef);
  const given = useGivenDirection(dir);
  const standing = useStandingDirection(open, () => triggerRef.current);
  // A sheet covers the page: what it covers takes no tap, no focus and no
  // scrolling. Radix's own default is modal too.
  const held = form.sheet || modal !== false;
  // In another window, where Radix's modal menu would hold this one, the
  // menu holds its own window as Radix holds this one: the page there takes
  // no pointer and does not scroll; the menu keeps the pointer.
  useLayoutEffect(() => {
    if (elsewhere === null || !open || !held) return;
    const releaseScroll = lockScroll(elsewhere);
    const releasePointer = holdPointer(elsewhere);
    return () => {
      releaseScroll();
      releasePointer();
    };
  }, [elsewhere, open, held]);
  return (
    <OpenContext.Provider
      value={{
        open,
        setOpen,
        live,
        triggerRef,
        press,
        modal: held,
        overlayReturn,
        elsewhere,
        usingKeys,
        ...form,
      }}
    >
      <DropdownMenuPrimitive.Root
        data-slot={slotOf("dropdown-menu")}
        open={open}
        onOpenChange={onceHeard(press, setOpen)}
        // Radix's modal menu locks this window's scrolling and takes this
        // window's page off the pointer, wherever the menu is; in another
        // window it runs as a plain one.
        modal={held && elsewhere === null}
        dir={given ?? standing}
        {...props}
      />
    </OpenContext.Provider>
  );
}

function DropdownMenuPortal({
  container,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Portal>) {
  const fallback = usePortalContainer();
  return (
    <DropdownMenuPrimitive.Portal
      data-slot={slotOf("dropdown-menu-portal")}
      container={container ?? fallback}
      {...props}
    />
  );
}

function DropdownMenuTrigger({
  ref,
  onPointerDown,
  onClick,
  onKeyDown,
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
  const context = useContext(OpenContext);
  // What the deferred tap should leave the menu as, decided at pointerdown:
  // an open menu is dismissed by that same pointerdown landing outside it,
  // and by click time `open` already reads false.
  const deferred = useRef<boolean | null>(null);
  const triggerRef = useComposedRef(ref, context?.triggerRef, steady);
  return (
    <DropdownMenuPrimitive.Trigger
      ref={triggerRef}
      data-slot={slotOf("dropdown-menu-trigger")}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        deferred.current = null;
        // A trigger disabled by its fieldset rather than its own prop still
        // gets a mouse's pointerdown, on which Radix, reading only the prop,
        // opens. A key and a click never reach it.
        if (event.currentTarget.matches(":disabled")) {
          event.preventDefault();
          return;
        }
        if (event.defaultPrevented || context === null) return;
        context.press.current = event.nativeEvent;
        // Radix opens on pointerdown, and a finger lands on a trigger at the
        // start of every scroll that crosses one. Wait for the click, which
        // the browser withholds once the touch has become a scroll.
        // preventDefault() is what makes Radix skip its own half; on a touch
        // pointerdown it suppresses only the emulated mouse events.
        if (event.pointerType === "touch" || event.pointerType === "pen") {
          deferred.current = !context.open;
          event.preventDefault();
        }
      }}
      onClick={(event) => {
        onClick?.(event);
        const next = deferred.current;
        deferred.current = null;
        if (next === null || event.defaultPrevented || props.disabled) return;
        if (context !== null && context.open !== next) context.setOpen(next);
      }}
      {...props}
      asChild
    >
      <PlainKeys
        as="button"
        asChild={asChild}
        takes={asksForList}
        onAnyKeyDown={onKeyDown}
      >
        {children}
      </PlainKeys>
    </DropdownMenuPrimitive.Trigger>
  );
}

/**
 * What a menu's or a submenu's content lays over its props as a sheet: a
 * dialog named by its title bar, around a menu its rows stay in, so the
 * title bar's buttons are no menu items. The menu has no name of its own: the
 * focus goes to a row of it, and a screen reader says what holds the row from
 * the outside in, which came to the one name twice.
 */
function sheetProps({
  title,
  titleId,
  handoff,
  bar,
  children,
}: {
  title: string;
  titleId: string;
  handoff: boolean;
  bar: React.ReactNode;
  children: React.ReactNode;
}) {
  const labelledBy = title === "" ? undefined : titleId;
  return {
    "data-form": "sheet",
    "data-handoff": handoff ? "" : undefined,
    role: "dialog",
    "aria-modal": true,
    "aria-label": undefined,
    "aria-labelledby": labelledBy,
    // Radix marks its menus vertical, which a dialog is not.
    "aria-orientation": undefined,
    children: (
      <>
        {bar}
        {children}
      </>
    ),
  } as const;
}

function DropdownMenuContent({
  ref,
  className,
  style,
  align = "start",
  sideOffset = 4,
  // Radix defaults to sticky="partial", whose limiter keeps the menu glued to
  // the trigger and lets it follow the trigger out of the viewport — the menu
  // then renders half off-screen with visibility still "visible", so nothing
  // else catches it. "always" trades staying glued for staying reachable.
  sticky = "always",
  collisionPadding = 8,
  avoidCollisions,
  onCloseAutoFocus,
  onPointerDownCapture,
  onPointerDownOutside,
  onKeyDown,
  onKeyDownCapture,
  container,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Content> & {
  /**
   * Where the menu is portalled. Default: the portal container of the theme root it is opened in
   * (`usePortalContainer`), else `document.body`; an element in fullscreen needs its own.
   */
  container?: React.ComponentProps<
    typeof DropdownMenuPrimitive.Portal
  >["container"];
}) {
  const fallback = usePortalContainer();
  const menu = useContext(OpenContext);
  const sheet = menu?.sheet ?? false;
  const titleId = useId();
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const surfaceRef = useComposedRef(ref, setSurface);
  useMenuSheetRoom(surface, sheet);
  useKeepClear(surface);
  useOverlayReturn(surface);
  useFromKeyboard(surface);
  useHiddenElsewhere(menu?.elsewhere && menu.modal ? surface : null);
  useOpeningPress(menu?.open ?? false, surface, menu?.triggerRef);
  const into = container ?? fallback;
  // One whose trigger is in another window holds that one (`DropdownMenu`), where it is drawn.
  usePageHold(
    menu?.open === true &&
      menu.modal &&
      (menu.elsewhere === null || otherDocument(into) !== null),
    into,
    surface,
  );
  const closeAutoFocus = (event: Event, content: EventTarget | null) => {
    onCloseAutoFocus?.(event);
    if (event.defaultPrevented) return;
    // A sheet is labelled by its own title, not by the trigger. Found in the
    // menu's own document: one in another window holds its trigger there.
    const element = !sheet && isElement(content) ? content : null;
    const id = element?.getAttribute("aria-labelledby") ?? null;
    const trigger = sheet
      ? (menu?.triggerRef.current ?? null)
      : element === null || id === null
        ? null
        : element.ownerDocument.getElementById(id);
    // Without a trigger to hand the focus to, fall through to Radix's own
    // restore rather than preventDefault() into a focusless document.
    if (trigger === null) return;
    event.preventDefault();
    // Radix restores focus with a bare focus(), which lets the browser
    // scroll the trigger back into view — obeying the scroll-padding
    // useScrollInsets writes on <html>, so the page can travel a full
    // document height. preventScroll keeps the restore invisible.
    trigger.focus({ preventScroll: true });
  };
  // Kept past the content's unmount, with the props it last had: a dialog an
  // item opened asks for it once it closes, the menu long gone.
  useLayoutEffect(() => {
    if (!menu || !surface) return;
    menu.overlayReturn.restore = () =>
      closeAutoFocus(
        new Event("closeautofocus", { cancelable: true }),
        surface,
      );
  });
  const close = () => menu?.setOpen(false);
  const { layer, held } = useOpenLayer({
    owner: otherDocument(into),
    open: menu?.open ?? false,
    modal: menu?.modal ?? true,
    plain: menu?.elsewhere != null,
    surface: () => surface,
    onEscapeKeyDown: props.onEscapeKeyDown,
    close,
  });
  const tapOutside = useTapOutside(
    (menu?.open ?? false) && (menu?.modal ?? true),
    close,
    onPointerDownOutside,
  );
  usePressOutsideElsewhere(surface, menu, tapOutside, props.onInteractOutside);
  const pressedInside = usePressOutside({
    layer,
    open: menu?.open === true && layer.owner === null,
    trigger: menu?.triggerRef,
    atOnce: true,
    onPointerDownOutside: tapOutside,
    onInteractOutside: props.onInteractOutside,
    close,
  });
  const title = sheet ? (props["aria-label"] ?? menu?.name ?? "") : "";
  const sheetForm = sheet
    ? sheetProps({
        title,
        titleId,
        handoff: menu?.handoff ?? false,
        bar: <MenuSheetTitleBar id={titleId} title={title} onClose={close} />,
        children: (
          <div
            data-slot={slotOf("dropdown-menu-sheet-list")}
            role="menu"
            className={partClass("dropdown-menu-sheet-list")}
          >
            {props.children}
          </div>
        ),
      })
    : null;
  return (
    <DropdownMenuPrimitive.Portal container={container ?? fallback}>
      <DropdownMenuPrimitive.Content
        data-slot={slotOf("dropdown-menu-content")}
        ref={surfaceRef}
        sideOffset={sideOffset}
        align={align}
        sticky={sticky}
        collisionPadding={roundedEdgePadding(collisionPadding)}
        avoidCollisions={sheet ? false : avoidCollisions}
        onPointerDownCapture={(event) => {
          onPointerDownCapture?.(event);
          pressedInside(event);
        }}
        onPointerDownOutside={tapOutside}
        onCloseAutoFocus={(event) => closeAutoFocus(event, event.currentTarget)}
        onKeyDownCapture={(event) => {
          onKeyDownCapture?.(event);
          if (menu?.elsewhere) keysElsewhere(event);
        }}
        {...entryElsewhere(menu, false)}
        data-holds-window={holdsWindow(menu)}
        className={clsx(partClass("dropdown-menu-content"), className)}
        style={{ ...held, ...(sheet ? sheetStyle(style) : style) }}
        {...props}
        {...sheetForm}
        asChild
      >
        <PlainKeys as="div" onAnyKeyDown={onKeyDown}>
          {sheetForm === null ? props.children : sheetForm.children}
          <ToastRegionBranches />
          {sheet && (
            <MenuSheetEdge
              open={menu?.open ?? false}
              surface={surface}
              into={into}
            />
          )}
        </PlainKeys>
      </DropdownMenuPrimitive.Content>
    </DropdownMenuPrimitive.Portal>
  );
}

function DropdownMenuGroup({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Group>) {
  return (
    <DropdownMenuPrimitive.Group
      data-slot={slotOf("dropdown-menu-group")}
      {...props}
    />
  );
}

/** A row's status colour: its look is in `css/dropdown-menu.css`. */
type MenuIntent = NonNullable<PartState<"dropdown-menu-item">["intent"]>;

/**
 * An item that is a link (`asChild` around an `a[href]`) goes as a link
 * does. A plain click goes and closes the menu, even when the link's own
 * `onClick` handled it in place and prevented its default, which Radix
 * reads as "keep the menu open". A click with a modifier is the browser's (a
 * new tab, a window, a download), and the menu stays open for the next one.
 */
function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  intent,
  onClick,
  onSelect,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & {
  inset?: boolean;
  /** `destructive` is the item in the `danger` intent. */
  variant?: PartState<"dropdown-menu-item">["variant"];
  /**
   * A status colour for a command that carries a verdict, as a `Button`'s
   * `intent`: `success`, `warning`, or `danger` (the palette's destructive).
   * Its words and its icon take the colour.
   */
  intent?: MenuIntent;
}) {
  const context = useContext(OpenContext);
  const disabled = useContext(ItemsOffContext) || props.disabled;
  const row = useRowProps({ ...props, disabled });
  const tone = intent ?? (variant === "destructive" ? "danger" : undefined);
  // Whether the click being handled is a plain one on a link: set in the
  // click, read in the select Radix dispatches from inside that same click.
  const linkClick = useRef<"plain" | "modified" | null>(null);
  return (
    <DropdownMenuPrimitive.Item
      data-slot={slotOf("dropdown-menu-item")}
      data-inset={inset}
      className={clsx(
        partClass("dropdown-menu-item", { variant, intent: tone }),
        className,
      )}
      onClick={(event) => {
        onClick?.(event);
        if (!event.currentTarget.matches("a[href]")) {
          linkClick.current = null;
          return;
        }
        const plain = !isModifiedClick(event);
        linkClick.current = plain ? "plain" : "modified";
        // Radix selects, and so closes, only a click left to it.
        if (plain && event.defaultPrevented) context?.setOpen(false);
      }}
      onSelect={(event) => {
        onSelect?.(event);
        if (linkClick.current === "modified") event.preventDefault();
        linkClick.current = null;
      }}
      {...props}
      {...row}
      disabled={disabled}
    />
  );
}

/**
 * An item ticked on or off: a box before its words, empty while off, the box
 * a `FilterMenu` row draws under `selection="multiple"`. The box stands in the
 * icon column, so its words line up with an icon item's.
 */
function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  inset: _inset,
  intent,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem> & {
  /**
   * @deprecated Its words already start where an inset item's do, after its
   * box; it changes nothing.
   */
  inset?: boolean;
  /** A status colour, as `DropdownMenuItem`'s `intent`. */
  intent?: MenuIntent;
}) {
  const disabled = useContext(ItemsOffContext) || props.disabled;
  const row = useRowProps({ ...props, disabled });
  return (
    <DropdownMenuPrimitive.CheckboxItem
      data-slot={slotOf("dropdown-menu-checkbox-item")}
      className={clsx(
        partClass("dropdown-menu-checkbox-item", { intent }),
        className,
      )}
      checked={checked}
      {...props}
      {...row}
      disabled={disabled}
    >
      <CheckboxMark state={markOf(checked)} />
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  );
}

function markOf(checked: boolean | "indeterminate" | undefined) {
  if (checked === "indeterminate") return "indeterminate";
  return checked ? "checked" : "unchecked";
}

function DropdownMenuRadioGroup({
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioGroup>) {
  return (
    <DropdownMenuPrimitive.RadioGroup
      data-slot={slotOf("dropdown-menu-radio-group")}
      {...props}
    />
  );
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  intent,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem> & {
  inset?: boolean;
  /** A status colour, as `DropdownMenuItem`'s `intent`. */
  intent?: MenuIntent;
}) {
  const disabled = useContext(ItemsOffContext) || props.disabled;
  const row = useRowProps({ ...props, disabled });
  return (
    <DropdownMenuPrimitive.RadioItem
      data-slot={slotOf("dropdown-menu-radio-item")}
      data-inset={inset}
      className={clsx(
        partClass("dropdown-menu-radio-item", { intent }),
        MARK_ROOM,
        className,
      )}
      {...props}
      {...row}
      disabled={disabled}
    >
      <MarkPlace slot="dropdown-menu-radio-item-indicator">
        <DropdownMenuPrimitive.ItemIndicator>
          <ChoiceMark />
        </DropdownMenuPrimitive.ItemIndicator>
      </MarkPlace>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  );
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Label> & {
  inset?: boolean;
}) {
  return (
    <DropdownMenuPrimitive.Label
      data-slot={slotOf("dropdown-menu-label")}
      data-inset={inset}
      className={clsx(partClass("dropdown-menu-label"), className)}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot={slotOf("dropdown-menu-separator")}
      className={clsx(partClass("dropdown-menu-separator"), className)}
      {...props}
    />
  );
}

function DropdownMenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot={slotOf("dropdown-menu-shortcut")}
      className={clsx(partClass("dropdown-menu-shortcut"), className)}
      {...props}
    />
  );
}

// Held here rather than left to Radix so a filtering submenu's Escape can
// close it alone, where Radix's closes the whole menu.
function DropdownMenuSub({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Sub>) {
  const menu = useContext(OpenContext);
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = openProp ?? uncontrolled;
  const setOpen = (next: boolean) => {
    // A plain click on a trigger that is a link closes the whole menu, and
    // Radix then opens the submenu from that same click: drawn, it would
    // flash open over the menu fading out.
    if (next && menu?.live.current === false) return;
    if (openProp === undefined) setUncontrolled(next);
    onOpenChange?.(next);
  };
  const opener = useRef<string | null>(null);
  const box = useRef<HTMLInputElement | null>(null);
  const triggerFocused = useRef<(() => void) | null>(null);
  const [filtered, setFiltered] = useState(false);
  const trigger = useRef<HTMLElement | null>(null);
  const refocus = useRef(false);
  const leave = () => {
    refocus.current = true;
    setOpen(false);
  };
  // After the commit that closes it, which shows the menu around a sheet's
  // trigger again: a hidden element takes no focus.
  useLayoutEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    trigger.current?.focus({ preventScroll: true });
  }, [open]);
  return (
    <SubContext.Provider
      value={{
        open,
        setOpen,
        leave,
        trigger,
        opener,
        filtered,
        setFiltered,
        box,
        triggerFocused,
      }}
    >
      <DropdownMenuPrimitive.Sub
        data-slot={slotOf("dropdown-menu-sub")}
        open={open}
        onOpenChange={setOpen}
        {...props}
      />
    </SubContext.Provider>
  );
}

/** A key that types into a filter box rather than acting in the menu. Space stays Radix's key to open a submenu. */
const typesIntoBox = (event: React.KeyboardEvent) =>
  [...event.key].length === 1 &&
  event.key !== " " &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.altKey &&
  !isComposing(event.nativeEvent);

/**
 * A trigger that is also a place (`asChild` around an `a[href]`) goes there
 * as a `DropdownMenuItem` link does: a plain click goes and closes the whole
 * menu, even when the link's own `onClick` handled it in place, and a click
 * with a modifier is the browser's, the menu staying open. A tap with a
 * finger or a pen opens the submenu and goes nowhere. Hovering, → and Enter
 * open it as on any trigger.
 */
function DropdownMenuSubTrigger({
  ref,
  className,
  inset,
  children,
  onPointerDown,
  onPointerMove,
  onPointerLeave,
  onFocus,
  onKeyDown,
  onClickCapture,
  onClick,
  asChild,
  ...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & {
  inset?: boolean;
}) {
  const sub = useContext(SubContext);
  const menu = useContext(OpenContext);
  const disabled = useContext(ItemsOffContext) || props.disabled;
  // The pointerType of the press the coming click ends; null after a key.
  const pressedWith = useRef<string | null>(null);
  // Whether the click being handled is a tap the capture phase took over.
  const tapped = useRef(false);
  const triggerRef = useComposedRef(ref, sub?.trigger, steady);
  return (
    <DropdownMenuPrimitive.SubTrigger
      ref={triggerRef}
      data-slot={slotOf("dropdown-menu-sub-trigger")}
      data-inset={inset}
      className={clsx(partClass("dropdown-menu-sub-trigger"), className)}
      {...props}
      disabled={disabled}
      // Only while it filters: Radix spreads these props after its own
      // aria-haspopup="menu", so an undefined one would remove it.
      {...(sub?.filtered ? { "aria-haspopup": "dialog" as const } : {})}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        pressedWith.current = event.pointerType;
        if (sub !== null) sub.opener.current = event.pointerType;
      }}
      onClickCapture={(event) => {
        onClickCapture?.(event);
        const by = pressedWith.current;
        tapped.current = false;
        if (
          (by !== "touch" && by !== "pen") ||
          sub === null ||
          disabled ||
          event.defaultPrevented ||
          isModifiedClick(event) ||
          !event.currentTarget.matches("a[href]")
        ) {
          return;
        }
        // Radix opens a submenu only from a hover, which a finger has none
        // of, or a click, which on a link would go first. In the capture
        // phase the click is stopped before the link's own onClick, which a
        // router's link skips once the click is handled.
        event.preventDefault();
        tapped.current = true;
        event.currentTarget.focus({ preventScroll: true });
        if (!sub.open) sub.setOpen(true);
      }}
      onClick={(event) => {
        onClick?.(event);
        const tap = tapped.current;
        tapped.current = false;
        pressedWith.current = null;
        if (tap || disabled || !event.currentTarget.matches("a[href]")) {
          return;
        }
        // Radix closes nothing from a trigger's click.
        if (!isModifiedClick(event)) menu?.setOpen(false);
      }}
      onPointerMove={(event) => {
        onPointerMove?.(event);
        // A closing menu opens no submenu either.
        keepFocusWhileClosing(event);
        if (event.defaultPrevented || sub === null) return;
        if (event.pointerType === "mouse") sub.opener.current = "mouse";
        // In a sheet a submenu takes the menu's place, which a mouse passing
        // over the row must not do: there it opens from a click, as from a
        // tap. preventDefault() is also what makes Radix skip focusing the
        // trigger, which would take the focus back from the box being typed in.
        const box = sub.box.current;
        if (
          menu?.sheet ||
          (sub.open && box !== null && documentOf(box).activeElement === box)
        ) {
          event.preventDefault();
        }
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        // Nor does leaving the row close it.
        if (menu?.sheet) event.preventDefault();
        keepFocusWhileClosing(event);
      }}
      onFocus={(event) => {
        onFocus?.(event);
        if (sub?.open) sub.triggerFocused.current?.();
      }}
      asChild
    >
      <PlainKeys
        as="div"
        asChild={asChild}
        onAnyKeyDown={(event: React.KeyboardEvent<HTMLDivElement>) => {
          onKeyDown?.(event);
          pressedWith.current = null;
          if (sub === null) return;
          sub.opener.current = null;
          const box = sub.box.current;
          if (event.defaultPrevented || !sub.open || box === null) return;
          if (!typesIntoBox(event)) return;
          // The character follows the focus into the box. Stopped here, it
          // never reaches the parent menu, whose jump to a row by its first
          // letter would close the submenu.
          box.focus({ preventScroll: true });
          event.stopPropagation();
        }}
      >
        {/* Slottable, so `asChild` callers keep working: Slot takes exactly one
          child, and the arrow beside `children` would be a second one. Wrapped,
          the arrow renders inside whatever element the caller passes in. */}
        <Slot.Slottable>{children}</Slot.Slottable>
        <ChevronRightIcon
          data-slot={slotOf("dropdown-menu-sub-trigger-icon")}
          className={partClass("dropdown-menu-sub-trigger-icon")}
        />
      </PlainKeys>
    </DropdownMenuPrimitive.SubTrigger>
  );
}

type DropdownMenuSubFilterProps =
  | {
      /** The text in the filter box. Controlled. */
      query: string;
      /** Called as the box is typed in, and with "" each time the submenu opens. */
      onQueryChange: (query: string) => void;
      /** Defaults to "Filter…". */
      placeholder?: string;
      /** The box's accessible name. Defaults to "Filter". */
      inputLabel?: string;
      /** Shown where the rows go when there are none. Defaults to FilterMenu's. */
      empty?: (query: string) => React.ReactNode;
      /**
       * Spoken to a screen reader once typing in the box rests, with the rows
       * left: `3 results`. With none left, `empty`'s words are spoken.
       */
      countLabel?: (count: number) => string;
    }
  | {
      query?: never;
      onQueryChange?: never;
      placeholder?: never;
      inputLabel?: never;
      empty?: never;
      countLabel?: never;
    };

type SubFilter = Extract<DropdownMenuSubFilterProps, { query: string }>;

type SubContentProps = React.ComponentProps<
  typeof DropdownMenuPrimitive.SubContent
>;

/** How long a hover-opened submenu waits, its trigger still focused, before its box takes the focus. */
const FILTER_FOCUS_MS = 500;

/** The rows a filtering submenu's highlight may land on, in order. */
const PICKABLE = '[role="option"]:not([data-disabled])';

const NO_HIGHLIGHT: Highlight = { id: null, by: "user", pointed: false };

const nothingMatches = (query: string) =>
  query === "" ? "Nothing to pick" : `No matches for "${query}"`;

/** Radix's word to a layer's content that it keeps the focus now, and what was open before it no longer does. */
const FOCUS_IS_ITS = "focusScope.autoFocusOnMount";

/** The trigger a submenu is labelled by, which is where its focus goes back to. */
function triggerOf(content: Element | null | undefined) {
  const id = content?.getAttribute("aria-labelledby");
  return id && content ? content.ownerDocument.getElementById(id) : null;
}

/**
 * The props a filtering submenu lays over its content's: the box and the
 * list as its children, and the focus, key and pointer rules that keep the
 * focus in the box. Null for a submenu that does not filter. Its hooks run
 * either way, so a submenu given a query while open keeps its Radix content
 * rather than mounting a new one.
 */
function useSubFilter(
  filter: SubFilter | null,
  props: SubContentProps,
  sheet: boolean,
) {
  const sub = useContext(SubContext);
  const open = sub?.open ?? false;
  const setFiltered = sub?.setFiltered;
  const opener = sub?.opener;
  const triggerFocused = sub?.triggerFocused;
  const ownBox = useRef<HTMLInputElement>(null);
  const box = sub?.box ?? ownBox;
  // State, not a ref: Radix mounts the content a render after it opens, and
  // the wait for a resting mouse needs the trigger the content names.
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const listId = useId();
  const [highlight, setHighlight] = useState<Highlight>(NO_HIGHLIGHT);
  // The size it had before the first letter, kept while it is open: fewer
  // rows would shrink it, and a submenu pushed up to fit the screen would
  // then slide back down beside its trigger, the box and caret with it.
  const [lock, setLock] = useState<{ width: number; height: number } | null>(
    null,
  );
  // Options as drawn; null until the list has been read.
  const [count, setCount] = useState<number | null>(null);
  // Changes typed into the box since the submenu opened, for its status.
  const [edits, setEdits] = useState(0);
  const emptyRow = useRef<HTMLDivElement>(null);
  // What the last press on the submenu came from: only a mouse drags a link.
  const pressedWith = useRef<string | null>(null);
  const pressing = useRef(false);
  const pressOver = useRef<AbortController | null>(null);
  useEffect(() => () => pressOver.current?.abort(), []);

  const latest = useRef(filter);
  useLayoutEffect(() => {
    latest.current = filter;
  });

  const filtering = filter !== null;
  useLayoutEffect(() => {
    if (!filtering || setFiltered === undefined) return;
    setFiltered(true);
    return () => setFiltered(false);
  }, [filtering, setFiltered]);

  // Before the first frame, so an opening never shows the last filter.
  useLayoutEffect(() => {
    const now = latest.current;
    if (!open || now === null) return;
    setHighlight(NO_HIGHLIGHT);
    setLock(null);
    setEdits(0);
    pressing.current = false;
    if (now.query !== "") now.onQueryChange("");
  }, [open]);

  // The rows are the caller's, so the highlight and the empty state follow
  // them as drawn.
  useLayoutEffect(() => {
    if (list === null) return;
    const rows = [...list.querySelectorAll<HTMLElement>(PICKABLE)];
    if (highlight.by === "hit") {
      const first = rows[0]?.id ?? null;
      if (first !== highlight.id)
        setHighlight({ id: first, by: "hit", pointed: false });
    } else if (
      highlight.id !== null &&
      !rows.some((row) => row.id === highlight.id)
    ) {
      setHighlight(NO_HIGHLIGHT);
    }
    const options = list.querySelectorAll('[role="option"]').length;
    if (options !== count) setCount(options);
  });

  // A mouse resting on the trigger means to go on into the submenu; one
  // crossing it on the way to another row does not.
  useEffect(() => {
    if (!open || !filtering || opener === undefined || list === null) return;
    let timer = 0;
    const wait = () => {
      window.clearTimeout(timer);
      const from = triggerOf(list.parentElement);
      const resting = () =>
        opener.current === "mouse" &&
        from !== null &&
        from.ownerDocument.activeElement === from;
      if (!resting() || !finePointer(from)) return;
      timer = window.setTimeout(() => {
        if (resting()) box.current?.focus({ preventScroll: true });
      }, FILTER_FOCUS_MS);
    };
    if (triggerFocused) triggerFocused.current = wait;
    wait();
    return () => {
      window.clearTimeout(timer);
      if (triggerFocused) triggerFocused.current = null;
    };
  }, [open, filtering, opener, triggerFocused, box, list]);

  if (filter === null) return null;
  const {
    query,
    onQueryChange,
    placeholder = "Filter…",
    inputLabel = "Filter",
    empty = nothingMatches,
    countLabel = resultCount,
  } = filter;

  const moveTo = (row: HTMLElement | undefined) => {
    if (row === undefined) return;
    setHighlight({ id: row.id, by: "user", pointed: false });
    row.scrollIntoView?.({ block: "nearest" });
  };

  const onBoxKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    const rows = [...(list?.querySelectorAll<HTMLElement>(PICKABLE) ?? [])];
    const at = rows.findIndex((row) => row.id === highlight.id);
    // The caret's, the browser's or the app's; Enter picks whatever is held.
    if (isShortcut(event) && event.key !== "Enter") return;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        event.stopPropagation();
        const down = event.key === "ArrowDown";
        if (at < 0) moveTo(down ? rows[0] : rows.at(-1));
        else moveTo(rows[at + (down ? 1 : -1)]);
        return;
      }
      case "Home":
      case "End":
        event.preventDefault();
        event.stopPropagation();
        moveTo(event.key === "Home" ? rows[0] : rows.at(-1));
        return;
      case "Enter":
        event.stopPropagation();
        if (isComposing(event.nativeEvent)) return;
        event.preventDefault();
        if (highlight.id !== null) {
          event.currentTarget.ownerDocument
            .getElementById(highlight.id)
            ?.click();
        }
        return;
      // Radix keeps Tab in the menu, and has seen Escape already.
      case "Tab":
      case "Escape":
        return;
    }
    const input = event.currentTarget;
    const back =
      list?.parentElement?.getAttribute("dir") === "rtl"
        ? "ArrowRight"
        : "ArrowLeft";
    // From the start of the box the arrow back goes on to Radix, which
    // closes the submenu.
    if (
      event.key === back &&
      input.selectionStart === 0 &&
      input.selectionEnd === 0
    ) {
      return;
    }
    // Every other key is the box's. Let through, a letter would jump to a
    // row by its first letter, and the arrow back would close the submenu
    // from the middle of the text.
    event.stopPropagation();
  };

  return {
    role: "dialog",
    // Radix marks its menus vertical, which a dialog is not.
    "aria-orientation": undefined,
    style: {
      ...(lock &&
        (sheet
          ? // A sheet is the screen's width, and sits on the keyboard.
            {
              minHeight: `min(${lock.height}px, ${SHEET_ROOM})`,
            }
          : {
              minWidth: `min(${lock.width}px, 100dvw - 1rem)`,
              minHeight: `min(${lock.height}px, 100dvh - 1rem)`,
            })),
      ...props.style,
    },
    onFocus: (event: React.FocusEvent<HTMLDivElement>) => {
      props.onFocus?.(event);
      const input = box.current;
      if (event.defaultPrevented || input === null) return;
      if (event.target === input || pressing.current) return;
      const tapped = opener?.current === "touch" || opener?.current === "pen";
      if (sheet && tapped && event.target === event.currentTarget) {
        // A sheet opened by a tap takes the focus itself, for a screen
        // reader, but leaves the box to a tap: the box would raise the
        // on-screen keyboard over the rows. preventDefault() keeps Radix
        // off the first row.
        event.preventDefault();
        return;
      }
      if (event.target === event.currentTarget) {
        // Entered from a key. preventDefault() is what makes Radix skip
        // focusing the first row; the highlight lands on it instead.
        event.preventDefault();
        setHighlight({ id: null, by: "hit", pointed: false });
      } else {
        const row = event.target.closest('[role="option"]');
        if (row !== null && list?.contains(row)) {
          setHighlight({ id: row.id, by: "user", pointed: false });
        }
      }
      input.focus({ preventScroll: true });
    },
    // Hover only, and only with a fine pointer: the box taking the focus
    // raises an on-screen keyboard over the rows.
    onPointerEnter: (event: React.PointerEvent<HTMLDivElement>) => {
      props.onPointerEnter?.(event);
      if (event.defaultPrevented || event.pointerType !== "mouse") return;
      if (finePointer(event.currentTarget)) {
        box.current?.focus({ preventScroll: true });
      }
    },
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      props.onPointerDown?.(event);
      pressedWith.current = event.pointerType;
    },
    /**
     * Pressing anything but the box (a row, the search icon, padding) would
     * move the focus into the submenu, away from where the keys go. A link
     * row pressed with the mouse's left button is the exception: the browser
     * starts a drag of it (onto the bookmarks bar, into another tab) only
     * from a press that moved the focus to it, so the focus goes back once
     * the press is over, on its release or the drag's end.
     */
    onMouseDown: (event: React.MouseEvent<HTMLDivElement>) => {
      props.onMouseDown?.(event);
      if (event.defaultPrevented) return;
      const target = event.target as Element;
      if (target === box.current) return;
      const row = target.closest('[role="option"]');
      const drag =
        row?.matches("a[href]") &&
        event.button === 0 &&
        pressedWith.current === "mouse";
      if (!drag) {
        event.preventDefault();
        return;
      }
      const owner = documentOf(target);
      const held = owner.activeElement;
      pressing.current = true;
      pressOver.current?.abort();
      const over = new AbortController();
      pressOver.current = over;
      const back = () => {
        over.abort();
        pressing.current = false;
        const active = owner.activeElement;
        if (
          isElement(held) &&
          isElement(active) &&
          active.matches('[role="option"]') &&
          list?.contains(active)
        ) {
          held.focus({ preventScroll: true });
        }
      };
      const options = { capture: true, signal: over.signal };
      windowOf(target).addEventListener("mouseup", back, options);
      windowOf(target).addEventListener("dragend", back, options);
    },
    onEscapeKeyDown: (event: KeyboardEvent) => {
      props.onEscapeKeyDown?.(event);
      if (event.defaultPrevented) return;
      // Radix's submenu would close the whole menu, where this one closes
      // alone, as the menu pattern has it.
      event.preventDefault();
      if (isComposing(event)) return;
      if (sheet) {
        sub?.leave();
        return;
      }
      const from = triggerOf(list?.parentElement);
      sub?.setOpen(false);
      from?.focus({ preventScroll: true });
    },
    children: (
      <>
        <FilterBox
          ref={box}
          aria-label={inputLabel}
          expanded
          aria-controls={listId}
          aria-activedescendant={highlight.id ?? undefined}
          placeholder={placeholder}
          value={query}
          onChange={(event) => {
            const text = event.target.value;
            const content = list?.parentElement;
            if (lock === null && text !== "" && content) {
              const { width, height } = content.getBoundingClientRect();
              setLock({ width, height });
            }
            setHighlight((now) => ({
              id: now.id,
              by: "hit",
              pointed: false,
            }));
            setEdits((n) => n + 1);
            onQueryChange(text);
          }}
          onKeyDown={onBoxKeyDown}
        />
        <div
          ref={setList}
          data-slot={slotOf("dropdown-menu-filter-list")}
          id={listId}
          // Named by the dialog it is in, as a sheet's menu is (`sheetProps`).
          role="listbox"
          className={partClass("dropdown-menu-filter-list")}
        >
          <FilterContext.Provider
            value={{
              highlighted: highlight.id,
              fromKeyboard: !highlight.pointed,
              point: (id) => setHighlight({ id, by: "user", pointed: true }),
            }}
          >
            {props.children}
          </FilterContext.Provider>
          {count === 0 && (
            <div
              ref={emptyRow}
              data-slot={slotOf("dropdown-menu-filter-empty")}
              role="presentation"
              className={partClass("dropdown-menu-filter-empty")}
            >
              {empty(query)}
            </div>
          )}
        </div>
        {/* Outside the listbox, which holds options and groups alone. */}
        <FilterStatus
          edits={edits}
          count={count ?? 0}
          empty={emptyRow}
          countLabel={countLabel}
        />
      </>
    ),
  };
}

/**
 * Given `query` and `onQueryChange`, the submenu filters: a filter box over
 * its rows, which the caller filters and passes as children. They are
 * `DropdownMenuItem`, `DropdownMenuCheckboxItem` and
 * `DropdownMenuRadioItem`, with groups, labels and separators between them,
 * but no `DropdownMenuSub` of their own.
 *
 * The focus stays in the box once it has it, so a letter always filters and
 * never jumps to a row: ↑↓, Home and End walk a highlight the box's
 * `aria-activedescendant` follows, Enter clicks the highlighted row, and the
 * arrow back from the start of the box, or Escape, closes this submenu
 * alone. The box takes the focus from a key that enters the submenu or types
 * while it is open, from a mouse entering it, or from a mouse resting on its
 * trigger a moment. Without a fine pointer only a key or a tap on the box
 * gives it the focus, so no on-screen keyboard rises unasked. Each opening
 * starts unfiltered, calling `onQueryChange("")`. When typing in the box
 * rests, a screen reader hears how many rows are left, or the empty state.
 */
function DropdownMenuSubContent({
  className,
  // MenuSubContent hardwires `side` after spreading these through, but both
  // land on the popper underneath. No onCloseAutoFocus override to match
  // DropdownMenuContent's: it hardwires that one to preventDefault(), so the
  // scrolling focus restore never happens here.
  sticky = "always",
  collisionPadding = 8,
  avoidCollisions,
  query,
  onQueryChange,
  placeholder,
  inputLabel,
  empty,
  countLabel,
  ref,
  onKeyDown,
  ...props
}: SubContentProps & DropdownMenuSubFilterProps) {
  const menu = useContext(OpenContext);
  const sub = useContext(SubContext);
  const sheet = menu?.sheet ?? false;
  const filter = useSubFilter(
    query === undefined || onQueryChange === undefined
      ? null
      : { query, onQueryChange, placeholder, inputLabel, empty, countLabel },
    props,
    sheet,
  );
  const titleId = useId();
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const surfaceRef = useComposedRef(ref, setSurface);
  useMenuSheetRoom(surface, sheet);
  useOverlayReturn(surface);
  useKeepClear(surface);
  useFromKeyboard(surface);
  const open = sub?.open ?? false;
  const trigger = sub?.trigger;
  // It takes the place of the sheet its trigger is in, which goes out of sight and reach
  // (dropdown-menu.base.css), and is back before `leave` gives the trigger the focus. Marked, as the one
  // is not inside the other where an app portals it out (UI-771).
  useLayoutEffect(() => {
    const behind = trigger?.current?.closest('[data-form="sheet"]');
    if (!sheet || !open || surface === null || !behind) return;
    behind.setAttribute("data-behind", "");
    return () => behind.removeAttribute("data-behind");
  }, [sheet, open, surface, trigger]);
  // Opened by a tap, Radix leaves the focus on the trigger, which the sheet
  // now hides; a screen reader would be left in a menu no longer shown.
  // Opened by a key in another window, where Radix heard none, the focus is
  // still on the trigger too.
  const elsewhere = menu?.elsewhere ?? null;
  const usingKeys = menu?.usingKeys;
  useLayoutEffect(() => {
    if (surface === null) return;
    const fromKeysElsewhere = elsewhere !== null && usingKeys?.current;
    if (!sheet && !fromKeysElsewhere) return;
    const take = () => {
      if (!surface.contains(surface.ownerDocument.activeElement))
        surface.focus({ preventScroll: true });
    };
    const from = trigger?.current?.closest("[data-radix-menu-content]");
    if (from == null || from.contains(surface)) {
      take();
      return;
    }
    // Portaled out, it is outside to the menu that keeps the focus, and has it taken back at once until
    // Radix has heard of it, a moment after it is drawn.
    surface.addEventListener(FOCUS_IS_ITS, take, { once: true });
    return () => surface.removeEventListener(FOCUS_IS_ITS, take);
  }, [sheet, surface, elsewhere, usingKeys, trigger]);
  // A filtering submenu is named after its trigger.
  const { role: _role, "aria-labelledby": _labelledBy, ...unnamed } = props;
  const title = sheet
    ? (props["aria-label"] ?? nameOf(sub?.trigger.current ?? null))
    : "";
  const back =
    surface?.closest("[dir]")?.getAttribute("dir") === "rtl"
      ? "ArrowRight"
      : "ArrowLeft";
  const style = filter?.style ?? props.style;
  const onEscape = filter
    ? filter.onEscapeKeyDown
    : (event: KeyboardEvent) => {
        props.onEscapeKeyDown?.(event);
        if (event.defaultPrevented || !sheet) return;
        // Radix's closes the whole menu; a sheet's goes back a level.
        event.preventDefault();
        sub?.leave();
      };
  const { held } = useOpenLayer({
    owner: menu?.elsewhere ?? null,
    open,
    modal: false,
    surface: () => surface,
    onEscapeKeyDown: onEscape,
    close: () => menu?.setOpen(false),
  });
  const rows = filter ? filter.children : props.children;
  const sheetForm = sheet
    ? sheetProps({
        title,
        titleId,
        handoff: false,
        bar: (
          <MenuSheetTitleBar
            id={titleId}
            title={title}
            onBack={() => sub?.leave()}
            onClose={() => menu?.setOpen(false)}
          />
        ),
        children: filter ? (
          rows
        ) : (
          <div
            data-slot={slotOf("dropdown-menu-sheet-list")}
            role="menu"
            className={partClass("dropdown-menu-sheet-list")}
          >
            {rows}
          </div>
        ),
      })
    : null;
  return (
    <DropdownMenuPrimitive.SubContent
      data-slot={slotOf("dropdown-menu-sub-content")}
      ref={surfaceRef}
      sticky={sticky}
      collisionPadding={roundedEdgePadding(collisionPadding)}
      avoidCollisions={sheet ? false : avoidCollisions}
      data-filtering={filter ? "" : undefined}
      data-holds-window={holdsWindow(menu)}
      className={clsx(partClass("dropdown-menu-sub-content"), className)}
      {...(filter ? unnamed : props)}
      {...filter}
      onEscapeKeyDown={onEscape}
      style={{ ...held, ...(sheet ? sheetStyle(style) : style) }}
      onKeyDownCapture={(event: React.KeyboardEvent<HTMLDivElement>) => {
        props.onKeyDownCapture?.(event);
        if (menu?.elsewhere) keysElsewhere(event);
      }}
      {...entryElsewhere(menu, filter !== null)}
      {...sheetForm}
      asChild
    >
      <PlainKeys
        as="div"
        onAnyKeyDown={(event: React.KeyboardEvent<HTMLDivElement>) => {
          onKeyDown?.(event);
          if (!sheet || event.defaultPrevented) return;
          if (event.key !== back || isShortcut(event)) return;
          // Radix's own arrow back focuses the trigger at once, while the
          // menu around it is still hidden.
          event.preventDefault();
          sub?.leave();
        }}
      >
        {sheetForm?.children ?? rows}
      </PlainKeys>
    </DropdownMenuPrimitive.SubContent>
  );
}

export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
};
