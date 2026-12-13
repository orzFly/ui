import { ChevronDownIcon } from "lucide-react";
import * as React from "react";

import { documentOf } from "../lib/other-window.ts";
import { cn } from "../lib/utils.ts";
import { Button } from "./button.tsx";
import { ItemsOffContext } from "./dropdown-menu/off.ts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu.tsx";
import { CommandTooltip, RovingItem } from "./toolbar/command.tsx";
import {
  COUNT,
  FLAT,
  type ToolbarSize,
  textSize,
  textType,
} from "./toolbar/look.ts";
import { OverflowLabel } from "./toolbar/overflow.tsx";
import {
  OUT_OF_FLOW,
  outerHeight,
  outerWidth,
  slotProps,
  ToolbarItemContext,
  type ToolbarPriority,
  useComposedRef,
  useToolbarUnit,
} from "./toolbar/store.ts";

// The keys are as tall as a button of the same size in every style, and on
// touch a field's height, as every button is there, so a run of them lines
// up with the buttons and fields beside it; on a toolbar
// they also take the commands' type and their icons' size, so the box drawn
// at rest is no taller than the box a hover draws beside it. A column short
// of room (a menu's header over its list) would otherwise squeeze the keys to
// their words' height, which no button beside them is.
const TRACK: Record<ToolbarSize, string> = {
  xs: "h-control-xs min-h-control-xs touch:h-field-touch touch:min-h-field-touch raymond:p-0",
  sm: "h-control-sm min-h-control-sm touch:h-field-touch touch:min-h-field-touch raymond:p-0",
  default:
    "h-control min-h-control touch:h-field-touch touch:min-h-field-touch raymond:p-0",
};
const ICON: Record<ToolbarSize, string> = {
  xs: "[&_svg]:size-3",
  sm: "[&_svg]:size-3.5",
  default: "[&_svg]:size-4",
};
const OFF_BAR_TYPE: Record<ToolbarSize, string> = {
  xs: "text-ui-sm [&_svg]:size-3",
  sm: "text-ui-sm [&_svg]:size-3.5",
  default: "text-ui-sm [&_svg]:size-3.5",
};

// A segment's intent stands a status colour in for the primary, as a
// Button's does. At rest the segment stays a grey key, its icon in the
// colour; chosen, it is held in the colour's tint, edged further into the
// colour than a secondary button is, as a held key's edge steps toward the
// words, its words the colour's ink.
const INTENT = {
  success: "[--primary:var(--success)]",
  warning: "[--primary:var(--warning)]",
  danger: "[--primary:var(--destructive)]",
} as const;
// The icon is the caller's, with nothing a rule over the segment's state could name but its
// type, which reached every svg under any element whose `aria-pressed` changed: the state sets
// --segment-rest, and one rule under a container query on it colours the icon.
const INTENT_LOOK =
  "not-aria-pressed:[--segment-rest:1] [@container_style(--segment-rest:1)]:[&&_svg]:text-primary aria-pressed:border-tint-held-edge aria-pressed:bg-tint-chosen aria-pressed:text-tint-ink";

// Each mode is a key, as a button is, the keys joined edge over edge so one
// line parts two; the chosen one is held down, as a toggle that is on is, its
// edge drawn over its neighbours'. Grey: the primary's tint would read as the
// secondary button, an action. On touch at least the touch spacing wide: the
// segments join, so room beside one would part them, and one holding only an
// icon would share a tap. Under raymond flat until the pointer raises it by a
// pixel, and the held one sunk by a pixel over the face dithered with its
// highlight, as a latched toolbar button is; all in the window text. Its
// words stay on one line, as a button's do: wrapped, they would overflow the
// key's one height, and a toolbar squeezing the run would measure it as
// fitting rather than fold it into a dropdown.
const KEY =
  "relative inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-none border border-key-edge bg-key px-2.5 text-foreground shadow-raised outline-none transition-colors not-first:-ms-px first:rounded-s-control last:rounded-e-control focus-visible:z-2 focus-visible:focus-ring disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:shrink-0 touch:hit-area touch:min-w-touch raymond:border-0 raymond:text-foreground raymond:transition-none raymond:[--focus-offset:-3px] raymond:disabled:opacity-100 raymond:disabled:text-(--3d-shadow) raymond:disabled:[text-shadow:1px_1px_var(--3d-highlight)]";
/** A segment, held while it is the value. */
const PRESSED_KEY =
  "enabled:not-aria-pressed:hover:bg-key-hover aria-pressed:z-1 aria-pressed:border-key-held-edge aria-pressed:bg-key-held aria-pressed:shadow-pressed raymond:enabled:not-aria-pressed:hover:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_-1px_var(--3d-shadow)] raymond:aria-pressed:bg-(--3d-highlight) raymond:aria-pressed:bg-[conic-gradient(var(--3d-face)_25%,transparent_0_50%,var(--3d-face)_0_75%,transparent_0)] raymond:aria-pressed:bg-size-[2px_2px] raymond:aria-pressed:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)]";
/** The menu's key, held while its menu is open. */
const OPEN_KEY =
  "enabled:not-data-[state=open]:hover:bg-key-hover data-[state=open]:z-1 data-[state=open]:border-key-held-edge data-[state=open]:bg-key-held data-[state=open]:shadow-pressed raymond:enabled:not-data-[state=open]:hover:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_-1px_var(--3d-shadow)] raymond:data-[state=open]:bg-(--3d-highlight) raymond:data-[state=open]:bg-[conic-gradient(var(--3d-face)_25%,transparent_0_50%,var(--3d-face)_0_75%,transparent_0)] raymond:data-[state=open]:bg-size-[2px_2px] raymond:data-[state=open]:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)]";

// A run with a menu: the segments share the room as ever, and the menu's key
// stays as narrow as its chevron.
const WITH_MENU = "grid-cols-[repeat(var(--segments),auto)_min-content]";

/** Off a toolbar, small type; on one, the bar's type. */
const keyType = (inToolbar: boolean, size: ToolbarSize) =>
  inToolbar ? [textType(size), ICON[size]] : OFF_BAR_TYPE[size];

/** A run's menu as a toolbar draws it: its items, and whether they are disabled. */
interface RunMenu {
  items: React.ReactNode;
  disabled: boolean;
}

interface Segment {
  label: React.ReactNode;
  disabled: boolean;
  intent: keyof typeof INTENT | undefined;
  el: HTMLElement | null;
  /** Its words as last drawn, which the dropdown's button names it by. */
  text: string;
}

const SegmentedControlContext = React.createContext<{
  value: string | undefined;
  onPress: (value: string) => void;
  /** On a toolbar's bar: each segment is one of its arrow-key stops. */
  roving: boolean;
  /** On a toolbar: a segment takes the bar's type. */
  inToolbar: boolean;
  size: ToolbarSize;
  /** The whole run is disabled. */
  disabled: boolean;
  /** Writes a segment in, or its latest label and state. */
  register: (value: string, segment: Segment) => void;
  unregister: (value: string) => void;
  /**
   * Tells the run it ends in a menu, `null` once the menu is gone. On a
   * toolbar it hands over the menu's items and whether the menu is disabled,
   * for the dropdown and the ⋯ menu the run may collapse to; off one, `true`.
   */
  setMenu: (menu: RunMenu | true | null) => void;
}>({
  value: undefined,
  onPress: () => {},
  roving: false,
  inToolbar: false,
  size: "default",
  disabled: false,
  register: () => {},
  unregister: () => {},
  setMenu: () => {},
});

/**
 * One of two or three modes of a tool, side by side, the pressed one marked: a hex editor's
 * typing mode, a light or dark switch. It acts the moment one is pressed. Name it with
 * `aria-label`; `value` with `onValueChange` controls it, `defaultValue` leaves it to itself.
 *
 * A setting that changes one of the choices, rather than being one, goes in a
 * `SegmentedControlMenu` at the end of the run.
 *
 * In a `Toolbar` it takes the bar's `size`, as tall as its commands and in their type. Short
 * of room there it becomes a dropdown of its value (`collapse="dropdown"`),
 * then a group of radio items in the ⋯ menu; `collapse="overflow"` skips the dropdown, and
 * `"never"` keeps it whole on the bar.
 */
function SegmentedControl({
  value: controlled,
  defaultValue,
  onValueChange,
  size: given,
  collapse = "dropdown",
  priority,
  toolbarActive = false,
  className,
  children,
  ref,
  ...props
}: Omit<React.ComponentProps<"fieldset">, "defaultValue"> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /**
   * Its height, one of a `Button`'s text sizes (`xs`, `sm`, `default`), in
   * every style: give it the size of the buttons and fields in its row. In a
   * `Toolbar` it defaults to the bar's size, and to `default` elsewhere.
   */
  size?: ToolbarSize;
  /** In a `Toolbar`, how it gives up room. Outside one it is ignored. */
  collapse?: "dropdown" | "overflow" | "never";
  /** In a `Toolbar`, how soon it gives up room. */
  priority?: ToolbarPriority;
  /**
   * In a `Toolbar`, its value is set away from its default: it leaves the
   * bar last within its `priority`, and is counted on the ⋯ while it is in
   * there. Outside one it is ignored.
   */
  toolbarActive?: boolean;
}) {
  const [own, setOwn] = React.useState(defaultValue);
  const value = controlled ?? own;
  const onPress = React.useCallback(
    (next: string) => {
      setOwn(next);
      onValueChange?.(next);
    },
    [onValueChange],
  );
  const segments = React.useRef(new Map<string, Segment>());
  const [, setVersion] = React.useState(0);
  /** Every element a segment has been drawn as, to know one gone with the focus. */
  const segmentEls = React.useRef(new WeakSet<Element>());
  const register = React.useCallback((key: string, segment: Segment) => {
    const was = segments.current.get(key);
    segments.current.set(key, segment);
    if (segment.el) segmentEls.current.add(segment.el);
    // Re-rendered only when what the dropdown shows changes: the label is
    // new on every render, its text is not.
    if (
      was?.disabled !== segment.disabled ||
      was?.intent !== segment.intent ||
      was?.text !== segment.text
    ) {
      setVersion((v) => v + 1);
    }
  }, []);
  const unregister = React.useCallback((key: string) => {
    if (segments.current.delete(key)) setVersion((v) => v + 1);
  }, []);
  const [menu, setMenuState] = React.useState<RunMenu | true | null>(null);
  // Called in every layout effect of the menu's: a menu that has not changed
  // keeps its object, so the run does not render again for it.
  const setMenu = React.useCallback((next: RunMenu | true | null) => {
    setMenuState((was) =>
      next !== null &&
      next !== true &&
      was !== null &&
      was !== true &&
      was.items === next.items &&
      was.disabled === next.disabled
        ? was
        : next,
    );
  }, []);

  const item = React.useContext(ToolbarItemContext);
  const name = props["aria-label"];
  // The fieldset disables its segments, and the dropdown's button inside it,
  // but not the choices drawn in a menu, which stand outside it.
  const off = props.disabled === true;
  const choices = () =>
    [...segments.current.entries()].map(([key, segment]) => (
      <DropdownMenuRadioItem
        key={key}
        value={key}
        intent={segment.intent}
        disabled={off || segment.disabled}
      >
        {segment.label}
      </DropdownMenuRadioItem>
    ));
  // The run's menu follows its choices, wherever the run has collapsed to,
  // disabled with the run or on its own: its items, like the choices, stand
  // outside the fieldset there.
  const menuItems = () =>
    menu !== null &&
    menu !== true && (
      <>
        <DropdownMenuSeparator />
        <ItemsOffContext.Provider value={off || menu.disabled}>
          {menu.items}
        </ItemsOffContext.Provider>
      </>
    );
  const probe = React.useRef<HTMLButtonElement>(null);
  const items = React.useRef<HTMLDivElement>(null);
  const unit = useToolbarUnit({
    enabled: item?.surface !== "overflow",
    meta: {
      priority: collapse === "never" ? "pin" : priority,
      active: toolbarActive,
      overflowable: collapse !== "never",
      group: true,
      renderOverflow: () => (
        <>
          {name && <OverflowLabel active={toolbarActive}>{name}</OverflowLabel>}
          <DropdownMenuRadioGroup
            aria-label={name}
            value={value ?? ""}
            onValueChange={onPress}
          >
            {choices()}
          </DropdownMenuRadioGroup>
          {menuItems()}
        </>
      ),
    },
    measure: (view, el) => ({
      ...(view === "dropdown" && items.current
        ? {
            width: outerWidth(items.current),
            // Its segments', held out of sight behind the dropdown.
            height: Math.max(outerHeight(el), outerHeight(items.current)),
          }
        : {}),
      dropdownWidth:
        collapse === "dropdown" && probe.current
          ? outerWidth(probe.current)
          : undefined,
    }),
  });
  const composed = useComposedRef(ref, unit.ref);
  const inToolbar = unit.registered;
  const dropdown = inToolbar && unit.view === "dropdown";
  const overflowed = unit.view === "overflow";
  const size = given ?? unit.internal?.size ?? "default";
  const context = React.useMemo(
    () => ({
      value,
      onPress,
      roving: inToolbar && !dropdown,
      inToolbar,
      size,
      disabled: off,
      register,
      unregister,
      setMenu,
    }),
    [
      value,
      onPress,
      inToolbar,
      dropdown,
      size,
      off,
      register,
      unregister,
      setMenu,
    ],
  );
  const current = value === undefined ? undefined : segments.current.get(value);
  const currentText = current?.text ?? "";

  // The dropdown's button and menu, kept once they have gone, so as to learn
  // that they held the focus.
  const dropdownButton = React.useRef<HTMLElement | null>(null);
  const dropdownMenu = React.useRef<HTMLElement | null>(null);
  const keepButton = React.useCallback((el: HTMLElement | null) => {
    if (el) dropdownButton.current = el;
  }, []);
  const keepMenu = React.useCallback((el: HTMLElement | null) => {
    if (el) dropdownMenu.current = el;
  }, []);
  const wasDropdown = React.useRef(dropdown);
  // The focus held by one form goes to the other as it takes its place: a
  // segment drawn anew, or the dropdown gone, has let go of it, and one made
  // inert is about to.
  React.useLayoutEffect(() => {
    if (wasDropdown.current === dropdown) return;
    wasDropdown.current = dropdown;
    // Gone into the ⋯, the control is left to the bar, which hands it to the ⋯.
    if (overflowed) return;
    // The bar's own document: another window's, for a bar there.
    const owner = documentOf(items.current);
    const active = owner.activeElement;
    const dropped = active === null || active === owner.body;
    const last = unit.internal?.store.lastFocused;
    const gone = dropped && last != null && !last.isConnected ? last : null;
    if (dropdown) {
      const held =
        (active !== null && items.current?.contains(active) === true) ||
        (gone !== null && segmentEls.current.has(gone));
      if (held) dropdownButton.current?.focus({ preventScroll: true });
      return;
    }
    const held =
      gone !== null &&
      (gone === dropdownButton.current ||
        dropdownMenu.current?.contains(gone) === true);
    if (!held) return;
    // Read now: the segments drawn anew have just given their elements.
    const chosen =
      value === undefined ? undefined : segments.current.get(value);
    const target =
      chosen && !chosen.disabled
        ? chosen
        : [...segments.current.values()].find((segment) => !segment.disabled);
    target?.el?.focus({ preventScroll: true });
  });

  return (
    <SegmentedControlContext.Provider value={context}>
      <ToolbarItemContext.Provider value={unit.item}>
        <fieldset
          {...props}
          {...slotProps(overflowed)}
          ref={composed}
          data-slot="segmented-control"
          data-collapsed={dropdown ? "" : undefined}
          style={
            menu === null
              ? props.style
              : ({
                  "--segments": segments.current.size,
                  ...props.style,
                } as React.CSSProperties)
          }
          // Under raymond a run of toolbar buttons only one of which latches,
          // as WordPad's alignment: on the face, with no track of its own.
          className={cn(
            "grid grid-flow-col",
            menu !== null && WITH_MENU,
            !dropdown && TRACK[size],
            // As a dropdown, the button alone, on no track.
            dropdown && "relative",
            overflowed && OUT_OF_FLOW,
            className,
          )}
        >
          {inToolbar ? (
            // Kept as a dropdown too, out of sight: they hold the choices,
            // and their width is the control's in full.
            <div
              ref={items}
              inert={dropdown || undefined}
              data-slot="segmented-control-items"
              className={
                dropdown
                  ? cn(OUT_OF_FLOW, "grid grid-flow-col", TRACK[size])
                  : "contents"
              }
            >
              {children}
            </div>
          ) : (
            children
          )}
          {dropdown && (
            <DropdownMenu>
              <RovingItem>
                {/* Said outright as well as by the fieldset, which Radix
                    does not read. */}
                <DropdownMenuTrigger asChild disabled={off}>
                  <CommandTooltip enabled={name !== undefined} text={name}>
                    <Button
                      ref={keepButton}
                      variant="ghost"
                      size={textSize(size)}
                      intent={current?.intent}
                      aria-label={name ? `${name}: ${currentText}` : undefined}
                      className={FLAT}
                    >
                      {current?.label}
                      <ChevronDownIcon className="text-muted-foreground" />
                    </Button>
                  </CommandTooltip>
                </DropdownMenuTrigger>
              </RovingItem>
              {/* Its trigger reads as the choice; the menu is the control. */}
              <DropdownMenuContent
                ref={keepMenu}
                aria-label={name}
                align="start"
              >
                <DropdownMenuRadioGroup
                  aria-label={name}
                  value={value ?? ""}
                  onValueChange={onPress}
                >
                  {choices()}
                </DropdownMenuRadioGroup>
                {menuItems()}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {inToolbar && collapse === "dropdown" && (
            <span aria-hidden inert className={OUT_OF_FLOW}>
              <Button
                ref={probe}
                variant="ghost"
                size={textSize(size)}
                tabIndex={-1}
                className={FLAT}
              >
                {current?.label}
                <ChevronDownIcon />
              </Button>
            </span>
          )}
        </fieldset>
      </ToolbarItemContext.Provider>
    </SegmentedControlContext.Provider>
  );
}

/** One mode, pressed while it is the control's value. */
function SegmentedControlItem({
  value,
  intent,
  className,
  onClick,
  disabled,
  children,
  ref,
  ...props
}: Omit<React.ComponentProps<"button">, "value"> & {
  value: string;
  /**
   * A status colour for a choice that carries a verdict (approve, request
   * changes, reject): `success`, `warning`, or `danger` (the palette's
   * destructive). Its icon takes the colour; chosen, the segment is held in
   * the colour's tint rather than grey.
   */
  intent?: keyof typeof INTENT;
}) {
  const context = React.useContext(SegmentedControlContext);
  const own = React.useRef<HTMLButtonElement>(null);
  const composed = useComposedRef(ref, own);
  const { register, unregister } = context;
  React.useLayoutEffect(() => () => unregister(value), [unregister, value]);
  React.useLayoutEffect(() => {
    register(value, {
      label: children,
      disabled: disabled === true,
      intent,
      el: own.current,
      text: own.current?.textContent ?? "",
    });
  });
  const button = (
    <button
      {...props}
      ref={composed}
      type="button"
      disabled={disabled}
      data-slot="segmented-control-item"
      data-intent={intent}
      aria-pressed={context.value === value}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) context.onPress(value);
      }}
      // A segment with an intent is a verdict, and held in its colour's tint.
      className={cn(
        KEY,
        PRESSED_KEY,
        keyType(context.inToolbar, context.size),
        intent && [INTENT[intent], INTENT_LOOK],
        className,
      )}
    >
      {children}
    </button>
  );
  if (!context.roving) return button;
  return <RovingItem disabled={disabled}>{button}</RovingItem>;
}

/**
 * How many a segment leads to, after its words (Open 12, Closed 340). It follows the segment
 * into the dropdown the run collapses to, its button and its menu, and into the ⋯, where it
 * stands at the end of the row. Read with the words, as the segment's name ends in it.
 */
function SegmentedControlCount({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  // A space a flex item never draws at its start, which keeps the number apart from
  // the words in a text content: the collapsed run's button is named from its segment's.
  return (
    <span
      data-slot="segmented-control-count"
      className={cn(COUNT, className)}
      {...props}
    >
      {" "}
      {children}
    </span>
  );
}

/**
 * A menu at the end of a SegmentedControl's run: a key joined to the segments, holding a setting
 * that changes one of the choices rather than being one (Use AMOLED beside Auto / Light / Dark).
 * It is no choice itself; its key is held while its menu is open. Name it with `aria-label`; its
 * children are DropdownMenu items. In a Toolbar, collapsed to a dropdown or in the ⋯, its items
 * follow the choices after a separator. Disabled, or in a disabled run, its items are disabled
 * there too, each keeping its checked state in sight.
 */
function SegmentedControlMenu({
  className,
  disabled,
  children,
  ref,
  ...props
}: Omit<React.ComponentProps<"button">, "children"> & {
  "aria-label": string;
  /** The menu's items. */
  children: React.ReactNode;
}) {
  const context = React.useContext(SegmentedControlContext);
  const { setMenu, inToolbar } = context;
  const off = disabled === true || context.disabled;
  React.useLayoutEffect(() => {
    setMenu(
      inToolbar ? { items: children, disabled: disabled === true } : true,
    );
  });
  React.useLayoutEffect(() => () => setMenu(null), [setMenu]);
  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={off}>
        <button
          {...props}
          ref={ref}
          type="button"
          data-slot="segmented-control-menu"
          className={cn(
            KEY,
            OPEN_KEY,
            keyType(inToolbar, context.size),
            "px-1.5",
            className,
          )}
        >
          <ChevronDownIcon aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
  if (!context.roving) return menu;
  return <RovingItem disabled={off}>{menu}</RovingItem>;
}

export {
  SegmentedControl,
  SegmentedControlCount,
  SegmentedControlItem,
  SegmentedControlMenu,
};
