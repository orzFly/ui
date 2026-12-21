"use client";

import "#base/select.css";
import "#look/select.css";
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
import { cn } from "../lib/utils.ts";
import { cls } from "../names/index.ts";
import { MENU_GROUP_LABEL } from "./group-label.ts";
import { MENU_SHEET, MENU_SHEET_LIST } from "./menu-sheet/classes.ts";
import { type SheetForm, useSheetForm } from "./menu-sheet/form.ts";
import { useMenuSheetRoom } from "./menu-sheet/room.ts";
import { useTapOutside } from "./menu-sheet/tap-outside.ts";
import { MenuSheetTitleBar } from "./menu-sheet/title-bar.tsx";
import { useComposedRef } from "./overflow/util.ts";
import { ROW_ICONS } from "./row-icons.ts";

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
      className={cn("scroll-my-1", className)}
      {...props}
    />
  );
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

/**
 * A field's trigger, `SelectTrigger`'s and `SelectButton`'s alike. Raised, as
 * a button is: it is pressed to choose, where a field is typed into. The
 * value is one line. A small avatar is as tall as a small trigger, and fills
 * even a default one's room inside its border and bevel, so an avatar the
 * chosen item shows is drawn at the line's height, as QueryBox's lead draws
 * one, whatever size the item gave it.
 */
const SELECT_TRIGGER =
  "relative flex w-fit items-center justify-between gap-1.5 rounded-control border border-key-edge bg-key py-2 pr-2 pl-2.5 text-ui shadow-raised hover:bg-key-hover whitespace-nowrap transition-colors outline-none select-none focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive data-placeholder:text-muted-foreground data-[size=default]:h-control data-[size=sm]:h-control-sm touch:h-field-touch data-[size=sm]:rounded-[min(var(--radius-control),8px)] *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 touch:hit-area touch:text-base";

/** The ▾ at a field trigger's end. */
const SELECT_ICON = "pointer-events-none size-4 text-muted-foreground";

function SelectTrigger({
  ref,
  className,
  size = "default",
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: "sm" | "default";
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
      data-size={size}
      className={cn(cls("orz-select-trigger"), SELECT_TRIGGER, className)}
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
  size?: "sm" | "default";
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
      data-size={size}
      data-placeholder={empty ? "" : undefined}
      className={cn(cls("orz-select-button"), SELECT_TRIGGER, className)}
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

/**
 * The list, floating or a sheet, hands its own colour down as the ground, as a popover does:
 * portalled to the page's root, it would otherwise hand down the page's, and what mixes its
 * fill with the ground, a tag, came out a step darker.
 */
const SELECT_GROUND = "[--background:var(--popover)]";

const FLOATING_SELECT =
  "relative z-50 max-h-(--radix-select-content-available-height) min-w-36 origin-(--radix-select-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-overlay bg-popover text-popover-foreground shadow-menu ring-1 ring-border duration-(--duration-overlay) transition-none data-[align-trigger=true]:animate-none data-[side=bottom]:slide-in-from-top-overlay data-[side=left]:slide-in-from-right-overlay data-[side=right]:slide-in-from-left-overlay data-[side=top]:slide-in-from-bottom-overlay data-open:animate-in data-open:fade-in-0 data-open:zoom-in-(--overlay-zoom) data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-(--overlay-zoom)";

function SelectContent({
  ref,
  className,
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
        data-align-trigger={position === "item-aligned"}
        ref={surfaceRef}
        className={
          sheet
            ? cn(className, MENU_SHEET, SELECT_GROUND)
            : cn(
                FLOATING_SELECT,
                SELECT_GROUND,
                position === "popper" &&
                  "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
                className,
              )
        }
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
          data-position={position}
          className={
            sheet
              ? MENU_SHEET_LIST
              : // Padded as a menu is.
                "p-1 data-[position=popper]:h-(--radix-select-trigger-height) data-[position=popper]:w-full data-[position=popper]:min-w-(--radix-select-trigger-width)"
          }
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
      // Set in as far as the items' words.
      className={cn(MENU_GROUP_LABEL, className)}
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
      data-slot="select-item"
      className={cn(
        // The focus's text colour reaches what is inside through
        // --select-item-lit, as a DropdownMenuItem's highlight does through
        // --menu-item-lit.
        "relative flex w-full cursor-default items-center gap-1.5 rounded-item py-1 pr-8 min-h-row touch:min-h-touch pl-1.5 text-ui outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:state-cue not-data-[variant=destructive]:focus:[--select-item-lit:1] [@container_style(--select-item-lit:1)]:[:is(&&&_*)]:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        ROW_ICONS,
        className,
      )}
      {...props}
    >
      <span
        data-slot="select-item-indicator"
        className="pointer-events-none absolute right-2 flex size-4 items-center justify-center"
      >
        <SelectPrimitive.ItemIndicator>
          <CheckIcon className="pointer-events-none" />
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
      className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)}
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
      className={cn(
        "z-10 flex cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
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
      className={cn(
        "z-10 flex cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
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
