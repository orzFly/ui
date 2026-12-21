import "#base/segmented-control.css";
import "#look/segmented-control.css";
import { clsx } from "clsx";
import { ChevronDownIcon } from "lucide-react";
import * as React from "react";

import type { PartState } from "../contract.ts";
import { documentOf } from "../lib/other-window.ts";
import { cls, partClass } from "../names/index.ts";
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
import { type ToolbarSize, textSize } from "./toolbar/look.ts";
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

/** A status colour a segment carries: `success`, `warning`, or `danger`. */
type SegmentIntent = NonNullable<PartState<"segmented-control-item">["intent"]>;

// An intent segment's icon takes the colour at rest. The icon is the caller's, with nothing a rule
// over the segment's state could name but its type, which reached every svg under any element
// whose `aria-pressed` changed: the look sets --segment-rest on a segment at rest, and this rule
// under a container query on it colours the icon, at the weight the old rule had (`&&`). It stays
// a class rather than a rule of the look's, which would lose to a colour class on the icon itself.
const HELD_REST_ICON =
  "[@container_style(--segment-rest:1)]:[&&_svg]:text-primary";

/** A run's menu as a toolbar draws it: its items, and whether they are disabled. */
interface RunMenu {
  items: React.ReactNode;
  disabled: boolean;
}

interface Segment {
  label: React.ReactNode;
  disabled: boolean;
  intent: SegmentIntent | undefined;
  el: HTMLElement | null;
  /** Its words as last drawn, which the dropdown's button names it by. */
  text: string;
}

const SegmentedControlContext = React.createContext<{
  value: string | undefined;
  onPress: (value: string) => void;
  /** On a toolbar's bar: each segment is one of its arrow-key stops. */
  roving: boolean;
  /** On a toolbar: its menu hands its items over to the dropdown and the ⋯. */
  inToolbar: boolean;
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
   * Its height, one of a `Button`'s text sizes (`xs`, `sm`, `default`): give
   * it the size of the buttons and fields in its row. In a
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
      disabled: off,
      register,
      unregister,
      setMenu,
    }),
    [value, onPress, inToolbar, dropdown, off, register, unregister, setMenu],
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
          data-in-toolbar={inToolbar ? "" : undefined}
          data-with-menu={menu === null ? undefined : ""}
          style={
            menu === null
              ? props.style
              : ({
                  "--segments": segments.current.size,
                  ...props.style,
                } as React.CSSProperties)
          }
          className={clsx(
            partClass("segmented-control", { size }),
            // Held: the overflow machinery's, shared with parts not in the contract yet.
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
              className={clsx(
                cls("orz-segmented-control-items"),
                dropdown && OUT_OF_FLOW,
              )}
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
                    >
                      {current?.label}
                      <ChevronDownIcon
                        data-slot="segmented-control-chevron"
                        className={cls("orz-segmented-control-chevron")}
                      />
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
            <span
              aria-hidden
              inert
              data-slot="segmented-control-probe"
              className={clsx(cls("orz-segmented-control-probe"), OUT_OF_FLOW)}
            >
              <Button
                ref={probe}
                variant="ghost"
                size={textSize(size)}
                tabIndex={-1}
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
  intent?: SegmentIntent;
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
      aria-pressed={context.value === value}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) context.onPress(value);
      }}
      // A segment with an intent is a verdict, and held in its colour's tint.
      className={clsx(
        partClass("segmented-control-item", { intent }),
        intent && HELD_REST_ICON,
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
      className={clsx(cls("orz-segmented-control-count"), className)}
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
          className={clsx(cls("orz-segmented-control-menu"), className)}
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
