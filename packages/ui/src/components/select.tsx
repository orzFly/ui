"use client";

import "#base/select.css";
import "#look/select.css";
import { clsx } from "clsx";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { Select as SelectPrimitive } from "radix-ui";
import type * as React from "react";
import {
  Children,
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Direction } from "../lib/direction.ts";
import { asksForList } from "../lib/keyboard.ts";
import { isElement, lockScroll, otherDocument } from "../lib/other-window.ts";
import { usePageHold } from "../lib/page-hold.ts";
import { usePortalContainer } from "../lib/portal-container.ts";
import {
  useGivenDirection,
  useStandingDirection,
} from "../lib/standing-direction.ts";
import { useStandingListeners } from "../lib/standing-listeners.ts";
import { steady } from "../lib/steady-rect.ts";
import { useKeepClear } from "../lib/toast-clearance.ts";
import { type PartState, partClass, sel, slotOf } from "../names/index.ts";
import { PlainKeys } from "./arrow-group/plain-keys.tsx";
import { MenuSheetEdge } from "./dialog/bar-edges.tsx";
import {
  keysElsewhere,
  LIST,
  useBlurElsewhere,
  usePressOutsideElsewhere,
} from "./dropdown-menu/elsewhere.ts";
import { useFromKeyboard } from "./dropdown-menu/from-keyboard.ts";
import { type SheetForm, useSheetForm } from "./menu-sheet/form.ts";
import { FreeThisWindow } from "./menu-sheet/free-this-window.ts";
import { onceHeard } from "./menu-sheet/heard-press.ts";
import { useOpenLayer } from "./menu-sheet/open-layers.ts";
import { usePressOutside } from "./menu-sheet/press-outside.ts";
import { useMenuSheetRoom } from "./menu-sheet/room.ts";
import { sheetStyle } from "./menu-sheet/sheet-style.ts";
import { useTapOutside } from "./menu-sheet/tap-outside.ts";
import { MenuSheetTitleBar } from "./menu-sheet/title-bar.tsx";
import { useComposedRef } from "./overflow/util.ts";

/** From `Select` to its trigger, which decides the form, and its content. */
const SelectFormContext = createContext<
  | ({
      triggerRef: React.RefObject<HTMLButtonElement | null>;
      /** The last press on the trigger, which opens the list. */
      press: React.RefObject<PointerEvent | null>;
      /** Whether the last thing the trigger took was a key: its list focuses an item either way. */
      fromKeyboard: React.RefObject<boolean>;
      open: boolean;
      setOpen: (open: boolean) => void;
      /** The list's within its sheet. */
      listId: string;
      /** The other window's document the select is in; `null` in this one. */
      elsewhere: Document | null;
      /** The direction the app gave it, which alone its trigger has a `dir` from. */
      given: Direction | undefined;
      control: SelectControlProps;
    } & SheetForm)
  | null
>(null);

/** What names a select, which `Select` hands its trigger. */
type SelectControlProps = Pick<
  React.ComponentProps<"button">,
  "id" | "aria-labelledby" | "aria-describedby" | "aria-invalid"
>;

/**
 * On a phone, narrower than `md` with no fine pointer at the trigger, the
 * list opens as a sheet from the bottom edge, the whole width, under a title
 * bar naming it after the trigger's label, with a close button.
 *
 * `id` and the `aria-` props that name, describe and mark a control go to its
 * trigger, under any the trigger sets itself, so a `Field` wires a `Select` as
 * it wires an input.
 */
function Select({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  id,
  "aria-labelledby": labelledBy,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  dir,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root> & SelectControlProps) {
  useStandingListeners();
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = openProp ?? uncontrolled;
  // Set while this window loses the focus, as the list's own window, the
  // other, takes it: Radix closes the list on that, which it must not.
  const thisWindowBlurring = useRef(false);
  const setOpen = (next: boolean) => {
    if (!next && thisWindowBlurring.current) return;
    if (openProp === undefined) setUncontrolled(next);
    onOpenChange?.(next);
  };
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const press = useRef<PointerEvent | null>(null);
  const [elsewhere, setElsewhere] = useState<Document | null>(null);
  useLayoutEffect(() => {
    const found = otherDocument(triggerRef.current);
    if (found !== elsewhere) setElsewhere(found);
  });
  useBlurElsewhere(
    elsewhere,
    open,
    thisWindowBlurring,
    () => setOpen(false),
    SHUT_BY,
  );
  // Radix holds this window's page still under a list, wherever the list is.
  // The list's own is held here; `FreeThisWindow` lets go of this one.
  useLayoutEffect(() => {
    if (elsewhere !== null && open) return lockScroll(elsewhere);
  }, [elsewhere, open]);
  const fromKeyboard = useRef(false);
  const listId = useId();
  const form = useSheetForm(open, triggerRef);
  const given = useGivenDirection(dir);
  const standing = useStandingDirection(open, () => triggerRef.current);
  return (
    <SelectFormContext.Provider
      value={{
        triggerRef,
        press,
        fromKeyboard,
        open,
        setOpen,
        listId,
        elsewhere,
        given,
        control: {
          id,
          "aria-labelledby": labelledBy,
          "aria-describedby": describedBy,
          "aria-invalid": invalid,
        },
        ...form,
      }}
    >
      <SelectPrimitive.Root
        data-slot={slotOf("select")}
        open={open}
        onOpenChange={onceHeard(press, setOpen)}
        dir={given ?? standing}
        {...props}
      />
    </SelectFormContext.Provider>
  );
}

/** What of its window closes a list, as Radix has it in this one. */
const SHUT_BY = ["blur", "resize"] as const;

/**
 * The mouse press that opens a list ends over the option laid on the field,
 * and an option takes a release for a choice. Radix drops that release by
 * this window's document alone, so in another window the list shut again on
 * it (UI-607). There this does, as Radix would: a release within 10px of the
 * press picks nothing, and one further off, outside the list, shuts it.
 */
function dropReleaseElsewhere(
  press: React.PointerEvent<HTMLElement>,
  shut: () => void,
) {
  const owner = otherDocument(press.currentTarget);
  if (owner === null || press.pointerType !== "mouse") return;
  const { clientX, clientY } = press;
  owner.addEventListener(
    "pointerup",
    (event) => {
      const near =
        Math.abs(event.clientX - clientX) <= 10 &&
        Math.abs(event.clientY - clientY) <= 10;
      if (near) event.preventDefault();
      else if (
        !isElement(event.target) ||
        event.target.closest(sel("orz-select-content")) === null
      )
        shut();
    },
    { capture: true, once: true },
  );
}

function SelectGroup({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return (
    <SelectPrimitive.Group
      data-slot={slotOf("select-group")}
      className={clsx(partClass("select-group"), className)}
      {...props}
    />
  );
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return (
    <SelectPrimitive.Value data-slot={slotOf("select-value")} {...props} />
  );
}

/** A field trigger's size, `SelectTrigger`'s and `SelectButton`'s alike. */
type SelectSize = PartState<"select-trigger">["size"];

/** The ▾ at a field trigger's end. */
const SELECT_ICON = partClass("select-icon");

function SelectTrigger({
  ref,
  className,
  size = "default",
  onKeyDown,
  onKeyDownCapture,
  onPointerDownCapture,
  onPointerDown,
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  /** A control's height, `sm` or the default; on touch a field's, whichever it is. */
  size?: SelectSize;
}) {
  const form = useContext(SelectFormContext);
  const triggerRef = useComposedRef(ref, form?.triggerRef, steady);
  const heard = (key: boolean) => {
    if (form) form.fromKeyboard.current = key;
  };
  return (
    <SelectPrimitive.Trigger
      ref={triggerRef}
      // A sheet is a dialog around the list. The list has no name but the
      // dialog's, which it may as long as a combobox names it as its own.
      aria-haspopup={form?.sheet ? "dialog" : undefined}
      {...(form?.sheet && form.open && { "aria-controls": form.listId })}
      {...form?.control}
      // In place of Radix's own, which with none given is a guess.
      dir={form?.given}
      data-slot={slotOf("select-trigger")}
      className={clsx(partClass("select-trigger", { size }), className)}
      onKeyDownCapture={(event) => {
        onKeyDownCapture?.(event);
        heard(true);
      }}
      onPointerDownCapture={(event) => {
        onPointerDownCapture?.(event);
        heard(false);
      }}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        if (form) form.press.current = event.nativeEvent;
        if (!event.defaultPrevented)
          dropReleaseElsewhere(event, () => form?.setOpen(false));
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
        <SelectPrimitive.Icon asChild>
          <ChevronDownIcon
            data-slot={slotOf("select-icon")}
            className={SELECT_ICON}
          />
        </SelectPrimitive.Icon>
      </PlainKeys>
    </SelectPrimitive.Trigger>
  );
}

/**
 * A button drawn as a `SelectTrigger`, for a field whose list is another
 * component's, a `FilterMenu`'s: in a form it lines up with the fields
 * beside it, on touch too. Its children are the value;
 * `placeholder`, muted, stands in while there is none.
 */
function SelectButton({
  className,
  size = "default",
  placeholder,
  children,
  ...props
}: Omit<React.ComponentProps<"button">, "placeholder"> & {
  size?: SelectSize;
  placeholder?: React.ReactNode;
}) {
  const empty =
    children === undefined ||
    children === null ||
    children === false ||
    children === "";
  return (
    <button
      type="button"
      {...props}
      // Its own, over the slot a trigger it is given to names it by.
      data-slot={slotOf("select-button")}
      data-placeholder={empty ? "" : undefined}
      className={clsx(partClass("select-button", { size }), className)}
    >
      <span data-slot={slotOf("select-value")}>
        {empty ? placeholder : children}
      </span>
      <ChevronDownIcon
        aria-hidden
        data-slot={slotOf("select-icon")}
        className={SELECT_ICON}
      />
    </button>
  );
}

type ViewportProps = React.ComponentProps<typeof SelectPrimitive.Viewport>;

/**
 * Radix's, without the `<style>` it draws beside itself, which hides the scroll bar and is in
 * select.base.css instead. Its rules name an attribute alone, and Firefox, which goes by the classes and
 * the tags a new stylesheet names, worked the style of every element on the page out anew as a list
 * opened, and again as it closed (UI-731). Radix has no switch for it.
 */
function Viewport({ ref = null, ...props }: ViewportProps) {
  const { render } = SelectPrimitive.Viewport as unknown as {
    render?: (
      props: ViewportProps,
      ref: ViewportProps["ref"] | null,
    ) => React.ReactElement<React.PropsWithChildren>;
  };
  // In a Radix to come that is no `forwardRef`, as Radix draws it.
  if (render === undefined)
    return <SelectPrimitive.Viewport ref={ref} {...props} />;
  return Children.toArray(render(props, ref).props.children).filter(
    (child) => !isValidElement(child) || child.type !== "style",
  );
}

function SelectContent({
  ref,
  className,
  style,
  children,
  position: positionProp = "item-aligned",
  align = "center",
  avoidCollisions,
  container,
  onPointerDownCapture,
  onPointerDownOutside,
  onKeyDown,
  onKeyDownCapture,
  onFocus,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content> & {
  /**
   * Whether the list lies over its field, the picked option on it (`item-aligned`, the default), or
   * under it (`popper`). In another window it opens under it either way.
   */
  position?: "item-aligned" | "popper";
  /**
   * Where the list is portalled. Default: the portal container of the theme root it is opened in
   * (`usePortalContainer`), else `document.body`; an element in fullscreen needs its own.
   */
  container?: React.ComponentProps<typeof SelectPrimitive.Portal>["container"];
}) {
  const fallback = usePortalContainer();
  const form = useContext(SelectFormContext);
  const sheet = form?.sheet ?? false;
  // Aligned to the item, Radix lays the list over the field, by this window's
  // height: in another window it stood outside it, so there it opens under the
  // field (UI-624). A sheet is placed by menu-sheet.base.css over the popper's
  // place instead.
  const position = sheet || form?.elsewhere ? "popper" : positionProp;
  const titleId = useId();
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const surfaceRef = useComposedRef(ref, setSurface);
  useMenuSheetRoom(surface, sheet);
  useKeepClear(surface);
  useFromKeyboard(surface, form?.fromKeyboard);
  // Radix's select is always modal, and keeps the page from the pointer until its list has left the
  // page, where a menu lets go once it is told to close: a sheet slides away in between, and a page
  // let go of first was styled anew as the sheet set off, and again once it had gone.
  const [onPage, setOnPage] = useState(false);
  usePageHold((form?.open ?? false) || onPage, container ?? fallback, surface);
  const close = () => form?.setOpen(false);
  const { layer, held } = useOpenLayer({
    owner: otherDocument(container ?? fallback),
    open: form?.open ?? false,
    modal: true,
    surface: () => surface,
    onEscapeKeyDown: props.onEscapeKeyDown,
    close,
  });
  const tapOutside = useTapOutside(
    form?.open ?? false,
    close,
    onPointerDownOutside,
  );
  usePressOutsideElsewhere(surface, form, tapOutside);
  const pressedInside = usePressOutside({
    layer,
    open: form?.open === true && layer.owner === null,
    atOnce: true,
    onPointerDownOutside: tapOutside,
    close,
  });
  // Radix brings the picked item just into view; in a sheet, as tall as the
  // screen allows, it stands in the middle, the choices around it.
  useEffect(() => {
    if (!sheet || surface === null) return;
    const frame = requestAnimationFrame(() => {
      surface
        .querySelector('[role="option"][data-state="checked"]')
        ?.scrollIntoView?.({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [sheet, surface]);
  const entered = useRef<HTMLElement | null>(null);
  const title = sheet ? (props["aria-label"] ?? form?.name ?? "") : "";
  const labelledBy = title === "" ? undefined : titleId;
  return (
    <SelectPrimitive.Portal container={container ?? fallback}>
      <SelectPrimitive.Content
        data-slot={slotOf("select-content")}
        ref={surfaceRef}
        className={clsx(partClass("select-content", { position }), className)}
        style={{ ...held, ...(sheet ? sheetStyle(style) : style) }}
        position={position}
        align={align}
        avoidCollisions={sheet ? false : avoidCollisions}
        onPointerDownCapture={(event) => {
          onPointerDownCapture?.(event);
          pressedInside(event);
        }}
        onPointerDownOutside={tapOutside}
        onKeyDownCapture={(event) => {
          onKeyDownCapture?.(event);
          const list = event.currentTarget;
          if (otherDocument(list) === null) return;
          keysElsewhere(event, LIST);
          scrollToEdge(list);
        }}
        onFocus={(event) => {
          onFocus?.(event);
          // Opening, Radix gives the focus to the picked option, then, by this
          // window's focus, which has not moved, to the list as well (UI-623).
          const list = event.currentTarget;
          if (otherDocument(list) === null || entered.current === list) return;
          if (event.target !== list) return;
          entered.current = list;
          const from = event.relatedTarget;
          if (isElement(from) && from.matches(LIST.items)) from.focus();
        }}
        {...props}
        {...(sheet && {
          "data-form": "sheet",
          // A dialog around the list, named by its title bar.
          role: "dialog",
          "aria-modal": true,
          "aria-label": undefined,
          "aria-labelledby": labelledBy,
        })}
        asChild
      >
        <PlainKeys as="div" onAnyKeyDown={onKeyDown}>
          {sheet ? (
            <MenuSheetTitleBar id={titleId} title={title} onClose={close} />
          ) : (
            <SelectScrollUpButton />
          )}
          <Viewport
            data-slot={slotOf("select-viewport")}
            className={partClass("select-viewport", { position })}
            // Not named again: the focus goes to an option, and a screen reader
            // says what holds it from the outside in.
            {...(sheet && { role: "listbox", id: form?.listId })}
          >
            {children}
          </Viewport>
          {/* A finger scrolls the sheet's list itself. */}
          {!sheet && <SelectScrollDownButton />}
          {form?.elsewhere && <FreeThisWindow locked={form.open} />}
          <WhileOnPage opened={form?.open ?? false} onChange={setOnPage} />
          {sheet && (
            <MenuSheetEdge
              open={form?.open ?? false}
              surface={surface}
              into={container ?? fallback}
            />
          )}
        </PlainKeys>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

/**
 * Says while a list that was opened is on the page: it stands in the list, and
 * leaves with it. (A closed select draws its options still, on no page: there
 * it is another, which was never open.)
 */
function WhileOnPage({
  opened,
  onChange,
}: {
  opened: boolean;
  onChange: (onPage: boolean) => void;
}) {
  useEffect(() => {
    if (!opened) return;
    onChange(true);
  }, [opened, onChange]);
  useEffect(() => () => onChange(false), [onChange]);
  return null;
}

/**
 * Scrolls a list whose first or last option has the focus to its very edge, as
 * Radix does in this window: its padding is in sight, and no scroll button.
 */
function scrollToEdge(list: HTMLElement) {
  const viewport = list.querySelector("[data-radix-select-viewport]");
  const options = [...list.querySelectorAll(LIST.items)];
  const at = options.indexOf(list.ownerDocument.activeElement as Element);
  if (viewport === null || at === -1) return;
  if (at === 0) viewport.scrollTop = 0;
  if (at === options.length - 1) viewport.scrollTop = viewport.scrollHeight;
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot={slotOf("select-label")}
      className={clsx(partClass("select-label"), className)}
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot={slotOf("select-item")}
      className={clsx(partClass("select-item"), className)}
      {...props}
    >
      <span
        data-slot={slotOf("select-item-indicator")}
        className={partClass("select-item-indicator")}
      >
        <SelectPrimitive.ItemIndicator>
          <CheckIcon />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText data-slot={slotOf("select-item-text")}>
        {children}
      </SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot={slotOf("select-separator")}
      className={clsx(partClass("select-separator"), className)}
      {...props}
    />
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot={slotOf("select-scroll-up-button")}
      className={clsx(partClass("select-scroll-up-button"), className)}
      {...props}
    >
      <ChevronUpIcon />
    </SelectPrimitive.ScrollUpButton>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot={slotOf("select-scroll-down-button")}
      className={clsx(partClass("select-scroll-down-button"), className)}
      {...props}
    >
      <ChevronDownIcon />
    </SelectPrimitive.ScrollDownButton>
  );
}

export {
  Select,
  SelectButton,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
