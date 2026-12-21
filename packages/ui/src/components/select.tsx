"use client";

import "#base/select.css";
import "#look/select.css";
import { clsx } from "clsx";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { Select as SelectPrimitive } from "radix-ui";
import type * as React from "react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { usePortalContainer } from "../lib/portal-container.ts";
import { type PartState, partClass } from "../names/index.ts";
import { type SheetForm, useSheetForm } from "./menu-sheet/form.ts";
import { useMenuSheetRoom } from "./menu-sheet/room.ts";
import { sheetStyle } from "./menu-sheet/sheet-style.ts";
import { useTapOutside } from "./menu-sheet/tap-outside.ts";
import { MenuSheetTitleBar } from "./menu-sheet/title-bar.tsx";
import { useComposedRef } from "./overflow/util.ts";

/** From `Select` to its trigger, which decides the form, and its content. */
const SelectFormContext = createContext<
  | ({
      triggerRef: React.RefObject<HTMLButtonElement | null>;
      open: boolean;
      setOpen: (open: boolean) => void;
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
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root> & SelectControlProps) {
  const [uncontrolled, setUncontrolled] = useState(defaultOpen);
  const open = openProp ?? uncontrolled;
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setUncontrolled(next);
    onOpenChange?.(next);
  };
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const form = useSheetForm(open, triggerRef);
  return (
    <SelectFormContext.Provider
      value={{
        triggerRef,
        open,
        setOpen,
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
        data-slot="select"
        open={open}
        onOpenChange={setOpen}
        {...props}
      />
    </SelectFormContext.Provider>
  );
}

function SelectGroup({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={clsx(partClass("select-group"), className)}
      {...props}
    />
  );
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

/** A field trigger's size, `SelectTrigger`'s and `SelectButton`'s alike. */
type SelectSize = PartState<"select-trigger">["size"];

// The ▾ keeps its size class: a trigger sits in containers not in the contract yet (a toolbar,
// a bar of media controls) that size each svg in them whose class names no size, with a utility
// a look's rule loses to, and the class leaves it out of theirs, as of the trigger's own.
const HELD_ICON_SIZE = "size-4";

/** The ▾ at a field trigger's end. */
const SELECT_ICON = clsx(partClass("select-icon"), HELD_ICON_SIZE);

function SelectTrigger({
  ref,
  className,
  size = "default",
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  /** A control's height, `sm` or the default; on touch a field's, whichever it is. */
  size?: SelectSize;
}) {
  const form = useContext(SelectFormContext);
  const triggerRef = useComposedRef(ref, form?.triggerRef);
  return (
    <SelectPrimitive.Trigger
      ref={triggerRef}
      // A sheet is a dialog around the list.
      aria-haspopup={form?.sheet ? "dialog" : undefined}
      {...form?.control}
      data-slot="select-trigger"
      className={clsx(partClass("select-trigger", { size }), className)}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDownIcon data-slot="select-icon" className={SELECT_ICON} />
      </SelectPrimitive.Icon>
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
      data-slot="select-button"
      data-placeholder={empty ? "" : undefined}
      className={clsx(partClass("select-button", { size }), className)}
    >
      <span data-slot="select-value">{empty ? placeholder : children}</span>
      <ChevronDownIcon
        aria-hidden
        data-slot="select-icon"
        className={SELECT_ICON}
      />
    </button>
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
  onPointerDownOutside,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content> & {
  /**
   * Where the list is portalled. Default: the portal container of the theme root it is opened in
   * (`usePortalContainer`), else `document.body`; an element in fullscreen needs its own.
   */
  container?: React.ComponentProps<typeof SelectPrimitive.Portal>["container"];
}) {
  const fallback = usePortalContainer();
  const form = useContext(SelectFormContext);
  const sheet = form?.sheet ?? false;
  // Aligned to the item, Radix lays the list over the field; a sheet is
  // placed by styles.css over the popper's place instead.
  const position = sheet ? "popper" : positionProp;
  const titleId = useId();
  const [surface, setSurface] = useState<HTMLDivElement | null>(null);
  const surfaceRef = useComposedRef(ref, setSurface);
  useMenuSheetRoom(surface, sheet);
  // Radix's select is always modal.
  const tapOutside = useTapOutside(
    form?.open ?? false,
    () => form?.setOpen(false),
    onPointerDownOutside,
  );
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
  const title = sheet ? (props["aria-label"] ?? form?.name ?? "") : "";
  const labelledBy = title === "" ? undefined : titleId;
  return (
    <SelectPrimitive.Portal container={container ?? fallback}>
      <SelectPrimitive.Content
        data-slot="select-content"
        ref={surfaceRef}
        className={clsx(partClass("select-content", { position }), className)}
        style={sheet ? sheetStyle(style) : style}
        position={position}
        align={align}
        avoidCollisions={sheet ? false : avoidCollisions}
        onPointerDownOutside={tapOutside}
        {...props}
        {...(sheet && {
          "data-form": "sheet",
          // A dialog around the list, named by its title bar.
          role: "dialog",
          "aria-modal": true,
          "aria-label": undefined,
          "aria-labelledby": labelledBy,
        })}
      >
        {sheet ? (
          <MenuSheetTitleBar
            id={titleId}
            title={title}
            onClose={() => form?.setOpen(false)}
          />
        ) : (
          <SelectScrollUpButton />
        )}
        <SelectPrimitive.Viewport
          data-slot="select-viewport"
          className={partClass("select-viewport", { position })}
          {...(sheet && {
            role: "listbox",
            "aria-labelledby": labelledBy,
          })}
        >
          {children}
        </SelectPrimitive.Viewport>
        {/* A finger scrolls the sheet's list itself. */}
        {!sheet && <SelectScrollDownButton />}
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={clsx(partClass("select-label"), className)}
      {...props}
    />
  );
}

// The focus's text colour reaches what is inside an item, the caller's words and icons included,
// through --select-item-lit, as a DropdownMenuItem's highlight does through --menu-item-lit
// (dropdown-menu.tsx): the look sets it on the focused item, and this rule under a container
// query on it colours what is inside. It stays a class rather than a rule of the look's, which
// would lose to the caller's own colours inside the item that the focus's colour is there to
// replace.
const HELD_LIT =
  "[@container_style(--select-item-lit:1)]:[:is(&&&_*)]:text-accent-foreground";

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={clsx(partClass("select-item"), HELD_LIT, className)}
      {...props}
    >
      <span
        data-slot="select-item-indicator"
        className={partClass("select-item-indicator")}
      >
        <SelectPrimitive.ItemIndicator>
          <CheckIcon />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText data-slot="select-item-text">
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
      data-slot="select-separator"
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
      data-slot="select-scroll-up-button"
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
      data-slot="select-scroll-down-button"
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
